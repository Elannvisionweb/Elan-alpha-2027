// Records the landing as a visitor uses it: one wheel notch per scene, a video and a dense frame strip.
//   node scripts/slice-record.mjs [url] [outDir] [--scenes=3]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const [base = 'http://localhost:5188/', out = 'shots/slice'] = args.filter((a) => !a.startsWith('--'))
const scenes = Number(args.find((a) => a.startsWith('--scenes='))?.split('=')[1] ?? 3)
fs.mkdirSync(out, { recursive: true })
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir: out, size: { width: 1280, height: 720 } } })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.goto(`${base}?capture&quality=high`)
await page.waitForFunction(() => window.__elan?.useApp.getState().sceneReady, null, { timeout: 120000 })
await page.evaluate(() => window.__elan.useApp.getState().requestSkip())
await page.waitForFunction(() => window.__elan.useApp.getState().phase === 'ready', null, { timeout: 30000 })
await page.mouse.move(800, 420)
await page.waitForTimeout(2200)
let n = 0
const shot = async (tag) => page.screenshot({ path: path.join(out, `${String(n++).padStart(2, '0')}-${tag}.png`) })
await shot('scene0')
for (let s = 1; s <= scenes; s++) {
  await page.mouse.wheel(0, 110)
  const t0 = Date.now()
  // frames through the move, then the settled scene
  for (const ms of [500, 1100, 1800, 2500]) {
    await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)))
    await shot(`s${s}-${ms}ms`)
  }
  await page.waitForFunction(() => !window.__elan.scenes.getState().playing, null, { timeout: 15000 })
  // let the cursor wander a little, so the painting's eyes have something to follow
  await page.mouse.move(600, 380, { steps: 12 })
  await page.waitForTimeout(900)
  await shot(`scene${s}`)
  await page.mouse.move(820, 430, { steps: 12 })
}
await page.waitForTimeout(800)
await ctx.close()
await browser.close()
const video = fs.readdirSync(out).filter((f) => f.endsWith('.webm')).map((f) => path.join(out, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0]
if (video) fs.renameSync(video, path.join(out, 'slice.webm'))
console.log('frames', n, 'video', video ? path.join(out, 'slice.webm') : 'none', 'errors', errors.length)
errors.slice(0, 5).forEach((e) => console.log(e.slice(0, 300)))
