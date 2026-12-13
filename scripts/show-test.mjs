// Walks the big-top sequence the way a visitor does: one goToScene() per gesture through the real scene
// controller (so the dots, the HTML overlay and the scene index match what is on screen), saving a frame
// about every --every ms of real time while each move plays (named by ms since the gesture, jpeg) and one once it
// has settled. For acts it also reports when the card became readable and when the move settled, measured
// from the card's own per-frame probe (ThrownCard.tsx, dev builds).
//   node scripts/show-test.mjs [url] [outDir] [--mobile] [--size=1440x900] [--quality=high] [--start=2]
//        [--scenes=3] [--every=150] [--reverse] [--settle=700] [--video]
// --video records the run as real-time video instead (screenshots slow a big viewport down) and prints when each
// gesture happened in it, so frames can be pulled at an even clock: ffmpeg -ss <offset> -i <video> -vf fps=1000/150 …
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const opt = (n) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1]
const flags = new Set(args.filter((a) => a.startsWith('--')))
const [base = 'http://localhost:5188/', out = 'shots/show'] = args.filter((a) => !a.startsWith('--'))
fs.mkdirSync(out, { recursive: true })

const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--force_high_performance_gpu', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const mobile = flags.has('--mobile')
const [vw, vh] = (opt('size') ?? (mobile ? '390x844' : '1440x900')).split('x').map(Number)
const video = flags.has('--video')
const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: Number(opt('dpr') ?? 1), isMobile: mobile, hasTouch: mobile, ...(video ? { recordVideo: { dir: out, size: { width: vw, height: vh } } } : {}) })
const page = await ctx.newPage()
const videoStart = Date.now()
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.stack}`))

const q = opt('quality') ? `&quality=${opt('quality')}` : ''
await page.goto(`${base}${base.includes('?') ? '&' : '?'}capture${q}`)
await page.waitForFunction(() => window.__elan?.useApp.getState().sceneReady, null, { timeout: 90000 })
await page.waitForFunction(() => window.__elan.useApp.getState().phase === 'intro', null, { timeout: 60000 })
await page.waitForTimeout(1200)
if (opt('start') === undefined) await page.screenshot({ path: path.join(out, '00-curtain.png') })
await page.evaluate(() => window.__elan.useApp.getState().requestSkip())
await page.waitForFunction(() => window.__elan.useApp.getState().phase === 'ready', null, { timeout: 30000 })
await page.waitForTimeout(1200)
if (opt('start') !== undefined) {
  // start from a settled scene (e.g. the act before the one being filmed)
  await page.evaluate((i) => window.__elan.goToScene(i, true), Number(opt('start')))
  await page.waitForTimeout(2500)
}

let scenes = opt('scenes')?.split(',').map(Number)
if (!scenes) scenes = [0, 1, 2, 3, 4, 5, 6]
if (flags.has('--reverse')) scenes = [...scenes].reverse()
const every = video ? 0 : Number(opt('every') ?? 150)
const pad = (n) => String(Math.round(n)).padStart(4, '0')
for (const i of scenes) {
  // the gesture: start the card's frame log and the move in the same task
  await page.evaluate((i) => {
    const probe = window.__elan.card
    if (probe) {
      probe.frames.length = 0
      probe.rec = true
    }
    window.__elan.t0 = performance.now()
    window.__elan.goToScene(i)
  }, i)
  const t0 = Date.now()
  if (video) console.log(`scene ${i}: gesture at ${((t0 - videoStart) / 1000).toFixed(2)}s into the video`)
  let k = 0
  let next = 0
  // real-time frames while the move plays, on an even clock from the gesture
  while (every > 0 && (await page.evaluate(() => window.__elan.scenes.getState().playing))) {
    const ms = Date.now() - t0
    if (ms >= next) {
      // jpeg is quicker to grab than png, so a big viewport keeps closer to the clock
      await page.screenshot({ path: path.join(out, `s${i}-${pad(ms)}.jpg`), type: 'jpeg', quality: 80 })
      k++
      next += every
      while (next < Date.now() - t0) next += every
    } else await page.waitForTimeout(Math.max(1, next - ms - 5))
  }
  await page.waitForFunction(() => !window.__elan.scenes.getState().playing, null, { timeout: 20000 })
  const settledAt = await page.evaluate(() => window.__elan.settledAt - window.__elan.t0)
  await page.waitForTimeout(Number(opt('settle') ?? 700))
  await page.screenshot({ path: path.join(out, `s${i}-settled.png`) })
  const card = await page.evaluate(() => {
    const p = window.__elan.card
    if (!p) return null
    p.rec = false
    const t0 = window.__elan.t0
    // the act's own card: from the first frame the previous one is gone (hidden)
    const gone = p.frames.findIndex((x) => x.h === 0)
    const f = gone < 0 ? [] : p.frames.slice(gone)
    const rest = p.now
    const readable = f.find((x) => x.face > 0.97 && rest.h > 0 && Math.abs(x.h - rest.h) / rest.h < 0.06)
    const tallest = f.reduce((m, x) => Math.max(m, x.h), 0)
    const shown = f.find((x) => x.h > 0)
    return { readable: readable ? readable.t - t0 : null, conjured: shown ? shown.t - t0 : null, tallest, rest: rest.h, frames: f.length }
  })
  const ms = (v) => (v == null ? '-' : `${(v / 1000).toFixed(2)}s`)
  console.log(`scene ${i}: settled ${ms(settledAt)}, ${k} frames` + (card && card.conjured != null ? `; card conjured ${ms(card.conjured)}, readable ${ms(card.readable)}, rest height ${(card.rest * 100).toFixed(1)}% of the viewport, tallest ${(card.tallest * 100).toFixed(1)}%` : ''))
}
const fps = await page.evaluate(
  () =>
    new Promise((res) => {
      let n = 0
      const t0 = performance.now()
      const f = () => (++n, performance.now() - t0 < 2000 ? requestAnimationFrame(f) : res(Math.round(n / 2)))
      requestAnimationFrame(f)
    }),
)
console.log('fps at last stop:', fps, 'errors:', errors.length)
errors.slice(0, 12).forEach((e) => console.log(e.slice(0, 400)))
if (video) console.log('video', await page.video().path())
await ctx.close()
await browser.close()
