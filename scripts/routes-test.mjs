// Route test: opens every page directly (desktop + mobile), checks its heading, nav state,
// console errors and that scrolling reaches the footer; then clicks through the nav,
// checks the 404 page, and returns to the 3D home to prove it still boots.
//   node scripts/routes-test.mjs [baseUrl] [outDir]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const [base = 'http://localhost:5188', out = 'shots/routes'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })

const ROUTES = [
  ['/events', 'The Programme'],
  ['/competitions', 'The Stage Is Yours'],
  ['/workshops', 'The Apprentice Hall'],
  ['/accommodation', 'Accommodation'],
  ['/sponsors', 'Patrons of the Gala'],
  ['/ca-program', 'Step Into the Spotlight'],
  ['/contact', 'Deal Us In'],
]
const results = []
const ok = (cond, msg) => results.push(`${cond ? 'PASS' : 'FAIL'}  ${msg}`)

async function newPage(viewport, opts = {}) {
  const ctx = await browser.newContext({ viewport, ...opts })
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(e.message))
  p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text()))
  return p
}

// the home hero is a sequence of scenes that takes the wheel while it is on screen: jump to its last scene and give
// one more notch, which hands the page back to normal scrolling (see src/lib/scenes.ts)
async function leaveHero(p) {
  const has = await p.evaluate(() => !!window.__elan?.goToScene)
  if (!has) return
  await p.evaluate(() => window.__elan.goToScene(6, true))
  await p.waitForTimeout(500)
  await p.mouse.move(700, 450)
  await p.mouse.wheel(0, 120)
  await p.waitForTimeout(1800)
}

// smooth-scroll to the bottom with the wheel (Lenis listens to wheel), like a visitor
async function wheelToBottom(p, maxSteps = 200) {
  let last = -1
  let still = 0
  for (let i = 0; i < maxSteps; i++) {
    await p.mouse.wheel(0, 900)
    await p.waitForTimeout(90)
    const y = await p.evaluate(() => window.scrollY)
    if (Math.abs(y - last) < 2) still++
    else still = 0
    if (still > 6) break
    last = y
  }
  return p.evaluate(() => ({ y: Math.round(window.scrollY), max: document.documentElement.scrollHeight - innerHeight }))
}

