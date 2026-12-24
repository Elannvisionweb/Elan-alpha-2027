import * as THREE from 'three'
import { isTba, TBA, themed } from '../../data/fest'
import type { ShowCard, Suit } from '../../data/pages/show'
import { PAL, mix, rgba, shade } from '../../lib/palette'

/** Card proportions: the design team's printed cards, in their own pixels. The live-link box is laid out in these. */
export const CARD_PX = { w: 1342, h: 1803 }
/** the button printed on a card (the Workshops card's "Explore workshops" ticket): the live link is projected over it */
export const CTA_BOX = { x: 100, y: 1095, w: 572, h: 145 }
/**
 * Corner radius in card pixels, matched to the printed cards (public/assets/cards: their gold border turns on a
 * ~84 px circle, full and half size alike). The 3D card's geometry is cut to this outline (ThrownCard: cardOutline),
 * so the corners never depend on the texture's alpha.
 */
export const CARD_RADIUS = 84

/** the card's colours, all from the palette: pale stock, black ink, the loud accent for red suits, metal foil */
const FACE = mix(PAL.text, PAL.lightCore, 0.45)
const INK = shade(PAL.bg, 0.55)
/** red suits print in the loud accent, black suits in ink */
const suitInk = (suit: Suit) => (suit === 'heart' || suit === 'diamond' ? PAL.hot : INK)

const FONTS = ['600 italic 120px "Cormorant Garamond"', '500 60px "Cormorant Garamond"', '400 150px "Pirata One"', '600 40px "DM Sans Variable"', '700 40px "DM Sans Variable"']
/** the card's lettering needs its faces loaded explicitly: a canvas does not wait for them */
const fontsIn = () => (typeof document !== 'undefined' && document.fonts ? Promise.all(FONTS.map((f) => document.fonts.load(f))).catch(() => undefined) : Promise.resolve())

/** A suit centred on the origin, about one unit tall; call fill() afterwards. */
export function drawSuit(x: CanvasRenderingContext2D, suit: Suit) {
  x.beginPath()
  if (suit === 'diamond') {
    x.moveTo(0, -0.5)
    x.quadraticCurveTo(0.12, -0.2, 0.36, 0)
    x.quadraticCurveTo(0.12, 0.2, 0, 0.5)
    x.quadraticCurveTo(-0.12, 0.2, -0.36, 0)
    x.quadraticCurveTo(-0.12, -0.2, 0, -0.5)
    return
  }
  if (suit === 'heart') {
    x.moveTo(0, 0.46)
    x.bezierCurveTo(-0.62, 0.02, -0.5, -0.5, -0.2, -0.46)
    x.bezierCurveTo(-0.08, -0.45, 0, -0.34, 0, -0.26)
    x.bezierCurveTo(0, -0.34, 0.08, -0.45, 0.2, -0.46)
    x.bezierCurveTo(0.5, -0.5, 0.62, 0.02, 0, 0.46)
    return
  }
  if (suit === 'spade') {
    x.moveTo(0, -0.5)
    x.bezierCurveTo(-0.14, -0.26, -0.48, -0.1, -0.44, 0.14)
    x.bezierCurveTo(-0.41, 0.33, -0.16, 0.34, -0.05, 0.2)
    x.quadraticCurveTo(-0.08, 0.38, -0.2, 0.5)
    x.lineTo(0.2, 0.5)
    x.quadraticCurveTo(0.08, 0.38, 0.05, 0.2)
    x.bezierCurveTo(0.16, 0.34, 0.41, 0.33, 0.44, 0.14)
    x.bezierCurveTo(0.48, -0.1, 0.14, -0.26, 0, -0.5)
    return
  }
  x.arc(0, -0.25, 0.22, 0, Math.PI * 2)
  x.moveTo(-0.17, 0.08)
  x.arc(-0.24, 0.08, 0.22, 0, Math.PI * 2)
  x.moveTo(0.46, 0.08)
  x.arc(0.24, 0.08, 0.22, 0, Math.PI * 2)
  x.moveTo(0.13, 0.02)
  x.arc(0, 0.02, 0.13, 0, Math.PI * 2)
  // the stem winds the same way as the lobes, so where they overlap the fill stays solid
  x.moveTo(0.08, 0)
  x.quadraticCurveTo(0.06, 0.34, 0.2, 0.5)
  x.lineTo(-0.2, 0.5)
  x.quadraticCurveTo(-0.06, 0.34, -0.08, 0)
  x.closePath()
}

const shown = (v: string) => (isTba(v) ? TBA : v)

