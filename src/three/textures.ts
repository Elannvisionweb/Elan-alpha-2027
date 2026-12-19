import * as THREE from 'three'
import { PAL, mix, rgba, shade } from '../lib/palette'
import { aniso } from '../lib/device'

/**
 * Procedural canvas textures. Generating them at runtime keeps the download
 * tiny and lets every surface share the palette of the reference artwork.
 */

export const palette = {
  ink: PAL.bg,
  velvet: PAL.curtain,
  velvetLit: shade(PAL.curtain, 1.25),
  red: PAL.hot,
  cream: PAL.text,
  paper: PAL.canvasB,
  gold: PAL.metal,
  goldDeep: shade(PAL.metal, 0.6),
  teal: PAL.interact,
  rose: PAL.hot,
  azure: PAL.signal,
  star: PAL.lightCore,
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  return { c, ctx }
}

function finish(c: HTMLCanvasElement, opts: { repeat?: [number, number]; srgb?: boolean; aniso?: number } = {}) {
  const t = new THREE.CanvasTexture(c)
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (opts.repeat) t.repeat.set(...opts.repeat)
  t.anisotropy = aniso(opts.aniso ?? 4)
  t.needsUpdate = true
  return t
}

/** cheap value-noise speckle for grime and paper grain */
function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, alpha: number, seed = 1) {
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < amount; i++) {
    const x = rnd() * w
    const y = rnd() * h
    const r = rnd() * 2.2
    ctx.fillStyle = rnd() > 0.5 ? `rgba(0,0,0,${alpha * rnd()})` : rgba(PAL.lightCore, alpha * 0.6 * rnd())
    ctx.fillRect(x, y, r, r)
  }
}

/** Big-top canvas: alternating red / cream panels with seams and soot near the edges */
export function tentStripes(count = 24) {
  const w = 2048
  const h = 512
  const { c, ctx } = canvas(w, h)
  const sw = w / count
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = i % 2 === 0 ? shade(PAL.canvasA, 0.5) : shade(PAL.canvasB, 0.45)
    ctx.fillRect(i * sw, 0, sw + 1, h)
    // seam shadow
    const g = ctx.createLinearGradient(i * sw, 0, (i + 1) * sw, 0)
    g.addColorStop(0, 'rgba(0,0,0,0.35)')
    g.addColorStop(0.12, 'rgba(0,0,0,0)')
    g.addColorStop(0.88, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.3)')
    ctx.fillStyle = g
    ctx.fillRect(i * sw, 0, sw, h)
  }
  const v = ctx.createLinearGradient(0, 0, 0, h)
  v.addColorStop(0, rgba(PAL.bg, 0.75))
  v.addColorStop(0.3, rgba(PAL.bg, 0.2))
  v.addColorStop(0.7, rgba(PAL.bg, 0.25))
  v.addColorStop(1, rgba(PAL.bg, 0.85))
  ctx.fillStyle = v
  ctx.fillRect(0, 0, w, h)
  // water stains and rot creeping up from the hem
  let s = 13
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 70; i++) {
    const x = rnd() * w
    const y = h * (0.55 + rnd() * 0.5)
    const r = 20 + rnd() * 90
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, rgba(PAL.surface, 0.55))
    g.addColorStop(1, rgba(PAL.surface, 0))
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < 40; i++) {
    const x = rnd() * w
    ctx.strokeStyle = rgba(PAL.bg, 0.2 + rnd() * 0.3)
    ctx.lineWidth = 1 + rnd() * 3
    ctx.beginPath()
    ctx.moveTo(x, h * (0.3 + rnd() * 0.4))
    ctx.lineTo(x + (rnd() - 0.5) * 20, h)
    ctx.stroke()
  }
  ctx.fillStyle = v
  ctx.fillRect(0, 0, w, h)
  speckle(ctx, w, h, 9000, 0.25, 7)
  return finish(c)
}

/** Vertical stripes for pedestals and drums */
export function pedestalStripes(count = 12, a = shade(PAL.canvasA, 0.6), b = shade(PAL.canvasB, 0.8)) {
  const { c, ctx } = canvas(512, 128)
  const sw = 512 / count
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = i % 2 ? b : a
    ctx.fillRect(i * sw, 0, sw + 1, 128)
  }
  speckle(ctx, 512, 128, 1500, 0.2, 3)
  return finish(c)
}

