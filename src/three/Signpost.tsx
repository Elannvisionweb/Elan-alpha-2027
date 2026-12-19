import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { TicketId } from '../data/pages/home'
import { countdown } from '../lib/countdown'
import { stage, useApp } from '../lib/store'
import art from './art/signpost.json'
import { flicker, noise, Omen } from './dread'
import { STAGE_TOP } from './Stage'
import { useDisposable } from './useDisposable'
import { restyled } from './look'
import { PAL, mix, rgba, shade } from '../lib/palette'
import { aniso } from '../lib/device'

/** world units per pixel of the signpost artwork */
const K = 5 / (art.crop[1] - art.parts.board.bbox[1])
const CROP_W = art.crop[0] * K
const CROP_H = art.crop[1] * K
const POST_X = art.post[0] * K
const POST_R = (art.post[1] / 2) * K
/** just over the top arrow (ABOUT), for the post without its board */
const POST_TOP = CROP_H - art.parts.about.bbox[1] * K + 0.22
/** where the post stands; the camera leans towards it when a sign is opened */
export const SIGN_POS = new THREE.Vector3(4.7, STAGE_TOP, 1.05)
export const SIGN_ROT = -0.2

type PartId = keyof typeof art.parts

/** the marquee board with the "25 DAYS TO GO" countdown on top of the post: taken off, the arrows stand alone */
const SHOW_BOARD = false
const PARTS: { id: PartId; depth: number; side: string; z: number; ticket?: TicketId }[] = [
  ...(SHOW_BOARD ? [{ id: 'board' as PartId, depth: 0.2, side: restyled ? PAL.metal : '#a8741f', z: 0.26 }] : []),
  { id: 'about', depth: 0.3, side: restyled ? shade(PAL.signal, 0.5) : '#1d5a60', z: 0.3, ticket: 'about' },
  { id: 'theme', depth: 0.16, side: restyled ? PAL.surface : '#242426', z: 0.26, ticket: 'theme' },
  { id: 'pronite', depth: 0.16, side: restyled ? PAL.surface : '#242426', z: 0.26, ticket: 'pronite' },
]

/** marquee bulbs at full power: [painted-yellow bulbs, painted-red bulbs] */
const norm = (hex: string, k: number) => {
  const c = new THREE.Color(hex)
  return c.multiplyScalar(k / Math.max(c.r, c.g, c.b, 1e-4))
}
const BULBS = restyled
  ? [norm(mix(PAL.lightCore, PAL.lightHalo, 0.45), 2.6), norm(PAL.interact, 2.5)]
  : [new THREE.Color().setRGB(2.6, 1.75, 0.6), new THREE.Color().setRGB(2.5, 0.28, 0.2)]

const GOTHIC = '"Gothic Digits", "Pirata One"'
const toX = (px: number) => px * K - POST_X
const toY = (py: number) => CROP_H - py * K

function partGeometry(id: PartId, depth: number) {
  const part = art.parts[id]
  const pt = ([x, y]: number[]) => new THREE.Vector2(toX(x), toY(y))
  const shape = new THREE.Shape(part.outer.map(pt))
  shape.holes = (part.holes as number[][][]).map((h) => new THREE.Path(h.map(pt)))
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.012, bevelSegments: 2 })
  // the painted face keeps its artwork exactly where it was drawn
  const pos = g.attributes.position as THREE.BufferAttribute
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + POST_X) / CROP_W, pos.getY(i) / CROP_H)
  return g
}

/** The artwork on a canvas, with the live countdown lettered onto the purple panel. */
function paintBoard(ctx: CanvasRenderingContext2D, img: HTMLImageElement) {
  const { width: w, height: h } = ctx.canvas
  ctx.clearRect(0, 0, w, h)
  ctx.drawImage(img, 0, 0, w, h)
  const s = w / art.crop[0]
  if (!SHOW_BOARD) return
  const { big, small } = countdown()
  const cx = 255 * s
  const cy = 181 * s
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = restyled ? PAL.text : '#ecd2bc'
  ctx.shadowColor = restyled ? rgba(PAL.bg, 0.75) : 'rgba(20,0,30,.75)'
  ctx.shadowOffsetX = 3 * s
  ctx.shadowOffsetY = 3 * s
  const fit = (text: string, size: number, max: number) => {
    ctx.font = `${size}px ${GOTHIC}`
    const over = ctx.measureText(text).width / max
    if (over > 1) ctx.font = `${size / over}px ${GOTHIC}`
  }
  if (small) {
    fit(big, 104 * s, 215 * s)
    ctx.fillText(big, cx, cy - 34 * s)
    fit(small, 62 * s, 245 * s)
    ctx.fillText(small, cx, cy + 46 * s)
  } else {
    fit(big, 76 * s, 245 * s)
    ctx.fillText(big, cx, cy)
  }
  ctx.shadowColor = 'transparent'
}