/** seeded random, so a card is printed the same way every visit */
function rng(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/** metal foil, lit from the top left */
function foil(x: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const g = x.createLinearGradient(x0, y0, x1, y1)
  g.addColorStop(0, shade(PAL.metal, 1.45))
  g.addColorStop(0.3, PAL.metal)
  g.addColorStop(0.55, shade(PAL.metal, 1.3))
  g.addColorStop(1, shade(PAL.metal, 0.65))
  return g
}

/** the card's outline: everything is printed inside it, the corners stay transparent */
function cut(x: CanvasRenderingContext2D) {
  const { w, h } = CARD_PX
  x.clearRect(0, 0, w, h)
  x.beginPath()
  x.roundRect(0, 0, w, h, CARD_RADIUS)
  x.clip()
}

/** the face stock: pale, a touch darker at the edges, with a linen weave and a fine paper tooth */
function linen(x: CanvasRenderingContext2D, seed: number) {
  const { w, h } = CARD_PX
  const rnd = rng(seed)
  const g = x.createRadialGradient(w * 0.42, h * 0.36, 80, w / 2, h / 2, h * 0.78)
  g.addColorStop(0, FACE)
  g.addColorStop(0.65, shade(FACE, 0.97))
  g.addColorStop(1, shade(FACE, 0.88))
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
  // the weave: faint threads both ways, each a slightly different weight
  for (let y = 0; y < h; y += 3) {
    x.fillStyle = rgba(INK, 0.012 + rnd() * 0.022)
    x.fillRect(0, y, w, 1)
  }
  for (let xx = 0; xx < w; xx += 3) {
    x.fillStyle = rgba(INK, 0.01 + rnd() * 0.018)
    x.fillRect(xx, 0, 1, h)
  }
  {
    const T = 256
    const tile = document.createElement('canvas')
    tile.width = tile.height = T
    const tx = tile.getContext('2d')!
    const dark = rgba(INK, 0.045)
    const light = rgba(PAL.lightCore, 0.3)
    for (let i = 0; i < 300; i++) {
      tx.fillStyle = rnd() > 0.5 ? dark : light
      tx.fillRect(rnd() * T, rnd() * T, 1.5, 1.5)
    }
    const pat = x.createPattern(tile, 'repeat')
    if (pat) {
      x.fillStyle = pat
      x.fillRect(0, 0, w, h)
    }
  }
}

/** dark lacquered stock: a deep wash of colour, mottled like old velvet, vignetted to the edges */
function lacquer(x: CanvasRenderingContext2D, seed: number) {
  const { w, h } = CARD_PX
  const rnd = rng(seed)
  const g = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, h * 0.7)
  g.addColorStop(0, mix(PAL.curtain, PAL.lightHalo, 0.06))
  g.addColorStop(0.45, PAL.curtain)
  g.addColorStop(0.8, mix(PAL.curtain, PAL.surface, 0.6))
  g.addColorStop(1, shade(PAL.surface, 0.5))
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
  for (let i = 0; i < 60; i++) {
    const r = 40 + rnd() * 240
    const px = rnd() * w
    const py = rnd() * h
    const f = x.createRadialGradient(px, py, 0, px, py, r)
    f.addColorStop(0, rnd() > 0.45 ? rgba(PAL.bg, 0.2) : rgba(PAL.fill, 0.04))
    f.addColorStop(1, rgba(PAL.bg, 0))
    x.fillStyle = f
    x.fillRect(px - r, py - r, r * 2, r * 2)
  }
  {
    const T = 256
    const tile = document.createElement('canvas')
    tile.width = tile.height = T
    const tx = tile.getContext('2d')!
    const dark = rgba(PAL.bg, 0.22)
    const light = rgba(PAL.fill, 0.03)
    for (let i = 0; i < 400; i++) {
      tx.fillStyle = rnd() > 0.5 ? dark : light
      tx.fillRect(rnd() * T, rnd() * T, 1.6, 1.6)
    }
    const pat = x.createPattern(tile, 'repeat')
    if (pat) {
      x.fillStyle = pat
      x.fillRect(0, 0, w, h)
    }
  }
}

/** a scroll that winds in on itself */
function spiral(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, start: number, turns: number, dir = 1) {
  const n = 48
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = start + dir * t * turns * Math.PI * 2
    const rr = r * (1 - 0.82 * t)
    x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
  }
}

function leaf(x: CanvasRenderingContext2D, px: number, py: number, len: number, angle: number) {
  x.save()
  x.translate(px, py)
  x.rotate(angle)
  x.beginPath()
  x.moveTo(0, 0)
  x.quadraticCurveTo(len * 0.5, -len * 0.3, len, 0)
  x.quadraticCurveTo(len * 0.5, len * 0.3, 0, 0)
  x.fill()
  x.restore()
}

/** A corner index: the rank in Pirata One over its suit, printed in the suit's colour. */
function index(x: CanvasRenderingContext2D, card: ShowCard) {
  x.save()
  x.textAlign = 'center'
  x.textBaseline = 'alphabetic'
  x.fillStyle = suitInk(card.suit)
  x.font = '400 150px "Pirata One", serif'
  x.fillText(card.rank, 0, 0)
  x.translate(0, 62)
  x.scale(66, 66)
  drawSuit(x, card.suit)
  x.fill()
  x.restore()
}

function wrap(x: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (x.measureText(next).width > width && line) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}

/** at most `max` lines: the size comes down a little first, then the last line is cut at a word with an ellipsis */
function fitLines(x: CanvasRenderingContext2D, text: string, width: number, font: (s: number) => string, sizes: [number, number], max: number) {
  let size = sizes[0]
  let lines: string[] = []
  for (; size >= sizes[1]; size -= 2) {
    x.font = font(size)
    lines = wrap(x, text, width)
    if (lines.length <= max) return { lines, size }
  }
  size = sizes[1]
  x.font = font(size)
  // too long even so: end at the last clause that fits (or, failing that, the last word), with an ellipsis
  const fits = (t: string) => wrap(x, t, width).length <= max
  const clauses = text.split(/(?<=,)\s+/)
  let cutAt = ''
  for (let i = 1; i <= clauses.length; i++) {
    const t = `${clauses.slice(0, i).join(' ').replace(/[,;:.\s]+$/, '')}…`
    if (fits(t)) cutAt = t
    else break
  }
  if (cutAt.length < text.length * 0.45) {
    const words = text.split(' ')
    while (words.length > 1 && !fits(`${words.join(' ').replace(/[,;:.\s]+$/, '')}…`)) words.pop()
    cutAt = `${words.join(' ').replace(/[,;:.\s]+$/, '')}…`
  }
  return { lines: wrap(x, cutAt, width), size }
}

