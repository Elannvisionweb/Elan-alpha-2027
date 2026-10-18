// Drives the camera to each hidden angle and waits for an apparition, plus a blackout frame.
//   node scripts/hero-haunt.mjs [url] [outDir]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
const [url = 'http://localhost:5173/?capture', out = 'shots/haunt'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
await p.goto(url)
await p.waitForFunction(() => window.__elan?.useApp.getState().phase === 'ready', null, { timeout: 60000 })
const angles = [
  ['wing-left', 0.95, 0],
  ['wing-right', -0.95, 0],
  ['fly', 0, -1],
  ['peeker', 0.2, 1],
]
for (const [name, look, pitch] of angles) {
  // keep re-asserting the angle so the idle return never kicks in; let the schedule run
  const t0 = Date.now()
  let seen = false
  while (Date.now() - t0 < 45000) {
    await p.evaluate(([l, pi]) => {
      const s = window.__elan.stage
      s.lookTarget = l
      s.pitchTarget = pi
      window.__elan.haunt.nextAt = Math.min(window.__elan.haunt.nextAt, window.__elan.r3f.clock.elapsedTime + 1)
    }, [look, pitch])
    const st = await p.evaluate(() => {
      const h = window.__elan.haunt
      return { active: h.active, age: window.__elan.r3f.clock.elapsedTime - h.start }
    })
    if (st.active >= 0 && st.age > 1.3) {
      await p.screenshot({ path: path.join(out, `${name}.png`) })
      console.log(`${name.padEnd(11)} appeared (index ${st.active})`)
      seen = true
      break
    }
    await p.waitForTimeout(150)
  }
  if (!seen) console.log(`${name.padEnd(11)} did not appear in 45s`)
  // let it go
  await p.evaluate(() => Object.assign(window.__elan.stage, { lookTarget: 0, pitchTarget: 0 }))
  await p.waitForTimeout(1500)
}
await p.waitForFunction(() => window.__elan.stage.flicker < 0.1, null, { timeout: 40000, polling: 16 })
await p.screenshot({ path: path.join(out, 'blackout.png') })
console.log('blackout captured')
console.log(errors.length ? errors.join('\n') : 'no errors')
await b.close()
