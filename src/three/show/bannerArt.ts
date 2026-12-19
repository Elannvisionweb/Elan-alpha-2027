import * as THREE from 'three'
import type { PerformerId } from '../../data/pages/show'
import { PAL, mix, rgba, shade } from '../../lib/palette'
import { mulberry } from './ringArt'
import { aniso } from '../../lib/device'

/*
 * The sideshow banner's paint: heavy canvas, a painted border in metal and signal with corner flourishes,
 * grommets along the top, and the act's title on a painted ribbon. Everything is drawn from palette roles.
 */

export const TITLES: Record<PerformerId, [string, string]> = {
  ringmaster: ['THE RINGMASTER', 'he never left'],
  clown: ['THREE FACES', 'one ball, no net'],
  jester: ['THE HANGED FOOL', 'he never lets go'],
  magician: ['THE PARROT QUEEN', 'she flies, you fall'],
}

/** grommets along the top hem, as fractions of the banner's width */
export const GROMMETS = [0.06, 0.22, 0.39, 0.61, 0.78, 0.94]

function texture(c: HTMLCanvasElement, redraw: () => void) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso(8)
  document.fonts?.ready.then(() => {
    redraw()
    t.needsUpdate = true
  })
  return t
}

/** a scroll flourish: a C-curve ending in a curl, drawn from (0,0) along +x, mirrored by the caller */
function flourish(x: CanvasRenderingContext2D, s: number) {
  x.beginPath()
  x.moveTo(0, 0)
  x.bezierCurveTo(s * 0.5, -s * 0.05, s * 0.85, s * 0.2, s * 0.75, s * 0.48)
  x.bezierCurveTo(s * 0.68, s * 0.68, s * 0.45, s * 0.66, s * 0.46, s * 0.5)
  x.bezierCurveTo(s * 0.47, s * 0.38, s * 0.6, s * 0.38, s * 0.62, s * 0.47)
  x.moveTo(0, 0)
  x.bezierCurveTo(-s * 0.05, s * 0.5, s * 0.2, s * 0.85, s * 0.48, s * 0.75)
  x.bezierCurveTo(s * 0.68, s * 0.68, s * 0.66, s * 0.45, s * 0.5, s * 0.46)
  x.stroke()
}

