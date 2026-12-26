// Frame rate after the curtain opens: tours the home page's acts, the sections below, the walk, the campus map and the
// competitions page on a production build served like Cloudflare Pages, and reports frame times per stretch.
//   node scripts/fps-tour.mjs [--a dist] [--b other/dist] [--runs 2] [--profiles uhd-low,phone4x] [--only home,walk]
// Per stretch: frames, median / p95 / p99 / max frame time, frames over 33 and 50 ms, shader links and texture uploads
// made during it (each is a hitch), draw calls a frame, and the scripts behind its long animation frames.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { serveDist } from './serve-dist.mjs'

const argv = process.argv.slice(2)
const opt = (k, d) => {
  const i = argv.indexOf(`--${k}`)
  return i >= 0 ? argv[i + 1] : d
}
const builds = [['A', opt('a', 'dist')], ...(opt('b') ? [['B', opt('b')]] : [])]
const RUNS = +opt('runs', 2)
const ONLY = opt('only', 'home,below,walk,campus,competitions').split(',')
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const GPU = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true }
const DESK = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }
const PROFILES = {
  'desk-high': { args: [...GPU, '--force_high_performance_gpu'], ctx: DESK },
  'uhd-low': { args: GPU, ctx: DESK },
  'uhd-med': { args: GPU, ctx: DESK, query: 'quality=medium' },
  phone4x: { args: GPU, ctx: PHONE, cpu: 4 },
  swiftshader: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ctx: DESK },
}
const names = opt('profiles', 'uhd-low,uhd-med,phone4x').split(',')

function probe() {
  const P = (window.__tour = { frames: [], loaf: [], gl: [], draws: 0, drawLog: [] })
  const f = (t) => {
    P.frames.push(t)
    P.drawLog.push(P.draws)
    requestAnimationFrame(f)
  }
  requestAnimationFrame(f)
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) P.loaf.push([e.startTime, e.duration, (e.scripts ?? []).slice(0, 2).map((s) => `${s.sourceFunctionName || s.invoker}@${(s.sourceURL || '').split('/').pop().replace(/-[\w-]{8}\.js$/, '')}:${Math.round(s.duration)}`).join(' | ')])
    }).observe({ type: 'long-animation-frame', buffered: true })
  } catch {}
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue
    for (const [fn, kind] of [['linkProgram', 'link'], ['texImage2D', 'tex'], ['texSubImage2D', 'tex'], ['texStorage2D', 'tex'], ['texImage3D', 'tex']]) {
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
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const orig = C.prototype[fn]
      if (!orig || orig.__counted) continue
      const w = function (...a) {
        P.draws++
        return orig.apply(this, a)
      }
      w.__counted = true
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

async function stretch(page, name, fn, out) {
  const from = await page.evaluate(() => performance.now())
  await fn()
  const to = await page.evaluate(() => performance.now())
  const s = await page.evaluate(
    ([from, to]) => {
      const P = window.__tour
      const d = []
      let draws = 0
      for (let i = 1; i < P.frames.length; i++)
        if (P.frames[i] > from && P.frames[i] <= to) {
          d.push(P.frames[i] - P.frames[i - 1])
          draws += P.drawLog[i] - P.drawLog[i - 1]
        }
      const gl = P.gl.filter(([t]) => t > from && t <= to)
      const loaf = P.loaf.filter(([t, dur]) => t > from && t <= to && dur > 50).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([, dur, s]) => `${Math.round(dur)}ms ${s}`)
      return { d, draws, links: gl.filter((g) => g[1] === 'link').length, tex: gl.filter((g) => g[1] === 'tex').length, texMs: gl.filter((g) => g[1] === 'tex').reduce((a, g) => a + g[2], 0), loaf }
    },
    [from, to],
  )
  out[name] = { frames: s.d.length, med: s.d.length ? q(s.d, 0.5) : NaN, p95: q(s.d, 0.95), p99: q(s.d, 0.99), max: s.d.length ? Math.max(...s.d) : NaN, over33: s.d.filter((x) => x > 33.4).length, over50: s.d.filter((x) => x > 50).length, links: s.links, tex: s.tex, texMs: s.texMs, draws: s.d.length ? s.draws / s.d.length : 0, loaf: s.loaf }
}

async function openHome(page, base, query) {
  await page.goto(`${base}/${query ? `?${query}` : ''}`, { waitUntil: 'commit' })
  await page.waitForSelector('.gate__enter', { timeout: 120000 })
  await page.waitForTimeout(1500)
  await page.click('.gate__enter', { timeout: 6000 }).catch(() => page.tap('.gate__enter').catch(() => {}))
  await page.waitForFunction(() => performance.getEntriesByName('intro:open').length, null, { timeout: 120000 })
  await page.waitForTimeout(4000)
}

