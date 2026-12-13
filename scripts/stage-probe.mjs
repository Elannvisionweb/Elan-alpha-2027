// Opens the big top at a scroll position, runs a snippet against the live three.js scene, and saves a frame.
//   node scripts/stage-probe.mjs <s3 | progress> <out.png> [snippet.js]
// `s3` lands on scene 3 through the scene controller (what a visitor sees); a bare number sets raw progress (debug only).
// The snippet runs in the page with `scene` (the three.js scene) in scope; its return value is printed.
import { chromium } from 'playwright-core'
import fs from 'node:fs'

const [at = '0.24', out = 'shots/probe.png', snippetFile] = process.argv.slice(2)
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage()
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
await page.goto(process.env.PROBE_URL ?? 'http://localhost:5188/?capture')
await page.waitForFunction(() => window.__elan?.useApp.getState().sceneReady, null, { timeout: 90000 })
await page.evaluate(() => window.__elan.useApp.getState().requestSkip())
await page.waitForFunction(() => window.__elan.useApp.getState().phase === 'ready', null, { timeout: 30000 })
if (at.startsWith('s')) await page.evaluate((i) => window.__elan.goToScene(i, true), +at.slice(1))
else await page.evaluate((p) => window.__elan.setShow(p), +at)
await page.waitForTimeout(1500)
if (snippetFile) {
  const code = fs.readFileSync(snippetFile, 'utf8')
  // snippets may await (frames, timers)
  const r = await page.evaluate((c) => new (Object.getPrototypeOf(async function () {}).constructor)('scene', c)(window.__elan.r3f.scene), code)
  console.log(JSON.stringify(r, null, 1))
  await page.waitForTimeout(600)
}
await page.screenshot({ path: out })
await browser.close()