/** Spiral-striped circus ball (like the elephant's ball) */
export function spiralBall(a = shade(PAL.canvasA, 0.7), b = shade(PAL.canvasB, 0.8)) {
  const w = 512
  const h = 256
  const { c, ctx } = canvas(w, h)
  const img = ctx.createImageData(w, h)
  const ca = new THREE.Color(a)
  const cb = new THREE.Color(b)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x / w
      const v = y / h
      const s = Math.sin((u * 6 + v * 2.2) * Math.PI * 2)
      const k = THREE.MathUtils.smoothstep(s, -0.08, 0.08)
      const col = ca.clone().lerp(cb, k)
      const i = (y * w + x) * 4
      img.data[i] = col.r * 255
      img.data[i + 1] = col.g * 255
      img.data[i + 2] = col.b * 255
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  speckle(ctx, w, h, 2500, 0.18, 11)
  return finish(c)
}

/**
 * Stage floor: worn planks with a painted circus ring. Mapped in shape
 * coordinates (x ∈ [-8, 8], y ∈ [-4.5, 3.5]) — see Stage.tsx.
 */
export function stageFloor() {
  const w = 2048
  const h = 1024
  const { c, ctx } = canvas(w, h)
  ctx.fillStyle = shade(PAL.surface, 1.1)
  ctx.fillRect(0, 0, w, h)
  const plank = h / 22
  let s = 5
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 22; i++) {
    const y = i * plank
    let x = -rnd() * 300
    while (x < w) {
      const len = 260 + rnd() * 420
      const tone = 40 + rnd() * 26
      ctx.fillStyle = shade(mix(PAL.surface, PAL.metal, 0.25 + rnd() * 0.15), (tone / 66) * 1.1)
      ctx.fillRect(x, y + 1, len - 3, plank - 2)
      // grain
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'
      ctx.lineWidth = 1
      for (let g = 0; g < 4; g++) {
        ctx.beginPath()
        const gy = y + 4 + rnd() * (plank - 8)
        ctx.moveTo(x, gy)
        ctx.bezierCurveTo(x + len * 0.3, gy + rnd() * 4 - 2, x + len * 0.6, gy + rnd() * 4 - 2, x + len, gy)
        ctx.stroke()
      }
      x += len
    }
  }
  // circus ring at world (0, z=-1) → shape y = 1 → v = (1 + 4.5) / 8
  const cx = w / 2
  const cy = (1 - (1 + 4.5) / 8) * h
  const px = w / 16 // pixels per metre
  const ring = (r: number, width: number, color: string, alpha = 1) => {
    ctx.globalAlpha = alpha
    ctx.strokeStyle = color
    ctx.lineWidth = width * px
    ctx.beginPath()
    ctx.arc(cx, cy, r * px, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  ring(3.3, 0.5, PAL.canvasA, 0.85)
  ring(3.6, 0.07, PAL.metal, 0.8)
  ring(3.0, 0.07, PAL.metal, 0.8)
  // inner star burst
  ctx.save()
  ctx.translate(cx, cy)
  ctx.globalAlpha = 0.16
  for (let i = 0; i < 16; i++) {
    ctx.rotate((Math.PI * 2) / 16)
    ctx.fillStyle = i % 2 ? PAL.canvasB : PAL.canvasA
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(-0.35 * px, -2.8 * px)
    ctx.lineTo(0.35 * px, -2.8 * px)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  // scuffs
  speckle(ctx, w, h, 26000, 0.3, 19)
  const t = finish(c, { aniso: 8 })
  t.repeat.set(1 / 16, 1 / 8)
  t.offset.set(0.5, 4.5 / 8)
  return t
}

/** Ornamental lacquer for the proscenium face: maroon field, gold lattice */
export function prosceniumFace() {
  const { c, ctx } = canvas(512, 512)
  ctx.fillStyle = shade(PAL.curtain, 0.25)
  ctx.fillRect(0, 0, 512, 512)
  const g = ctx.createRadialGradient(256, 256, 40, 256, 256, 360)
  g.addColorStop(0, rgba(PAL.curtain, 0.5))
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 512)
  ctx.strokeStyle = rgba(PAL.metal, 0.4)
  ctx.lineWidth = 3
  // diamond lattice
  for (let i = -512; i < 1024; i += 128) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i + 512, 512)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(i + 512, 0)
    ctx.lineTo(i, 512)
    ctx.stroke()
  }
  // little fleurons at lattice crossings
  ctx.fillStyle = rgba(shade(PAL.metal, 1.3), 0.75)
  for (let y = 0; y <= 512; y += 64) {
    for (let x = (y / 64) % 2 ? 64 : 0; x <= 512; x += 128) {
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  speckle(ctx, 512, 512, 3000, 0.25, 23)
  return finish(c)
}

/** Curtain dye: velvet red, darker toward the hem, with a gold braid band */
export function curtainDye() {
  const { c, ctx } = canvas(8, 512)
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  g.addColorStop(0, '#2c0407')
  g.addColorStop(0.45, '#5c0a10')
  g.addColorStop(0.93, '#3e060a')
  g.addColorStop(0.935, '#8a6a30')
  g.addColorStop(0.955, '#a8874a')
  g.addColorStop(0.965, '#4a3412')
  g.addColorStop(0.97, '#260306')
  g.addColorStop(1, '#1a0204')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 8, 512)
  const t = finish(c)
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  return t
}

