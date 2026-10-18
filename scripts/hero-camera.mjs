// Hero camera test: captures the intro, then drags the stage in every direction
// with a real mouse and reports where the camera ends up.
//   node scripts/hero-camera.mjs [url] [outDir] [--mobile]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const mobile = args.includes('--mobile')
const [url = 'http://localhost:5173/?capture', out = 'shots/camera'] = args.filter((a) => !a.startsWith('--'))
fs.mkdirSync(out, { recursive: true })
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext({
  viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile,
  hasTouch: mobile,
})
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const shot = (n) => page.screenshot({ path: path.join(out, `${n}.png`) })
const cam = () =>
  page.evaluate(() => {
    const c = window.__elan.r3f.camera
    const s = window.__elan.stage
    return `cam(${c.position.x.toFixed(2)}, ${c.position.y.toFixed(2)}, ${c.position.z.toFixed(2)}) yaw ${s.look.toFixed(2)} pitch ${s.pitch.toFixed(2)}`
  })

await page.goto(url)
await page.waitForFunction(() => window.__elan?.useApp.getState().phase === 'intro', null, { timeout: 60000 })
await page.waitForFunction(() => window.__elan.stage.seamSpot > 0.9, null, { timeout: 30000 }).catch(() => {})
await shot('01-closed')
await page.waitForFunction(() => window.__elan.stage.curtain > 0.5, null, { timeout: 30000 })
await shot('02-opening')
await page.waitForFunction(() => window.__elan.stage.signDrop > 0.6, null, { timeout: 30000 })
await shot('03-sign')
await page.waitForFunction(() => window.__elan.useApp.getState().phase === 'ready', null, { timeout: 30000 })
await page.waitForTimeout(1500)
await shot('04-ready')
console.log('rest     ', await cam())

const vw = page.viewportSize().width
const vh = page.viewportSize().height
const drag = async (dx, dy) => {
  if (mobile) {
    // synthesise a touch swipe through CDP
    const cdp = await ctx.newCDPSession(page)
    const x0 = vw / 2
    const y0 = vh * 0.45
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] })
    for (let i = 1; i <= 14; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (dx * i) / 14, y: y0 + (dy * i) / 14 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } else {
    await page.mouse.move(vw / 2, vh * 0.45)
    await page.mouse.down()
    await page.mouse.move(vw / 2 + dx, vh * 0.45 + dy, { steps: 16 })
    await page.mouse.up()
  }
  await page.waitForTimeout(1800)
}
const moves = mobile
  ? [['left', 260, 40], ['right', -520, -40], ['up-diag', 250, -200], ['vertical-scroll-check', 0, -300]]
  : [['look-left', 520, 0], ['look-right', -1040, 0], ['look-up', 520, 360], ['look-down', 0, -720]]
for (const [name, dx, dy] of moves) {
  const sy = await page.evaluate(() => scrollY)
  await drag(dx, dy)
  console.log(name.padEnd(9), await cam(), ' scrollY', sy, '→', await page.evaluate(() => Math.round(scrollY)))
  await shot(`10-${name}`)
}
if (!mobile) {
  for (const [name, y, p] of [['corner-ul', -1, -1], ['corner-ur', 1, -1], ['corner-dl', -1, 1], ['corner-dr', 1, 1]]) {
    await page.evaluate(([yy, pp]) => Object.assign(window.__elan.stage, { lookTarget: yy, pitchTarget: pp }), [y, p])
    await page.waitForTimeout(1800)
    console.log(name.padEnd(9), await cam())
    await shot(`20-${name}`)
  }
}
console.log(errors.length ? errors.join('\n') : 'no errors')
await browser.close()
