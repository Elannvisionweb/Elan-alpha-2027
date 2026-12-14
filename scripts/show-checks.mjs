// Behaviour checks for the big-top sequence. node scripts/show-checks.mjs [url] [outDir]
// The landing is driven by scenes (src/lib/scenes.ts): positions are set through the dev hook, and leaving the
// hero is one more gesture on the last scene. Gesture handling itself is covered by scripts/scene-checks.mjs.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const [base = 'http://localhost:5188/', out = 'shots/show-checks'] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--force_high_performance_gpu', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })

async function open(options) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, ...options })
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()))
  await page.goto(`${base}?capture`)
  await page.waitForFunction(() => window.__elan?.useApp.getState().sceneReady, null, { timeout: 90000 })
  await page.evaluate(() => window.__elan.useApp.getState().requestSkip())
  await page.waitForFunction(() => window.__elan.useApp.getState().phase === 'ready', null, { timeout: 40000 })
  await page.waitForTimeout(800)
  return page
}
const go = async (page, p, wait = 1000) => {
  await page.evaluate((p) => window.__elan.setShow(p), p)
  await page.waitForTimeout(wait)
}
let fails = 0
const check = (name, ok, extra = '') => {
  if (!ok) fails++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`)
}

// the cards print plain for now (cardArt.ts PLAIN_CARDS): no Register button, so no link over it to check
const PLAIN = /export const PLAIN_CARDS = true/.test(fs.readFileSync(new URL('../src/three/show/cardArt.ts', import.meta.url), 'utf8'))

// desktop: act I at rest
const d = await open({})
await d.evaluate(() => window.__elan.goToScene(2, true))
await d.waitForTimeout(1800)
const cta = await d.evaluate(() => {
  const a = document.querySelector('.show-cta')
  const r = a.getBoundingClientRect()
  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
  return { vis: a.style.visibility, href: a.href, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y), hitIsLink: hit === a }
})
console.log('cta', cta)
if (PLAIN) check('plain card: no Register link shown', cta.vis !== 'visible')
else check('register link sits over the printed button and takes the click', cta.hitIsLink && cta.vis === 'visible' && cta.w > 100)
const rest = await d.evaluate(() => window.__elan.card?.now)
check('the resting card is big but fits: 60–86% of the viewport tall', rest && rest.h > 0.6 && rest.h <= 0.86, rest ? `${(rest.h * 100).toFixed(1)}%` : 'no probe')
await d.mouse.move(cta.x + cta.w / 2, cta.y + cta.h / 2)
await d.waitForTimeout(500)
await d.screenshot({ path: path.join(out, 'cta-hover.png') })
await d.mouse.move(300, 500)

await go(d, 0.2)
const before = await d.evaluate(() => window.__elan.r3f.camera.position.toArray())
await d.mouse.move(800, 500)
await d.mouse.down()
await d.mouse.move(100, 200, { steps: 12 })
await d.mouse.move(-400, 0, { steps: 12 })
await d.mouse.up()
await d.waitForTimeout(900)
const look = await d.evaluate(() => [window.__elan.stage.lookTarget, window.__elan.stage.pitchTarget, window.__elan.stage.show])
console.log('drag', look.map((v) => +v.toFixed(3)), 'camera moved', before.map((v) => +v.toFixed(2)))
check('drag leans the view within its limits', Math.abs(look[0]) <= 1 && Math.abs(look[0]) > 0.2)

// the same scroll position must look the same arriving from either side
const state = () => d.evaluate(() => {
  // a settled act arcs slowly round the performer on the clock (Direction.tsx): take that out, it is time, not scroll
  const c = window.__elan.r3f.camera
  const t = window.__elan.r3f.clock.elapsedTime
  const p = c.position.toArray()
  p[0] -= Math.sin(t * 0.22) * 0.6
  p[1] -= Math.sin(t * 0.17 + 1) * 0.15
  return p.map((v) => +v.toFixed(2)).join(',')
})
await d.evaluate(() => Object.assign(window.__elan.stage, { lookTarget: 0, pitchTarget: 0 }))
await d.waitForTimeout(1500)
await go(d, 0.5, 1800)
const fwd = await state()
await go(d, 0.8, 800)
await go(d, 0.5, 1800)
const back = await state()
console.log('reversible', fwd, '|', back)
const dist = Math.hypot(...fwd.split(',').map((v, i) => +v - +back.split(',')[i]))
check('the same moment looks the same from either side', dist < 0.15, `${dist.toFixed(3)} m`)

// the last scene, then one more gesture: the page takes over
await d.evaluate(() => window.__elan.goToScene(6, true))
await d.waitForTimeout(600)
await d.mouse.move(800, 450)
await d.mouse.wheel(0, 120)
await d.waitForTimeout(1800)
check('the hero hands the page back', (await d.evaluate(() => scrollY)) > 300)
await d.screenshot({ path: path.join(out, 'after-show.png') })
console.log('desktop errors', d.errors.slice(0, 5))
check('desktop: no console errors', d.errors.length === 0)

// phone
const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
for (const p of [0, 0.06, 0.2, 0.33]) {
  await go(m, p, 1400)
  await m.screenshot({ path: path.join(out, `mobile-${p}.png`) })
}
// the settled card on a phone: in the lower half, nothing in the HTML layer over it, the Register link tappable
await m.evaluate(() => window.__elan.goToScene(3, true))
await m.waitForTimeout(1800)
const phone = await m.evaluate(() => {
  const [x0, y0, x1, y1] = window.__elan.card.now.box
  const a = document.querySelector('.show-cta')
  const r = a.getBoundingClientRect()
  const canvas = document.querySelector('canvas')
  const over = []
  for (const el of document.body.querySelectorAll('*')) {
    if (el === a || el.contains(canvas) || el.closest('.show-acts, .sr-only, .visually-hidden') || el.children.length) continue
    const b = el.getBoundingClientRect()
    if (b.width < 1 || b.height < 1 || b.right <= x0 + 2 || b.left >= x1 - 2 || b.bottom <= y0 + 2 || b.top >= y1 - 2) continue
    let vis = true
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e)
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < 0.05 || cs.clip === 'rect(0px, 0px, 0px, 0px)') vis = false
    }
    if (vis) over.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(el.textContent || '').trim().slice(0, 20)}"`)
  }
  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
  return { box: [x0, y0, x1, y1].map(Math.round), vh: innerHeight, over, cta: { w: Math.round(r.width), h: Math.round(r.height), hit: hit === a } }
})
console.log('phone card', phone)
await m.screenshot({ path: path.join(out, 'mobile-card.png') })
check('phone: the card rests in the lower half', (phone.box[1] + phone.box[3]) / 2 > phone.vh * 0.5 && phone.box[3] <= phone.vh)
check('phone: nothing in the HTML layer overlaps the card', phone.over.length === 0, phone.over.slice(0, 4).join(', '))
if (!PLAIN) check('phone: the Register link is at least 44 px tall and takes the tap', phone.cta.h >= 44 && phone.cta.hit, `${phone.cta.w}x${phone.cta.h}`)
console.log('mobile errors', m.errors.slice(0, 5))
check('mobile: no console errors', m.errors.length === 0)

// reduced motion: the same scenes as cuts, the card already in place
const r = await open({ reducedMotion: 'reduce' })
await r.evaluate(() => window.__elan.goToScene(3))
await r.waitForTimeout(300)
const rs = await r.evaluate(() => ({ pin: !!document.querySelector('.hero .pin-spacer'), ...window.__elan.scenes.getState(), show: window.__elan.stage.show, acts: document.querySelectorAll('.show-acts li').length }))
console.log('reduced', rs)
check('reduced motion: an act cuts in, settled, with its card', rs.scene === 3 && !rs.playing && rs.show > 0.5 && rs.acts === 4)
await r.screenshot({ path: path.join(out, 'reduced.png'), fullPage: false })
await r.evaluate(() => scrollTo(0, 900))
await r.waitForTimeout(500)
await r.screenshot({ path: path.join(out, 'reduced-2.png') })
console.log('reduced errors', r.errors.slice(0, 5))
check('reduced: no console errors', r.errors.length === 0)
await browser.close()
console.log(fails ? `${fails} failed` : 'all passed')
process.exit(fails ? 1 : 0)
