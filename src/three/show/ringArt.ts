import * as THREE from 'three'
import { PAL, mix, rgba, rgbOf, shade } from '../../lib/palette'
import { drawSuit } from './cardArt'
import type { Suit } from '../../data/pages/show'
import { aniso } from '../../lib/device'

/** Seeded random, so every visit gets the same footprints and the same torn tickets. */
export function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const canvas = (w: number, h = w) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, x: c.getContext('2d')! }
}

const texture = (c: HTMLCanvasElement, srgb = true, repeat?: [number, number]) => {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso(16)
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...repeat)
  }
  return t
}

/**
 * Speckled sawdust or trodden earth, `tone` = [base, light grain, dark grain]. Written straight into the
 * pixels: drawn as 160,000 separate canvas rectangles it held up the main thread for most of a second.
 */
function grain(x: CanvasRenderingContext2D, S: number, tone: [string, string, string], n: number, rnd: () => number) {
  // built in memory (reading a big canvas back from the GPU costs a few hundred ms)
  const img = x.createImageData(S, S)
  // a plain byte view (no clamping needed: every blend stays between two colours) and integer blends
  const d = new Uint8Array(img.data.buffer)
  const base = rgbOf(tone[0])
  for (let o = 0; o < d.length; o += 4) {
    d[o] = base[0]
    d[o + 1] = base[1]
    d[o + 2] = base[2]
    d[o + 3] = 255
  }
  const light = rgbOf(tone[1])
  const dark = rgbOf(tone[2])
  for (let i = 0; i < n; i++) {
    const [r, g, b] = rnd() < 0.55 ? light : dark
    const a = ((0.25 + rnd() * 0.5) * 256) | 0
    const s = 1 + rnd() * 3.2
    const x0 = Math.floor(rnd() * S)
    const y0 = Math.floor(rnd() * S)
    const x1 = Math.min(S, x0 + Math.max(1, Math.round(s)))
    const y1 = Math.min(S, y0 + Math.max(1, Math.round(s * (0.4 + rnd()))))
    for (let yy = y0; yy < y1; yy++) {
      for (let o = (yy * S + x0) * 4, end = (yy * S + x1) * 4; o < end; o += 4) {
        d[o] += ((r - d[o]) * a) >> 8
        d[o + 1] += ((g - d[o + 1]) * a) >> 8
        d[o + 2] += ((b - d[o + 2]) * a) >> 8
      }
    }
  }
  x.putImageData(img, 0, 0)
}

export interface RingMark {
  angle: number
  suit: Suit
}

/**
 * The ring floor, top down, spanning 2 * radius: sawdust raked in circles, a worn chalk ring, a painted
 * suit under each performer's mark (so the floor's turning always reads), footprints, a drag mark,
 * spilt popcorn and torn tickets. `ao` (the Blender bake, `aoSpan` metres across) is multiplied in.
 */
