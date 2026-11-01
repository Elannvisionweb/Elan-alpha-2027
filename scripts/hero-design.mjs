// Home-stage design check: the 3D title, signpost and clown, then clicking the real 3D
// About sign to open the ticket overlay, its Back button, and the keyboard route.
//   node scripts/hero-design.mjs [baseUrl] [outDir] [--mobile]
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const args = process.argv.slice(2)
const mobile = args.includes('--mobile')
const [base = 'http://localhost:5188', out = 'shots/hero-design'] = args.filter((a) => !a.startsWith('--'))
fs.mkdirSync(out, { recursive: true })
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const name = (n) => path.join(out, `${mobile ? 'mob-' : ''}${n}.png`)
const log = (ok, msg) => console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)

await p.goto(`${base}/?capture`, { waitUntil: 'commit' })
await p.waitForTimeout(1200)
await p.screenshot({ path: name('01-loader') })
await p.waitForFunction(() => !!document.querySelector('.hero.is-ready'), null, { timeout: 90000 })
await p.waitForTimeout(1500)
await p.screenshot({ path: name('02-stage') })

const open = () => p.evaluate(() => document.querySelector('dialog.tkt')?.open === true)
const ticket = () => p.evaluate(() => ({ title: document.getElementById('ticket-title')?.textContent, body: document.querySelector('.tkt__body')?.textContent?.slice(0, 60) }))

// aim at the middle of the real 3D About sign
const about = await p.evaluate(() => {
  const { camera, scene, size } = window.__elan.r3f
  let hit = null
  scene.traverse((o) => {
    if (o.isMesh && o.__r3f?.handlers?.onClick && o.geometry?.type === 'ExtrudeGeometry' && !hit) {
      o.geometry.computeBoundingBox()
      const c = o.geometry.boundingBox.getCenter(o.position.clone())
      const candidate = o.localToWorld(c).project(camera)
      hit = { x: ((candidate.x + 1) / 2) * size.width, y: ((1 - candidate.y) / 2) * size.height }
    }
  })
  return hit
})
log(!!about, `3D About sign found on screen at ${JSON.stringify(about)}`)
if (about) {
  if (!mobile) await p.mouse.move(about.x, about.y)
  await p.waitForTimeout(500)
  await p.screenshot({ path: name('03-hover') })
  if (mobile) await p.touchscreen.tap(about.x, about.y)
  else await p.mouse.click(about.x, about.y)
  await p.waitForTimeout(350)
  await p.screenshot({ path: name('04-opening') })
  await p.waitForTimeout(1600)
  log(await open(), 'clicking the 3D About sign opens the overlay')
  await p.screenshot({ path: name('05-about') })
  const t = await ticket()
  log(/About Elan & nVision/.test(t.title ?? ''), `heading: ${t.title}`)
  log(/annual techno-cultural fest/.test(t.body ?? ''), `real text: ${t.body}`)
  // the real pointer must be back while the overlay is open (the drawn one sits behind it)
  const cursors = await p.evaluate(() => ({
    html: getComputedStyle(document.documentElement).cursor,
    dialog: getComputedStyle(document.querySelector('dialog.tkt')).cursor,
    back: getComputedStyle(document.querySelector('.tkt__back')).cursor,
    text: getComputedStyle(document.querySelector('.tkt__body')).cursor,
    drawn: document.querySelector('.cursor-ring') ? getComputedStyle(document.querySelector('.cursor-ring')).display : 'none',
  }))
  log(cursors.html !== 'none' && cursors.dialog !== 'none' && cursors.text !== 'none' && cursors.back === 'pointer' && cursors.drawn === 'none', `pointer visible in the overlay ${JSON.stringify(cursors)}`)
  await p.click('.tkt__back')
  await p.waitForTimeout(1100)
  log(!(await open()), 'Back closes the overlay')
  const focus = await p.evaluate(() => window.__elan.stage.focus)
  await p.waitForTimeout(800)
  await p.screenshot({ path: name('06-after-back') })
  log(focus < 0.6, `camera returning to the seat (focus ${focus.toFixed(2)})`)
}

// text route: Theme and Pronite, closing with Esc
await p.evaluate(() => document.querySelectorAll('.hero__signs button')[1].click())
await p.waitForTimeout(1500)
log(await open(), 'Theme ticket opens from its text button')
await p.screenshot({ path: name('07-theme') })
await p.keyboard.press('Escape')
await p.waitForTimeout(1000)
log(!(await open()), 'Esc closes it')

const scroll = await p.evaluate(() => document.documentElement.classList.contains('is-locked'))
log(!scroll, 'page can scroll after closing')
log(errors.length === 0, `no console errors ${errors.slice(0, 3).join(' | ')}`)
await b.close()