/** a fine rose-engine pattern, like the ground of a banknote */
function guilloche(x: CanvasRenderingContext2D, rx: number, ry: number, colour: string) {
  x.save()
  x.strokeStyle = colour
  x.lineWidth = 1.4
  for (let k = 0; k < 14; k++) {
    x.beginPath()
    for (let i = 0; i <= 360; i++) {
      const a = (i / 360) * Math.PI * 2
      const r = 0.62 + 0.12 * Math.sin(a * 9 + k * 0.45) + 0.05 * Math.sin(a * 23 - k * 0.3)
      const px = Math.cos(a) * rx * r
      const py = Math.sin(a) * ry * r
      if (i) x.lineTo(px, py)
      else x.moveTo(px, py)
    }
    x.stroke()
  }
  x.restore()
}

/**
 * The court-card centre: an engraved oval (two ink lines with a hatched band between), a faint guilloche ground
 * in the signal colour, scrollwork either side and a small crest above and below, and the suit, large.
 */
function medallion(x: CanvasRenderingContext2D, suit: Suit, cx: number, cy: number, rx: number, ry: number) {
  x.save()
  x.translate(cx, cy)
  // a soft wash of the suit's colour in the oval, so the pip sits in something
  const wash = x.createRadialGradient(0, 0, 10, 0, 0, ry)
  wash.addColorStop(0, rgba(suitInk(suit), 0.07))
  wash.addColorStop(1, rgba(suitInk(suit), 0))
  x.fillStyle = wash
  x.beginPath()
  x.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  x.fill()
  x.save()
  x.clip()
  guilloche(x, rx, ry, rgba(PAL.signal, 0.2))
  x.restore()
  // the engraved frame
  x.strokeStyle = INK
  x.lineWidth = 5
  x.beginPath()
  x.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
  x.stroke()
  x.lineWidth = 2
  x.beginPath()
  x.ellipse(0, 0, rx + 26, ry + 26, 0, 0, Math.PI * 2)
  x.stroke()
  x.lineWidth = 1.6
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2
    const c = Math.cos(a)
    const s = Math.sin(a)
    x.beginPath()
    x.moveTo(c * (rx + 6), s * (ry + 6))
    x.lineTo(c * (rx + 20), s * (ry + 20))
    x.stroke()
  }
  // scrollwork either side: a C-scroll curling out from the oval, two leaves on it
  x.fillStyle = INK
  x.lineCap = 'round'
  for (const side of [-1, 1]) {
    x.save()
    x.scale(side, 1)
    x.lineWidth = 4
    x.beginPath()
    x.moveTo(rx + 30, -ry * 0.42)
    x.bezierCurveTo(rx + 110, -ry * 0.3, rx + 110, ry * 0.3, rx + 30, ry * 0.42)
    x.stroke()
    x.lineWidth = 3
    x.beginPath()
    x.moveTo(rx + 30, -ry * 0.42)
    spiral(x, rx + 58, -ry * 0.5, 28, Math.PI * 0.9, 1.15, 1)
    x.stroke()
    x.beginPath()
    x.moveTo(rx + 30, ry * 0.42)
    spiral(x, rx + 58, ry * 0.5, 28, -Math.PI * 0.9, 1.15, -1)
    x.stroke()
    leaf(x, rx + 88, -24, 46, -0.9)
    leaf(x, rx + 88, 24, 46, 0.9)
    x.beginPath()
    x.arc(rx + 92, 0, 7, 0, Math.PI * 2)
    x.fill()
    x.restore()
  }
  // a small crest above and below: a lozenge between two curls
  for (const side of [-1, 1]) {
    x.save()
    x.translate(0, side * (ry + 26))
    x.scale(1, side)
    x.beginPath()
    x.moveTo(0, -46)
    x.lineTo(16, -24)
    x.lineTo(0, -2)
    x.lineTo(-16, -24)
    x.closePath()
    x.fill()
    x.lineWidth = 3
    for (const s of [-1, 1]) {
      x.beginPath()
      x.moveTo(s * 14, -6)
      x.bezierCurveTo(s * 40, -6, s * 64, -16, s * 70, -34)
      spiral(x, s * 58, -40, 14, s > 0 ? 0 : Math.PI, 1, s > 0 ? -1 : 1)
      x.stroke()
    }
    x.restore()
  }
  // the pip: the suit's colour, with an engraver's hairline just inside its edge
  const size = ry * 1.02
  x.save()
  x.scale(size, size)
  drawSuit(x, suit)
  x.fillStyle = suitInk(suit)
  x.fill()
  // (the club's three lobes overlap, so its hairline would cross itself)
  if (suit === 'club') {
    x.restore()
    x.restore()
    return
  }
  x.scale(0.88, 0.88)
  x.translate(0, 0.012)
  drawSuit(x, suit)
  x.lineWidth = 2.4 / (size * 0.88)
  x.strokeStyle = rgba(FACE, 0.55)
  x.stroke()
  x.restore()
  x.restore()
}

/**
 * The printed face: a pale court card for the act, with plenty of air. Corner indices, the suit large in an
 * engraved oval, the category in small capitals, the event's name in italic, two lines on what it is, the date,
 * venue and team on one row, and an ink-block Register button. Everything on it comes from src/data/pages/show.ts.
 */
