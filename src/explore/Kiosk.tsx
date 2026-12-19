import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { detectQuality, prefersReducedMotion, aniso } from '../lib/device'
import { BOARD_Y, TICKER, type Board, type Slide } from './boards'
import { useExplore, walk } from './store'

/*
 * A projector kiosk: a small brass pedestal with a glowing lens, throwing its screen into the air as a hologram.
 * The hologram loops the slides in boards.ts (posters and headlines from the site's data), painted onto one
 * transparent canvas that only repaints while a visitor is within sight of it, and it turns to face whoever
 * walks up. The pedestal is one merged mesh; a stall costs about six draw calls and no lights.
 */

const S = 1.15
const SCREEN_W = 960
const SCREEN_H = 540
/** the canvas is drawn at this multiple of its layout size so the words stay sharp up close */
// (low: 720x405, a little over half the pixels to paint and upload each repaint; the lettering is sized for 960 and
// stays readable at the distances a phone or a weak laptop shows it from)
const SS = { high: 1.4, medium: 1, low: 0.75 }[detectQuality()]
/** the hologram's size and height above the ground, in the kiosk's own units */
const PANEL_W = 4.3
const PANEL_H = PANEL_W * (SCREEN_H / SCREEN_W)
const PANEL_Y = 4.15
const LENS_Y = 1.42
/** seconds each slide holds */
const HOLD = 5.2
/** a kiosk repaints its screen only inside this distance (metres) */
const LIVE_R = 55
/** inside this distance the screen animates at full rate; beyond it the drift and scanlines are too small to read,
 *  so it repaints a few times a second. Several kiosks stand in view of the walk's start, and each repaint is a
 *  960x540 upload: at full rate together they cost the first seconds of the walk their frames. */
const NEAR_R = 22
/** the frame (by clock time) that last repainted a screen: one upload a frame across all kiosks */
let paintedAt = -1

/* ───────────────────────── shared pieces (built once) ───────────────────────── */

type Shared = {
  brass: THREE.MeshStandardMaterial
  stone: THREE.MeshStandardMaterial
  baseGeo: THREE.BufferGeometry
  capGeo: THREE.BufferGeometry
  lensGeo: THREE.BufferGeometry
  plateGeo: THREE.PlaneGeometry
  panelGeo: THREE.PlaneGeometry
  beamGeo: THREE.CylinderGeometry
  beamAlpha: THREE.CanvasTexture
  poolGeo: THREE.PlaneGeometry
  poolTex: THREE.CanvasTexture
  markerGeo: THREE.OctahedronGeometry
}
let shared: Shared | null = null

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)

function getShared(): Shared {
  if (shared) return shared
  const brass = new THREE.MeshStandardMaterial({ color: '#c99a3e', roughness: 0.35, metalness: 0.9, emissive: '#5a3c10', emissiveIntensity: 0.7 })
  const stone = new THREE.MeshStandardMaterial({ color: '#2a1d2c', roughness: 0.7, metalness: 0.3, emissive: '#2c1a30', emissiveIntensity: 0.8 })
  const baseGeo = mergeGeometries([box(1.7, 0.18, 1.7, 0, 0.09, 0), box(1.12, 1.0, 1.12, 0, 0.68, 0), box(0.9, 0.5, 0.9, 0, 0.5, 0)])!
  const capGeo = mergeGeometries([box(1.34, 0.1, 1.34, 0, 1.23, 0), box(1.8, 0.06, 1.8, 0, 0.21, 0), box(0.2, 0.28, 0.2, 0, 1.4, 0)])!
  const lensGeo = new THREE.TorusGeometry(0.3, 0.05, 8, 24).rotateX(Math.PI / 2).translate(0, 1.3, 0)
  // the beam's fade: bright at the lens (bottom), gone by the hologram (top)
  const bc = document.createElement('canvas')
  bc.width = 4
  bc.height = 64
  const bg = bc.getContext('2d')!
  const gr = bg.createLinearGradient(0, 0, 0, 64)
  gr.addColorStop(0, '#0a0a0a')
  gr.addColorStop(1, '#ffffff')
  bg.fillStyle = gr
  bg.fillRect(0, 0, 4, 64)
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(64, 64, 2, 64, 64, 62)
  r.addColorStop(0, 'rgba(255,255,255,0.55)')
  r.addColorStop(0.45, 'rgba(255,255,255,0.16)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  shared = {
    brass,
    stone,
    baseGeo,
    capGeo,
    lensGeo,
    plateGeo: new THREE.PlaneGeometry(0.92, 0.22),
    panelGeo: new THREE.PlaneGeometry(PANEL_W, PANEL_H),
    // a fan of light from the lens up to the hologram's lower edge, flattened so it reads as a sheet
    beamGeo: new THREE.CylinderGeometry(PANEL_W * 0.46, 0.16, PANEL_Y - PANEL_H / 2 - LENS_Y, 28, 1, true).translate(0, (PANEL_Y - PANEL_H / 2 + LENS_Y) / 2, 0),
    beamAlpha: new THREE.CanvasTexture(bc),
    poolGeo: new THREE.PlaneGeometry(13, 13),
    poolTex: new THREE.CanvasTexture(c),
    markerGeo: new THREE.OctahedronGeometry(0.34, 0),
  }
  return shared
}

