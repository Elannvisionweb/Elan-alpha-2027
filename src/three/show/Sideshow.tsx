import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Quality } from '../../lib/device'
import { prefersReducedMotion } from '../../lib/device'
import { PAL, mix, rgba, shade } from '../../lib/palette'
import { sound } from '../../lib/sound'
import { stage } from '../../lib/store'
import { useDisposable } from '../useDisposable'
import { weathered } from '../weathered'
import { WOOD } from './Outside'
import { lure, lureNow } from './puddles'
import { mulberry } from './ringArt'
import { seesOutside } from './Zone'
import { GROUND_Y, OUT_Z } from './state'

/*
 * Props on the midway that notice you: a fortune-teller whose eyes follow your cursor, a high-striker whose
 * bell rings with no one at the hammer, balloons on a fence that turn to watch you, a cage wagon that rattles,
 * a carousel horse lying where it fell. Lit only by the avenue's light and the moon; glows are unlit.
 */

const calm = typeof window !== 'undefined' && prefersReducedMotion()
const IRON = shade(PAL.bg, 1.6)
const BRASS = PAL.metal
const CREAM = mix(PAL.text, '#c9b79a', 0.4)
const nonIdx = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g)))!
/** a geometry with every vertex one colour, so parts in different paints can share one draw */
function tint(g: THREE.BufferGeometry, hex: THREE.ColorRepresentation, k = 1) {
  const c = new THREE.Color(hex).multiplyScalar(k)
  const n = g.attributes.position.count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}
/** merge [geometry, colour] pairs into one vertex-coloured geometry */
const painted = (parts: [THREE.BufferGeometry, THREE.ColorRepresentation, number?][]) => nonIdx(parts.map(([g, c, k]) => tint(g.index ? g.toNonIndexed() : g, c, k)))

/**
 * One lit material for every painted surface on every prop (colours ride on the vertices). Each lit material
 * the renderer switches to re-uploads the scene's lights, and that, not the triangles, is what props cost.
 */
let sharedPaint: THREE.MeshStandardMaterial | null = null
const propPaint = () =>
  (sharedPaint ??= weathered(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide }), { scale: 0.25, mottle: 0.5, chips: 0.25, under: WOOD }))

/** facing the landing camera from (x, z) */
const face = (x: number, z: number) => Math.atan2(0 - x, OUT_Z - z)

/* ────────────────────────────── the fortune-teller ────────────────────────────── */

function signTexture(text: string, w: number, h: number, size: number, fg: string, bg: string) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')!
  const draw = () => {
    x.fillStyle = bg
    x.fillRect(0, 0, w, h)
    x.strokeStyle = BRASS
    x.lineWidth = 6
    x.strokeRect(8, 8, w - 16, h - 16)
    x.fillStyle = fg
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.font = `${size}px "Pirata One", Georgia, serif`
    x.fillText(text, w / 2, h / 2 + 4)
  }
  draw()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  document.fonts?.ready.then(() => {
    draw()
    t.needsUpdate = true
  })
  return t
}