for (const [label, viewport, extra] of [
  ['desktop', { width: 1440, height: 900 }, {}],
  ['mobile', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
]) {
  for (const [route, h1] of ROUTES) {
    const p = await newPage(viewport, extra)
    await p.goto(base + route, { waitUntil: 'networkidle' })
    await p.waitForTimeout(1600)
    const info = await p.evaluate(() => ({
      h1: document.querySelector('h1')?.textContent?.trim(),
      title: document.title,
      // decorative 2D canvases (the Events fireworks) don't count: only the 3D stage's must be gone
      canvas: !!document.querySelector('canvas:not(.evhero__fireworks)'),
      boot: !!document.getElementById('boot'),
      current: document.querySelector('.nav__links a[aria-current="page"]')?.textContent,
      navVisible: getComputedStyle(document.querySelector('.nav__brand')).visibility,
      overflowX: document.documentElement.scrollWidth - innerWidth,
    }))
    ok(info.h1 === h1, `${label} ${route}: h1 "${info.h1}"`)
    ok(!info.canvas, `${label} ${route}: no WebGL canvas`)
    ok(!info.boot, `${label} ${route}: boot backdrop removed`)
    ok(info.navVisible === 'visible', `${label} ${route}: nav visible`)
    if (label === 'desktop') ok(info.current?.toLowerCase() === route.slice(1).toLowerCase() || (route === '/contact' && info.current === 'About & Contact') || (route === '/ca-program' && info.current === 'CA Program'), `${label} ${route}: aria-current = ${info.current}`)
    ok(info.overflowX <= 1, `${label} ${route}: no horizontal overflow (${info.overflowX}px)`)
    await p.screenshot({ path: path.join(out, `${label}${route.replace('/', '-')}-top.png`) })
    // mid-page shot, then all the way down
    await p.mouse.wheel(0, viewport.height * 1.6)
    await p.waitForTimeout(1500)
    await p.screenshot({ path: path.join(out, `${label}${route.replace('/', '-')}-mid.png`) })
    const end = await wheelToBottom(p)
    ok(end.max - end.y < 40, `${label} ${route}: scrolled to bottom (${end.y}/${end.max})`)
    await p.waitForTimeout(800)
    await p.screenshot({ path: path.join(out, `${label}${route.replace('/', '-')}-end.png`) })
    const hidden = await p.evaluate(() => {
      // anything a reveal left invisible after scrolling the whole page?
      return [...document.querySelectorAll('.page__body [data-reveal], .page__body [data-reveal="stagger"] > *')]
        .filter((el) => getComputedStyle(el).visibility === 'hidden' || +getComputedStyle(el).opacity < 0.05)
        .map((el) => el.className || el.tagName)
        .slice(0, 5)
    })
    ok(hidden.length === 0, `${label} ${route}: every reveal finished ${hidden.length ? JSON.stringify(hidden) : ''}`)
    ok(p.errors.length === 0, `${label} ${route}: no console errors ${p.errors.slice(0, 2).join(' | ')}`)
    await p.context().close()
  }
}

// in-app navigation: nav click → curtain → new page; events vs competitions distinct
{
  const p = await newPage({ width: 1440, height: 900 })
  // the old About page redirects to Contact, which carries the domains now
  await p.goto(base + '/about', { waitUntil: 'networkidle' })
  await p.waitForTimeout(800)
  const moved = await p.evaluate(() => ({ path: location.pathname, h1: document.querySelector('h1')?.textContent, domains: document.querySelectorAll('.cteam__tab').length }))
  ok(moved.path === '/contact' && moved.h1 === 'Deal Us In' && moved.domains > 0, `/about redirects to /contact with the domains (${JSON.stringify(moved)})`)
  await p.click('.nav__links a[href="/events"]')
  await p.waitForTimeout(300)
  await p.screenshot({ path: path.join(out, 'nav-curtain.png') })
  await p.waitForFunction(() => location.pathname === '/events' && document.querySelector('h1')?.textContent === 'The Programme', null, { timeout: 8000 })
  const ev = await p.evaluate(() => ({ acts: document.querySelectorAll('.evact').length, stalls: document.querySelectorAll('.evstall').length, tickets: document.querySelectorAll('.cticket').length, soon: !!document.querySelector('.evmarquee'), y: scrollY }))
  ok(ev.acts > 0 && ev.stalls > 0 && ev.tickets === 0 && ev.soon, `nav → /events: ${ev.acts} stage acts, ${ev.stalls} carnival stalls, line-up sign ${ev.soon}, no competition tickets`)
  await p.waitForTimeout(1200)
  await p.click('.nav__links a[href="/competitions"]')
  await p.waitForFunction(() => location.pathname === '/competitions' && document.querySelector('h1')?.textContent?.trim() === 'The Stage Is Yours', null, { timeout: 8000 })
  await p.waitForTimeout(1400)
  const cp = await p.evaluate(() => ({ cards: document.querySelectorAll('.comp__in').length, posters: document.querySelectorAll('.evact').length, y: scrollY, title: document.title }))
  ok(cp.cards >= 13 && cp.posters === 0, `nav → /competitions: ${cp.cards} competition cards, no event cards`)
  ok(cp.y === 0, `nav → /competitions: starts at top (y=${cp.y})`)
  ok(cp.title === 'Competitions · Elan & nVision', `document.title "${cp.title}"`)
  // an arena link in the hero jumps down to that arena
  const arena = await p.$('a[data-arena]')
  if (arena) {
    await arena.click()
    await p.waitForTimeout(1800)
    const y = await p.evaluate(() => scrollY)
    ok(y > 200, `competitions arena link scrolls down (y=${Math.round(y)})`)
  } else ok(false, 'competitions: arena links present')
  // back button
  await p.goBack()
  await p.waitForFunction(() => location.pathname === '/events', null, { timeout: 5000 })
  ok(true, 'history back → /events')
  // 404
  await p.goto(base + '/no-such-tent', { waitUntil: 'networkidle' })
  await p.waitForTimeout(600)
  const nf = await p.evaluate(() => ({ h1: document.querySelector('h1')?.textContent, title: document.title }))
  ok(nf.h1 === 'This Hall Is Empty', `404 page: "${nf.h1}" / ${nf.title}`)
  ok(p.errors.length === 0, `navigation run: no console errors ${p.errors.slice(0, 2).join(' | ')}`)
  await p.context().close()
}

// the 3D home: direct load, then leave and come back through the logo
{
  const p = await newPage({ width: 1440, height: 900 })
  await p.goto(base + '/?capture', { waitUntil: 'commit' })
  await p.waitForFunction(() => !!document.querySelector('.hero.is-ready'), null, { timeout: 40000 })
  // the sections under the stage are their own chunk, mounted as the show is handed over (pages/HomeBelow.tsx)
  await p.waitForSelector('.bill__row', { state: 'attached', timeout: 8000 }).catch(() => {})
  const home = await p.evaluate(() => ({ canvas: !!document.querySelector('canvas'), bill: document.querySelectorAll('.bill__row').length }))
  ok(home.canvas, 'home: WebGL canvas mounted and intro reached "ready"')
  ok(home.bill === 6, `home: "Choose your act" lists ${home.bill} pages`)
  await p.waitForTimeout(800)
  await p.screenshot({ path: path.join(out, 'home-ready.png') })
  // go via the home bill to /workshops: leave the hero the way a visitor does (the last scene, then one more notch)
  await leaveHero(p)
  await wheelToBottom(p, 400)
  await p.click('.bill__row[href="/workshops"]')
  await p.waitForFunction(() => location.pathname === '/workshops' && document.querySelector('h1')?.textContent === 'The Apprentice Hall', null, { timeout: 8000 })
  await p.waitForTimeout(1200)
  ok(!(await p.evaluate(() => !!document.querySelector('canvas:not(.evhero__fireworks)'))), 'leaving home unmounts the WebGL canvas')
  ok(!(await p.evaluate(() => document.documentElement.classList.contains('is-locked'))), 'scroll is unlocked on /workshops')
  await p.click('.nav__brand')
  await p.waitForFunction(() => location.pathname === '/', null, { timeout: 8000 })
  await p.waitForFunction(() => !!document.querySelector('.hero.is-ready'), null, { timeout: 30000 })
  await p.waitForTimeout(1000)
  const back = await p.evaluate(() => ({ canvas: !!document.querySelector('canvas'), loader: !!document.querySelector('.loader'), curtain: window.__elan ? window.__elan.stage.curtain : 1, y: scrollY }))
  ok(back.canvas && !back.loader && back.curtain > 0.99, `return to home: canvas, no loader, curtains open (${back.curtain.toFixed(2)}), y=${back.y}`)
  await p.screenshot({ path: path.join(out, 'home-return.png') })
  await leaveHero(p)
  const end = await wheelToBottom(p, 400)
  ok(end.max - end.y < 40, `home scrolls to the footer after return (${end.y}/${end.max})`)
  ok(p.errors.length === 0, `home run: no console errors ${p.errors.slice(0, 2).join(' | ')}`)
  await p.context().close()
}

// the 3D campus map: its own lazy canvas, fest-night only, nav link, search, and the canvas is released on leaving
for (const [label, viewport, extra] of [
  ['desktop', { width: 1440, height: 900 }, {}],
  ['mobile', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
]) {
  const p = await newPage(viewport, extra)
  await p.goto(base + '/campus-map', { waitUntil: 'networkidle' })
  await p.waitForFunction(() => !!document.querySelector('.cmap canvas'), null, { timeout: 30000 })
  // the model reports ready when the status chip goes away
  await p.waitForFunction(() => !document.querySelector('.cmap__chip:not(.is-warn)'), null, { timeout: 60000 }).catch(() => {})
  await p.waitForTimeout(1500)
  const info = await p.evaluate(() => ({
    h1: document.querySelector('h1')?.textContent?.trim(),
    title: document.title,
    canvases: document.querySelectorAll('canvas').length,
    current: document.querySelector('.nav__links a[aria-current="page"]')?.textContent,
    locked: document.documentElement.classList.contains('is-locked'),
    moods: document.querySelectorAll('[aria-label="Lighting"], .cm-moods').length,
    warn: document.querySelector('.cmap__chip.is-warn')?.textContent ?? null,
    landmarks: document.querySelectorAll('.cmap__card').length,
    overflowX: document.documentElement.scrollWidth - innerWidth,
  }))
  ok(info.h1 === 'Campus Map', `${label} /campus-map: h1 "${info.h1}"`)
  ok(info.canvases === 1, `${label} /campus-map: one WebGL canvas (${info.canvases})`)
  ok(info.title === 'Campus Map · Elan & nVision', `${label} /campus-map: title "${info.title}"`)
  ok(info.locked, `${label} /campus-map: page scroll locked under the full-screen map`)
  ok(info.moods === 0, `${label} /campus-map: no time-of-day switcher (fest night only)`)
  ok(!info.warn, `${label} /campus-map: 3D model loaded ${info.warn ?? ''}`)
  ok(info.landmarks > 5, `${label} /campus-map: ${info.landmarks} landmark cards`)
  ok(info.overflowX <= 1, `${label} /campus-map: no horizontal overflow (${info.overflowX}px)`)
  if (label === 'desktop') ok(info.current === 'Campus Map', `${label} /campus-map: aria-current = ${info.current}`)
  await p.screenshot({ path: path.join(out, `${label}-campus-map.png`) })
  if (label === 'desktop') {
    await p.fill('.cmap__search input', 'lecture hall')
    await p.waitForTimeout(300)
    await p.click('.cmap__results li:first-child button')
    await p.waitForTimeout(1500)
    const det = await p.evaluate(() => document.querySelector('.cmap__details h2')?.textContent)
    ok(/lecture hall/i.test(det ?? ''), `campus search → details "${det}"`)
    await p.screenshot({ path: path.join(out, 'desktop-campus-map-selected.png') })
    await p.click('.nav__links a[href="/contact"]')
    await p.waitForFunction(() => location.pathname === '/contact' && document.querySelector('h1')?.textContent === 'Deal Us In', null, { timeout: 8000 })
    await p.waitForTimeout(1200)
    const left = await p.evaluate(() => ({ canvas: !!document.querySelector('canvas'), locked: document.documentElement.classList.contains('is-locked'), open: document.documentElement.classList.contains('campus-map-open') }))
    ok(!left.canvas && !left.locked && !left.open, `leaving /campus-map: canvas released, scroll unlocked (${JSON.stringify(left)})`)
  }
  ok(p.errors.length === 0, `${label} /campus-map: no console errors ${p.errors.slice(0, 2).join(' | ')}`)
  await p.context().close()
}

// mobile menu
{
  const p = await newPage({ width: 390, height: 844 }, { isMobile: true, hasTouch: true })
  await p.goto(base + '/sponsors', { waitUntil: 'networkidle' })
  await p.waitForTimeout(800)
  await p.click('.nav__burger')
  await p.waitForTimeout(900)
  await p.screenshot({ path: path.join(out, 'mobile-menu.png') })
  await p.click('.menu__links a[href="/accommodation"]')
  await p.waitForFunction(() => location.pathname === '/accommodation', null, { timeout: 8000 })
  await p.waitForTimeout(1500)
  const m = await p.evaluate(() => ({ menuHidden: document.getElementById('menu').hidden, h1: document.querySelector('h1')?.textContent }))
  ok(m.menuHidden && m.h1 === 'Accommodation', `mobile menu → /accommodation, menu closed (${m.h1})`)
  await p.context().close()
}

// reduced motion: content visible without animation
{
  const p = await newPage({ width: 1440, height: 900 }, { reducedMotion: 'reduce' })
  await p.goto(base + '/workshops', { waitUntil: 'networkidle' })
  await p.waitForTimeout(500)
  const hidden = await p.evaluate(() => [...document.querySelectorAll('[data-reveal]')].filter((el) => +getComputedStyle(el).opacity < 0.05).length)
  ok(hidden === 0, `reduced motion /workshops: ${hidden} hidden reveal targets`)
  await p.click('.nav__links a[href="/contact"]')
  await p.waitForFunction(() => location.pathname === '/contact' && document.querySelector('h1')?.textContent === 'Deal Us In', null, { timeout: 5000 })
  ok(true, 'reduced motion: navigation without the curtain')
  await p.context().close()
}

await browser.close()
console.log(results.join('\n'))
const fails = results.filter((r) => r.startsWith('FAIL')).length
console.log(`\n${results.length - fails}/${results.length} passed`)
process.exit(fails ? 1 : 0)
