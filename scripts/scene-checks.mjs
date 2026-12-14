// The landing's scene controller: one gesture = one scene, momentum never skips, reversal, release and re-entry,
// keyboard, dots, deep link, touch, reduced motion.   node scripts/scene-checks.mjs [url]
import { chromium } from 'playwright-core'
import fs from 'node:fs'

const base = process.argv[2] ?? 'http://localhost:5188/'
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--force_high_performance_gpu', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
let fails = 0
const ok = (name, cond, extra = '') => {
  if (!cond) fails++
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`)
}

async function open(ctxOpts = {}, hash = '') {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...ctxOpts })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(`${base}?capture${hash}`)
  await page.waitForFunction(() => window.__elan?.useApp.getState().sceneReady, null, { timeout: 120000 })
  await page.evaluate(() => window.__elan.useApp.getState().requestSkip())
  await page.waitForFunction(() => window.__elan.useApp.getState().phase === 'ready', null, { timeout: 30000 })
  await page.waitForTimeout(400)
  return { page, ctx, errors }
}
const sceneOf = (page) => page.evaluate(() => window.__elan.scenes.getState())
// polled on a timer, not on animation frames: a busy GPU can starve rAF for seconds after a move ends
const settled = (page) => page.waitForFunction(() => !window.__elan.scenes.getState().playing, null, { timeout: 15000, polling: 100 })

{
  const { page, ctx, errors } = await open()
  await page.mouse.move(700, 450)
  ok('starts outside', (await sceneOf(page)).scene === 0)
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(90)
  ok('first frame answers within 100 ms', (await sceneOf(page)).playing)
  await settled(page)
  ok('one notch = one scene', (await sceneOf(page)).scene === 1)
  // a 2-second trackpad momentum burst: many small decaying events
  for (let i = 0; i < 120; i++) {
    await page.mouse.wheel(0, Math.max(1, 60 * Math.exp(-i / 30)))
    await page.waitForTimeout(16)
  }
  await settled(page)
  ok('2 s momentum burst = one scene', (await sceneOf(page)).scene === 2, `scene ${(await sceneOf(page)).scene}`)
  const throwFired = await page.evaluate(() => window.__elan.stage.show)
  ok('act settles past its card throw', throwFired > 0.3)
  // reversal mid-move
  await page.waitForTimeout(300)
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(500)
  await page.waitForTimeout(200)
  await page.mouse.wheel(0, -100)
  await settled(page)
  ok('reversing mid-move returns', (await sceneOf(page)).scene === 2, `scene ${(await sceneOf(page)).scene}`)
  // keyboard
  await page.waitForTimeout(250)
  await page.keyboard.press('ArrowDown')
  await settled(page)
  ok('arrow down = next scene', (await sceneOf(page)).scene === 3)
  ok('hash follows the scene', (await page.evaluate(() => location.hash)) === '#act-jester')
  // dots
  await page.click('.hero__scenes li:last-child button')
  await settled(page)
  ok('dot jumps to a scene', (await sceneOf(page)).scene === 5)
  // release to the page, then come back
  await page.waitForTimeout(250)
  await page.mouse.wheel(0, 120)
  await page.waitForTimeout(1600)
  const y = await page.evaluate(() => scrollY)
  ok('last scene releases to the page', y > 300 && (await sceneOf(page)).released, `scrollY ${y}`)
  await page.evaluate(() => window.__lenis?.scrollTo(0, { immediate: true }))
  await page.waitForTimeout(300)
  await page.mouse.wheel(0, -120)
  await settled(page)
  ok('scrolling back up re-enters at the last act', (await sceneOf(page)).scene === 4 && !(await sceneOf(page)).released, `scene ${(await sceneOf(page)).scene}`)
  ok('no errors', errors.length === 0, errors.slice(0, 2).join(' | '))
  await ctx.close()
}
{
  const { page, ctx } = await open({}, '#act-jester')
  await page.waitForTimeout(500)
  ok('deep link opens the act', (await sceneOf(page)).scene === 3)
  await ctx.close()
}
{
  const { page, ctx } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const cdp = await ctx.newCDPSession(page)
  const swipe = async (y0, y1) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: y0 }] })
    for (let k = 1; k <= 6; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: y0 + ((y1 - y0) * k) / 6 }] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await swipe(600, 300)
  await settled(page)
  ok('one swipe = one scene (390x844 touch)', (await sceneOf(page)).scene === 1)
  await ctx.close()
}
{
  const { page, ctx } = await open({ reducedMotion: 'reduce' })
  await page.mouse.move(700, 450)
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(150)
  const s = await sceneOf(page)
  ok('reduced motion: the scene cuts in', s.scene === 1 && !s.playing)
  await ctx.close()
}
await browser.close()
console.log(fails ? `${fails} failed` : 'all passed')
process.exit(fails ? 1 : 0)
