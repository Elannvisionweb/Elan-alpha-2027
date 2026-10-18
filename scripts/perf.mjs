// Frame-time probe: records requestAnimationFrame intervals during the intro and
// while wheel-scrolling through each section, then prints median / p95 / jank counts.
//   node scripts/perf.mjs [url]
import { chromium } from 'playwright-core'
import fs from 'node:fs'

const url = process.argv[2] ?? 'http://localhost:5188/'
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.addInitScript(() => {
  const w = window
  w.__frames = []
  let last = performance.now()
  const loop = (t) => {
    w.__frames.push(t - last)
    last = t
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
})
await page.goto(url)

const take = () => page.evaluate(() => window.__frames.splice(0))
const stats = (label, f) => {
  const s = [...f].sort((a, b) => a - b)
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0
  const janks = f.filter((x) => x > 33).length
  console.log(`${label.padEnd(18)} frames ${String(f.length).padStart(4)}  median ${q(0.5).toFixed(1)}ms  p95 ${q(0.95).toFixed(1)}ms  max ${(s.at(-1) ?? 0).toFixed(0)}ms  >33ms: ${janks}`)
}

await page.waitForFunction(() => window.__elan?.useApp.getState().phase === 'intro', null, { timeout: 40000 })
await take()
await page.waitForFunction(() => window.__elan.useApp.getState().phase === 'ready', null, { timeout: 40000 })
stats('intro', await take())
if (await page.$('.fallback')) console.log('WARNING: the WebGL stage failed and the fallback is showing — numbers are not representative')
await page.waitForTimeout(2000)
stats('hero idle', await take())

const sections = await page.evaluate(() => [...document.querySelectorAll('main > section, main > .pin-spacer > section, footer')].map((s) => s.id))
let prev = 0
for (const id of sections) {
  const top = await page.evaluate((i) => document.getElementById(i).getBoundingClientRect().bottom + window.scrollY, id)
  await take()
  while (prev < top - 900) {
    await page.mouse.wheel(0, 120)
    await page.waitForTimeout(16)
    prev = await page.evaluate(() => window.scrollY)
    if (await page.evaluate(() => window.scrollY >= document.documentElement.scrollHeight - innerHeight - 2)) break
  }
  await page.waitForTimeout(400)
  stats(`scroll ${id}`, await take())
}
await browser.close()
