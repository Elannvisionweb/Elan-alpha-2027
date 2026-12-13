// Booth screenshots: each inner page at 1440 and 390 wide.
//   node scripts/booth-shots.mjs [baseUrl] [outDir] [route,route…]
// For each page: the hero as a visitor sees it (motion on), and the whole page
// with reduced motion (every reveal shown) so the layout can be read top to bottom.
// Also reports horizontal overflow and any word wider than its box.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'

const [base = 'http://localhost:5188', out = 'shots/booths', only] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p))
const browser = await chromium.launch({ executablePath: exe, headless: true })
const ROUTES = (only ? only.split(',') : ['about', 'events', 'zonals', 'competitions', 'workshops', 'accommodation', 'sponsors', 'contact']).map((r) => '/' + r)
const SIZES = [
  ['1440', { width: 1440, height: 900 }, {}],
  ['390', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 1 }],
]
for (const [label, viewport, extra] of SIZES) {
  for (const route of ROUTES) {
    const name = `${route.slice(1)}-${label}`
    const ctx = await browser.newContext({ viewport, ...extra })
    const p = await ctx.newPage()
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(base + route, { waitUntil: 'networkidle' })
    await p.waitForTimeout(2400)
    await p.screenshot({ path: path.join(out, `${name}-hero.png`) })
    await ctx.close()

    const ctx2 = await browser.newContext({ viewport, ...extra, reducedMotion: 'reduce' })
    const q = await ctx2.newPage()
    q.on('pageerror', (e) => errors.push(e.message))
    await q.goto(base + route, { waitUntil: 'networkidle' })
    await q.waitForTimeout(800)
    // walk down the page so lazy images load, then come back up
    await q.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) {
        window.scrollTo(0, y)
        await new Promise((r) => setTimeout(r, 120))
      }
      window.scrollTo(0, 0)
    })
    await q.waitForTimeout(900)
    const report = await q.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - innerWidth
      const wide = []
      for (const el of document.querySelectorAll('.page h1, .page h2, .page h3, .page p, .page a, .page dd, .page dt, .page span, .page li, .page button')) {
        if (el.children.length > 3) continue
        const r = el.getBoundingClientRect()
        if (r.width && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow === 'visible' && el.clientWidth > 0) wide.push(`${el.tagName}.${el.className}`.slice(0, 60))
        if (r.right > innerWidth + 1 && r.width < innerWidth) wide.push(`offscreen ${el.tagName}.${String(el.className).slice(0, 40)} ${Math.round(r.right)}`)
      }
      return { overflow, wide: [...new Set(wide)].slice(0, 8), height: document.documentElement.scrollHeight }
    })
    await q.screenshot({ path: path.join(out, `${name}-full.png`), fullPage: true })
    console.log(name, JSON.stringify(report), errors.length ? 'ERRORS ' + errors.join(' | ') : '')
    await ctx2.close()
  }
}
await browser.close()