export function cardFront(card: ShowCard, idx: number) {
  const { w, h } = CARD_PX
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')!
  const t = texture(c)

  const draw = () => {
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.save()
    cut(x)
    x.letterSpacing = '0px'
    linen(x, 31 + idx * 13)
    // the foil edge and a hairline frame inside it
    x.strokeStyle = foil(x, 0, 0, w, h)
    x.lineWidth = 22
    x.beginPath()
    x.roundRect(0, 0, w, h, CARD_RADIUS)
    x.stroke()
    x.lineWidth = 2.5
    x.globalAlpha = 0.85
    x.beginPath()
    x.roundRect(52, 52, w - 104, h - 104, 44)
    x.stroke()
    x.globalAlpha = 1

    // the corner indices
    x.save()
    x.translate(138, 210)
    index(x, card)
    x.restore()
    x.save()
    x.translate(w - 138, h - 210)
    x.rotate(Math.PI)
    index(x, card)
    x.restore()

    medallion(x, card.suit, w / 2, 470, 206, 262)

    x.textAlign = 'center'
    x.textBaseline = 'alphabetic'
    // the category, in small capitals
    x.fillStyle = rgba(INK, 0.72)
    x.font = '600 40px "DM Sans Variable", sans-serif'
    x.letterSpacing = '12px'
    x.fillText(card.category.toUpperCase(), w / 2 + 6, 880)
    x.letterSpacing = '0px'
    // the title
    let size = 150
    do {
      x.font = `600 italic ${size}px "Cormorant Garamond", serif`
      size -= 4
    } while (x.measureText(card.title).width > w - 260 && size > 70)
    x.fillStyle = INK
    x.fillText(card.title, w / 2, 1018)
    // a short engraved rule with a dot in the middle
    x.fillStyle = INK
    x.fillRect(w / 2 - 150, 1068, 120, 2.5)
    x.fillRect(w / 2 + 30, 1068, 120, 2.5)
    x.beginPath()
    x.arc(w / 2, 1069, 7, 0, Math.PI * 2)
    x.fill()
    // what it is: two lines at most
    const desc = fitLines(x, card.description, w - 230, (s) => `500 ${s}px "Cormorant Garamond", serif`, [60, 54], 2)
    x.font = `500 ${desc.size}px "Cormorant Garamond", serif`
    x.fillStyle = rgba(INK, 0.9)
    desc.lines.forEach((l, i) => x.fillText(l, w / 2, 1146 + i * (desc.size + 10)))

    // date · venue · team, one row
    const facts = [shown(card.date), shown(card.venue), shown(card.eligibility)].map((s) => s.toUpperCase())
    let fs = 44
    const row = () => {
      x.font = `700 ${fs}px "DM Sans Variable", sans-serif`
      x.letterSpacing = `${Math.round(fs * 0.12)}px`
      return x.measureText(facts.join('   ·   ')).width
    }
    while (row() > w - 220 && fs > 30) fs -= 2
    x.fillStyle = INK
    const sep = '   ·   '
    const total = row()
    let px = (w - total) / 2
    x.textAlign = 'left'
    facts.forEach((f, i) => {
      x.fillStyle = INK
      x.fillText(f, px, 1318)
      px += x.measureText(f).width
      if (i < facts.length - 1) {
        x.fillStyle = suitInk(card.suit)
        x.fillText(sep, px, 1318)
        px += x.measureText(sep).width
      }
    })
    x.textAlign = 'center'
    x.letterSpacing = '0px'

    // the button: an ink block, pale lettering, a thin inner rule in the loud accent
    const b = CTA_BOX
    x.fillStyle = INK
    x.beginPath()
    x.roundRect(b.x, b.y, b.w, b.h, 14)
    x.fill()
    x.strokeStyle = PAL.hot
    x.lineWidth = 3
    x.beginPath()
    x.roundRect(b.x + 12, b.y + 12, b.w - 24, b.h - 24, 8)
    x.stroke()
    x.fillStyle = FACE
    x.font = '700 58px "DM Sans Variable", sans-serif'
    x.letterSpacing = '10px'
    x.fillText(card.registerUrl ? 'REGISTER  ↗' : 'REGISTRATION SOON', b.x + b.w / 2 + 5, b.y + b.h / 2 + 21)
    x.letterSpacing = '0px'
    x.restore()
  }
  draw()
  // the lettering needs its fonts: print again once they are in
  void fontsIn().then(() => {
    draw()
    t.needsUpdate = true
  })
  return t
}

