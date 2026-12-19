import * as THREE from 'three'
import { PAL, mix, rgba, shade } from '../../lib/palette'
import { LOOK } from '../look'
import { mulberry } from './ringArt'
import { aniso } from '../../lib/device'

/*
 * The big top's canvas, painted once into textures: the shell is unlit (one cheap draw for the largest
 * thing in the scene), so its light, stains and moonlit tears are part of the paint. That also means the
 * low tier, which has no post-processing, gets the same tent.
 */

const make = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, x: c.getContext('2d')! }
}

const finish = (c: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.anisotropy = aniso(8)
  return t
}

function stripes(x: CanvasRenderingContext2D, W: number, H: number, gores: number) {
  const w = W / gores
  for (let i = 0; i < gores; i++) {
    x.fillStyle = i % 2 ? LOOK.stripes[0] : LOOK.stripes[1]
    x.fillRect(i * w, 0, w + 1, H)
    // the seam between gores, and its stitching
    x.fillStyle = 'rgba(0,0,0,.55)'
    x.fillRect(i * w - 1.5, 0, 3, H)
  }
}

/** Water and soot that have run down from the seams and pooled in the sag of each gore. */
function stains(x: CanvasRenderingContext2D, W: number, H: number, gores: number, rnd: () => number, n: number) {
  const w = W / gores
  for (let i = 0; i < n; i++) {
    const sx = Math.floor(rnd() * gores) * w + (rnd() < 0.5 ? 2 : w - 2)
    const sy = rnd() * H * 0.8
    const len = H * (0.08 + rnd() * 0.4)
    const g = x.createLinearGradient(0, sy, 0, sy + len)
    g.addColorStop(0, rgba(PAL.surface, 0.5))
    g.addColorStop(1, rgba(PAL.surface, 0))
    x.fillStyle = g
    x.beginPath()
    x.moveTo(sx, sy)
    x.bezierCurveTo(sx + (rnd() - 0.5) * 30, sy + len * 0.4, sx + (rnd() - 0.5) * 50, sy + len * 0.8, sx + (rnd() - 0.5) * 20, sy + len)
    x.lineTo(sx + 6 + rnd() * 22, sy + len)
    x.lineTo(sx + 8, sy)
    x.fill()
  }
  // tide marks: rings left by puddles that sat in the canvas
  for (let i = 0; i < n / 3; i++) {
    const cx = rnd() * W
    const cy = rnd() * H
    const r = 20 + rnd() * 90
    x.strokeStyle = rgba(shade(PAL.surface, 1.2), 0.45)
    x.lineWidth = 2 + rnd() * 3
    x.beginPath()
    x.ellipse(cx, cy, r, r * (0.4 + rnd() * 0.5), 0, 0, Math.PI * 2)
    x.stroke()
    x.fillStyle = rgba(shade(PAL.surface, 1.2), 0.14)
    x.fill()
  }
}

/** Moonlight on old canvas: everything cold and a little bruised, the bone stripes gone blue-grey. */
function moonwash(x: CanvasRenderingContext2D, W: number, H: number) {
  x.globalCompositeOperation = 'multiply'
  x.fillStyle = shade(PAL.fill, 0.72)
  x.fillRect(0, 0, W, H)
  x.globalCompositeOperation = 'source-over'
}

/** Squares of mismatched canvas sewn over old tears. */
function patches(x: CanvasRenderingContext2D, W: number, H: number, rnd: () => number, n: number) {
  for (let i = 0; i < n; i++) {
    const w = 40 + rnd() * 90
    const h = 30 + rnd() * 70
    const px = rnd() * W
    const py = rnd() * H * 0.85
    x.save()
    x.translate(px, py)
    x.rotate((rnd() - 0.5) * 0.4)
    x.fillStyle = rnd() < 0.5 ? shade(mix(PAL.canvasB, PAL.surface, 0.5), 0.55) : shade(mix(PAL.canvasA, PAL.surface, 0.5), 0.7)
    x.fillRect(-w / 2, -h / 2, w, h)
    x.setLineDash([4, 4])
    x.strokeStyle = rgba(PAL.canvasB, 0.5)
    x.lineWidth = 1.5
    x.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8)
    x.restore()
  }
  x.setLineDash([])
}