/** the canvas: a dark painted ground with a sunburst, weave, a two-colour border, corner scrolls, grommets, wear */
export function paintCloth(id: PerformerId, bw: number, bh: number) {
  const W = 1024
  const H = Math.round((W * bh) / bw)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  const draw = () => {
    const rnd = mulberry(id.length * 31 + 7)
    // ground: the curtain colour deepening to the edges, a painted sunburst behind the figure
    const g = x.createRadialGradient(W / 2, H * 0.5, 30, W / 2, H * 0.52, H * 0.6)
    g.addColorStop(0, shade(PAL.curtain, 0.62))
    g.addColorStop(0.55, shade(PAL.curtain, 0.3))
    g.addColorStop(1, shade(PAL.surface, 0.9))
    x.fillStyle = g
    x.fillRect(0, 0, W, H)
    x.save()
    x.translate(W / 2, H * 0.52)
    for (let i = 0; i < 28; i++) {
      x.rotate((Math.PI * 2) / 28)
      x.fillStyle = rgba(i % 2 ? PAL.lightCore : PAL.signal, i % 2 ? 0.035 : 0.05)
      x.beginPath()
      x.moveTo(0, 0)
      x.lineTo(-44, -H)
      x.lineTo(44, -H)
      x.fill()
    }
    x.restore()
    // the weave: warp and weft as faint lines, then grit
    x.globalAlpha = 1
    for (let i = 0; i < W; i += 3) {
      x.fillStyle = rgba(PAL.lightCore, 0.012 + rnd() * 0.012)
      x.fillRect(i, 0, 1, H)
    }
    for (let j = 0; j < H; j += 3) {
      x.fillStyle = rgba(PAL.bg, 0.035 + rnd() * 0.03)
      x.fillRect(0, j, W, 1)
    }
    for (let i = 0; i < 7000; i++) {
      x.fillStyle = rnd() < 0.5 ? rgba(PAL.lightCore, 0.03) : rgba(PAL.bg, 0.07)
      x.fillRect(rnd() * W, rnd() * H, 2, 2)
    }
    // the border: a broad metal band, a signal line inside it, a thin metal hairline
    const m = 34
    const top = 150 // the top hem holds the grommets; the border starts under it
    x.strokeStyle = shade(PAL.metal, 1.05)
    x.lineWidth = 26
    x.strokeRect(m, top, W - 2 * m, H - top - m)
    x.strokeStyle = shade(PAL.metal, 0.55)
    x.lineWidth = 3
    x.strokeRect(m - 13, top - 13, W - 2 * m + 26, H - top - m + 26)
    x.strokeStyle = PAL.signal
    x.lineWidth = 9
    x.strokeRect(m + 26, top + 26, W - 2 * m - 52, H - top - m - 52)
    x.strokeStyle = mix(PAL.metal, PAL.text, 0.3)
    x.lineWidth = 2
    x.strokeRect(m + 40, top + 40, W - 2 * m - 80, H - top - m - 80)
    // corner scrolls
    const corners: [number, number, number, number][] = [
      [m + 26, top + 26, 1, 1],
      [W - m - 26, top + 26, -1, 1],
      [m + 26, H - m - 26, 1, -1],
      [W - m - 26, H - m - 26, -1, -1],
    ]
    for (const [cx, cy, sx, sy] of corners) {
      x.save()
      x.translate(cx, cy)
      x.scale(sx, sy)
      x.lineCap = 'round'
      x.strokeStyle = shade(PAL.metal, 1.1)
      x.lineWidth = 9
      flourish(x, 130)
      x.strokeStyle = PAL.signal
      x.lineWidth = 3.5
      flourish(x, 130)
      x.fillStyle = PAL.signal
      x.beginPath()
      x.moveTo(0, -16)
      x.lineTo(16, 0)
      x.lineTo(0, 16)
      x.lineTo(-16, 0)
      x.fill()
      x.restore()
    }
    // the top hem: a doubled band of canvas, and brass-less metal grommets with rope through them
    x.fillStyle = shade(PAL.surface, 1.3)
    x.fillRect(0, 0, W, 92)
    x.fillStyle = rgba(PAL.bg, 0.5)
    x.fillRect(0, 88, W, 6)
    for (const f of GROMMETS) {
      const gx = f * W
      x.fillStyle = PAL.bg
      x.beginPath()
      x.arc(gx, 46, 15, 0, Math.PI * 2)
      x.fill()
      x.strokeStyle = shade(PAL.metal, 1.15)
      x.lineWidth = 8
      x.beginPath()
      x.arc(gx, 46, 19, 0, Math.PI * 2)
      x.stroke()
      // the rope's shadow on the hem
      x.fillStyle = rgba(PAL.bg, 0.35)
      x.fillRect(gx - 6, 0, 12, 40)
    }
    // age: crazing, water stains, a darned tear
    for (let i = 0; i < 80; i++) {
      x.strokeStyle = rgba(PAL.bg, 0.22)
      x.lineWidth = 1 + rnd() * 1.6
      x.beginPath()
      const sx = rnd() * W
      const sy = rnd() * H
      x.moveTo(sx, sy)
      x.lineTo(sx + (rnd() - 0.5) * 120, sy + (rnd() - 0.5) * 120)
      x.stroke()
    }
    for (let i = 0; i < 9; i++) {
      const cx = rnd() * W
      const cy = rnd() * H
      const rr = 60 + rnd() * 170
      const s = x.createRadialGradient(cx, cy, rr * 0.6, cx, cy, rr)
      s.addColorStop(0, rgba(PAL.surface, 0.08))
      s.addColorStop(0.9, rgba(PAL.bg, 0.22))
      s.addColorStop(1, rgba(PAL.bg, 0))
      x.fillStyle = s
      x.beginPath()
      x.arc(cx, cy, rr, 0, Math.PI * 2)
      x.fill()
    }
    const tx = W * (0.2 + rnd() * 0.6)
    const ty = H * (0.62 + rnd() * 0.25)
    x.strokeStyle = rgba(PAL.bg, 0.6)
    x.lineWidth = 3
    x.beginPath()
    x.moveTo(tx, ty)
    x.lineTo(tx + 40, ty + 26)
    x.lineTo(tx + 70, ty + 18)
    x.stroke()
    x.strokeStyle = rgba(PAL.text, 0.25)
    x.lineWidth = 1.5
    for (let k = 0; k < 7; k++) {
      x.beginPath()
      x.moveTo(tx + 6 + k * 9, ty + 2 + k * 2)
      x.lineTo(tx + 12 + k * 9, ty + 18 + k * 1)
      x.stroke()
    }
  }
  draw()
  return texture(c, () => {
    x.clearRect(0, 0, W, H)
    draw()
  })
}