/** a chain of oval links round a rounded rectangle, alternately face-on and edge-on */
function chain(x: CanvasRenderingContext2D, inset: number, r: number) {
  const { w, h } = CARD_PX
  const x0 = inset
  const y0 = inset
  const x1 = w - inset
  const y1 = h - inset
  const straightW = x1 - x0 - 2 * r
  const straightH = y1 - y0 - 2 * r
  const arc = (Math.PI / 2) * r
  const per = 2 * (straightW + straightH) + 4 * arc
  // a point and direction a distance s along the outline, clockwise from the top-left straight
  const at = (s: number): [number, number, number] => {
    s = ((s % per) + per) % per
    const segs: [number, (u: number) => [number, number, number]][] = [
      [straightW, (u) => [x0 + r + u, y0, 0]],
      [arc, (u) => { const a = -Math.PI / 2 + u / r; return [x1 - r + Math.cos(a) * r, y0 + r + Math.sin(a) * r, a + Math.PI / 2] }],
      [straightH, (u) => [x1, y0 + r + u, Math.PI / 2]],
      [arc, (u) => { const a = u / r; return [x1 - r + Math.cos(a) * r, y1 - r + Math.sin(a) * r, a + Math.PI / 2] }],
      [straightW, (u) => [x1 - r - u, y1, Math.PI]],
      [arc, (u) => { const a = Math.PI / 2 + u / r; return [x0 + r + Math.cos(a) * r, y1 - r + Math.sin(a) * r, a + Math.PI / 2] }],
      [straightH, (u) => [x0, y1 - r - u, -Math.PI / 2]],
      [arc, (u) => { const a = Math.PI + u / r; return [x0 + r + Math.cos(a) * r, y0 + r + Math.sin(a) * r, a + Math.PI / 2] }],
    ]
    for (const [len, f] of segs) {
      if (s <= len) return f(s)
      s -= len
    }
    return [x0 + r, y0, 0]
  }
  const link = 34
  const n = Math.round(per / link)
  const step = per / n
  x.save()
  x.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const [px, py, a] = at(i * step)
    x.save()
    x.translate(px, py)
    x.rotate(a)
    x.strokeStyle = foil(x, -20, -12, 20, 12)
    if (i % 2 === 0) {
      // face-on: an open oval
      x.lineWidth = 5
      x.beginPath()
      x.ellipse(0, 0, link * 0.62, link * 0.3, 0, 0, Math.PI * 2)
      x.stroke()
    } else {
      // edge-on: a short bar
      x.lineWidth = 7
      x.beginPath()
      x.moveTo(-link * 0.55, 0)
      x.lineTo(link * 0.55, 0)
      x.stroke()
    }
    x.restore()
  }
  x.restore()
}

/**
 * The back's emblem: a striped big top under a star, its door curtains drawn open on the dark, a pennant on the
 * king pole and the ring's sawdust under it. Engraved in the card's light ink and the loud accent.
 */
function bigTop(x: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  const ink = PAL.text
  const red = PAL.hot
  x.save()
  x.translate(cx, cy)
  x.lineJoin = 'round'
  x.lineCap = 'round'
  // the ring's floor: an ellipse of sawdust
  x.fillStyle = rgba(ink, 0.12)
  x.beginPath()
  x.ellipse(0, s * 0.78, s * 1.05, s * 0.16, 0, 0, Math.PI * 2)
  x.fill()
  // the roof: a cone of alternating stripes, flaring to a scalloped valance
  const top = -s * 0.78
  const eave = s * 0.06
  const half = s * 0.95
  const stripes = 8
  for (let i = 0; i < stripes; i++) {
    const u0 = -1 + (2 * i) / stripes
    const u1 = -1 + (2 * (i + 1)) / stripes
    x.fillStyle = i % 2 ? ink : red
    x.beginPath()
    x.moveTo(0, top)
    x.quadraticCurveTo(u0 * half * 0.45, eave - s * 0.35, u0 * half, eave)
    x.lineTo(u1 * half, eave)
    x.quadraticCurveTo(u1 * half * 0.45, eave - s * 0.35, 0, top)
    x.fill()
  }
  // the walls under the valance
  const wall = s * 0.72
  for (let i = 0; i < stripes; i++) {
    const x0 = -half * 0.86 + (i * 2 * half * 0.86) / stripes
    x.fillStyle = i % 2 ? rgba(ink, 0.85) : red
    x.fillRect(x0, eave, (2 * half * 0.86) / stripes + 0.5, wall - eave)
  }
  // the valance: a run of scallops with a bead at each point
  x.fillStyle = ink
  const sc = 10
  for (let i = 0; i < sc; i++) {
    const a = -half + ((i + 0.5) * 2 * half) / sc
    x.beginPath()
    x.arc(a, eave, half / sc, 0, Math.PI)
    x.fill()
  }
  x.fillStyle = red
  for (let i = 0; i <= sc; i++) {
    x.beginPath()
    x.arc(-half + (i * 2 * half) / sc, eave + 3, 6, 0, Math.PI * 2)
    x.fill()
  }
  // the door: drawn open on the dark, the curtains tied back
  const dw = s * 0.36
  x.fillStyle = shade(PAL.bg, 0.9)
  x.beginPath()
  x.moveTo(-dw, wall)
  x.lineTo(-dw, eave + s * 0.28)
  x.quadraticCurveTo(0, eave + s * 0.05, dw, eave + s * 0.28)
  x.lineTo(dw, wall)
  x.closePath()
  x.fill()
  x.fillStyle = red
  for (const d of [-1, 1]) {
    x.beginPath()
    x.moveTo(d * dw, eave + s * 0.24)
    x.quadraticCurveTo(d * dw * 0.35, eave + s * 0.42, d * dw * 0.72, wall)
    x.lineTo(d * dw, wall)
    x.closePath()
    x.fill()
  }
  // the outline over it all, in the light ink, like an engraving
  x.strokeStyle = ink
  x.lineWidth = 4
  x.beginPath()
  x.moveTo(-half, eave)
  x.quadraticCurveTo(-half * 0.45, eave - s * 0.35, 0, top)
  x.quadraticCurveTo(half * 0.45, eave - s * 0.35, half, eave)
  x.stroke()
  x.strokeRect(-half * 0.86, eave, half * 1.72, wall - eave)
  // the king pole and its pennant
  x.lineWidth = 5
  x.beginPath()
  x.moveTo(0, top)
  x.lineTo(0, top - s * 0.3)
  x.stroke()
  x.fillStyle = red
  x.beginPath()
  x.moveTo(0, top - s * 0.3)
  x.quadraticCurveTo(s * 0.2, top - s * 0.32, s * 0.34, top - s * 0.22)
  x.quadraticCurveTo(s * 0.2, top - s * 0.2, 0, top - s * 0.15)
  x.closePath()
  x.fill()
  // a star over the peak, and two small ones either side
  const star = (px: number, py: number, r: number) => {
    x.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 ? r * 0.42 : r
      x.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr)
    }
    x.closePath()
    x.fill()
  }
  x.fillStyle = ink
  star(-s * 0.55, top - s * 0.05, s * 0.09)
  star(s * 0.62, top + s * 0.08, s * 0.07)
  star(-s * 0.18, top - s * 0.42, s * 0.12)
  x.restore()
}

