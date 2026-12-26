// Production check of every live page: serves a build like Cloudflare Pages (serve-dist.mjs: _headers + CSP), opens
// each route on desktop and on a phone, and checks its content, links and toggles, console errors, CSP violations and
// failed requests; the home page is walked from the gate through the curtain to the aftermovie.
//   node scripts/verify-site.mjs [distDir=dist] [outDir=shots/verify]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { serveDist } from './serve-dist.mjs'

const [dir = 'dist', out = 'shots/verify'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const PORT = 5189
const BASE = `http://localhost:${PORT}`
const srv = await serveDist(dir, PORT)
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const results = []
const ok = (cond, msg) => {
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${msg}`)
  return cond
}
const DESK = { viewport: { width: 1440, height: 900 } }
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }

async function open(ctxOpts) {
  const ctx = await browser.newContext(ctxOpts)
  const p = await ctx.newPage()
  p.errors = []
  p.csp = []
  p.failed = []
  p.requests = []
  p.on('pageerror', (e) => p.errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() !== 'error') return
    const t = m.text()
    if (/Content Security Policy|Refused to (load|frame|connect|execute)/.test(t)) p.csp.push(t)
    // a 404 in the console is listed by requestfailed/response below
    else if (!/Failed to load resource/.test(t)) p.errors.push(t)
  })
  p.on('request', (r) => p.requests.push(r.url()))
  p.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith(BASE)) p.failed.push(`${r.status()} ${r.url().replace(BASE, '')}`)
  })
  p.on('requestfailed', (r) => {
    const u = r.url()
    // headless Chrome cannot decode YouTube's player; aborted prefetches on navigation are not failures
    if (/youtube|ytimg|cloudflareinsights/.test(u) || r.failure()?.errorText === 'net::ERR_ABORTED') return
    p.failed.push(`${r.failure()?.errorText} ${u.replace(BASE, '')}`)
  })
  return p
}
const clean = (p, label) => {
  ok(!p.errors.length, `${label}: no console errors${p.errors.length ? ' — ' + p.errors.slice(0, 3).join(' | ') : ''}`)
  ok(!p.csp.length, `${label}: no CSP violations${p.csp.length ? ' — ' + p.csp.slice(0, 2).join(' | ') : ''}`)
  ok(!p.failed.length, `${label}: no failed requests${p.failed.length ? ' — ' + p.failed.slice(0, 4).join(' | ') : ''}`)
}
// the page's whole text, folded and hidden parts included (accordions, text that animates in on scroll)
const text = (p) => p.evaluate(() => document.body.textContent.replace(/\s+/g, ' '))
const hrefs = (p) => p.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.href))

const PAGES = [
  ['/competitions', 'The Stage Is Yours', async (p) => {
    const h = await hrefs(p)
    ok(h.includes('https://stemlearn.ai/sparkx-iit-hyderabad/'), '/competitions: SparkX registration link')
    ok(h.some((x) => /unstop\.com/.test(x)), '/competitions: Unstop links present')
    const t = await text(p)
    ok(/LitSoc|Literary/i.test(t), '/competitions: LitSoc / Literary line-up present')
    ok(/25,000/.test(t), '/competitions: SparkX prize pool ₹25,000')
    ok(/\+91|\d{5}\s?\d{5}/.test(t), '/competitions: page-scoped footer phone contacts shown')
  }],
  ['/workshops', null, async (p) => {
    const t = await text(p)
    ok(/Jan/i.test(t) && /Dec|Winter Bootcamp/i.test(t), '/workshops: December (winter bootcamp) and January tracks listed')
    ok(/Srihaas/i.test(t), '/workshops: Jan 9-10 coordinator Srihaas')
    const broken = await p.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.src).map((i) => i.src))
    ok(!broken.length, `/workshops: no broken posters${broken.length ? ' — ' + broken.join(', ') : ''}`)
  }],
  ['/accommodation', 'Accommodation', async (p) => {
    ok((await hrefs(p)).some((x) => /unstop\.com.*1873410/.test(x)), '/accommodation: Unstop booking 1873410')
    ok(/tobacco/i.test(await text(p)), '/accommodation: tobacco prohibition rules')
  }],
  ['/ca-program', 'Step Into the Spotlight', async (p) => {
    ok((await hrefs(p)).some((x) => /unstop\.com/.test(x)), '/ca-program: Unstop registration link')
  }],
  ['/contact', 'Deal Us In', null],
]

// ---------- content pages, desktop and phone ----------
for (const [route, heading, extra] of PAGES) {
  for (const [kind, opts] of [['desktop', DESK], ['phone', PHONE]]) {
    const p = await open(opts)
    await p.goto(BASE + route, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {})
    await p.waitForTimeout(1200)
    const t = await text(p)
    if (heading) ok(t.toLowerCase().includes(heading.toLowerCase()), `${route} (${kind}): heading "${heading}"`)
    else ok(t.length > 200, `${route} (${kind}): page has content`)
    ok(!p.requests.some((u) => /\/campus-3d\//.test(u)), `${route} (${kind}): no campus model requests`)
    if (extra && kind === 'desktop') await extra(p)
    await p.screenshot({ path: path.join(out, `${route.slice(1)}-${kind}.png`) })
    clean(p, `${route} (${kind})`)
    await p.context().close()
  }
}

// ---------- disabled pages and moved addresses ----------
for (const route of ['/events', '/sponsors']) {
  const p = await open(DESK)
  await p.goto(BASE + route, { waitUntil: 'networkidle' }).catch(() => {})
  await p.waitForTimeout(800)
  ok(/not found|does not exist|404|lost/i.test(await text(p)) || /not found/i.test(await p.title()), `${route}: shows the not-found page while disabled`)
  await p.context().close()
}
{
  const p = await open(DESK)
  await p.goto(BASE + '/about', { waitUntil: 'networkidle' }).catch(() => {})
  await p.waitForTimeout(800)
  ok(new URL(p.url()).pathname === '/contact', `/about: moves to /contact (at ${new URL(p.url()).pathname})`)
  await p.context().close()
}

// ---------- the home page: gate, curtain, scenes below, aftermovie ----------
for (const [kind, opts] of [['desktop', DESK], ['phone', PHONE]]) {
  const p = await open(opts)
  await p.goto(BASE + '/', { waitUntil: 'commit' })
  const gate = await p.waitForSelector('.gate__enter', { timeout: 90000 }).then(() => true, () => false)
  ok(gate, `/ (${kind}): the gate's Enter button appears`)
  await p.waitForTimeout(1200)
  if (kind === 'phone') await p.tap('.gate__enter')
  else await p.click('.gate__enter')
  const opened = await p.waitForFunction(() => performance.getEntriesByName('intro:open').length, null, { timeout: 90000 }).then(() => true, () => false)
  ok(opened, `/ (${kind}): the curtain opens`)
  await p.waitForFunction(() => document.querySelector('.hero.is-ready') || document.documentElement.dataset.home, null, { timeout: 20000 }).catch(() => {})
  await p.waitForTimeout(3500)
  await p.screenshot({ path: path.join(out, `home-landing-${kind}.png`) })
  ok(!!(await p.$('canvas')), `/ (${kind}): the 3D stage is on screen`)
  ok(!p.requests.some((u) => /\/campus-3d\//.test(u)), `/ (${kind}): no campus model (campus-3d) requests`)
  ok(!p.requests.some((u) => /draco/i.test(u)), `/ (${kind}): no Draco decoder requests`)
  const t = await text(p)
  ok(/Enter if you dare|Explore/i.test(t), `/ (${kind}): landing calls to action shown`)
  // the page below: the hero hands the page back at its last scene; jump below it with the nav's own anchor if present
  await p.evaluate(() => {
    const el = document.querySelector('#about, .home-below, [data-section="about"]')
    el?.scrollIntoView()
  })
  for (let i = 0; i < 14; i++) {
    if (kind === 'phone') await p.evaluate(() => window.scrollBy(0, 900))
    else await p.mouse.wheel(0, 900)
    await p.waitForTimeout(450)
  }
  const cover = await p.waitForSelector('img[src*="ytimg.com"], .aftermovie img, [class*="aftermovie"]', { timeout: 15000 }).then(() => true, () => false)
  ok(cover, `/ (${kind}): aftermovie section reached`)
  if (kind === 'desktop') {
    const play = await p.$('[class*="aftermovie"] button, button[aria-label*="Play" i]')
    if (play) {
      await play.scrollIntoViewIfNeeded().catch(() => {})
      await play.click({ timeout: 5000 }).catch(() => {})
      await p.waitForTimeout(5000)
      ok(!!(await p.$('iframe[src*="youtube-nocookie.com"]')), '/ (desktop): aftermovie player (youtube-nocookie) mounts on Play')
    } else ok(false, '/ (desktop): aftermovie Play button found')
  }
  await p.screenshot({ path: path.join(out, `home-below-${kind}.png`) })
  clean(p, `/ (${kind})`)
  await p.context().close()
}

// ---------- the campus map: 3D model and its Draco decoder ----------
{
  const p = await open(DESK)
  await p.goto(BASE + '/campus-map', { waitUntil: 'commit' })
  await p.waitForTimeout(15000)
  ok(!!(await p.$('canvas')), '/campus-map: the map draws (canvas)')
  ok(p.requests.some((u) => /\/draco\/draco_(wasm_wrapper\.js|decoder\.wasm)/.test(u)) || !p.requests.some((u) => /\/campus-3d\//.test(u)), '/campus-map: Draco decoder from /draco/ when the model needs it')
  await p.screenshot({ path: path.join(out, 'campus-map-desktop.png') })
  clean(p, '/campus-map (desktop)')
  await p.context().close()
}

// ---------- SEO files and the theme ----------
{
  const sitemap = fs.readFileSync(path.join(dir, 'sitemap.xml'), 'utf8')
  const locs = [...sitemap.matchAll(/<loc>https:\/\/elannvision\.org([^<]*)<\/loc>/g)].map((m) => m[1] || '/')
  const live = ['/', '/competitions', '/workshops', '/accommodation', '/ca-program', '/contact', '/campus-map']
  ok(live.every((r) => locs.includes(r)) && locs.every((r) => live.includes(r)), `sitemap.xml lists exactly the live routes (${locs.join(' ')})`)
  ok(/Sitemap: https:\/\/elannvision\.org\/sitemap\.xml/.test(fs.readFileSync(path.join(dir, 'robots.txt'), 'utf8')), 'robots.txt points at the sitemap')
  const leak = (f) => /grotesque/i.test(fs.readFileSync(path.join(dir, f), 'utf8'))
  const files = ['index.html', 'sitemap.xml', 'robots.txt', ...fs.readdirSync(dir).filter((f) => /\.(webmanifest|json)$/.test(f)), ...fs.readdirSync(path.join(dir, '_app')).filter((f) => f.endsWith('.js')).map((f) => `_app/${f}`)]
  const leaks = files.filter(leak)
  ok(!leaks.length, `the theme name appears in no shipped HTML, JS, manifest or SEO file${leaks.length ? ' — ' + leaks.join(', ') : ''}`)
  const headers = fs.readFileSync(path.join(dir, '_headers'), 'utf8')
  ok(/youtube-nocookie\.com/.test(headers) && /i\.ytimg\.com/.test(headers) && /cloudflareinsights/.test(headers) && /wasm-unsafe-eval/.test(headers) && /www\.google\.com/.test(headers) && !/INLINE_SCRIPT_HASHES/.test(headers), '_headers CSP keeps YouTube nocookie, i.ytimg.com, Google Maps, Cloudflare Insights, wasm-unsafe-eval and the inline-script hashes')
  ok(!fs.readdirSync(path.join(dir, '_app')).some((f) => /draco/i.test(f)), 'no duplicate Draco decoders in dist/_app')
}

await browser.close()
srv.close()
const fails = results.filter((r) => r.startsWith('FAIL'))
fs.writeFileSync(path.join(out, 'results.txt'), results.join('\n') + '\n')
console.log(results.join('\n'))
console.log(`\n${results.length - fails.length}/${results.length} passed`)
process.exitCode = fails.length ? 1 : 0