function FortuneTeller({ position }: { position: [number, number, number] }) {
  const res = useDisposable(() => {
    const body = nonIdx([
      new THREE.BoxGeometry(1.3, 1.1, 0.9).translate(0, 0.55, 0),
      new THREE.BoxGeometry(1.46, 0.12, 1.02).translate(0, 1.14, 0),
      new THREE.BoxGeometry(1.46, 0.34, 1.02).translate(0, 2.52, 0),
      new THREE.BoxGeometry(1.2, 0.18, 0.8).translate(0, 2.78, 0),
      // the back of the case
      new THREE.BoxGeometry(1.3, 1.2, 0.04).translate(0, 1.8, -0.43),
    ])
    const trim = nonIdx([
      ...[-0.62, 0.62].flatMap((x) => [-0.42, 0.42].map((z) => new THREE.BoxGeometry(0.05, 1.22, 0.05).translate(x, 1.8, z))),
      new THREE.BoxGeometry(1.5, 0.04, 1.06).translate(0, 2.36, 0),
      new THREE.SphereGeometry(0.1, 8, 6).translate(0, 2.96, 0),
      // the coin slot plate
      new THREE.BoxGeometry(0.3, 0.2, 0.02).translate(0.3, 0.8, 0.46),
    ])
    // inside: a blood-red glow at the back, the figure in its turban, hands on a crystal ball
    const backGeo = new THREE.PlaneGeometry(1.2, 1.1)
    const backMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.signal).multiplyScalar(0.35) })
    const fig = nonIdx([
      new THREE.SphereGeometry(0.2, 16, 12).scale(0.9, 1.1, 0.95).translate(0, 2.0, -0.12),
      // shoulders and arms reaching to the ball
      new THREE.SphereGeometry(0.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 0.6).translate(0, 1.62, -0.15),
      new THREE.CapsuleGeometry(0.06, 0.3, 4, 8).rotateX(1.2).translate(-0.18, 1.45, 0.05),
      new THREE.CapsuleGeometry(0.06, 0.3, 4, 8).rotateX(1.2).translate(0.18, 1.45, 0.05),
    ])
    const turban = painted([[new THREE.TorusGeometry(0.17, 0.08, 8, 16).rotateX(Math.PI / 2).translate(0, 2.17, -0.12), shade('#3b1c4a', 0.8)], [new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.7, 1).translate(0, 2.24, -0.12), shade('#3b1c4a', 0.8)]])
    const ballGeo = new THREE.SphereGeometry(0.15, 16, 12)
    const ballMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.poison).multiplyScalar(1.5), toneMapped: false, transparent: true, opacity: 0.85 })
    const signGeo = new THREE.PlaneGeometry(1.3, 0.3)
    const signMat = new THREE.MeshBasicMaterial({ map: signTexture('YOUR FATE', 512, 118, 84, mix(PAL.text, '#ffd9a0', 0.3), shade(PAL.bg, 1.2)) })
    // the cabinet, its brass and the figure in one draw
    const cabinet = painted([
      [body, shade(PAL.canvasA, 0.5)],
      [trim, BRASS],
      [fig, mix(CREAM, '#8a6a5a', 0.3)],
    ])
    // eyes: a white ball with a glowing iris and pupil on its +z face (one draw each), turned with lookAt
    const eye = painted([
      [new THREE.SphereGeometry(0.04, 12, 8), '#e8e0d0', 0.5],
      [new THREE.CircleGeometry(0.022, 16).translate(0, 0, 0.039), PAL.poison, 2.2],
      [new THREE.CircleGeometry(0.009, 12).translate(0, 0, 0.0405), '#000000'],
    ])
    const eyeMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
    return { cabinet, backGeo, backMat, turban, ballGeo, ballMat, signGeo, signMat, eye, eyeMat }
  })
  const eyeL = useRef<THREE.Mesh>(null)
  const eyeR = useRef<THREE.Mesh>(null)
  const head = useRef<THREE.Group>(null)
  const want = useMemo(() => new THREE.Vector3(), [])
  const look = useMemo(() => new THREE.Vector3(), [])
  const ndc = useMemo(() => new THREE.Vector3(), [])
  const started = useRef(false)
  useFrame(({ camera, clock }, dt) => {
    if (!seesOutside(camera)) return
    // where your cursor is, a few metres out from the lens
    ndc.set(stage.cursorX, -stage.cursorY, 0.5).unproject(camera).sub(camera.position).normalize()
    want.copy(camera.position).addScaledVector(ndc, 6)
    if (!started.current) {
      look.copy(want)
      started.current = true
    }
    // eyes are quick, with a saccade's snap
    look.lerp(want, calm ? 1 : 1 - Math.exp(-dt * 9))
    eyeL.current?.lookAt(look)
    eyeR.current?.lookAt(look)
    // the head follows slowly, and not quite all the way
    const h = head.current
    if (h) {
      h.rotation.y = THREE.MathUtils.damp(h.rotation.y, stage.cursorX * 0.35, 1.5, dt)
      h.rotation.x = THREE.MathUtils.damp(h.rotation.x, stage.cursorY * 0.15, 1.5, dt)
    }
    res.ballMat.opacity = 0.65 + 0.25 * Math.sin(clock.elapsedTime * 1.7)
  })
  return (
    <group position={position} rotation={[0, face(position[0], position[2]), 0]}>
      <mesh geometry={res.cabinet} material={propPaint()} />
      <mesh geometry={res.backGeo} material={res.backMat} position={[0, 1.8, -0.4]} />
      <group ref={head} position={[0, 2.0, -0.12]}>
        <group position={[0, -2.0, 0.12]}>
          <mesh geometry={res.turban} material={propPaint()} />
          <mesh ref={eyeL} geometry={res.eye} material={res.eyeMat} position={[-0.068, 2.03, 0.05]} />
          <mesh ref={eyeR} geometry={res.eye} material={res.eyeMat} position={[0.068, 2.03, 0.05]} />
        </group>
      </group>
      <mesh geometry={res.ballGeo} material={res.ballMat} position={[0, 1.33, 0.18]} />
      <mesh geometry={res.signGeo} material={res.signMat} position={[0, 2.52, 0.515]} />
    </group>
  )
}