/** the ribbon: a painted scroll banner with folded-back tails, the act's title lettered on it */
export function paintRibbon(id: PerformerId, rw: number, rh: number) {
  const W = 1536
  const H = Math.round((W * rh) / rw)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  const [title, sub] = TITLES[id]
  const draw = () => {
    x.clearRect(0, 0, W, H)
    const arc = H * 0.12 // the ribbon bows up in the middle
    const y0 = H * 0.2
    const y1 = H * 0.86
    const tail = W * 0.1
    const band = (inset: number, top: number, bot: number) => {
      x.beginPath()
      x.moveTo(inset, top + arc)
      x.quadraticCurveTo(W / 2, top - arc, W - inset, top + arc)
      x.lineTo(W - inset, bot + arc)
      x.quadraticCurveTo(W / 2, bot - arc, inset, bot + arc)
      x.closePath()
    }
    // the tails: darker, folded behind, with a swallowtail notch
    const tailShape = (s: number) => {
      const ox = s < 0 ? 0 : W
      x.beginPath()
      x.moveTo(ox - s * (tail + 40), y0 + arc + H * 0.12)
      x.lineTo(ox, y0 + arc + H * 0.12)
      x.lineTo(ox - s * tail * 0.45, (y0 + y1) / 2 + arc + H * 0.12)
      x.lineTo(ox, y1 + arc + H * 0.12)
      x.lineTo(ox - s * (tail + 40), y1 + arc + H * 0.12)
      x.closePath()
    }
    for (const s of [-1, 1]) {
      tailShape(s)
      x.fillStyle = shade(PAL.signal, 0.45)
      x.fill()
      x.strokeStyle = shade(PAL.metal, 0.8)
      x.lineWidth = 5
      x.stroke()
    }
    // the main band
    band(tail, y0, y1)
    const g = x.createLinearGradient(0, y0, 0, y1 + arc)
    g.addColorStop(0, shade(PAL.signal, 1.05))
    g.addColorStop(0.5, shade(PAL.signal, 0.85))
    g.addColorStop(1, shade(PAL.signal, 0.55))
    x.fillStyle = g
    x.fill()
    x.strokeStyle = shade(PAL.metal, 1.1)
    x.lineWidth = 10
    x.stroke()
    band(tail + 18, y0 + 16, y1 - 16)
    x.strokeStyle = rgba(PAL.text, 0.55)
    x.lineWidth = 2.5
    x.stroke()
    // the fold shadows where the tails tuck behind
    for (const s of [-1, 1]) {
      const fx = s < 0 ? tail : W - tail
      const sh = x.createLinearGradient(fx, 0, fx - s * 60, 0)
      sh.addColorStop(0, rgba(PAL.bg, 0.45))
      sh.addColorStop(1, rgba(PAL.bg, 0))
      x.fillStyle = sh
      band(tail, y0, y1)
      x.save()
      x.clip()
      x.fillRect(Math.min(fx, fx - s * 60), 0, 60, H)
      x.restore()
    }
    // the lettering, following the ribbon's bow: one glyph at a time on the arc
    const lettering = (text: string, style: string, font: string, size: number, yMid: number, fill: string, spacing: number) => {
      x.font = `${style} ${size}px ${font}`
      const widths = [...text].map((ch) => x.measureText(ch).width + spacing)
      const total = widths.reduce((a, b) => a + b, 0) - spacing
      const maxW = W - 2 * tail - 120
      const k = Math.min(1, maxW / total)
      x.font = `${style} ${size * k}px ${font}`
      let cx = W / 2 - (total * k) / 2
      for (let i = 0; i < text.length; i++) {
        const w = widths[i] * k
        const u = (cx + w / 2 - W / 2) / (W / 2)
        // the bow's height and slope at this x
        const yy = yMid + arc * u * u
        const slope = (4 * arc * u) / W
        x.save()
        x.translate(cx + w / 2, yy)
        x.rotate(Math.atan(slope))
        x.textAlign = 'center'
        x.textBaseline = 'middle'
        x.fillStyle = rgba(PAL.bg, 0.55)
        x.fillText(text[i], 3, 4)
        x.fillStyle = fill
        x.fillText(text[i], 0, 0)
        x.restore()
        cx += w
      }
    }
    lettering(title, 'normal', '"Pirata One", Georgia, serif', H * 0.34, H * 0.43, PAL.text, 6)
    lettering(sub, 'italic', '"Cormorant Garamond", Georgia, serif', H * 0.15, H * 0.71, mix(PAL.text, PAL.metal, 0.25), 2)
  }
  draw()
  return texture(c, draw)
}