/** a folded ribbon with lettering, in the lacquer's dark with a foil edge */
function ribbon(x: CanvasRenderingContext2D, cx: number, cy: number, text: string, size: number) {
  x.save()
  x.font = `700 ${size}px "DM Sans Variable", sans-serif`
  x.letterSpacing = `${Math.round(size * 0.28)}px`
  const tw = x.measureText(text).width
  const hw = tw / 2 + 60
  const hh = size * 0.95
  const foilStyle = foil(x, cx - hw, cy - hh, cx + hw, cy + hh)
  // the tails, folded behind
  x.fillStyle = shade(PAL.curtain, 0.55)
  for (const d of [-1, 1]) {
    x.beginPath()
    x.moveTo(cx + d * (hw - 10), cy - hh + 18)
    x.lineTo(cx + d * (hw + 70), cy - hh + 18)
    x.lineTo(cx + d * (hw + 40), cy + 18)
    x.lineTo(cx + d * (hw + 70), cy + hh + 18)
    x.lineTo(cx + d * (hw - 10), cy + hh + 18)
    x.closePath()
    x.fill()
    x.strokeStyle = foilStyle
    x.lineWidth = 3
    x.stroke()
  }
  x.fillStyle = mix(PAL.curtain, PAL.bg, 0.25)
  x.beginPath()
  x.roundRect(cx - hw, cy - hh, hw * 2, hh * 2, 8)
  x.fill()
  x.strokeStyle = foilStyle
  x.lineWidth = 4
  x.stroke()
  x.lineWidth = 1.5
  x.beginPath()
  x.roundRect(cx - hw + 12, cy - hh + 12, hw * 2 - 24, hh * 2 - 24, 4)
  x.stroke()
  x.fillStyle = PAL.text
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(text, cx + size * 0.14, cy + 2)
  x.restore()
}

/** a scrolled corner flourish, drawn for the top-left corner (mirror it with scale for the others) */
function flourish(x: CanvasRenderingContext2D) {
  x.save()
  x.strokeStyle = foil(x, 0, 0, 220, 220)
  x.fillStyle = x.strokeStyle
  x.lineWidth = 4
  x.lineCap = 'round'
  // two long scrolls along the edges, winding in at their ends
  x.beginPath()
  x.moveTo(10, 10)
  x.quadraticCurveTo(120, 18, 190, 60)
  spiral(x, 190 - 26, 60, 26, 0, 1.2, 1)
  x.stroke()
  x.beginPath()
  x.moveTo(10, 10)
  x.quadraticCurveTo(18, 120, 60, 190)
  spiral(x, 60, 190 - 26, 26, Math.PI / 2, 1.2, -1)
  x.stroke()
  // leaves along them, and a diamond at the corner
  for (let i = 1; i <= 3; i++) {
    leaf(x, 30 + i * 36, 14 + i * 9, 30, 0.9)
    leaf(x, 14 + i * 9, 30 + i * 36, 30, 0.7)
  }
  x.save()
  x.translate(34, 34)
  x.rotate(Math.PI / 4)
  x.fillRect(-12, -12, 24, 24)
  x.restore()
  x.restore()
}

/**
 * The back, which is what you see spinning towards you: deep velvet stock with a vignette, a fine harlequin
 * lattice of suits in a light tint, a metal chain round the edge, corner flourishes, a medallion with a big top and
 * the fest's name round it, and two ribbons: ADMIT ONE above, NO REFUNDS · NO EXIT below.
 */