export function ringFloor(radius: number, markR: number, marks: RingMark[], ao: HTMLImageElement, aoSpan: number) {
  const S = 2048
  const { c, x } = canvas(S)
  const rnd = mulberry(1927)
  const u = S / 2 / radius
  const dust = mix(PAL.metal, PAL.canvasB, 0.3)
  grain(x, S, [shade(dust, 0.42), shade(dust, 0.72), shade(PAL.surface, 0.8)], 160000, rnd)
  x.translate(S / 2, S / 2)
  // raked in rings, then scuffed through by years of feet
  for (let r = 0.6; r < radius; r += 0.09 + rnd() * 0.05) {
    x.strokeStyle = rnd() < 0.5 ? rgba(PAL.bg, 0.32) : rgba(shade(dust, 0.8), 0.2)
    x.lineWidth = 1.5 + rnd() * 3
    x.beginPath()
    const a0 = rnd() * Math.PI * 2
    x.arc(0, 0, r * u, a0, a0 + Math.PI * (0.4 + rnd() * 1.4))
    x.stroke()
  }
  // the chalk ring, half worn away
  x.setLineDash([22, 9, 40, 14, 8, 20])
  x.strokeStyle = rgba(PAL.canvasB, 0.42)
  x.lineWidth = 9
  x.beginPath()
  x.arc(0, 0, (radius - 0.45) * u, 0, Math.PI * 2)
  x.stroke()
  x.setLineDash([])
  // something heavy dragged across the ring
  x.strokeStyle = rgba(PAL.bg, 0.42)
  x.lineWidth = 0.55 * u
  x.lineCap = 'round'
  x.beginPath()
  x.moveTo(-radius * 0.86 * u, radius * 0.28 * u)
  x.bezierCurveTo(-3 * u, 2.6 * u, 1.5 * u, 4.8 * u, 5.5 * u, radius * 0.7 * u)
  x.stroke()
  // footprints: wandering lines of them, some leaving, some not coming back
  for (let w = 0; w < 9; w++) {
    let px = (rnd() - 0.5) * radius * 1.6
    let pz = (rnd() - 0.5) * radius * 1.6
    let dir = rnd() * Math.PI * 2
    for (let s = 0; s < 18; s++) {
      dir += (rnd() - 0.5) * 0.5
      px += Math.cos(dir) * 0.42
      pz += Math.sin(dir) * 0.42
      if (Math.hypot(px, pz) > radius - 0.3) break
      const side = s % 2 ? 1 : -1
      x.save()
      x.translate((px + Math.cos(dir + Math.PI / 2) * 0.1 * side) * u, (pz + Math.sin(dir + Math.PI / 2) * 0.1 * side) * u)
      x.rotate(dir)
      x.fillStyle = rgba(PAL.bg, 0.5)
      x.beginPath()
      x.ellipse(0, 0, 0.14 * u, 0.055 * u, 0, 0, Math.PI * 2)
      x.fill()
      x.restore()
    }
  }
  // the painted marks: a scuffed bone circle and the performer's suit
  for (const m of marks) {
    x.save()
    x.translate(Math.sin(m.angle) * markR * u, Math.cos(m.angle) * markR * u)
    x.rotate(-m.angle)
    x.strokeStyle = rgba(shade(PAL.canvasB, 0.95), 0.5)
    x.lineWidth = 6
    x.setLineDash([30, 6, 12, 10])
    x.beginPath()
    x.arc(0, 0, 2.05 * u, 0, Math.PI * 2)
    x.stroke()
    x.setLineDash([])
    x.fillStyle = rgba(shade(PAL.canvasB, 0.95), 0.55)
    x.translate(0, 2.55 * u)
    x.scale(0.36 * u, 0.36 * u)
    drawSuit(x, m.suit)
    x.fill()
    x.restore()
  }
  // spilt popcorn and torn tickets
  for (let i = 0; i < 260; i++) {
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(rnd()) * (radius - 0.3)
    const cx = Math.cos(a) * r * u
    const cz = Math.sin(a) * r * u
    if (i < 200) {
      x.fillStyle = rnd() < 0.8 ? rgba(PAL.canvasB, 0.8) : rgba(PAL.metal, 0.8)
      x.beginPath()
      x.arc(cx, cz, 0.025 * u * (0.7 + rnd()), 0, Math.PI * 2)
      x.fill()
    } else {
      x.save()
      x.translate(cx, cz)
      x.rotate(rnd() * Math.PI)
      x.fillStyle = rnd() < 0.7 ? rgba(PAL.hot, 0.85) : rgba(PAL.canvasB, 0.8)
      x.fillRect(-0.1 * u, -0.045 * u, 0.2 * u * (0.5 + rnd() * 0.5), 0.09 * u)
      x.restore()
    }
  }
  // occlusion from Blender: the carousel's and the tubs' contact shadows
  const k = (2 * radius) / aoSpan
  x.setTransform(1, 0, 0, 1, 0, 0)
  x.globalCompositeOperation = 'multiply'
  x.drawImage(ao, ((1 - k) / 2) * ao.width, ((1 - k) / 2) * ao.height, k * ao.width, k * ao.height, 0, 0, S, S)
  x.globalCompositeOperation = 'source-over'
  return texture(c)
}

