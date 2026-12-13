// Landing probe: frame times on the landing (gate) scene, plus a screenshot.
//   node scripts/land-probe.mjs <outDir> [quality=high] [port=5189] [label]
import { chromium } from 'playwright-core'
const [out, quality = 'high', port = '5189', label = 'land'] = process.argv.slice(2)
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...(process.env.GPU === 'hp' ? ['--force_high_performance_gpu'] : [])] })
const p = await (await b.newContext({ viewport: { width: +(process.env.VW ?? 1600), height: +(process.env.VH ?? 900) }, deviceScaleFactor: +(process.env.DSF ?? 1) })).newPage()
const errs = []
p.on('pageerror', (e) => errs.push(String(e)))
p.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
await p.addInitScript(() => {
  window.__frames = []; let last = performance.now()
  const loop = (t) => { window.__frames.push(t - last); last = t; requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
})
await p.goto(`http://localhost:${port}/?quality=${quality}${process.env.DPR ? `&dpr=${process.env.DPR}` : ""}${process.env.EXTRA ?? ""}`)
await p.waitForFunction(() => window.__elan?.useApp.getState().sceneReady, null, { timeout: 150000 })
await p.waitForTimeout(1000)
await p.evaluate(() => window.__elan.useApp.getState().requestSkip?.())
await p.waitForFunction(() => window.__elan.useApp.getState().phase === 'ready', null, { timeout: 60000 }).catch(() => {})
await p.waitForTimeout(2500)
if (process.env.SCENE) { await p.evaluate((i) => window.__elan.goToScene?.(i, true), +process.env.SCENE); await p.waitForTimeout(4000) }
await p.mouse.move(1100, 420)
// SETTLE=ms: let the frame governor find its resolution before measuring
if (process.env.SETTLE) await p.waitForTimeout(+process.env.SETTLE)
console.log(`${label} ${quality}: dpr ${await p.evaluate(() => window.__elan.r3f.gl.getPixelRatio() + " phase " + window.__elan.useApp.getState().phase)}`)
await p.evaluate(() => window.__frames.splice(0))
await p.waitForTimeout(5000)
const f = await p.evaluate(() => window.__frames.splice(0))
const s = [...f].sort((a, b) => a - b), q = (x) => s[Math.min(s.length - 1, Math.floor(x * s.length))]
console.log(`${label} ${quality}: frames ${f.length} fps ${(f.length / 5).toFixed(1)} median ${q(0.5).toFixed(1)}ms p95 ${q(0.95).toFixed(1)}ms >33ms ${f.filter((x) => x > 33).length}`)
await p.screenshot({ path: `${out}/${label}-${quality}.png` })
// exact cost of one frame, CPU + GPU, free of vsync: render on demand and wait for the GPU each time
const cost = await p.evaluate(async () => {
  const s = window.__elan.r3f
  const ctx = s.gl.getContext()
  const one = () => { s.advance(performance.now()); ctx.finish() }
  for (let i = 0; i < 10; i++) one()
  const runs = []
  for (let k = 0; k < 5; k++) {
    const t0 = performance.now()
    for (let i = 0; i < 30; i++) one()
    runs.push((performance.now() - t0) / 30)
  }
  runs.sort((a, b) => a - b)
  return runs.map((x) => x.toFixed(2)).join(' ')
})
console.log(`${label} ${quality}: frame cost (ms, sorted runs) ${cost}`)
const info = await p.evaluate(() => { const s = window.__elan?.r3f; if (!s) return null; const r = s.gl; r.info.autoReset = false; r.info.reset(); s.advance(performance.now()); const o = { calls: r.info.render.calls, tris: r.info.render.triangles, progs: r.info.programs?.length, lost: r.getContext().isContextLost(), tex: r.info.memory.textures, geos: r.info.memory.geometries, active: window.__elan.useApp.getState().phase }; r.info.autoReset = true; return o })
console.log('renderer', JSON.stringify(info))
if (errs.length) console.log('ERRORS', errs.slice(0, 8).join('\n'))
await b.close()