/** A rip through to the night outside: moonlit sky with the torn canvas curling at its edge. */
function tear(x: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, rnd: () => number) {
  const pts: [number, number][] = []
  const n = 14
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2
    const r = 0.55 + rnd() * 0.45
    pts.push([cx + Math.cos(a) * w * r, cy + Math.sin(a) * h * r * (k % 2 ? 0.7 : 1)])
  }
  const path = () => {
    x.beginPath()
    x.moveTo(...pts[0])
    for (const p of pts.slice(1)) x.lineTo(...p)
    x.closePath()
  }
  // scorched, frayed lip
  x.save()
  x.lineJoin = 'round'
  x.strokeStyle = rgba(PAL.bg, 0.9)
  x.lineWidth = 9
  path()
  x.stroke()
  // the sky beyond: brightest at the centre, so the glow reads as light coming in
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h))
  g.addColorStop(0, mix(PAL.fill, '#ffffff', 0.4))
  g.addColorStop(0.35, shade(PAL.fill, 0.75))
  g.addColorStop(1, mix(PAL.bg, PAL.fill, 0.18))
  x.fillStyle = g
  path()
  x.fill()
  x.restore()
}

/**
 * The roof, u round the tent and v from the eaves (bottom) to the king-pole peak (top). Red and bone gores
 * that converge overhead, brighter at the eaves where the house light reaches, black at the peak.
 */
export function roofCanvas(gores: number) {
  const W = 4096
  const H = 1024
  const { c, x } = make(W, H)
  const rnd = mulberry(404)
  stripes(x, W, H, gores)
  patches(x, W, H, rnd, 26)
  stains(x, W, H, gores, rnd, 240)
  moonwash(x, W, H)
  // the fall-off: black at the peak, the stripes still showing halfway up
  const g = x.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, rgba(PAL.bg, 0.99))
  g.addColorStop(0.3, rgba(PAL.bg, 0.88))
  g.addColorStop(0.7, rgba(PAL.bg, 0.55))
  g.addColorStop(1, rgba(PAL.bg, 0.3))
  x.fillStyle = g
  x.fillRect(0, 0, W, H)
  // the tears go on top of the shading: moonlight does not care about the house lights
  for (let i = 0; i < 7; i++) tear(x, ((i + rnd() * 0.6) / 7) * W, H * (0.25 + rnd() * 0.45), 26 + rnd() * 50, 18 + rnd() * 40, rnd)
  return finish(c)
}

/** The side wall, u round the tent and v up from the ground: stripes, grime at the foot. */
export function wallCanvas(gores: number) {
  const W = 4096
  const H = 512
  const { c, x } = make(W, H)
  const rnd = mulberry(77)
  stripes(x, W, H, gores)
  patches(x, W, H, rnd, 18)
  stains(x, W, H, gores, rnd, 160)
  moonwash(x, W, H)
  const g = x.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, rgba(PAL.bg, 0.35))
  g.addColorStop(0.5, rgba(PAL.bg, 0.55))
  g.addColorStop(1, rgba(PAL.bg, 0.95))
  x.fillStyle = g
  x.fillRect(0, 0, W, H)
  return finish(c)
}

/**
 * One leaf of the door flap, u from the door's edge to the middle and v up from the hem: the tent's own red and
 * bone gores, patched and water-stained, grimy where it drags in the mud, with the dark lines of the folds it
 * has been tied back into so long they are pressed into the cloth.
 */
