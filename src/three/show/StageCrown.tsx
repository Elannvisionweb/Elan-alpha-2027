import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../../lib/store'
import { useDisposable } from '../useDisposable'
import { restyled } from '../look'
import { PAL, mix, rgbOf, shade } from '../../lib/palette'
import { show } from './state'
import { windy } from './wind'
import { aniso } from '../../lib/device'

const CROWN_R = 3.7
const LAMPS = 48
const CHASE = 140

/** restyled: canvas stripes, velvet, trim and bulbs from the palette's roles; the gilt look keeps its own */
const C = restyled
  ? { stripeA: PAL.canvasA, stripeB: PAL.canvasB, stain: rgbOf(shade(PAL.bg, 1)).join(','), stainEdge: rgbOf(shade(PAL.surface, 1)).join(','), velvet: shade(PAL.curtain, 0.8), trim: shade(PAL.metal, 0.6) }
  : { stripeA: '#9c1220', stripeB: '#cfc4ae', stain: '40,24,14', stainEdge: '60,36,20', velvet: '#6e0c16', trim: '#5a4c30' }
/** bulb colours, linear, over-bright for bloom: the crown's lamps, the ring rim's chase and its every-fifth accent bulb */
const LAMP = restyled ? new THREE.Color(mix(PAL.lightCore, PAL.lightHalo, 0.4)).multiplyScalar(1.6) : new THREE.Color(1.6, 0.95, 0.42)
const RIM_BULB = restyled ? new THREE.Color(mix(PAL.lightCore, PAL.lightHalo, 0.4)).multiplyScalar(1.5) : new THREE.Color(1.5, 0.88, 0.38)
const RIM_ACCENT = restyled ? new THREE.Color(PAL.interact).multiplyScalar(1.5) : RIM_BULB

function stripes() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 256
  const x = c.getContext('2d')!
  for (let i = 0; i < 16; i++) {
    x.fillStyle = i % 2 ? C.stripeA : C.stripeB
    x.fillRect(i * 64, 0, 65, 256)
  }
  const g = x.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, 'rgba(0,0,0,.55)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 1024, 256)
  // years of damp: tide marks and soot running down the gores
  const rnd = mulberry(7)
  for (let i = 0; i < 26; i++) {
    const cx = rnd() * 1024
    const cy = rnd() * 256
    const r = 10 + rnd() * 50
    const s = x.createRadialGradient(cx, cy, 0, cx, cy, r)
    s.addColorStop(0, `rgba(${C.stain},.42)`)
    s.addColorStop(0.7, `rgba(${C.stain},.22)`)
    s.addColorStop(0.75, `rgba(${C.stainEdge},.38)`)
    s.addColorStop(1, `rgba(${C.stain},0)`)
    x.fillStyle = s
    x.beginPath()
    x.ellipse(cx, cy, r, r * (0.6 + rnd() * 0.8), rnd() * 3, 0, Math.PI * 2)
    x.fill()
  }
  // rips: cut right through (the material alpha-tests them away)
  x.globalCompositeOperation = 'destination-out'
  x.fillStyle = '#000'
  for (let i = 0; i < 7; i++) {
    const cx = rnd() * 1024
    const cy = 120 + rnd() * 130
    x.beginPath()
    x.moveTo(cx, cy)
    for (let k = 0; k < 9; k++) x.lineTo(cx + (rnd() - 0.5) * 70, cy + (rnd() - 0.3) * 60)
    x.closePath()
    x.fill()
  }
  x.globalCompositeOperation = 'source-over'
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso(8)
  return t
}

function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** lamps on the crown that have burnt out, and the one that cannot decide */
const DEAD = new Set([3, 4, 17, 29, 30, 41])
const STUTTER = 22

function profile(pts: [number, number][], seg: number) {
  return new THREE.LatheGeometry(new THREE.CatmullRomCurve3(pts.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'catmullrom', 0.2).getPoints(pts.length * 8).map((p) => new THREE.Vector2(p.x, p.y)), seg)
}