/** Fine fibre noise used as a bump map for velvet and stone */
export function fibreNoise(size = 256, seed = 31) {
  const { c, ctx } = canvas(size, size)
  // written straight into the pixels (as separate canvas rectangles this cost ~100 ms a texture)
  const img = ctx.createImageData(size, size)
  const d = img.data
  for (let o = 0; o < d.length; o += 4) {
    d[o] = d[o + 1] = d[o + 2] = 128
    d[o + 3] = 255
  }
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < size * size * 0.6; i++) {
    const v = Math.floor(rnd() * 255)
    const x0 = Math.floor(rnd() * size)
    const y0 = Math.floor(rnd() * size)
    const w = Math.round(1 + rnd())
    const h = Math.round(1 + rnd() * 3)
    for (let yy = y0; yy < Math.min(size, y0 + h); yy++) {
      for (let xx = x0; xx < Math.min(size, x0 + w); xx++) {
        const o = (yy * size + xx) * 4
        d[o] = d[o + 1] = d[o + 2] = d[o] + (v - d[o]) * 0.35
      }
    }
  }
  ctx.putImageData(img, 0, 0)
  return finish(c, { srgb: false, repeat: [6, 6] })
}

/** Painted pierrot face for the clown mask (closed eyes, cheek star & diamond) */
export function maskFace() {
  const w = 1024
  const h = 512
  const { c, ctx } = canvas(w, h)
  const g = ctx.createRadialGradient(w / 2, h * 0.45, 20, w / 2, h * 0.5, w * 0.45)
  g.addColorStop(0, mix(PAL.text, '#ffffff', 0.5))
  g.addColorStop(0.7, PAL.text)
  g.addColorStop(1, shade(PAL.text, 0.85))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  // the sphere's front half maps u ∈ [0,1] → left..right of the face
  const fx = (u: number) => u * w
  const fy = (v: number) => v * h
  // blush
  for (const u of [0.36, 0.64]) {
    const b = ctx.createRadialGradient(fx(u), fy(0.6), 4, fx(u), fy(0.6), 70)
    b.addColorStop(0, rgba(PAL.hot, 0.45))
    b.addColorStop(1, rgba(PAL.hot, 0))
    ctx.fillStyle = b
    ctx.fillRect(fx(u) - 80, fy(0.6) - 80, 160, 160)
  }
  // brows
  ctx.strokeStyle = PAL.surface
  ctx.lineCap = 'round'
  ctx.lineWidth = 6
  for (const [u, d] of [[0.41, -1], [0.59, 1]] as const) {
    ctx.beginPath()
    ctx.moveTo(fx(u - 0.05 * d), fy(0.33))
    ctx.quadraticCurveTo(fx(u), fy(0.24), fx(u + 0.05 * d), fy(0.3))
    ctx.stroke()
  }
  // closed eyes with lashes
  ctx.lineWidth = 7
  for (const u of [0.41, 0.59]) {
    ctx.beginPath()
    ctx.moveTo(fx(u - 0.045), fy(0.43))
    ctx.quadraticCurveTo(fx(u), fy(0.49), fx(u + 0.045), fy(0.43))
    ctx.stroke()
    ctx.lineWidth = 3
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath()
      ctx.moveTo(fx(u + k * 0.017), fy(0.465))
      ctx.lineTo(fx(u + k * 0.02), fy(0.5))
      ctx.stroke()
    }
    ctx.lineWidth = 7
  }
  // azure star under the left eye
  const star = (x: number, y: number, r: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2
      const rr = i % 2 ? r * 0.32 : r
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    }
    ctx.closePath()
    ctx.fill()
  }
  star(fx(0.4), fy(0.6), 26, PAL.signal)
  // red diamond tear under the right eye
  ctx.fillStyle = PAL.hot
  ctx.beginPath()
  ctx.moveTo(fx(0.6), fy(0.53))
  ctx.lineTo(fx(0.61), fy(0.6))
  ctx.lineTo(fx(0.6), fy(0.68))
  ctx.lineTo(fx(0.59), fy(0.6))
  ctx.closePath()
  ctx.fill()
  // lips
  ctx.fillStyle = shade(PAL.hot, 0.85)
  ctx.beginPath()
  ctx.ellipse(fx(0.5), fy(0.79), 26, 12, 0, 0, Math.PI * 2)
  ctx.fill()
  speckle(ctx, w, h, 4000, 0.12, 41)
  return finish(c)
}