/* ────────────────────────────── the high-striker ────────────────────────────── */

const STRIKER_H = 6
const RUNGS = ['HERCULES', 'MONSTER', 'BRUTE', 'MORTAL', 'COWARD', 'CORPSE']

function strikerBoard() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 1024
  const x = c.getContext('2d')!
  const draw = () => {
    x.fillStyle = shade(PAL.canvasB, 0.55)
    x.fillRect(0, 0, 128, 1024)
    RUNGS.forEach((w, i) => {
      const y = 60 + i * 160
      x.fillStyle = i % 2 ? shade(PAL.canvasA, 0.7) : shade(PAL.bg, 1.4)
      x.fillRect(8, y - 50, 112, 100)
      x.save()
      x.translate(64, y)
      x.rotate(-Math.PI / 2)
      x.fillStyle = PAL.text
      x.textAlign = 'center'
      x.textBaseline = 'middle'
      x.font = '44px "Pirata One", Georgia, serif'
      x.fillText(w, 0, 2)
      x.restore()
    })
    const rnd = mulberry(5)
    for (let i = 0; i < 80; i++) {
      x.fillStyle = rgba(PAL.bg, 0.3)
      x.fillRect(rnd() * 128, rnd() * 1024, 2 + rnd() * 10, 1 + rnd() * 3)
    }
  }
  draw()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  document.fonts?.ready.then(() => {
    draw()
    t.needsUpdate = true
  })
  return t
}