async function tour(profile, base) {
  const pr = PROFILES[profile]
  const browser = await chromium.launch({ executablePath: exe, headless: true, args: pr.args })
  const ctx = await browser.newContext(pr.ctx)
  await ctx.addInitScript(probe)
  const out = {}
  const errors = []
  const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const cdp = await ctx.newCDPSession(page)
  if (pr.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: pr.cpu })
  const cx = pr.ctx.viewport.width / 2
  const cy = pr.ctx.viewport.height / 2
  await page.mouse.move(cx, cy)
  if (ONLY.includes('home') || ONLY.includes('below')) {
    await openHome(page, base, pr.query)
    if (ONLY.includes('home')) {
      await stretch(page, 'home:idle', () => page.waitForTimeout(4000), out)
      // the acts: one wheel step each, the throw and the card flips playing out between them
      await stretch(page, 'home:acts', async () => {
        for (let i = 0; i < 5; i++) {
          await page.mouse.wheel(0, 300)
          await page.waitForTimeout(3200)
        }
      }, out)
    }
    if (ONLY.includes('below')) {
      await stretch(page, 'home:below', async () => {
        for (let i = 0; i < 16; i++) {
          await page.mouse.wheel(0, 500)
          await page.waitForTimeout(350)
        }
        await page.waitForTimeout(1500)
      }, out)
    }
  }
  if (ONLY.includes('walk')) {
    await openHome(page, base, pr.query)
    const btn = await page.waitForSelector('.explore-btn', { state: 'visible', timeout: 15000 }).catch(() => null)
    if (btn) {
      await stretch(page, 'walk:enter', async () => {
        await btn.click().catch(() => {})
        await page.waitForFunction(() => document.documentElement.dataset.explore === '1' && !document.querySelector('.explore__loading'), null, { timeout: 30000 }).catch(() => {})
        await page.waitForTimeout(1500)
      }, out)
      await stretch(page, 'walk:move', async () => {
        await page.keyboard.down('KeyW')
        await page.waitForTimeout(3000)
        await page.keyboard.down('ArrowLeft')
        await page.waitForTimeout(1500)
        await page.keyboard.up('ArrowLeft')
        await page.keyboard.down('ShiftLeft')
        await page.waitForTimeout(3000)
        await page.keyboard.up('ShiftLeft')
        await page.keyboard.down('ArrowRight')
        await page.waitForTimeout(2000)
        await page.keyboard.up('ArrowRight')
        await page.keyboard.up('KeyW')
        await page.waitForTimeout(500)
      }, out)
    } else out['walk:enter'] = { missing: true }
  }
  if (ONLY.includes('campus')) {
    await page.goto(`${base}/campus-map`, { waitUntil: 'commit' })
    await page.waitForSelector('canvas', { timeout: 60000 }).catch(() => {})
    await stretch(page, 'campus:load', () => page.waitForTimeout(10000), out)
    await stretch(page, 'campus:orbit', async () => {
      await page.mouse.move(cx, cy)
      await page.mouse.down()
      for (let i = 0; i < 60; i++) {
        await page.mouse.move(cx + Math.sin(i / 9) * 260, cy + Math.cos(i / 13) * 60)
        await page.waitForTimeout(60)
      }
      await page.mouse.up()
      for (let i = 0; i < 6; i++) {
        await page.mouse.wheel(0, i < 3 ? -240 : 240)
        await page.waitForTimeout(250)
      }
    }, out)
  }
  if (ONLY.includes('competitions')) {
    await page.goto(`${base}/competitions`, { waitUntil: 'commit' })
    await page.waitForTimeout(4000)
    await stretch(page, 'competitions:scroll', async () => {
      for (let i = 0; i < 14; i++) {
        await page.mouse.wheel(0, 420)
        await page.waitForTimeout(300)
      }
      await page.waitForTimeout(1000)
    }, out)
  }
  const heap = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null)).catch(() => null)
  await browser.close()
  return { out, errors: errors.filter((e) => !/Failed to load resource/.test(e)).length, heap }
}

const results = {}
let port = 5210
for (const profile of names) {
  for (let r = 0; r < RUNS; r++) {
    const order = r % 2 ? [...builds].reverse() : builds
    for (const [tag, dir] of order) {
      const srv = await serveDist(dir, ++port)
      const res = await tour(profile, `http://localhost:${port}`)
      srv.close()
      ;((results[profile] ??= {})[tag] ??= []).push(res)
      console.log(profile, tag, '#' + r, Object.entries(res.out).map(([k, v]) => `${k} ${v.missing ? 'MISSING' : `med ${r0(v.med)} p95 ${r0(v.p95)} max ${r0(v.max)} >50 ${v.over50} links ${v.links} tex ${v.tex}`}`).join(' · '), 'errors', res.errors)
    }
  }
}

// medians across runs, per stretch
const rows = []
for (const [profile, byTag] of Object.entries(results))
  for (const [tag, runs] of Object.entries(byTag)) {
    const keys = Object.keys(runs[0].out)
    for (const k of keys) {
      const vs = runs.map((x) => x.out[k]).filter((v) => v && !v.missing)
      if (!vs.length) continue
      const m = (f) => r0(q(vs.map(f), 0.5))
      rows.push({ profile, build: tag, stretch: k, fps: m((v) => (v.med ? 1000 / v.med : 0)), med: m((v) => v.med), p95: m((v) => v.p95), p99: m((v) => v.p99), max: m((v) => v.max), over33: m((v) => v.over33), over50: m((v) => v.over50), links: m((v) => v.links), tex: m((v) => v.tex), texMs: m((v) => v.texMs), draws: m((v) => v.draws), loaf: vs[0].loaf[0] ?? '' })
    }
  }
console.table(rows)
const outDir = opt('out', 'shots/fps-tour')
fs.mkdirSync(outDir, { recursive: true })
const file = `${outDir}/tour-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`
fs.writeFileSync(file, JSON.stringify({ builds, results, rows }, null, 1))
console.log('saved', file)
