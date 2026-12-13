// Render-quality check for the 3D stage: what resolution it really draws at, and how sharp it is.
//   node scripts/sharp-test.mjs [url] [label] [--dsf=2] [--mobile] [--secs=8]
// The sharpness score is the variance of a Laplacian over the fully lit stage: higher is crisper.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const opt = (n, d) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d
const mobile = args.includes('--mobile')
const [url = 'http://localhost:5188/?capture', label = 'run'] = args.filter((a) => !a.startsWith('--'))
const dsf = Number(opt('dsf', mobile ? 2.75 : 1))
const out = 'shots/sharp'
fs.mkdirSync(out, { recursive: true })
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: dsf } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: dsf })
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await p.goto(url, { waitUntil: 'commit' })
await p.waitForFunction(() => !!document.querySelector('.hero.is-ready'), null, { timeout: 120000 })
await p.waitForTimeout(Number(opt('secs', 8)) * 1000)

const info = await p.evaluate(async () => {
  const c = document.querySelector('canvas.stage-canvas canvas') ?? document.querySelector('.stage-canvas canvas') ?? document.querySelector('canvas')
  const gl = window.__elan?.r3f?.gl
  const frames = []
  await new Promise((res) => {
    let last = performance.now()
    const t0 = last
    const f = (n) => {
      frames.push(n - last)
      last = n
      if (n - t0 < 3000) requestAnimationFrame(f)
      else res()
    }
    requestAnimationFrame(f)
  })
  frames.sort((a, x) => a - x)
  const ext = gl?.getContext().getExtension('WEBGL_debug_renderer_info')
  return {
    gpu: ext ? gl.getContext().getParameter(ext.UNMASKED_RENDERER_WEBGL) : '?',
    css: [c.clientWidth, c.clientHeight],
    buffer: [c.width, c.height],
    renderScale: +(c.width / c.clientWidth).toFixed(3),
    deviceDpr: devicePixelRatio,
    maxAniso: gl?.capabilities.getMaxAnisotropy(),
    maxSamples: gl?.capabilities.maxSamples,
    medianMs: +frames[frames.length >> 1].toFixed(1),
    p95Ms: +frames[Math.floor(frames.length * 0.95)].toFixed(1),
  }
})
// blackouts and the follow-spot change the picture: only compare frames with the lights steady and the pointer away
if (!mobile) await p.mouse.move(p.viewportSize().width / 2, p.viewportSize().height / 2)
const steady = () => p.evaluate(() => { const s = window.__elan?.stage; return !s || (s.flicker > 0.97 && Math.abs(s.cursorX) < 0.02) })
let shot
for (let i = 0; i < 25; i++) {
  await p.waitForFunction(() => { const s = window.__elan?.stage; return !s || (s.flicker > 0.97 && Math.abs(s.cursorX) < 0.02) }, null, { timeout: 8000, polling: 50 }).catch(() => undefined)
  shot = await p.locator('.hero__stage').screenshot({ path: path.join(out, `${label}.png`) })
  if (await steady()) break
  await p.waitForTimeout(400)
}
const sharp = await p.evaluate(async (b64) => {
  const img = new Image()
  img.src = `data:image/png;base64,${b64}`
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(img, 0, 0)
  const score = (l, t, r, b) => {
    const [X, Y, W, H] = [l * img.width, t * img.height, (r - l) * img.width, (b - t) * img.height].map(Math.round)
    const d = x.getImageData(X, Y, W, H).data
    const L = (i, j) => { const k = (j * W + i) * 4; return 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2] }
    let s = 0, s2 = 0, n = 0
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const v = 4 * L(i, j) - L(i - 1, j) - L(i + 1, j) - L(i, j - 1) - L(i, j + 1)
      s += v; s2 += v * v; n++
    }
    return Math.round(s2 / n - (s / n) ** 2)
  }
  return { title: score(0.14, 0.1, 0.86, 0.3), sign: score(0.68, 0.32, 0.9, 0.8), clown: score(0.26, 0.42, 0.42, 0.7), blackScreen: score(0, 0, 1, 1) < 2 }
}, shot.toString('base64'))
console.log(label, JSON.stringify({ ...info, sharp, errors: errors.slice(0, 2) }))
await b.close()