function HighStriker({ position }: { position: [number, number, number] }) {
  const N = 12
  const res = useDisposable(() => {
    const frame = painted(
      [
      new THREE.BoxGeometry(1.6, 0.25, 1.2).translate(0, 0.125, 0),
      new THREE.BoxGeometry(0.7, 0.3, 0.7).translate(0, 0.4, 0.3),
      new THREE.BoxGeometry(0.1, STRIKER_H, 0.14).translate(-0.33, STRIKER_H / 2, 0),
      new THREE.BoxGeometry(0.1, STRIKER_H, 0.14).translate(0.33, STRIKER_H / 2, 0),
      // the hammer, leaning on it
      new THREE.CylinderGeometry(0.035, 0.035, 1.3, 6).rotateZ(0.35).translate(0.75, 0.62, 0.35),
      new THREE.BoxGeometry(0.28, 0.16, 0.16).rotateZ(0.35).translate(0.97, 1.22, 0.35),
      new THREE.CylinderGeometry(0.02, 0.02, STRIKER_H - 0.5, 4).translate(0, STRIKER_H / 2, 0.12),
      ].map((g) => [g, WOOD] as [THREE.BufferGeometry, string]),
    )
    const boardGeo = new THREE.PlaneGeometry(0.56, STRIKER_H - 0.6).translate(0, STRIKER_H / 2, 0.02)
    const board = strikerBoard()
    // lit by its own bulbs: the board glows with them
    const boardMat = new THREE.MeshBasicMaterial({ map: board, color: new THREE.Color(0.1, 0.09, 0.08) })
    const bellGeo = new THREE.SphereGeometry(0.26, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, STRIKER_H + 0.05, 0.05)
    // bell and puck glow when struck; unlit, their colour set each frame
    const bellMat = new THREE.MeshBasicMaterial({ color: BRASS, toneMapped: false })
    const puckGeo = new THREE.BoxGeometry(0.16, 0.12, 0.12)
    const puckMat = new THREE.MeshBasicMaterial({ color: shade(PAL.signal, 0.3), toneMapped: false })
    const bulbGeo = new THREE.SphereGeometry(0.05, 6, 4)
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    return { frame, boardGeo, boardMat, bellGeo, bellMat, puckGeo, puckMat, bulbGeo, bulbMat }
  })
  const puck = useRef<THREE.Mesh>(null)
  const bulbs = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const b = bulbs.current
    if (!b) return
    const o = new THREE.Object3D()
    for (let i = 0; i < N * 2; i++) {
      o.position.set(i < N ? -0.42 : 0.42, 0.5 + ((i % N) / (N - 1)) * (STRIKER_H - 0.9), 0.08)
      o.updateMatrix()
      b.setMatrixAt(i, o.matrix)
      b.setColorAt(i, new THREE.Color(0, 0, 0))
    }
    b.instanceMatrix.needsUpdate = true
  }, [res])
  // a swing every few seconds: mostly the bell, sometimes it falls short
  const swing = useRef({ at: 3, top: 1, rang: false })
  const col = useMemo(() => new THREE.Color(), [])
  const warm = useMemo(() => new THREE.Color(PAL.lightCore).lerp(new THREE.Color(PAL.lightHalo), 0.5), [])
  const last = useRef(-1)
  useFrame(({ clock, camera }) => {
    if (!seesOutside(camera)) return
    const t = clock.elapsedTime
    if (t - last.current < 1 / 30) return
    last.current = t
    const s = swing.current
    let h = 0
    let bell = 0
    if (!calm && t > s.at) {
      const e = t - s.at
      const up = 0.55
      if (e < up) h = s.top * (1 - Math.pow(1 - e / up, 3))
      else if (e < up + 1.1) {
        const f = (e - up) / 1.1
        h = s.top * (1 - f * f)
      } else {
        s.at = t + 5 + Math.random() * 6
        s.top = Math.random() < 0.75 ? 1 : 0.45 + Math.random() * 0.35
        s.rang = false
      }
      if (s.top === 1 && e > up * 0.9) {
        bell = Math.max(0, 1 - (e - up * 0.9) / 0.9)
        if (!s.rang) {
          s.rang = true
          sound.bell(0.8)
        }
      }
    }
    if (puck.current) puck.current.position.y = 0.55 + h * (STRIKER_H - 0.75)
    res.bellMat.color.set(BRASS).multiplyScalar(0.12).add(col.copy(warm).multiplyScalar(bell * 2.5))
    res.boardMat.color.setRGB(1, 0.85, 0.7).multiplyScalar((0.1 + 0.6 * h + 1.0 * bell) * (0.3 + 0.7 * stage.lights))
    res.puckMat.color.set(PAL.signal).multiplyScalar(h > 0.02 ? 1.4 : 0.12)
    const b = bulbs.current
    if (!b?.instanceColor) return
    const L = 0.3 + 0.7 * stage.lights
    for (let i = 0; i < N * 2; i++) {
      const r = (i % N) / (N - 1)
      // lit to the height of the puck, everything flashing when the bell goes; idle, a slow lazy crawl
      let k = r <= h + 0.02 && h > 0.02 ? 2.2 : 0.1 + 0.5 * Math.pow(Math.max(0, Math.sin(r * 6 - t * 1.4)), 12)
      if (bell > 0) k = Math.floor(t * 12) % 2 ? 3 * bell : 0.2
      if ((i * 7) % 11 === 3) k *= 0.05
      b.setColorAt(i, col.copy(i % 3 === 0 ? warm : col.set(PAL.signal)).multiplyScalar(k * L))
    }
    b.instanceColor.needsUpdate = true
  })
  return (
    <group position={position} rotation={[0, face(position[0], position[2]), 0]}>
      <mesh geometry={res.frame} material={propPaint()} />
      <mesh geometry={res.boardGeo} material={res.boardMat} />
      <mesh geometry={res.bellGeo} material={res.bellMat} />
      <mesh ref={puck} geometry={res.puckGeo} material={res.puckMat} position={[0, 0.55, 0.14]} />
      <instancedMesh ref={bulbs} args={[res.bulbGeo, res.bulbMat, N * 2]} />
    </group>
  )
}

/* ────────────────────────────── balloons on a fence ────────────────────────────── */

