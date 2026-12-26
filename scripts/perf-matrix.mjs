// The home page's load and curtain, measured on production builds served like Cloudflare Pages (serve-dist.mjs:
// _headers and CSP on), across device profiles, alternating a baseline build and a candidate so the laptop's
// run-to-run swing (±50%) hits both alike. Medians and p90 per profile.
//   node scripts/perf-matrix.mjs --a D:/elan-tmp/base/dist --b dist [--runs 5] [--profiles uhd-low,phone4x] [--dwell 1500] [--out reports/perf]
// One build only: --a dist. Reads the site's own User Timing marks where they exist and measures the rest from outside
// (keypress, rAF frames, Long Animation Frames, WebGL program links and texture uploads), so older builds compare too.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { serveDist } from './serve-dist.mjs'

const argv = process.argv.slice(2)
const opt = (k, d) => {
  const i = argv.indexOf(`--${k}`)
  return i >= 0 ? argv[i + 1] : d
}
const A = opt('a', 'dist')
const B = opt('b', null)
const RUNS = +opt('runs', 5)
const DWELL = +opt('dwell', 1500)
const OUT = opt('out', 'reports/perf')
const QUERY = opt('query', '')
/** extra query per build, e.g. --qb early=1 to A/B a switch on one build served twice */
const QA = opt('qa', '')
const QB = opt('qb', '')
const WARM = argv.includes('--warm')
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))

const GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }
const FAST4G = { latency: 150, downloadThroughput: (9e6 / 8) * 0.9, uploadThroughput: (1.5e6 / 8) * 0.9 }
// a line just over the slow-line threshold (~2.4 Mbps): judged fast enough, yet the stage's files take ~20 s
const MID3G = { latency: 150, downloadThroughput: (3e6 / 8) * 0.9, uploadThroughput: (0.75e6 / 8) * 0.9 }
const SLOW4G = { latency: 562.5, downloadThroughput: (1.6e6 / 8) * 0.9, uploadThroughput: (0.75e6 / 8) * 0.9 }
const PROFILES = {
  'desk-high': { args: [...GPU, '--force_high_performance_gpu'], ctx: DESK },
  'uhd-low': { args: GPU, ctx: DESK },
  'uhd-med': { args: GPU, ctx: DESK, query: 'quality=medium' },
  phone4x: { args: GPU, ctx: PHONE, cpu: 4 },
  phone6x: { args: GPU, ctx: PHONE, cpu: 6 },
  'fast4g-phone': { args: GPU, ctx: PHONE, cpu: 4, net: FAST4G },
  'mid3g-phone': { args: GPU, ctx: PHONE, cpu: 4, net: MID3G },
  'slow4g-phone': { args: GPU, ctx: PHONE, cpu: 4, net: SLOW4G },
  swiftshader: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ctx: DESK },
  vulkan: { args: ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'], ctx: DESK },
}
const names = opt('profiles', 'uhd-low,phone4x,desk-high').split(',')

/** runs in the page before any of its scripts */
function probe() {
  const P = (window.__perf = { frames: [], loaf: [], gl: [], keys: [], marks: {} })
  const f = (t) => {
    P.frames.push(t)
    requestAnimationFrame(f)
  }
  requestAnimationFrame(f)
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) P.loaf.push([e.startTime, e.duration, e.blockingDuration ?? 0, (e.scripts ?? []).slice(0, 3).map((s) => `${s.invoker}@${(s.sourceURL || '').split('/').pop()}:${Math.round(s.duration)}`).join(' | ')])
    }).observe({ type: 'long-animation-frame', buffered: true })
  } catch {}
  const first = (e) => {
    if (!P.keys.length) P.keys.push(e.timeStamp || performance.now())
  }
  addEventListener('keydown', (e) => e.key === 'Enter' && first(e), true)
  addEventListener('pointerdown', first, true)
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue
    for (const [fn, kind] of [['linkProgram', 'link'], ['texImage2D', 'tex'], ['texStorage2D', 'tex'], ['compressedTexImage2D', 'tex'], ['texImage3D', 'tex']]) {
      const orig = C.prototype[fn]
      if (!orig || orig.__wrapped) continue
      const w = function (...a) {
        const t = performance.now()
        const r = orig.apply(this, a)
        P.gl.push([t, kind, performance.now() - t])
        return r
      }
      w.__wrapped = true
      C.prototype[fn] = w
    }
  }
}