/** Over a live sign the pointer stops saying DRAG. */
function setPointer(on: boolean) {
  const hero = document.getElementById('top')
  if (!hero) return
  if (on) hero.setAttribute('data-cursor', 'hover')
  else hero.removeAttribute('data-cursor')
  hero.style.cursor = on ? 'pointer' : ''
}

/**
 * The design's signpost as a real object: a brass post with the marquee board,
 * two arrows and the pointing hand bolted on as thick, separately swinging signs,
 * and real bulbs sitting on every painted one. Clicking a sign opens its ticket.
 */
export function Signpost({ image, shadows }: { image: HTMLImageElement | null; shadows: boolean }) {
  const res = useDisposable(() => {
    const canvas = document.createElement('canvas')
    canvas.width = image?.naturalWidth || 1070
    canvas.height = image?.naturalHeight || 1654
    const ctx = canvas.getContext('2d')!
    if (image) paintBoard(ctx, image)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = aniso(8)
    const parts = PARTS.map((p) => {
      const mat = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.8, roughness: 0.5, metalness: 0.12, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.3 })
      const side = new THREE.MeshStandardMaterial({ color: p.side, roughness: 0.45, metalness: 0.5 })
      return { ...p, geo: partGeometry(p.id, p.depth), mat, side }
    })
    const postH = SHOW_BOARD ? 4.65 : POST_TOP
    const post = new THREE.CylinderGeometry(POST_R, POST_R * 1.08, postH, 24)
    post.translate(0, postH / 2, 0)
    // with the board gone the post ends in a brass ball just over the top arrow
    const finial = new THREE.SphereGeometry(POST_R * 1.9, 20, 14)
    finial.translate(0, postH + POST_R * 1.2, 0)
    const brass = restyled
      ? new THREE.MeshStandardMaterial({ color: PAL.metal, metalness: 0.75, roughness: 0.38, emissive: shade(PAL.metal, 0.2), emissiveIntensity: 0.5 })
      : new THREE.MeshStandardMaterial({ color: '#c88a2c', metalness: 0.75, roughness: 0.38, emissive: '#3a2004', emissiveIntensity: 0.5 })
    const foot = new THREE.CylinderGeometry(0.5, 0.62, 0.16, 24)
    const collar = new THREE.TorusGeometry(POST_R * 1.15, 0.026, 8, 24)
    const iron = new THREE.MeshStandardMaterial({ color: restyled ? mix(PAL.surface, PAL.metal, 0.15) : '#17110f', roughness: 0.55, metalness: 0.8 })
    const bulbGeo = new THREE.SphereGeometry(5.2 * K, 10, 8)
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    return { canvas, ctx, map, parts, post, finial, brass, foot, collar, iron, bulbGeo, bulbMat }
  })

  // the number changes at midnight, whether or not the page has been reloaded
  useEffect(() => {
    if (!image) return
    let shown = countdown().big
    const id = window.setInterval(() => {
      if (countdown().big === shown) return
      shown = countdown().big
      paintBoard(res.ctx, image)
      res.map.needsUpdate = true
    }, 60_000)
    return () => window.clearInterval(id)
  }, [image, res])

  const groups = useRef<(THREE.Group | null)[]>([])
  const bulbRefs = useRef<(THREE.InstancedMesh | null)[]>([])
  const hover = useRef<number[]>(PARTS.map(() => 0))
  const hovered = useRef(-1)
  const invite = useMemo(() => new Omen(7, 15, 1.4, 9), [])
  const color = useMemo(() => new THREE.Color(), [])
  const m4 = useMemo(() => new THREE.Matrix4(), [])

  useLayoutEffect(() => {
    PARTS.forEach((p, pi) => {
      const m = bulbRefs.current[pi]
      if (!m) return
      art.parts[p.id].bulbs.forEach((b, i) => {
        m.setMatrixAt(i, m4.makeTranslation(toX(b[0] as number), toY(b[1] as number), p.depth + 0.03))
      })
      m.instanceMatrix.needsUpdate = true
    })
  }, [m4])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const p = invite.phase(t, stage.interactive)
    const power = THREE.MathUtils.clamp(stage.lights, 0, 1) * (0.08 + 0.92 * stage.flicker)
    res.parts.forEach((part, i) => {
      const g = groups.current[i]
      if (!g) return
      hover.current[i] = THREE.MathUtils.damp(hover.current[i], hovered.current === i ? 1 : 0, 7, dt)
      const h = hover.current[i]
      // each sign hangs loose on the post; the arrows beckon now and then, and swing out when you reach for them
      const creak = (noise(t * 0.3 + i * 4.1) - 0.5) * 0.09
      const beckon = part.ticket === 'about' && p >= 0 ? Math.sin(p * Math.PI * 4) * (1 - p) * 0.22 : 0
      // the hand keeps turning to point at you
      const point = part.id === 'theme' ? stage.cursorX * 0.2 : 0
      g.rotation.y = creak + beckon + point - h * 0.32
      g.position.y = h * 0.035
      part.mat.emissiveIntensity = (0.24 + 0.26 * stage.lights + h * 0.5) * (0.25 + 0.75 * stage.flicker)

      const m = bulbRefs.current[i]
      if (!m) return
      const bulbs = art.parts[part.id].bulbs
      const speed = 3.2 + h * 9
      for (let n = 0; n < bulbs.length; n++) {
        const yellow = bulbs[n][2] === 'y'
        const chase = 0.5 + 0.5 * Math.sin(n * 0.9 - t * speed)
        const k = power * (0.3 + 0.85 * chase * chase) * (n % 23 === 7 ? flicker(n, t) : 1) * (1 + h * 0.4)
        m.setColorAt(n, color.copy(BULBS[yellow ? 0 : 1]).multiplyScalar(k))
      }
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    })
  })

  const handlers = (i: number, ticket?: TicketId) =>
    ticket
      ? {
          onPointerOver: (e: ThreeEvent<PointerEvent>) => {
            e.stopPropagation()
            if (!stage.interactive) return
            hovered.current = i
            setPointer(true)
          },
          onPointerOut: () => {
            hovered.current = -1
            setPointer(false)
          },
          onClick: (e: ThreeEvent<MouseEvent>) => {
            // a drag across the stage is not a click on the sign
            if (e.delta > 8 || !stage.interactive || stage.show > 0.015) return
            e.stopPropagation()
            useApp.getState().openTicket(ticket)
          },
        }
      : {}

  return (
    <group position={SIGN_POS} rotation={[0, SIGN_ROT, 0]}>
      <mesh geometry={res.post} material={res.brass} castShadow={shadows} />
      {!SHOW_BOARD && <mesh geometry={res.finial} material={res.brass} />}
      <mesh geometry={res.foot} material={res.iron} position={[0, 0.08, 0]} castShadow={shadows} receiveShadow />
      {res.parts.map((part, i) => {
        const b = art.parts[part.id].bulbs
        return (
          <group key={part.id} ref={(el) => void (groups.current[i] = el)}>
            <mesh geometry={part.geo} material={[part.mat, part.side]} position={[0, 0, part.z - part.depth]} {...handlers(i, part.ticket)} />
            {b.length > 0 && (
              <group position={[0, 0, part.z - part.depth]}>
                <instancedMesh ref={(el) => void (bulbRefs.current[i] = el)} args={[res.bulbGeo, res.bulbMat, b.length]} frustumCulled={false} />
              </group>
            )}
            <mesh geometry={res.collar} material={res.brass} position={[0, toY((art.parts[part.id].bbox[1] + art.parts[part.id].bbox[3]) / 2), 0]} rotation={[Math.PI / 2, 0, 0]} />
          </group>
        )
      })}
    </group>
  )
}