function balloonFace(seed: number) {
  const W = 256
  const H = 128
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  const rnd = mulberry(seed)
  x.fillStyle = '#ffffff'
  x.fillRect(0, 0, W, H)
  // the face sits on the sphere's +z side, which is u = 0.25
  const cx = W * 0.25
  const cy = H * 0.5
  // drawn at 1.7x about the face's centre so it reads from across the road
  x.translate(cx, cy)
  x.scale(1.7, 1.5)
  x.translate(-cx, -cy)
  // hollow eyes with a pin of light in each, one a little lower than the other
  x.fillStyle = '#0a0606'
  const eyeW = 10 + rnd() * 4
  for (const s of [-1, 1]) {
    x.beginPath()
    x.ellipse(cx + s * 15, cy - 8 + (s > 0 ? rnd() * 5 : 0), eyeW * 0.55, eyeW * (1.0 + rnd() * 0.5), s * 0.2, 0, Math.PI * 2)
    x.fill()
  }
  x.fillStyle = '#ffffff'
  for (const s of [-1, 1]) x.fillRect(cx + s * 15 - 1.5, cy - 10, 3, 3)
  // a grin far too wide, full of teeth, stitched at the corners
  x.fillStyle = '#0a0606'
  x.beginPath()
  x.moveTo(cx - 30, cy + 6)
  x.quadraticCurveTo(cx, cy + 34 + rnd() * 6, cx + 30, cy + 4)
  x.quadraticCurveTo(cx, cy + 16, cx - 30, cy + 6)
  x.fill()
  x.fillStyle = '#efe6d6'
  for (let i = -4; i <= 4; i++) {
    const tx = cx + i * 5.5
    x.beginPath()
    x.moveTo(tx - 2.4, cy + 12)
    x.lineTo(tx + 2.4, cy + 12)
    x.lineTo(tx, cy + 18 + (i % 2 ? 2 : 0))
    x.fill()
  }
  x.strokeStyle = '#0a0606'
  x.lineWidth = 1.5
  for (const s of [-1, 1])
    for (let k = 0; k < 3; k++) {
      x.beginPath()
      x.moveTo(cx + s * (31 + k * 3), cy + 1 + k * 2)
      x.lineTo(cx + s * (33 + k * 3), cy + 9 + k * 2)
      x.stroke()
    }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function BalloonFence({ position, n }: { position: [number, number, number]; n: number }) {
  const res = useDisposable(() => {
    const rnd = mulberry(77)
    const len = 4.6
    const pickets: THREE.BufferGeometry[] = []
    for (let i = 0; i < 17; i++) {
      if (i === 5 || i === 12) continue
      const x = -len / 2 + (i / 16) * len
      const lean = i === 9 ? 0.4 : (rnd() - 0.5) * 0.08
      const h = 1.1 - (i === 3 ? 0.4 : 0) + (rnd() - 0.5) * 0.08
      pickets.push(new THREE.BoxGeometry(0.09, h, 0.03).translate(0, h / 2, 0).rotateZ(lean).translate(x, 0, 0))
      pickets.push(new THREE.ConeGeometry(0.065, 0.12, 4).rotateY(Math.PI / 4).translate(0, h + 0.06, 0).rotateZ(lean).translate(x, 0, 0))
    }
    for (const y of [0.3, 0.85]) pickets.push(new THREE.BoxGeometry(len, 0.07, 0.04).translate(0, y, -0.035))
    const fence = painted(pickets.map((g) => [g, CREAM] as [THREE.BufferGeometry, string]))
    const colors = ['#e8e2d6', PAL.canvasA, '#e8e2d6', shade(PAL.canvasA, 1.2), '#e8e2d6', PAL.canvasA, '#e8e2d6']
    const balloons = Array.from({ length: n }, (_, i) => ({
      x: -len / 2 + 0.6 + (i / Math.max(n - 1, 1)) * (len - 1.2),
      h: 1.6 + rnd() * 0.8,
      tie: -len / 2 + 0.4 + rnd() * (len - 0.8),
      color: new THREE.Color(colors[i % colors.length]),
      speed: 0.8 + rnd() * 2,
      phase: rnd() * 10,
      late: rnd() < 0.3,
      yaw: 0,
    }))
    // every balloon in one draw: the same grinning face, each in its own colour
    const geo = nonIdx([new THREE.SphereGeometry(0.36, 20, 14).scale(1, 1.2, 1), new THREE.ConeGeometry(0.05, 0.09, 6).translate(0, -0.47, 0)])
    const face = balloonFace(1)
    // a faint glow of their own (they catch the festoons): enough for the faces to read in the dark
    // a painted sheen (a matcap) instead of real lighting: round, glossy, catching the festoons, and no light upload
    const mc = document.createElement('canvas')
    mc.width = mc.height = 128
    const mx = mc.getContext('2d')!
    const g = mx.createRadialGradient(64, 64, 4, 64, 64, 64)
    g.addColorStop(0, '#5a524c')
    g.addColorStop(0.75, '#2a2420')
    g.addColorStop(1, '#0c0a09')
    mx.fillStyle = g
    mx.fillRect(0, 0, 128, 128)
    const hl = mx.createRadialGradient(44, 40, 0, 44, 40, 22)
    hl.addColorStop(0, 'rgba(255,226,190,0.95)')
    hl.addColorStop(1, 'rgba(255,226,190,0)')
    mx.fillStyle = hl
    mx.fillRect(0, 0, 128, 128)
    const matcap = new THREE.CanvasTexture(mc)
    matcap.colorSpace = THREE.SRGBColorSpace
    const mat = new THREE.MeshMatcapMaterial({ map: face, matcap })
    const strings = new THREE.BufferGeometry()
    strings.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3))
    const stringMat = new THREE.LineBasicMaterial({ color: '#2a2622' })
    return { fence, balloons, geo, mat, strings, stringMat }
  })
  const inst = useRef<THREE.InstancedMesh>(null)
  const root = useRef<THREE.Group>(null)
  const inv = useMemo(() => new THREE.Matrix4(), [])
  const cam = useMemo(() => new THREE.Vector3(), [])
  const o = useMemo(() => new THREE.Object3D(), [])
  useLayoutEffect(() => {
    res.balloons.forEach((b, i) => inst.current?.setColorAt(i, b.color))
  }, [res])
  useFrame(({ camera, clock }, dt) => {
    if (!seesOutside(camera)) return
    const t = calm ? 0 : clock.elapsedTime
    const r = root.current
    const m = inst.current
    if (!r || !m) return
    // the camera in the fence's own space, so each balloon can turn to it
    inv.copy(r.matrixWorld).invert()
    cam.copy(camera.position).applyMatrix4(inv)
    const pos = res.strings.attributes.position as THREE.BufferAttribute
    res.balloons.forEach((b, i) => {
      const bob = Math.sin(t * 0.9 + b.phase) * 0.08
      const sway = Math.sin(t * 0.6 + b.phase) * 0.12
      o.position.set(b.x + sway, b.h + bob, 0)
      let want = Math.atan2(cam.x - o.position.x, cam.z - o.position.z)
      // one or two hold out, looking away, and then turn all at once
      if (b.late && Math.sin(t * 0.21 + b.phase) > 0.55) want += Math.PI * 0.8
      b.yaw = calm ? want : THREE.MathUtils.damp(b.yaw, want, b.late ? 7 : b.speed, dt)
      o.rotation.set(0, b.yaw, sway * 0.4)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      pos.setXYZ(i * 2, b.tie, 0.95, 0)
      pos.setXYZ(i * 2 + 1, o.position.x, o.position.y - 0.5, 0)
    })
    m.instanceMatrix.needsUpdate = true
    pos.needsUpdate = true
  })
  return (
    <group ref={root} position={position} rotation={[0, face(position[0], position[2]), 0]}>
      <mesh geometry={res.fence} material={propPaint()} />
      <lineSegments geometry={res.strings} material={res.stringMat} frustumCulled={false} />
      <instancedMesh ref={inst} args={[res.geo, res.mat, res.balloons.length]} frustumCulled={false} />
    </group>
  )
}