export function flapCanvas() {
  const W = 512
  const H = 768
  const { c, x } = make(W, H)
  const rnd = mulberry(311)
  // two and a half gores across the leaf
  const gw = W / 2.5
  for (let i = 0; i < 3; i++) {
    x.fillStyle = i % 2 ? PAL.canvasB : PAL.canvasA
    x.fillRect(i * gw, 0, gw + 1, H)
    x.fillStyle = 'rgba(0,0,0,.5)'
    x.fillRect(i * gw - 2, 0, 4, H)
  }
  patches(x, W, H, rnd, 3)
  stains(x, W, H, 3, rnd, 26)
  // pressed fold lines, running from the tie up and out to the lintel
  for (let i = 0; i < 18; i++) {
    const u = rnd() * W
    const g = x.createLinearGradient(u - 10, 0, u + 10, 0)
    g.addColorStop(0, rgba(PAL.bg, 0))
    g.addColorStop(0.5, rgba(PAL.bg, 0.18 + rnd() * 0.2))
    g.addColorStop(1, rgba(PAL.bg, 0))
    x.fillStyle = g
    x.fillRect(u - 10, 0, 20, H)
  }
  // a darker hem binding, and mud splashed up from the ground
  x.fillStyle = rgba(PAL.bg, 0.7)
  x.fillRect(0, H - 22, W, 22)
  const mud = x.createLinearGradient(0, H * 0.72, 0, H)
  mud.addColorStop(0, rgba(PAL.surface, 0))
  mud.addColorStop(1, rgba(PAL.surface, 0.85))
  x.fillStyle = mud
  x.fillRect(0, H * 0.72, W, H * 0.28)
  // the leading edge's binding tape
  x.fillStyle = rgba(PAL.bg, 0.55)
  x.fillRect(W - 14, 0, 14, H)
  moonwash(x, W, H)
  const t = finish(c)
  t.wrapS = THREE.ClampToEdgeWrapping
  return t
}

/**
 * The scalloped valance round the eaves, tiled round the tent: one red and one bone tongue per repeat, each
 * with a bound edge and a tassel, transparent between the scallops (alpha-tested).
 */
export function valanceCanvas() {
  const W = 512
  const H = 128
  const { c, x } = make(W, H)
  for (let i = 0; i < 2; i++) {
    const x0 = i * (W / 2)
    const w = W / 2
    x.save()
    x.beginPath()
    x.moveTo(x0, 0)
    x.lineTo(x0 + w, 0)
    x.lineTo(x0 + w, H * 0.5)
    x.quadraticCurveTo(x0 + w / 2, H * 1.25, x0, H * 0.5)
    x.closePath()
    x.clip()
    x.fillStyle = i ? PAL.canvasB : PAL.canvasA
    x.fillRect(x0, 0, w, H)
    // the bound edge
    x.lineWidth = 10
    x.strokeStyle = rgba(PAL.bg, 0.6)
    x.beginPath()
    x.moveTo(x0 + w, H * 0.5)
    x.quadraticCurveTo(x0 + w / 2, H * 1.25, x0, H * 0.5)
    x.stroke()
    // shade towards the top, where the eave throws it into shadow
    const g = x.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, rgba(PAL.bg, 0.55))
    g.addColorStop(1, rgba(PAL.bg, 0.05))
    x.fillStyle = g
    x.fillRect(x0, 0, w, H)
    // moonwashed inside the clip only: a multiply over the empty gaps would fill them in
    moonwash(x, W, H)
    x.restore()
  }
  return finish(c)
}

/** A hand-painted sign for the aisle arches: bone board, red letters, a crack and old nail holes. */
export function signTexture(text: string) {
  const { c, x } = make(512, 128)
  const rnd = mulberry(text.length * 13 + text.charCodeAt(0))
  x.fillStyle = shade(PAL.canvasB, 0.9)
  x.fillRect(0, 0, 512, 128)
  for (let i = 0; i < 40; i++) {
    x.fillStyle = rgba(PAL.surface, 0.25)
    x.fillRect(0, rnd() * 128, 512, 1 + rnd() * 2)
  }
  x.font = 'bold 74px "Pirata One", Georgia, serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillStyle = PAL.canvasA
  x.fillText(text, 256, 68)
  x.strokeStyle = rgba(PAL.bg, 0.8)
  x.lineWidth = 3
  x.beginPath()
  x.moveTo(rnd() * 200, 0)
  x.lineTo(150 + rnd() * 80, 60)
  x.lineTo(120 + rnd() * 120, 128)
  x.stroke()
  const g = x.createRadialGradient(256, 64, 40, 256, 64, 300)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, rgba(PAL.bg, 0.6))
  x.fillStyle = g
  x.fillRect(0, 0, 512, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso(8)
  return t
}