const q = (xs, p) => {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]
}
const r0 = (x) => (Number.isFinite(x) ? Math.round(x) : null)

function frameStats(frames, from, to) {
  const d = []
  for (let i = 1; i < frames.length; i++) if (frames[i] > from && frames[i - 1] < to) d.push(frames[i] - frames[i - 1])
  return { n: d.length, med: q(d, 0.5), p99: q(d, 0.99), max: d.length ? Math.max(...d) : NaN, over50: d.filter((x) => x > 50).length, over100: d.filter((x) => x > 100).length }
}

async function runOnce(profile, base, extra = '', browserIn) {
  const pr = PROFILES[profile]
  const browser = browserIn ?? (await chromium.launch({ executablePath: exe, headless: true, args: pr.args }))
  const ctx = await browser.newContext(pr.ctx)
  await ctx.addInitScript(probe)
  const page = await ctx.newPage()
  const errors = []
  const csp = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const t = m.text()
    if (/Content Security Policy|Refused to/.test(t)) csp.push(t)
    else errors.push(t)
  })
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  if (pr.net) await cdp.send('Network.emulateNetworkConditions', { offline: false, ...pr.net })
  if (pr.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: pr.cpu })
  let bytes = 0
  let jsBytes = 0
  const types = new Map()
  cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type))
  cdp.on('Network.loadingFinished', (e) => {
    bytes += e.encodedDataLength
    if (types.get(e.requestId) === 'Script') jsBytes += e.encodedDataLength
  })
  const query = [pr.query, QUERY, extra].filter(Boolean).join('&')
  const url = `${base}/${query ? `?${query}` : ''}`
  const res = { profile, base }
  const go = async () => {
    await page.goto(url, { waitUntil: 'commit' })
    const flat = await page
      .waitForSelector('.gate__enter', { timeout: 120000 })
      .then(() => false)
      .catch(() => true)
    res.gateShown = await page.evaluate(() => performance.now())
    await page.waitForTimeout(DWELL)
    // the gate tears itself 4.2 s after it shows; a slow page can get there before the scripted press
    await (pr.ctx.hasTouch ? page.tap('.gate__enter', { timeout: 6000 }) : page.click('.gate__enter', { timeout: 6000 })).catch(() => {})
    await page.waitForFunction(() => performance.getEntriesByName('intro:open').length, null, { timeout: 120000, polling: 100 })
    await page.waitForTimeout(3200)
    return flat
  }
  try {
    if (WARM) {
      await go()
      await page.waitForTimeout(1500)
      bytes = 0
      jsBytes = 0
    }
    await go()
    const p = await page.evaluate(() => {
      const m = {}
      for (const e of performance.getEntriesByType('mark')) m[e.name] ??= e.startTime
      const nav = performance.getEntriesByType('navigation')[0]
      return { ...window.__perf, marks: m, flat: !document.querySelector('.stage canvas, canvas'), domInteractive: nav?.domInteractive }
    })
    const M = p.marks
    // the press as the site marks it (Loader: enter:click, a hand's tear included); older builds: the input event
    const enter = M['enter:click'] ?? p.keys[0]
    if (M['gate:shown'] !== undefined) res.gateShown = M['gate:shown']
    const open = M['intro:open']
    Object.assign(res, {
      enter: r0(enter),
      gateDelay: r0(res.gateShown),
      'enter->closed': r0(M['intro:closed'] - enter),
      'enter->open': r0(open - enter),
      hold: r0(open - M['intro:closed']),
      'enter->drawn': r0(M['stage:drawn'] - enter),
      'enter->insideDone': r0(M['stage:inside-done'] - enter),
      'enter->cardWarm': r0(M['card:warm'] - enter),
      'enter->fade': r0(M['bridge:fade'] - enter),
      marks: Object.fromEntries(Object.entries(M).map(([k, v]) => [k, r0(v - enter)])),
    })
    const gate = frameStats(p.frames, res.gateShown + 700, enter)
    const after = p.frames.find((t) => t > enter)
    const tear = frameStats(p.frames, enter, enter + 1700)
    const closed = frameStats(p.frames, enter, open)
    const opening = frameStats(p.frames, open, open + 2500)
    Object.assign(res, {
      gateMax: r0(gate.max),
      gateOver50: gate.over50,
      pressLag: r0(after - enter),
      tearMax: r0(tear.max),
      tearOver50: tear.over50,
      closedMax: r0(closed.max),
      closedOver50: closed.over50,
      openMed: +opening.med.toFixed(1),
      openP99: r0(opening.p99),
      openMax: r0(opening.max),
      openOver50: opening.over50,
      openLoaf: p.loaf.filter(([s, d]) => s + d > open && s < open + 2500).length,
      openLinks: p.gl.filter(([t, k]) => k === 'link' && t > open && t < open + 2500).length,
      openTex: p.gl.filter(([t, k]) => k === 'tex' && t > open && t < open + 2500).length,
      links: p.gl.filter(([, k]) => k === 'link').length,
      kb: Math.round(bytes / 1024),
      jsKb: Math.round(jsBytes / 1024),
      errors: errors.length,
      errorText: errors.slice(0, 4),
      csp: csp.length,
      loafTop: p.loaf.filter(([s, d]) => s + d > enter && s < open + 2500).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s, d, , sc]) => `${r0(s - enter)}+${r0(d)} ${sc}`),
    })
    if (errors.length) res.errorText = errors.slice(0, 5)
    if (csp.length) res.cspText = csp.slice(0, 5)
  } catch (e) {
    res.fail = String(e.message ?? e).slice(0, 200)
  }
  await ctx.close()
  if (!browserIn) await browser.close()
  return res
}