/** Harlequin diamonds for the jester hat */
export function harlequin(a: string, b: string) {
  const { c, ctx } = canvas(256, 256)
  ctx.fillStyle = a
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = b
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      if ((x + y) % 2) continue
      const cx = x * 64 + 32
      const cy = y * 64 + 32
      ctx.beginPath()
      ctx.moveTo(cx, cy - 32)
      ctx.lineTo(cx + 32, cy)
      ctx.lineTo(cx, cy + 32)
      ctx.lineTo(cx - 32, cy)
      ctx.closePath()
      ctx.fill()
    }
  }
  return finish(c, { repeat: [3, 2] })
}

/** Lace scallop pattern for the cloud flats */
export function lace() {
  const { c, ctx } = canvas(512, 256)
  ctx.fillStyle = PAL.canvasB
  ctx.fillRect(0, 0, 512, 256)
  ctx.strokeStyle = rgba(PAL.metal, 0.45)
  ctx.lineWidth = 3
  for (let row = 0; row < 3; row++) {
    for (let i = -1; i < 9; i++) {
      const x = i * 64 + (row % 2) * 32
      const y = 70 + row * 70
      ctx.beginPath()
      ctx.arc(x, y, 30, Math.PI, 0)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x, y, 18, Math.PI, 0)
      ctx.stroke()
      for (let k = 0; k < 7; k++) {
        const a = Math.PI + (k / 6) * Math.PI
        ctx.beginPath()
        ctx.arc(x + Math.cos(a) * 24, y + Math.sin(a) * 24, 2.5, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  }
  speckle(ctx, 512, 256, 3000, 0.2, 51)
  return finish(c, { repeat: [3, 1] })
}

/** Soft round sprite for dust motes */
export function softDot() {
  const { c, ctx } = canvas(64, 64)
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, rgba(PAL.lightCore, 0.5))
  g.addColorStop(1, rgba(PAL.lightCore, 0))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return finish(c)
}

/** Twisted hemp rope */
export function rope() {
  const { c, ctx } = canvas(64, 256)
  ctx.fillStyle = shade(PAL.metal, 0.8)
  ctx.fillRect(0, 0, 64, 256)
  ctx.strokeStyle = rgba(PAL.bg, 0.6)
  ctx.lineWidth = 6
  for (let y = -64; y < 320; y += 22) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(64, y + 40)
    ctx.stroke()
  }
  return finish(c, { repeat: [1, 12] })
}