/* ────────────────────────────── the cage wagon ────────────────────────────── */

function wheel(r: number) {
  const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(r, 0.07, 5, 20), new THREE.CylinderGeometry(0.12, 0.12, 0.2, 8).rotateX(Math.PI / 2)]
  for (let i = 0; i < 10; i++) parts.push(new THREE.BoxGeometry(0.05, r, 0.05).translate(0, r / 2, 0).rotateZ((i / 10) * Math.PI * 2))
  return nonIdx(parts)
}

function CageWagon({ position }: { position: [number, number, number] }) {
  const res = useDisposable(() => {
    const L = 5
    const body = nonIdx([
      new THREE.BoxGeometry(L, 0.3, 2.2).translate(0, 1.05, 0),
      new THREE.BoxGeometry(L + 0.4, 0.22, 2.6).translate(0, 3.5, 0),
      new THREE.BoxGeometry(L + 0.1, 0.3, 2.3).translate(0, 3.25, 0),
      // ends and the back wall: closed
      new THREE.BoxGeometry(0.12, 2.1, 2.2).translate(-L / 2, 2.2, 0),
      new THREE.BoxGeometry(0.12, 2.1, 2.2).translate(L / 2, 2.2, 0),
      new THREE.BoxGeometry(L, 2.1, 0.1).translate(0, 2.2, -1.05),
      // shafts for a horse that is long gone
      new THREE.BoxGeometry(2.4, 0.08, 0.08).rotateZ(-0.25).translate(L / 2 + 1.1, 0.5, 0.5),
      new THREE.BoxGeometry(2.4, 0.08, 0.08).rotateZ(-0.25).translate(L / 2 + 1.1, 0.5, -0.5),
    ])
    const innerGeo = new THREE.BoxGeometry(L - 0.2, 2.0, 0.05).translate(0, 2.2, -0.98)
    const bars = painted(Array.from({ length: 15 }, (_, i) => [new THREE.CylinderGeometry(0.035, 0.035, 2.1, 5).translate(-L / 2 + 0.25 + (i / 14) * (L - 0.5), 2.2, 1.05), IRON] as [THREE.BufferGeometry, string]))
    const w = wheel(0.85)
    const wheels = nonIdx([
      w.clone().translate(-1.6, 0.85, 1.2),
      w.clone().translate(1.6, 0.85, 1.2),
      w.clone().translate(-1.6, 0.85, -1.2),
      w.clone().translate(1.6, 0.85, -1.2),
    ])
    const eyeGeo = nonIdx([new THREE.SphereGeometry(0.045, 8, 6).translate(-0.09, 0, 0), new THREE.SphereGeometry(0.045, 8, 6).translate(0.09, 0, 0)])
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffcc33').multiplyScalar(2.5), toneMapped: false })
    const signGeo = new THREE.PlaneGeometry(2.6, 0.32)
    const signMat = new THREE.MeshBasicMaterial({ map: signTexture('DO NOT FEED IT', 640, 80, 58, PAL.text, shade(PAL.canvasA, 0.4)) })
    const hull = painted([
      [body, shade(PAL.canvasA, 0.55)],
      [innerGeo, '#020102'],
      [wheels, IRON],
    ])
    return { hull, bars, eyeGeo, eyeMat, signGeo, signMat }
  })
  const cage = useRef<THREE.Group>(null)
  const barsRef = useRef<THREE.Mesh>(null)
  const eyes = useRef<THREE.Group>(null)
  const rattle = useRef({ at: 2.5, len: 0.9 })
  useFrame(({ clock, camera }) => {
    if (!seesOutside(camera)) return
    const t = clock.elapsedTime
    const r = rattle.current
    let k = 0
    if (!calm && t > r.at) {
      const e = t - r.at
      if (e < r.len) k = Math.sin((e / r.len) * Math.PI)
      else {
        r.at = t + 4 + Math.random() * 5
        r.len = 0.5 + Math.random() * 0.8
      }
    }
    // the lure wakes whatever is in there too
    const lureAge = lureNow() - lure.t0
    if (lureAge > 0.3 && lureAge < 0.9) k = Math.max(k, 0.6)
    const c = cage.current
    if (c) {
      c.rotation.z = Math.sin(t * 47) * 0.012 * k
      c.rotation.x = Math.sin(t * 39 + 1) * 0.008 * k
      c.position.x = Math.sin(t * 53) * 0.03 * k
    }
    if (barsRef.current) barsRef.current.position.z = Math.sin(t * 61) * 0.015 * k
    const e = eyes.current
    if (e) {
      // two eyes in the dark: they blink, and they move when it moves
      const blink = Math.sin(t * 0.7) > 0.97 || calm ? 0 : 1
      e.scale.set(1, Math.max(0.05, blink), 1)
      e.position.x = Math.sin(t * 0.23) * 1.4 + k * Math.sin(t * 9) * 0.2
      e.visible = stage.lights > 0.05 || Math.sin(t * 3) > 0
    }
  })
  return (
    <group position={position} rotation={[0, face(position[0], position[2]) - Math.PI / 2 + 0.55, 0]}>
      <group ref={cage}>
        <mesh geometry={res.hull} material={propPaint()} />
        <mesh ref={barsRef} geometry={res.bars} material={propPaint()} />
        <mesh geometry={res.signGeo} material={res.signMat} position={[0, 3.25, 1.16]} />
        <group ref={eyes} position={[0, 2.5, -0.6]}>
          <mesh geometry={res.eyeGeo} material={res.eyeMat} />
        </group>
      </group>
    </group>
  )
}

