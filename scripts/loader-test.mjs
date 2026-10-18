// Loader test: captures the admission poster over time, the surge/exit, and the hand-off
// to the curtain. Optionally throttles the network so the bulbs fill visibly, or blocks
// an asset to prove the intro never gets stuck.
//   node scripts/loader-test.mjs [url] [outDir] [--slow] [--block-asset]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const flags = new Set(args.filter((a) => a.startsWith('--')))
const [url = 'http://localhost:5173/?capture', out = 'shots/loader'] = args.filter((a) => !a.startsWith('--'))
fs.mkdirSync(out, { recursive: true })
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
if (flags.has('--slow')) {
  const cdp = await ctx.newCDPSession(p)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 120, downloadThroughput: 1.5e6 / 8, uploadThroughput: 1e6 / 8 })
}
if (flags.has('--block-asset')) await p.route('**/assets/porcelain-mask.webp', (r) => r.abort())

const t0 = Date.now()
const log = []
await p.goto(url, { waitUntil: 'commit' })
const sample = async (name) => {
  const s = await p.evaluate(() => {
    const e = window.__elan
    const st = e?.useApp.getState()
    return { phase: st?.phase, progress: st?.progress?.toFixed(2), sceneReady: st?.sceneReady, lit: document.querySelectorAll('.lbulb.is-on').length, pct: document.querySelector('.poster__pct')?.textContent, status: document.querySelector('.loader__status')?.textContent }
  })
  log.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${name.padEnd(10)} ${JSON.stringify(s)}`)
  await p.screenshot({ path: path.join(out, `${name}.png`) })
}
await p.waitForTimeout(350)
await sample('01-early')
await p.waitForTimeout(900)
await sample('02-mid')
await p.waitForFunction(() => document.querySelector('.loader.is-surge'), null, { timeout: 60000, polling: 16 })
await p.waitForTimeout(150)
await sample('03-surge')
await p.waitForTimeout(700)
await sample('04-dying')
await p.waitForFunction(() => !document.querySelector('.loader'), null, { timeout: 30000, polling: 50 })
await sample('05-curtain')
await p.waitForFunction(() => document.querySelector('.hero.is-ready'), null, { timeout: 30000 })
await p.waitForTimeout(800)
await sample('06-ready')
console.log(log.join('\n'))
console.log(errors.length ? errors.join('\n') : 'no errors')
await b.close()
