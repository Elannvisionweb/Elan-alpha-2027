// Palette comparison: renders the same frames in every palette and lays them side by side, one sheet per frame.
//   node scripts/palette-sheet.mjs [url] [outDir] [--palettes=violet,poison,sapphire,jewel,midway] [--mobile]
// Frames: the intro (gate), the midway, the ring wide, the Clown act with its card, an inner page. Scenes are
// reached through the real scene controller (goToScene), so the HTML overlay matches what a visitor sees.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const opt = (n) => args.find((a) => a.startsWith(`--${n}=`))?.split('=')[1]
const flags = new Set(args.filter((a) => a.startsWith('--')))
const [base = 'http://localhost:5188/', out = 'shots/v4-palettes'] = args.filter((a) => !a.startsWith('--'))
const palettes = (opt('palettes') ?? 'violet,poison,sapphire,jewel,midway').split(',')
const mobile = flags.has('--mobile')
const dir = path.join(out, mobile ? 'phone' : 'desk')
fs.mkdirSync(dir, { recursive: true })

const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
// the discrete GPU when there is one: five pages render at once
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const view = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }
const FRAMES = ['intro', 'midway', 'ring', 'clown', 'page']

async function run(pal) {
  const ctx = await browser.newContext({ viewport: view, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const shot = (f) => page.screenshot({ path: path.join(dir, `${f}-${pal}.png`) })
  const settled = async (ms = 900) => {
    await page.waitForFunction(() => !window.__elan.scenes.getState().playing, null, { timeout: 30000 })
    await page.waitForTimeout(ms)
  }
  await page.goto(`${base}?capture&palette=${pal}`)
  await page.waitForFunction(() => window.__elan?.useApp.getState().sceneReady, null, { timeout: 120000 })
  // the intro: the moment the curtain (or what stands for it) is closed and the spot is on the seam
  await page.waitForFunction(() => window.__elan.useApp.getState().phase !== 'loading', null, { timeout: 60000 })
  await page.waitForFunction(() => window.__elan.stage.seamSpot > 0.9, null, { timeout: 15000 }).catch(() => {})
  await page.waitForTimeout(400)
  await shot('intro')
  await page.evaluate(() => window.__elan.useApp.getState().requestSkip())
  await page.waitForFunction(() => window.__elan.useApp.getState().phase === 'ready', null, { timeout: 40000 })
  await page.waitForTimeout(1500)
  await shot('midway')
  for (const i of [1]) await page.evaluate((i) => window.__elan.goToScene(i), i), await settled(1200)
  await shot('ring')
  await page.evaluate(() => window.__elan.goToScene(2)), await settled(600)
  await page.evaluate(() => window.__elan.goToScene(3)), await settled(1400)
  await shot('clown')
  await page.goto(`${base}events?palette=${pal}`)
  await page.waitForTimeout(2500)
  await shot('page')
  await ctx.close()
  return { pal, errors }
}

// --sheets-only: lay out frames already on disk
const results = flags.has('--sheets-only') ? [] : await Promise.all(palettes.map((p) => run(p).catch((e) => ({ pal: p, errors: [String(e)] }))))
for (const r of results) console.log(r.pal, r.errors.length ? r.errors.slice(0, 3) : 'ok')

// one sheet per frame: palettes side by side, each with its name
const sheetPage = await browser.newPage({ viewport: { width: 1600, height: 400 } })
const cols = palettes.length
for (const f of FRAMES) {
  const cells = palettes
    .map((p) => {
      const file = path.resolve(dir, `${f}-${p}.png`)
      if (!fs.existsSync(file)) return ''
      const b64 = fs.readFileSync(file).toString('base64')
      return `<figure><img src="data:image/png;base64,${b64}"><figcaption>${p}</figcaption></figure>`
    })
    .join('')
  const w = mobile ? 300 : 700
  const perRow = mobile ? cols : Math.min(cols, 3)
  await sheetPage.setViewportSize({ width: perRow * (w + 12) + 12, height: 300 })
  await sheetPage.setContent(
    `<style>body{margin:0;background:#111;font:600 18px system-ui;color:#ddd;display:flex;flex-wrap:wrap;gap:12px;padding:12px}
     figure{margin:0;width:${w}px}img{width:100%;display:block}figcaption{padding:6px 2px}</style>${cells}`,
  )
  await sheetPage.screenshot({ path: path.join(out, `${mobile ? 'phone' : 'desk'}-${f}.jpg`), fullPage: true, type: 'jpeg', quality: 82 })
  console.log('sheet', f)
}

// the roles themselves, as swatches (read from src/lib/palette.ts, the single source for the 3D and canvas art)
const src = fs.readFileSync('src/lib/palette.ts', 'utf8')
const ROLES = ['bg', 'surface', 'curtain', 'canvasA', 'canvasB', 'signal', 'signal2', 'hot', 'interact', 'poison', 'fill', 'lightCore', 'lightHalo', 'text', 'metal']
const rows = palettes
  .map((p) => {
    const body = src.slice(src.indexOf(`id: '${p}'`), src.indexOf('}),', src.indexOf(`id: '${p}'`)))
    const name = /name: '([^']+)'/.exec(body)?.[1] ?? p
    const chips = ROLES.map((r) => {
      const v = new RegExp(`\\b${r}: '(#[0-9a-f]{6})'`).exec(body)?.[1]
      return v ? `<div class=c><i style="background:${v}"></i><b>${r}</b><span>${v}</span></div>` : ''
    }).join('')
    return `<section><h2>${name}</h2><div class=row>${chips}</div></section>`
  })
  .join('')
await sheetPage.setViewportSize({ width: 1500, height: 300 })
await sheetPage.setContent(`<style>body{margin:0;background:#111;color:#ddd;font:14px system-ui;padding:16px}h2{margin:14px 0 8px;font-size:18px}
  .row{display:flex;gap:8px;flex-wrap:wrap}.c{width:86px}.c i{display:block;height:54px;border-radius:4px;border:1px solid #333}.c b{display:block;margin-top:4px;font-size:12px}.c span{font-size:11px;color:#999}</style>${rows}`)
await sheetPage.screenshot({ path: path.join(out, 'roles.jpg'), fullPage: true, type: 'jpeg', quality: 88 })
await browser.close()