/* ────────────────────────────── the fallen carousel horse ────────────────────────────── */

function CarouselHorse({ position }: { position: [number, number, number] }) {
  const res = useDisposable(() => {
    const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 12)
    // built standing, facing +x, then laid on its side
    const body = nonIdx([
      cap(0.3, 0.75).rotateZ(Math.PI / 2).scale(1, 1.05, 0.85).translate(0, 1.3, 0),
      // neck, reaching up and forward, and the head dipped
      cap(0.16, 0.45).rotateZ(-0.7).translate(0.58, 1.68, 0),
      cap(0.13, 0.32).rotateZ(-2.1).translate(0.88, 1.88, 0),
      new THREE.ConeGeometry(0.05, 0.14, 5).translate(0.75, 2.1, 0.06),
      new THREE.ConeGeometry(0.05, 0.14, 5).translate(0.75, 2.1, -0.06),
      // legs mid-gallop: front tucked, back stretched
      cap(0.065, 0.32).rotateZ(0.9).translate(0.45, 0.95, 0.14),
      cap(0.06, 0.28).rotateZ(-0.4).translate(0.62, 0.72, 0.14),
      cap(0.065, 0.32).rotateZ(1.1).translate(0.4, 0.98, -0.14),
      cap(0.06, 0.28).rotateZ(-0.2).translate(0.58, 0.74, -0.14),
      cap(0.075, 0.4).rotateZ(-0.7).translate(-0.5, 0.92, 0.14),
      cap(0.06, 0.34).rotateZ(-1.2).translate(-0.78, 0.68, 0.14),
      cap(0.075, 0.4).rotateZ(-0.5).translate(-0.45, 0.9, -0.14),
      cap(0.06, 0.34).rotateZ(-0.9).translate(-0.66, 0.64, -0.14),
    ])
    const tack = nonIdx([
      // the saddle and its blanket
      new THREE.CylinderGeometry(0.33, 0.33, 0.5, 14, 1, true, Math.PI, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2).translate(-0.05, 1.42, 0),
      new THREE.BoxGeometry(0.42, 0.1, 0.34).translate(-0.05, 1.68, 0),
      // bridle
      new THREE.TorusGeometry(0.13, 0.02, 4, 12).rotateY(Math.PI / 2).translate(0.98, 1.8, 0),
    ])
    // the mane, tail and the snapped brass pole through it
    const brass = nonIdx([
      ...Array.from({ length: 6 }, (_, i) => new THREE.SphereGeometry(0.08, 6, 5).scale(0.6, 1.4, 0.5).rotateZ(-0.7).translate(0.38 + i * 0.075, 1.6 + i * 0.07, 0)),
      new THREE.ConeGeometry(0.09, 0.6, 6).rotateZ(-2.4).translate(-0.62, 1.2, 0),
      new THREE.CylinderGeometry(0.04, 0.04, 1.3, 8).translate(0, 1.85, 0),
      new THREE.CylinderGeometry(0.04, 0.04, 0.6, 8).translate(0, 0.6, 0),
    ])
    const eyeGeo = new THREE.SphereGeometry(0.025, 6, 4)
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.signal).multiplyScalar(1.6), toneMapped: false })
    // the broken length of pole, lying apart
    const pole = painted([[new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8).rotateZ(Math.PI / 2), BRASS]])
    const horse = painted([
      [body, CREAM],
      [tack, shade(PAL.canvasA, 0.8)],
      [brass, BRASS],
    ])
    return { horse, eyeGeo, eyeMat, pole }
  })
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock, camera }) => {
    if (!seesOutside(camera)) return
    // it rocks, just a little, when the lights pass it
    const a = lureNow() - lure.t0
    const k = a > 0 && a < 1.2 ? Math.sin(a * 14) * (1 - a / 1.2) * 0.03 : 0
    if (g.current) g.current.rotation.z = k + (calm ? 0 : Math.sin(clock.elapsedTime * 0.4) * 0.002)
  })
  return (
    <group position={position} rotation={[0, face(position[0], position[2]) + 2.2, 0]}>
      <group ref={g}>
        {/* on its side, head towards the road, the pole snapped short */}
        <group rotation={[Math.PI / 2 - 0.12, 0, 0]} position={[0, 0.32, 0.9]}>
          <mesh geometry={res.horse} material={propPaint()} />
          <mesh geometry={res.eyeGeo} material={res.eyeMat} position={[0.92, 1.92, 0.1]} />
        </group>
      </group>
      <mesh geometry={res.pole} material={propPaint()} position={[-1.2, 0.05, -0.4]} rotation={[0, 0.7, 0]} />
    </group>
  )
}

/* ────────────────────────────── all of them ────────────────────────────── */

export function SideshowProps({ quality }: { quality: Quality }) {
  const G = GROUND_Y
  return (
    <group>
      <FortuneTeller position={[9.6, G, 152]} />
      <CarouselHorse position={[5.4, G, 158.5]} />
      <HighStriker position={[-7.2, G, 159]} />
      <BalloonFence position={[-7.6, G, 154]} n={quality === 'low' ? 4 : 6} />
      <CageWagon position={[34, G, 118]} />
    </group>
  )
}