const KEYS = ['gateDelay', 'gateMax', 'gateOver50', 'pressLag', 'enter->closed', 'enter->open', 'hold', 'enter->drawn', 'enter->insideDone', 'enter->cardWarm', 'tearMax', 'closedMax', 'closedOver50', 'openMed', 'openP99', 'openMax', 'openOver50', 'openLoaf', 'openLinks', 'openTex', 'links', 'kb', 'jsKb', 'errors', 'csp']

const servers = []
const bases = []
for (const [i, d] of [A, B].filter(Boolean).entries()) {
  servers.push(await serveDist(d, 5190 + i))
  bases.push(`http://localhost:${5190 + i}`)
}
const extraFor = (base) => (base === bases[0] ? QA : QB)
fs.mkdirSync(OUT, { recursive: true })
const all = []
for (const prof of names) {
  for (let i = 0; i < RUNS; i++) {
    const order = i % 2 ? [...bases].reverse() : bases
    for (const base of order) {
      const r = await runOnce(prof, base, extraFor(base))
      r.build = base === bases[0] ? 'A' : 'B'
      all.push(r)
      console.log(`${prof} #${i} ${r.build}`, r.fail ?? `gateMax ${r.gateMax} pressLag ${r.pressLag} enter->open ${r['enter->open']} hold ${r.hold} closedMax ${r.closedMax} openMax ${r.openMax} openOver50 ${r.openOver50} links@open ${r.openLinks}`)
    }
  }
}
const summary = {}
for (const prof of names)
  for (const b of ['A', 'B']) {
    const rs = all.filter((r) => r.profile === prof && r.build === b && !r.fail)
    if (!rs.length) continue
    summary[`${prof} ${b}`] = Object.fromEntries(KEYS.map((k) => [k, `${r0(q(rs.map((r) => r[k]).filter(Number.isFinite), 0.5))} / ${r0(q(rs.map((r) => r[k]).filter(Number.isFinite), 0.9))}`]))
  }
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
fs.writeFileSync(path.join(OUT, `matrix-${stamp}.json`), JSON.stringify({ A, B, QA, QB, RUNS, DWELL, WARM, all, summary }, null, 1))
console.log('\nmedian / p90')
console.table(summary)
servers.forEach((s) => s.close())