/** A carousel's crown on top of the mast: striped canvas, a scalloped valance, tassels, and a ring of lamps that chase. */
export function StageCrown({ y }: { y: number }) {
  const res = useDisposable(() => {
    const map = stripes()
    const canvas = windy(new THREE.MeshStandardMaterial({ map, roughness: 0.85, side: THREE.DoubleSide, alphaTest: 0.5 }), 0.05, 0.9)
    const roof = profile([[CROWN_R + 0.05, 0], [CROWN_R - 0.2, 0.32], [3.0, 1.1], [1.6, 2.3], [0.5, 3.0], [0.14, 3.25]], 96)
    const valance = new THREE.CylinderGeometry(CROWN_R + 0.02, CROWN_R + 0.02, 0.8, 192, 4, true)
    const vp = valance.attributes.position as THREE.BufferAttribute
    // a ragged valance: scallops of different lengths, two torn away to a stub
    const tear = mulberry(31)
    const depth = Array.from({ length: 24 }, (_, k) => (k === 5 || k === 16 ? 0.1 : 0.55 + tear() * 0.6))
    for (let i = 0; i < vp.count; i++) {
      if (vp.getY(i) > -0.39) continue
      const a = Math.atan2(vp.getX(i), vp.getZ(i))
      const k = Math.floor(((a / (Math.PI * 2) + 1) % 1) * 24)
      vp.setY(i, -0.12 - 0.34 * Math.abs(Math.sin(a * 12)) * depth[k] - (tear() < 0.08 ? 0.18 : 0))
    }
    valance.computeVertexNormals()
    const velvet = windy(new THREE.MeshStandardMaterial({ color: C.velvet, roughness: 0.7, side: THREE.DoubleSide }), 0.09, 1.3, true)
    const gold = new THREE.MeshStandardMaterial({ color: C.trim, roughness: 0.6, metalness: 0.5 })
    const rim = new THREE.TorusGeometry(CROWN_R + 0.06, 0.07, 10, 160)
    const finial = profile([[0.34, 0], [0.4, 0.12], [0.18, 0.3], [0.3, 0.62], [0.12, 0.92], [0.04, 1.6], [0.01, 1.9]], 32)
    const tassel = new THREE.ConeGeometry(0.07, 0.34, 8)
    const lamp = new THREE.SphereGeometry(0.075, 10, 8)
    const lampMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    return { map, canvas, roof, valance, velvet, gold, rim, finial, tassel, lamp, lampMat }
  })

  const crownLamps = useRef<THREE.InstancedMesh>(null)
  const tassels = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    const m = crownLamps.current!
    for (let i = 0; i < LAMPS; i++) {
      const a = (i / LAMPS) * Math.PI * 2
      o.position.set(Math.sin(a) * (CROWN_R + 0.14), -0.02, Math.cos(a) * (CROWN_R + 0.14))
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, new THREE.Color(0, 0, 0))
    }
    m.instanceMatrix.needsUpdate = true
    const t = tassels.current!
    for (let i = 0; i < 24; i++) {
      const a = ((i + 0.5) / 24) * Math.PI * 2
      o.position.set(Math.sin(a) * CROWN_R, -0.62, Math.cos(a) * CROWN_R)
      o.rotation.set(Math.PI, 0, 0)
      o.updateMatrix()
      t.setMatrixAt(i, o.matrix)
    }
    t.instanceMatrix.needsUpdate = true
  }, [])

  const tmp = useMemo(() => new THREE.Color(), [])
  const last = useRef(-1)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (t - last.current < 1 / 30) return
    last.current = t
    const m = crownLamps.current
    if (!m?.instanceColor) return
    const k = stage.lights * (0.3 + 0.7 * stage.flicker) * (1 - show.beat.outro * 0.5) * (1 - 0.9 * show.cut)
    for (let i = 0; i < LAMPS; i++) {
      let on = (Math.floor(t * 6) + i) % 4 === 0 ? 1 : 0.32
      if (DEAD.has(i)) on = 0.02
      else if (i === STUTTER) on *= Math.sin(t * 37) * Math.sin(t * 5.3) > 0.2 ? 1 : 0.05
      m.setColorAt(i, tmp.copy(LAMP).multiplyScalar(k * on))
    }
    m.instanceColor.needsUpdate = true
  })

  return (
    <group position={[0, y, 0]}>
      <mesh geometry={res.roof} material={res.canvas} />
      <mesh geometry={res.valance} material={res.velvet} position={[0, -0.2, 0]} />
      <mesh geometry={res.rim} material={res.gold} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={res.finial} material={res.gold} position={[0, 3.2, 0]} />
      <instancedMesh ref={tassels} args={[res.tassel, res.gold, 24]} />
      <instancedMesh ref={crownLamps} args={[res.lamp, res.lampMat, LAMPS]} frustumCulled={false} />
    </group>
  )
}

/** Bulbs set into the deck's gilt lip. They chase with the turning stage, faster as it moves. */
export function ChaseLights({ radius, y }: { radius: number; y: number }) {
  const res = useDisposable(() => ({ geo: new THREE.SphereGeometry(0.055, 8, 6), mat: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }) }))
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    const m = ref.current!
    for (let i = 0; i < CHASE; i++) {
      const a = (i / CHASE) * Math.PI * 2
      o.position.set(Math.sin(a) * radius, y, Math.cos(a) * radius)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, new THREE.Color(0, 0, 0))
    }
    m.instanceMatrix.needsUpdate = true
  }, [radius, y])
  const st = useRef({ phase: 0, angle: 0, last: -1 })
  const tmp = useMemo(() => new THREE.Color(), [])
  useFrame(({ clock }, dt) => {
    const s = st.current
    const t = clock.elapsedTime
    const speed = Math.abs(show.angle - s.angle) / Math.max(dt, 1 / 120)
    s.angle = show.angle
    s.phase += dt * (1.2 + Math.min(14, speed * 40))
    if (t - s.last < 1 / 30) return
    s.last = t
    const m = ref.current
    if (!m?.instanceColor) return
    const k = stage.lights * (0.3 + 0.7 * stage.flicker) * (1 - 0.9 * show.cut)
    for (let i = 0; i < CHASE; i++) {
      const w = 0.5 + 0.5 * Math.cos((i / CHASE) * Math.PI * 2 * 14 - s.phase)
      const v = k * (0.16 + 0.84 * w * w * w)
      m.setColorAt(i, tmp.copy(i % 5 === 4 ? RIM_ACCENT : RIM_BULB).multiplyScalar(v))
    }
    m.instanceColor.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[res.geo, res.mat, CHASE]} frustumCulled={false} />
}