/** Trodden earth for the floor outside the ring curb: tiling, darker than the ring. */
export function dirt() {
  const S = 512
  const { c, x } = canvas(S)
  grain(x, S, [mix(PAL.bg, PAL.surface, 0.8), shade(PAL.surface, 1.15), PAL.bg], 14000, mulberry(7))
  return texture(c, true, [40, 1])
}

/**
 * The ring curb's face, wrapped once round the ring: red and bone segments, chipped down to the wood,
 * each stencilled with its number (and one with a warning).
 */
export function curbFace(segments = 32) {
  const W = 4096
  const H = 128
  const { c, x } = canvas(W, H)
  const rnd = mulberry(66)
  const w = W / segments
  for (let i = 0; i < segments; i++) {
    x.fillStyle = i % 2 ? PAL.canvasA : shade(PAL.canvasB, 0.9)
    x.fillRect(i * w, 0, w + 1, H)
    x.fillStyle = 'rgba(0,0,0,.35)'
    x.fillRect(i * w, 0, 2, H)
    x.font = `bold ${H * 0.42}px Georgia, serif`
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillStyle = i % 2 ? rgba(PAL.canvasB, 0.7) : rgba(shade(PAL.canvasA, 0.8), 0.7)
    x.fillText(i === 13 ? 'NO RETURN' : String(i + 1), i * w + w / 2, H * 0.52)
  }
  // chips: down to grey wood
  for (let i = 0; i < 700; i++) {
    x.fillStyle = rnd() < 0.7 ? rgba(mix(PAL.surface, PAL.metal, 0.25), 0.9) : rgba(PAL.bg, 0.8)
    const s = 2 + rnd() * 9
    x.beginPath()
    x.ellipse(rnd() * W, rnd() < 0.6 ? (rnd() < 0.5 ? rnd() * 14 : H - rnd() * 14) : rnd() * H, s, s * (0.3 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2)
    x.fill()
  }
  // nail heads: a row along the top and the foot of every board, and two down each joint, in worn metal
  // with a lit crown and a rust ring
  const nail = (nx: number, ny: number) => {
    x.fillStyle = rgba(PAL.bg, 0.55)
    x.beginPath()
    x.arc(nx + 0.8, ny + 1, 3.6, 0, Math.PI * 2)
    x.fill()
    x.fillStyle = shade(PAL.metal, 0.9)
    x.beginPath()
    x.arc(nx, ny, 2.8, 0, Math.PI * 2)
    x.fill()
    x.fillStyle = rgba(shade(PAL.metal, 1.6), 0.9)
    x.beginPath()
    x.arc(nx - 0.8, ny - 0.8, 1.1, 0, Math.PI * 2)
    x.fill()
  }
  for (let i = 0; i < segments; i++) {
    for (let k = 1; k < 8; k++) {
      nail(i * w + (k / 8) * w, 9)
      nail(i * w + (k / 8) * w, H - 10)
    }
    nail(i * w + 7, H * 0.33)
    nail(i * w + 7, H * 0.7)
  }
  // grime at the foot
  const g = x.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0.55, rgba(PAL.bg, 0))
  g.addColorStop(1, rgba(PAL.bg, 0.7))
  x.fillStyle = g
  x.fillRect(0, 0, W, H)
  return texture(c)
}

/** A circus tub's paint: candy stripes running round it (u) and grime towards the base. */
export function tubStripes() {
  const W = 1024
  const H = 64
  const { c, x } = canvas(W, H)
  for (let i = 0; i < 24; i++) {
    x.fillStyle = i % 2 ? PAL.canvasA : shade(PAL.canvasB, 0.9)
    x.fillRect((i * W) / 24, 0, W / 24 + 1, H)
  }
  const rnd = mulberry(3)
  for (let i = 0; i < 160; i++) {
    x.fillStyle = rgba(PAL.surface, 0.85)
    x.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 7, 1 + rnd() * 4)
  }
  return texture(c)
}