export function cardBack() {
  const { w, h } = CARD_PX
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')!
  const t = texture(c)
  const draw = () => {
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.save()
    cut(x)
    x.letterSpacing = '0px'
    lacquer(x, 97)
    // the harlequin lattice: fine diagonals, a small suit in every other diamond
    x.save()
    x.beginPath()
    x.roundRect(96, 96, w - 192, h - 192, 40)
    x.clip()
    const tint = mix(PAL.text, PAL.fill, 0.3)
    x.strokeStyle = rgba(tint, 0.13)
    x.lineWidth = 2
    const step = 128
    for (let i = -h; i < w + h; i += step) {
      x.beginPath()
      x.moveTo(i, 0)
      x.lineTo(i + h * 0.75, h)
      x.moveTo(i + h * 0.75, 0)
      x.lineTo(i, h)
      x.stroke()
    }
    const suits: Suit[] = ['spade', 'heart', 'club', 'diamond']
    x.fillStyle = rgba(tint, 0.12)
    // the lattice's diamonds are centred between line crossings: (step/2 across, step/(2*0.75) down)
    const dy = step / 0.75
    let n = 0
    for (let row = 0, y = 0; y < h + dy; row++, y += dy / 2) {
      for (let xx = row % 2 ? step / 2 : 0; xx < w + step; xx += step) {
        if ((row + Math.round(xx / step)) % 2) continue
        x.save()
        x.translate(xx, y)
        x.scale(30, 30)
        drawSuit(x, suits[n++ % 4])
        x.fill()
        x.restore()
      }
    }
    x.restore()
    // the foil edge, a chain inside it, and a hairline inside that
    x.strokeStyle = foil(x, 0, 0, w, h)
    x.lineWidth = 22
    x.beginPath()
    x.roundRect(0, 0, w, h, CARD_RADIUS)
    x.stroke()
    chain(x, 58, 40)
    x.strokeStyle = foil(x, 0, 0, w, h)
    x.lineWidth = 2.5
    x.beginPath()
    x.roundRect(90, 90, w - 180, h - 180, 30)
    x.stroke()

    const cx = w / 2
    const cy = h / 2
    const R = 360
    // the medallion: a dark disc, two foil rings with beads between, the big top, and the name round it
    x.save()
    const disc = x.createRadialGradient(cx, cy, 20, cx, cy, R)
    disc.addColorStop(0, mix(PAL.surface, PAL.curtain, 0.35))
    disc.addColorStop(1, shade(PAL.bg, 0.9))
    x.fillStyle = disc
    x.beginPath()
    x.arc(cx, cy, R, 0, Math.PI * 2)
    x.fill()
    x.strokeStyle = foil(x, cx - R, cy - R, cx + R, cy + R)
    x.lineWidth = 9
    x.stroke()
    x.lineWidth = 2.5
    x.beginPath()
    x.arc(cx, cy, R - 30, 0, Math.PI * 2)
    x.stroke()
    x.beginPath()
    x.arc(cx, cy, R - 118, 0, Math.PI * 2)
    x.stroke()
    x.fillStyle = x.strokeStyle
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2
      x.beginPath()
      x.arc(cx + Math.cos(a) * (R - 15), cy + Math.sin(a) * (R - 15), 3.4, 0, Math.PI * 2)
      x.fill()
    }
    x.restore()
    bigTop(x, cx, cy + 14, 178)
    // the lettering round the ring: along the top clockwise, along the bottom anticlockwise, both upright
    const arcText = (text: string, r: number, dir: 1 | -1, size: number, per: number) => {
      x.save()
      x.translate(cx, cy)
      x.font = `600 ${size}px "DM Sans Variable", sans-serif`
      x.fillStyle = PAL.text
      x.textAlign = 'center'
      x.textBaseline = 'middle'
      const total = per * (text.length - 1)
      ;[...text].forEach((ch, i) => {
        x.save()
        x.rotate(dir * (i * per - total / 2))
        x.fillText(ch, 0, -r * dir)
        x.restore()
      })
      x.restore()
    }
    arcText('ELAN · NVISION', R - 74, 1, 52, 0.13)
    arcText('MMXXVII', R - 74, -1, 52, 0.15)
    // a small suit at each side of the ring, between the two lines of lettering
    x.fillStyle = PAL.text
    for (const [s, suit] of [
      [-1, 'diamond'],
      [1, 'diamond'],
    ] as const) {
      x.save()
      x.translate(cx + s * (R - 74), cy)
      x.scale(30, 30)
      drawSuit(x, suit)
      x.fill()
      x.restore()
    }
    // a ribbon above the medallion and one below it
    ribbon(x, cx, cy - R - 120, 'ADMIT ONE', 46)
    ribbon(x, cx, cy + R + 120, 'NO REFUNDS · NO EXIT', 40)
    // a scrolled flourish in each corner, inside the hairline
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      x.save()
      x.translate(sx > 0 ? 112 : w - 112, sy > 0 ? 112 : h - 112)
      x.scale(sx, sy)
      flourish(x)
      x.restore()
    }
    x.restore()
  }
  draw()
  void fontsIn().then(() => {
    draw()
    t.needsUpdate = true
  })
  return t
}

/** the card's soft shadow on the dark behind it: a blurred rounded rectangle, white (tinted by the material) */
export function cardShadow() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 320
  const x = c.getContext('2d')!
  x.filter = 'blur(18px)'
  x.fillStyle = rgba(PAL.lightCore, 1)
  x.beginPath()
  x.roundRect(52, 56, 152, 208, 18)
  x.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** a soft curl of smoke, for the puff the card is conjured in */
export function smokePuff(seed: number) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  const rnd = rng(seed * 7919 + 11)
  for (let i = 0; i < 18; i++) {
    const a = rnd() * Math.PI * 2
    const d = rnd() * 32
    const px = 64 + Math.cos(a) * d
    const py = 64 + Math.sin(a) * d * 0.7
    const r = 14 + rnd() * 26
    const g = x.createRadialGradient(px, py, 0, px, py, r)
    g.addColorStop(0, rgba(PAL.lightCore, 0.14 + rnd() * 0.12))
    g.addColorStop(1, rgba(PAL.lightCore, 0))
    x.fillStyle = g
    x.fillRect(0, 0, 128, 128)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}


/**
 * The fronts print plain for now: the stock, foil edge and frames, the corner indices, a small header with the act
 * and the performer, and one large open field for the text each card will carry. No pictures. Set false to print
 * each competition again from data/pages/show.ts (title, details and the Register button).
 */
