/**
 * Renders public/og-image.jpg (1200×630), the link preview for WhatsApp, X, LinkedIn, Facebook and Google:
 * the Elan sunburst (public/favicon.svg), the wordmark (public/assets/design/title.svg), the dates and the venue.
 * No theme text: it ships before the reveal (src/data/fest.ts THEME_REVEALED). JPEG, not WebP, so every app shows it.
 * Run from the repo root:  node scripts/make-og-image.mjs   (Chrome via playwright-core, then PIL for the JPEG)
 */
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright-core')

const fav = fs.readFileSync('public/favicon.svg', 'utf8')
// the sunburst alone: every glyph path, without the tile or the small-size rule
const burst = [...fav.matchAll(/<path[^>]* d="([^"]+)"/g)].map((m) => `<path d="${m[1]}"/>`).join('')
const title = fs.readFileSync('public/assets/design/title.svg', 'utf8').replace('<svg ', '<svg class="title" ')

const html = `<!doctype html><html><head><style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { position: relative; color: #ecd2b8; font-family: Georgia, 'Times New Roman', serif;
    background: radial-gradient(ellipse 75% 85% at 50% 38%, #74100f 0%, #4a0910 45%, #1c0408 78%, #040306 100%); }
  /* faint rays behind everything, the burst's echo */
  .halo { position: absolute; left: 50%; top: 205px; width: 1500px; height: 1500px; transform: translate(-50%, -50%); opacity: .07; fill: #ecd2b8; }
  .burst { position: absolute; left: 50%; top: 40px; width: 300px; height: 300px; transform: translateX(-50%); fill: #ecd2b8;
    filter: drop-shadow(0 6px 22px rgba(0,0,0,.45)); }
  .title { position: absolute; left: 50%; top: 372px; width: 900px; height: auto; transform: translateX(-50%);
    filter: drop-shadow(0 4px 16px rgba(0,0,0,.5)); }
  .rule { position: absolute; left: 50%; top: 520px; width: 120px; height: 2px; transform: translateX(-50%);
    background: linear-gradient(90deg, transparent, #e8c06a, transparent); }
  .when { position: absolute; left: 0; right: 0; top: 540px; text-align: center; font-size: 34px; letter-spacing: .14em;
    text-transform: uppercase; color: #f3dfc6; }
  .when b { color: #e8c06a; font-weight: normal; padding: 0 .35em; }
</style></head><body>
  <svg class="halo" viewBox="0 0 64 64">${burst}</svg>
  <svg class="burst" viewBox="4 4 56 56">${burst}</svg>
  ${title}
  <div class="rule"></div>
  <div class="when">January 8–10, 2027<b>·</b>IIT Hyderabad</div>
</body></html>`

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-'))
const png = path.join(tmp, 'og.png')
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 })
await page.setContent(html)
await page.screenshot({ path: png })
await browser.close()
// 2× render box-filtered to 1200×630: crisp edges without ringing; progressive JPEG, 4:4:4 so the cream on red stays clean
execFileSync('python', ['-c', `
import sys
from PIL import Image
Image.open(sys.argv[1]).convert('RGB').resize((1200, 630), Image.BOX).save('public/og-image.jpg', quality=88, optimize=True, progressive=True, subsampling=0)
`, png], { stdio: 'inherit' })
fs.rmSync(tmp, { recursive: true, force: true })
console.log('wrote public/og-image.jpg')