/* ───────────────────────── painting ───────────────────────── */

const images = new Map<string, HTMLImageElement>()
function imageFor(src: string | undefined): HTMLImageElement | null {
  if (!src) return null
  let im = images.get(src)
  if (!im) {
    im = new Image()
    im.decoding = 'async'
    im.src = src
    images.set(src, im)
  }
  return im.complete && im.naturalWidth > 0 ? im : null
}

function wrap(g: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(' ')
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w
    if (g.measureText(t).width > maxW && cur) {
      lines.push(cur)
      cur = w
    } else cur = t
  }
  if (cur) lines.push(cur)
  if (lines.length > maxLines) {
    lines.length = maxLines
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[,.;:\s]+$/, '')}…`
  }
  return lines
}

const TITLE_FONT = (px: number) => `${px}px "Pirata One", "Rye", Georgia, serif`
const SUB_FONT = (px: number) => `italic ${px}px "Cormorant Garamond", Georgia, serif`
const KICK_FONT = (px: number) => `600 ${px}px "DM Sans Variable", "DM Sans", sans-serif`

/**
 * One frame of the hologram on a transparent canvas: a smoked-glass pane (so the words read against a bright
 * sky or a dark one), a poster on the left, the words on the right, a ticker, faint scan lines, a glitch tear
 * when the slide changes.
 */
function paintScreen(g: CanvasRenderingContext2D, slide: Slide, k: { accent: string; name: string; t: number; slide: number; of: number; glitch: number }) {
  const W = SCREEN_W
  const H = SCREEN_H
  g.setTransform(SS, 0, 0, SS, 0, 0)
  g.clearRect(0, 0, W, H)
  const bg = g.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, 'rgba(14,6,22,0.62)')
  bg.addColorStop(1, 'rgba(6,3,12,0.78)')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  const halo = g.createRadialGradient(W * 0.72, H * 0.4, 20, W * 0.72, H * 0.4, W * 0.6)
  halo.addColorStop(0, `${k.accent}30`)
  halo.addColorStop(1, `${k.accent}00`)
  g.fillStyle = halo
  g.fillRect(0, 0, W, H)

  // the pane's frame: a hairline and four bright corners, like projected brackets
  g.strokeStyle = `${k.accent}88`
  g.lineWidth = 2
  g.strokeRect(8, 8, W - 16, H - 16)
  g.strokeStyle = k.accent
  g.lineWidth = 5
  const L = 46
  for (const [cx, cy, sx, sy] of [[8, 8, 1, 1], [W - 8, 8, -1, 1], [8, H - 8, 1, -1], [W - 8, H - 8, -1, -1]] as const) {
    g.beginPath()
    g.moveTo(cx + sx * L, cy)
    g.lineTo(cx, cy)
    g.lineTo(cx, cy + sy * L)
    g.stroke()
  }

  const top = 44
  const bottom = H - 76
  const img = imageFor(slide.img)
  const hasArt = !!slide.img
  const px = 44
  const pw = 330
  if (hasArt) {
    g.save()
    g.strokeStyle = k.accent
    g.lineWidth = 2
    g.strokeRect(px - 5, top - 5, pw + 10, bottom - top + 10)
    g.beginPath()
    g.rect(px, top, pw, bottom - top)
    g.clip()
    if (img) {
      // cover, with a slow drift so a still poster is never a dead frame
      const s = Math.max(pw / img.naturalWidth, (bottom - top) / img.naturalHeight) * (1.04 + 0.03 * Math.sin(k.t * 0.5))
      const dw = img.naturalWidth * s
      const dh = img.naturalHeight * s
      g.globalAlpha = 0.95
      g.drawImage(img, px + (pw - dw) / 2, top + (bottom - top - dh) / 2, dw, dh)
      g.globalAlpha = 1
    } else {
      g.fillStyle = 'rgba(40,20,50,0.7)'
      g.fillRect(px, top, pw, bottom - top)
    }
    g.restore()
  }

  const tx = hasArt ? px + pw + 44 : 76
  const tw = W - tx - 52
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  g.fillStyle = k.accent
  g.font = KICK_FONT(21)
  g.fillText(slide.kicker.toUpperCase(), tx, top + 26, tw - 150)
  g.textAlign = 'right'
  g.globalAlpha = 0.7
  g.fillText(k.name.toUpperCase(), W - 56, top + 26)
  g.globalAlpha = 1
  g.textAlign = 'left'
  g.fillRect(tx, top + 40, 64, 3)

  let size = hasArt ? 68 : 88
  g.font = TITLE_FONT(size)
  let lines = wrap(g, slide.title, tw, 3)
  while ((lines.length > 2 || lines.some((l) => g.measureText(l).width > tw)) && size > 38) {
    size -= 6
    g.font = TITLE_FONT(size)
    lines = wrap(g, slide.title, tw, 3)
  }
  g.fillStyle = '#fff1d6'
  g.shadowColor = `${k.accent}cc`
  g.shadowBlur = 22
  let y = top + 52 + size
  for (const l of lines) {
    g.fillText(l, tx, y, tw)
    y += size * 0.98
  }
  g.shadowBlur = 0

  if (slide.sub) {
    g.fillStyle = '#eadcf2'
    g.font = SUB_FONT(hasArt ? 31 : 35)
    const rows = wrap(g, slide.sub, tw, 4)
    y += 14
    for (const l of rows) {
      g.fillText(l, tx, y, tw)
      y += hasArt ? 35 : 39
    }
  }

  // the ticker, and the slide dots
  g.fillStyle = 'rgba(0,0,0,0.45)'
  g.fillRect(14, H - 58, W - 28, 44)
  g.font = KICK_FONT(19)
  g.fillStyle = '#f4e6c4'
  const tw2 = g.measureText(TICKER).width
  const off = (k.t * 46) % tw2
  g.save()
  g.beginPath()
  g.rect(20, H - 58, W - 190, 44)
  g.clip()
  for (let x = -off; x < W; x += tw2) g.fillText(TICKER, x, H - 28)
  g.restore()
  for (let i = 0; i < k.of; i++) {
    g.fillStyle = i === k.slide ? k.accent : '#ffffff55'
    g.beginPath()
    g.arc(W - 34 - (k.of - 1 - i) * 18, H - 36, i === k.slide ? 6 : 4, 0, Math.PI * 2)
    g.fill()
  }

  // projected light: faint scan lines, and a tear across the pane when the slide changes
  g.fillStyle = 'rgba(0,0,0,0.1)'
  for (let yy = 0; yy < H; yy += 4) g.fillRect(0, yy, W, 1.4)
  if (k.glitch > 0) {
    for (let i = 0; i < 5; i++) {
      const gy = ((i * 97 + k.t * 900) % H) | 0
      g.fillStyle = `rgba(255,255,255,${0.06 + 0.3 * k.glitch * (((i * 37) % 10) / 10)})`
      g.fillRect(0, gy, W, 3 + ((i * 13) % 9) * k.glitch)
    }
  }
}

function paintPlate(text: string) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 122
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = aniso(8)
  const paint = () => {
    const g = c.getContext('2d')!
    g.fillStyle = '#3a0c18'
    g.fillRect(0, 0, 512, 122)
    g.strokeStyle = '#c9a24a'
    g.lineWidth = 6
    g.strokeRect(6, 6, 500, 110)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '66px "Pirata One", "Rye", Georgia, serif'
    g.fillStyle = '#fff1cf'
    g.fillText(text.toUpperCase(), 256, 66, 460)
    tex.needsUpdate = true
  }
  paint()
  void document.fonts.load('66px "Pirata One"').then(paint, () => {})
  return tex
}

/* ───────────────────────── the kiosk ───────────────────────── */

const { damp } = THREE.MathUtils

export function Kiosk({ board }: { board: Board }) {
  const sh = getShared()
  const calm = useMemo(() => prefersReducedMotion(), [])
  const marker = useRef<THREE.Mesh>(null)
  const holo = useRef<THREE.Group>(null)
  const screen = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(SCREEN_W * SS)
    canvas.height = Math.round(SCREEN_H * SS)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = aniso(8)
    return { canvas, tex, g: canvas.getContext('2d')!, slide: -1, lastPaint: -1, glitchAt: 0, turn: 0 }
  }, [])
  const plate = useMemo(() => paintPlate(board.sign), [board])
  const panelMat = useMemo(() => new THREE.MeshBasicMaterial({ map: screen.tex, transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }), [screen])
  const plateMat = useMemo(() => new THREE.MeshBasicMaterial({ map: plate, color: '#e8dccb' }), [plate])
  const accent = useMemo(() => new THREE.Color(board.accent), [board])
  const beamMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: accent, alphaMap: sh.beamAlpha, transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }),
    [sh, accent],
  )
  const lensMat = useMemo(() => new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }), [accent])
  const poolMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: sh.poolTex, color: accent, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    [sh, accent],
  )
  const phase = useMemo(() => (board.x * 7.3 + board.z * 3.1) % HOLD, [board])
  useEffect(
    () => () => {
      screen.tex.dispose()
      plate.dispose()
      panelMat.dispose()
      plateMat.dispose()
      beamMat.dispose()
      lensMat.dispose()
      poolMat.dispose()
    },
    [screen, plate, panelMat, plateMat, beamMat, lensMat, poolMat],
  )
  useEffect(() => {
    // the site's display fonts load lazily: repaint once they are in
    void Promise.all([document.fonts.load('68px "Pirata One"'), document.fonts.load('italic 30px "Cormorant Garamond"')]).then(() => (screen.lastPaint = -1), () => {})
    for (const s of board.slides) imageFor(s.img)
  }, [board, screen])

  useFrame(({ clock }, rawDt) => {
    // built ahead of the walk and hidden (ExploreWarm): paint the first slide once, then rest until the walk starts
    if (screen.slide >= 0 && useExplore.getState().mode === 'off') return
    const dt = Math.min(rawDt, 1 / 20)
    const t = clock.elapsedTime
    const near = useExplore.getState().near === board.id
    const d = Math.hypot(board.x - walk.x, board.z - walk.z)
    // the pane: change slide on the clock, repaint ~10 times a second while someone can see it
    if (d < LIVE_R || screen.slide < 0) {
      const idx = Math.floor((t + phase) / HOLD) % board.slides.length
      if (idx !== screen.slide) {
        screen.slide = idx
        screen.glitchAt = t
        screen.lastPaint = -1
      }
      const glitch = calm ? 0 : Math.max(0, 1 - (t - screen.glitchAt) / 0.28)
      const every = d < NEAR_R ? (glitch > 0 ? 0.07 : 0.14) : glitch > 0 ? 0.14 : 0.5
      // a fresh slide (lastPaint < 0) always paints; otherwise wait a frame if another screen already uploaded
      if (screen.lastPaint < 0 || (t - screen.lastPaint > every && paintedAt !== t)) {
        screen.lastPaint = t
        paintedAt = t
        paintScreen(screen.g, board.slides[idx], { accent: board.accent, name: board.sign, t: calm ? 0 : t, slide: idx, of: board.slides.length, glitch })
        screen.tex.needsUpdate = true
      }
    }
    // the hologram turns to face the visitor (within reason: never to its back), and breathes a little
    if (holo.current) {
      let want = Math.atan2(walk.x - board.x, walk.z - board.z) - board.yaw
      want = Math.atan2(Math.sin(want), Math.cos(want))
      want = THREE.MathUtils.clamp(want, -1.15, 1.15)
      screen.turn = d < 60 ? damp(screen.turn, want, 3.2, dt) : damp(screen.turn, 0, 1.5, dt)
      holo.current.rotation.y = screen.turn
      holo.current.position.y = PANEL_Y + (calm ? 0 : Math.sin(t * 1.3 + phase) * 0.06)
    }
    panelMat.opacity = calm ? 0.96 : 0.9 + 0.06 * Math.sin(t * 9 + phase) * Math.sin(t * 2.3)
    beamMat.opacity = (near ? 0.34 : 0.24) + (calm ? 0 : 0.03 * Math.sin(t * 6 + phase))
    if (marker.current && !calm) {
      marker.current.position.y = PANEL_Y + PANEL_H / 2 + 0.7 + Math.sin(t * 2.2 + phase) * 0.15
      marker.current.rotation.y = t * 1.2
      marker.current.visible = !near
    }
    poolMat.opacity = (near ? 0.8 : 0.45) + (calm ? 0 : Math.sin(t * 5 + phase) * 0.04)
  })

  return (
    <group position={[board.x, BOARD_Y, board.z]} rotation={[0, board.yaw, 0]} userData={{ noSolid: true }}>
      <group scale={S}>
        <mesh geometry={sh.baseGeo} material={sh.stone} />
        <mesh geometry={sh.capGeo} material={sh.brass} />
        <mesh geometry={sh.lensGeo} material={lensMat} />
        <mesh geometry={sh.plateGeo} material={plateMat} position={[0, 0.62, 0.572]} />
        <mesh geometry={sh.beamGeo} material={beamMat} scale={[1, 1, 0.16]} renderOrder={3} />
        <group ref={holo} position={[0, PANEL_Y, 0]}>
          <mesh geometry={sh.panelGeo} material={panelMat} renderOrder={4} />
        </group>
        <mesh ref={marker} geometry={sh.markerGeo} material={lensMat} position={[0, PANEL_Y + PANEL_H / 2 + 0.7, 0]} />
      </group>
      {/* the light spilling onto the ground round the projector */}
      <mesh geometry={sh.poolGeo} material={poolMat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 2.4]} renderOrder={2} />
    </group>
  )
}

/** the footprint the walker cannot enter: just the pedestal, a little generous */
export const KIOSK_HALF = { hx: 1.1, hz: 1.1 }