export const PLAIN_CARDS = true
const ROMAN = ['I', 'II', 'III', 'IV']

/** a pip between two fine rules, for headers and footers */
function pipRule(x: CanvasRenderingContext2D, cx: number, cy: number, suit: Suit, half: number) {
  x.fillStyle = rgba(INK, 0.75)
  x.fillRect(cx - half, cy - 1.2, half - 44, 2.4)
  x.fillRect(cx + 44, cy - 1.2, half - 44, 2.4)
  x.save()
  x.translate(cx, cy)
  x.scale(46, 46)
  x.fillStyle = suitInk(suit)
  drawSuit(x, suit)
  x.fill()
  x.restore()
}

/** The plain front: designed, with room for what the card will say. */
export function cardFrontPlain(card: ShowCard, idx: number) {
  const { w, h } = CARD_PX
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')!
  const t = texture(c)

  const draw = () => {
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.save()
    cut(x)
    x.letterSpacing = '0px'
    linen(x, 31 + idx * 13)
    // the foil edge, a hairline frame inside it and a finer one inside that
    x.strokeStyle = foil(x, 0, 0, w, h)
    x.lineWidth = 22
    x.beginPath()
    x.roundRect(0, 0, w, h, CARD_RADIUS)
    x.stroke()
    x.lineWidth = 2.5
    x.globalAlpha = 0.85
    x.beginPath()
    x.roundRect(52, 52, w - 104, h - 104, 44)
    x.stroke()
    x.lineWidth = 1.2
    x.globalAlpha = 0.55
    x.beginPath()
    x.roundRect(68, 68, w - 136, h - 136, 34)
    x.stroke()
    x.globalAlpha = 1

    x.save()
    x.translate(138, 210)
    index(x, card)
    x.restore()
    x.save()
    x.translate(w - 138, h - 210)
    x.rotate(Math.PI)
    index(x, card)
    x.restore()

    // the header: the act in small capitals, the performer in italic, a pip between rules under them
    x.textAlign = 'center'
    x.textBaseline = 'alphabetic'
    x.fillStyle = rgba(INK, 0.7)
    x.font = '600 40px "DM Sans Variable", sans-serif'
    x.letterSpacing = '14px'
    x.fillText(`ACT ${ROMAN[idx] ?? ''}`, w / 2 + 7, 200)
    x.letterSpacing = '0px'
    x.fillStyle = INK
    x.font = '600 italic 96px "Cormorant Garamond", serif'
    x.fillText(card.performerName, w / 2, 300)
    pipRule(x, w / 2, 368, card.suit, 330)

    // the open field for the text: a faint ruled frame with cut corners, nothing in it yet
    const fx0 = 150
    const fx1 = w - 150
    const fy0 = 430
    const fy1 = h - 330
    const n = 30
    x.beginPath()
    x.moveTo(fx0 + n, fy0)
    x.lineTo(fx1 - n, fy0)
    x.lineTo(fx1, fy0 + n)
    x.lineTo(fx1, fy1 - n)
    x.lineTo(fx1 - n, fy1)
    x.lineTo(fx0 + n, fy1)
    x.lineTo(fx0, fy1 - n)
    x.lineTo(fx0, fy0 + n)
    x.closePath()
    x.fillStyle = rgba(INK, 0.025)
    x.fill()
    x.strokeStyle = rgba(INK, 0.28)
    x.lineWidth = 2
    x.stroke()

    // the footer: the same pip between rules, and the show's name in small capitals
    pipRule(x, w / 2, h - 262, card.suit, 250)
    x.fillStyle = rgba(INK, 0.55)
    x.font = '600 28px "DM Sans Variable", sans-serif'
    x.letterSpacing = '10px'
    x.fillText(themed('GALA OF THE GROTESQUE', 'ELAN & NVISION 2027'), w / 2 + 5, h - 196)
    x.letterSpacing = '0px'
    x.restore()
  }
  draw()
  void fontsIn().then(() => {
    draw()
    t.needsUpdate = true
  })
  return t
}

/**
 * A printed card (front or back) from the design team's art. The texture starts as plain stock in the card's shape, so
 * the card is never invisible while the picture downloads, then takes the picture as soon as it has decoded.
 */
/**
 * A printed card as a texture. It is opaque edge to edge: the print goes over a fill of its own border colour, so
 * the few pixels its rounded corners leave clear are gold, not transparent black. (Transparent canvas pixels are
 * black, and once the card is small the texture's mipmaps blend that black into the corners.) The card's geometry
 * does the cutting.
 */
export function printedCard(url: string, stock: string) {
  const { w, h } = CARD_PX
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d', { willReadFrequently: false })!
  const t = texture(c)
  x.fillStyle = stock
  x.fillRect(0, 0, w, h)
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  void img
    .decode()
    .then(() => {
      x.clearRect(0, 0, w, h)
      x.drawImage(img, 0, 0, w, h)
      // the border's colour, from the middle of the top edge (inside the foil, clear of the corners)
      const [r, g, b, a] = x.getImageData(w >> 1, 8, 1, 1).data
      x.globalCompositeOperation = 'destination-over'
      x.fillStyle = a > 200 ? `rgb(${r} ${g} ${b})` : stock
      x.fillRect(0, 0, w, h)
      x.globalCompositeOperation = 'source-over'
      t.needsUpdate = true
    })
    .catch(() => undefined)
  return t
}
