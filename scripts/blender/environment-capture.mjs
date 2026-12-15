// Captures the live 3D world (landing, walkable game, inside the tent) as one GLB for Blender.
//   node scripts/blender/environment-capture.mjs [port=5188] [out=D:/ELAN-world/web-scene.glb]
// Needs the dev server (the exporter is dev-only: src/dev/sceneExport.ts).
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
const [port = '5188', out = 'D:/ELAN-world/web-scene.glb'] = process.argv.slice(2)
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--js-flags=--max-old-space-size=6144'] })
const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage()
p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)))
p.on('console', (m) => /GLTFExporter|export/i.test(m.text()) && console.log('console', m.text().slice(0, 200)))
// a stand-in devtools hook: React (and the three.js renderer) report each committed fiber tree to it, which is
// how the exporter knows which component built each object
await p.addInitScript(() => {
  const roots = (window.__elanFiberRoots = new Set())
  let id = 0
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(),
    inject(r) { const i = ++id; this.renderers.set(i, r); return i },
    onCommitFiberRoot(_i, root) { roots.add(root) },
    onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, setStrictMode() {}, checkDCE() {},
  }
})
await p.goto(`http://localhost:${port}/?quality=high`)
await p.waitForFunction(() => window.__elan?.useApp.getState().sceneReady, null, { timeout: 180000 })
await p.evaluate(() => window.__elan.useApp.getState().requestSkip?.())
await p.waitForTimeout(6000)
await p.waitForFunction(() => typeof window.__elan.exportScene === 'function', null, { timeout: 30000 })
// walk in, so the game's yard, fence, kiosks and boards mount too
await p.evaluate(() => window.__elan.enterExplore())
await p.waitForTimeout(12000)
const info = await p.evaluate(() => window.__elan.exportScene())
console.log('exported', JSON.stringify({ ...info, skipped: info.skipped.length }), info.skipped.slice(0, 10))
const size = info.size, CH = 8 << 20, parts = []
for (let o = 0; o < size; o += CH) {
  parts.push(Buffer.from(await p.evaluate(([o, n]) => {
    const u = new Uint8Array(window.__elan.exportBytes, o, n); let s = ''
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000))
    return btoa(s)
  }, [o, Math.min(CH, size - o)]), 'base64'))
}
writeFileSync(out, Buffer.concat(parts))
console.log('wrote', out, (size / 1e6).toFixed(1), 'MB')
await b.close()
