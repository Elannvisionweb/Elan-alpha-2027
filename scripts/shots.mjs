// Visual smoke test: drives a headless system Chrome/Edge through the intro and
// the page, saving screenshots and printing console errors.
//   node scripts/shots.mjs [url] [outDir] [--mobile] [--reduced] [--nowebgl]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const flags = new Set(args.filter((a) => a.startsWith('--')))
const [url = 'http://localhost:5188/?capture', out = 'shots'] = args.filter((a) => !a.startsWith('--'))
fs.mkdirSync(out, { recursive: true })

const exe = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => fs.existsSync(p))

const browser = await chromium.launch({
  executablePath: exe,
  headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...(flags.has('--nowebgl') ? ['--disable-webgl', '--disable-3d-apis'] : [])],
})
const mobile = flags.has('--mobile')
const ctx = await browser.newContext({
  viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile,
  hasTouch: mobile,
  reducedMotion: flags.has('--reduced') ? 'reduce' : 'no-preference',
})
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(`[${m.type()}] ${m.text()}`))
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`))

const t0 = Date.now()
const shot = async (name) => {
  await page.screenshot({ path: path.join(out, `${name}.png`) })
  console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s  ${name}`)
}
const waitFor = (fn, timeout = 30000) => page.waitForFunction(fn, null, { timeout, polling: 50 })

await page.goto(url)
await page.waitForTimeout(400)
await shot('01-loader')
await waitFor(() => window.__elan && window.__elan.useApp.getState().phase !== 'loading')
if (!flags.has('--reduced')) {
  await waitFor(() => window.__elan.stage.seamSpot > 0.95).catch(() => {})
  await page.waitForTimeout(500)
  await shot('02-closed')
  await waitFor(() => window.__elan.stage.curtain > 0.45)
  await shot('03-opening')
}
await waitFor(() => window.__elan.useApp.getState().phase === 'ready')
await page.waitForTimeout(1200)
await shot('04-ready')

if (!flags.has('--nowebgl')) {
  // look around: drag across the stage
  const vw = page.viewportSize().width
  const vh = page.viewportSize().height
  if (!mobile) {
    await page.mouse.move(vw * 0.75, vh * 0.55)
    await page.mouse.down()
    await page.mouse.move(vw * 0.1, vh * 0.55, { steps: 12 })
    await page.mouse.up()
  } else {
    await page.evaluate(() => (window.__elan.stage.lookTarget = 1))
  }
  await page.waitForTimeout(1600)
  await shot('05-look-right')
  await page.evaluate(() => (window.__elan.stage.lookTarget = -1))
  await page.waitForTimeout(1600)
  await shot('06-look-left')
  const look = await page.evaluate(() => window.__elan.stage.look)
  console.log('look value at extreme:', look.toFixed(3))
  await page.evaluate(() => (window.__elan.stage.lookTarget = 0))
}

// walk the page
const total = await page.evaluate(() => document.documentElement.scrollHeight)
const vh = page.viewportSize().height
let i = 0
for (let y = vh * 0.5; y < total; y += vh * 0.8) {
  if (mobile) await page.evaluate((top) => window.scrollTo(0, top), y)
  else await page.mouse.wheel(0, vh * 0.8)
  await page.waitForTimeout(900)
  await shot(`10-scroll-${String(i++).padStart(2, '0')}`)
}
console.log('page height', total, 'horizontal overflow:', await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth))
console.log(errors.length ? errors.join('\n') : 'no console errors/warnings')
await browser.close()
