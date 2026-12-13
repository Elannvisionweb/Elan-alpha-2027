import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../lib/store'
import art from './art/clown.json'
import { noise, Omen } from './dread'
import { reliefFromImage } from './relief'
import { Instances } from './Instances'
import { STAGE_TOP } from './Stage'
import { useDisposable } from './useDisposable'
import { restyled } from './look'
import { PAL, mix, rgbOf, shade } from '../lib/palette'

/**
 * The box, spring and fittings (not the painted head, tongue or nose, which are the client's art).
 * Restyled: velvet box, signal/interact spring, metal corners, the bulb light in the eyes.
 */
const C = restyled
  ? { box: shade(PAL.curtain, 0.85), scuffDark: rgbOf(shade(PAL.curtain, 0.25)).join(','), scuffLight: rgbOf(shade(PAL.curtain, 1.2)).join(','), edge: shade(PAL.curtain, 0.3), star: PAL.interact, coilA: shade(PAL.signal, 0.8), coilB: PAL.interact, back: shade(PAL.surface, 0.9), pit: PAL.bg, metal: PAL.metal, metalGlow: shade(PAL.metal, 0.3), flap: shade(PAL.curtain, 0.75), coilGlow: shade(PAL.surface, 0.8) }
  : { box: '#8f1a20', scuffDark: '30,4,6', scuffLight: '170,50,50', edge: '#2a0406', star: '#2f7f83', coilA: '#a3141b', coilB: '#3b9c9a', back: '#1a1012', pit: '#0c0304', metal: '#d9a52c', metalGlow: '#4a2c02', flap: '#7f161c', coilGlow: '#2a0a0a' }
/** the burning eyes, linear */
const EYE = restyled ? new THREE.Color(mix(PAL.lightCore, PAL.lightHalo, 0.5)).multiplyScalar(2.4 / Math.max(0.01, ...new THREE.Color(mix(PAL.lightCore, PAL.lightHalo, 0.5)).toArray())) : new THREE.Color(2.4, 2.0, 0.55)

const BOX = 1.08
const HEAD_W = 2.75
const COILS = 6
const SPRING_H = 1.15
/** sits stage left of the drum, clear of the billing text */
export const CLOWN_POS = new THREE.Vector3(-2.75, STAGE_TOP, 1.25)

/** front flap hangs down the box; the others splay out unevenly */
const FLAP_OPEN = [2.75, 2.35, 1.75, 2.45]
const K = HEAD_W / art.head[0]
const headX = (px: number) => (px - art.head[0] / 2) * K
const headY = (py: number) => (art.head[1] / 2 - py) * K

/** Scuffed crimson panel with a torn star, sampled from the illustration's box. */
function boxTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  x.fillStyle = C.box
  x.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 90; i++) {
    x.fillStyle = `rgba(${i % 2 ? C.scuffDark : C.scuffLight},${0.05 + Math.random() * 0.1})`
    x.fillRect(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 50, 2 + Math.random() * 16)
  }
  x.strokeStyle = C.edge
  x.lineWidth = 7
  x.strokeRect(4, 4, 248, 248)
  x.fillStyle = C.star
  x.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const r = i % 2 ? 26 : 62
    x[i ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * r, 128 + Math.sin(a) * r)
  }
  x.closePath()
  x.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** A chunky coil, painted in the illustration's alternating crimson and teal. */
function coilGeometry() {
  const curve = new THREE.CatmullRomCurve3(
    Array.from({ length: COILS * 12 + 1 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2
      return new THREE.Vector3(Math.cos(a) * 0.34, i / (COILS * 12), Math.sin(a) * 0.34)
    }),
  )
  const g = new THREE.TubeGeometry(curve, COILS * 40, 0.075, 8, false)
  const uv = g.attributes.uv as THREE.BufferAttribute
  const colors = new Float32Array(uv.count * 3)
  const red = new THREE.Color(C.coilA)
  const teal = new THREE.Color(C.coilB)
  for (let i = 0; i < uv.count; i++) {
    const c = Math.floor(uv.getX(i) * COILS * 2) % 2 ? teal : red
    colors.set([c.r, c.g, c.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

/**
 * The design's clown as a real jack-in-the-box: a built box with hinged flaps,
 * a working spring, and the painted head sculpted into relief, with its own
 * nose, burning eyes and a tongue that moves. He bursts out when the marquee
 * lands, stays bobbing, lunges every so often, and lunges if you click him.
 */
export function Clown({ head, tongue, shadows }: { head: HTMLImageElement | null; tongue: HTMLImageElement | null; shadows: boolean }) {
  const res = useDisposable(() => {
    const relief = head ? reliefFromImage(head, { width: HEAD_W, inflate: 0.42, dome: 0.34, detail: 0.1, segments: 110 }) : null
    const lick = tongue ? reliefFromImage(tongue, { width: (art.tongue.box[2] * K) as number, inflate: 0.1, dome: 0.05, segments: 20 }) : null
    const faceMat = new THREE.MeshStandardMaterial({ map: relief?.map ?? null, alphaTest: 0.5, roughness: 0.42, emissive: '#ffffff', emissiveMap: relief?.map ?? null, emissiveIntensity: 0.22 })
    const backMat = new THREE.MeshStandardMaterial({ map: relief?.map ?? null, alphaTest: 0.5, roughness: 0.9, side: THREE.BackSide, color: C.back })
    const tongueMat = new THREE.MeshPhysicalMaterial({ map: lick?.map ?? null, alphaTest: 0.5, roughness: 0.3, clearcoat: 0.8, emissive: '#ffffff', emissiveMap: lick?.map ?? null, emissiveIntensity: 0.22 })
    const nose = new THREE.SphereGeometry(1, 28, 20)
    const noseMat = new THREE.MeshPhysicalMaterial({ color: '#a30f18', roughness: 0.22, clearcoat: 1, emissive: '#3a0205', emissiveIntensity: 0.8 })
    const eyeGeo = new THREE.SphereGeometry(1, 14, 10)
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })

    const panel = boxTexture()
    const wall = new THREE.MeshStandardMaterial({ map: panel, roughness: 0.62, emissive: '#ffffff', emissiveMap: panel, emissiveIntensity: 0.1 })
    const pit = new THREE.MeshStandardMaterial({ color: C.pit, roughness: 1 })
    const box = new THREE.BoxGeometry(BOX, BOX, BOX)
    const flap = new THREE.BoxGeometry(BOX, 0.05, BOX * 0.72)
    flap.translate(0, 0, BOX * 0.36)
    const gold = new THREE.MeshStandardMaterial({ color: C.metal, metalness: 0.85, roughness: 0.35, emissive: C.metalGlow, emissiveIntensity: 0.5 })
    const corner = new THREE.BoxGeometry(0.17, 0.17, 0.17)
    const flapMat = new THREE.MeshStandardMaterial({ color: C.flap, roughness: 0.7 })
    const coil = coilGeometry()
    const coilMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25, emissive: C.coilGlow, emissiveIntensity: 0.4 })
    return { relief, lick, faceMat, backMat, tongueMat, nose, noseMat, eyeGeo, eyeMat, panel, wall, pit, box, flap, flapMat, gold, corner, coil, coilMat }
  })

  const spring = useRef<THREE.Group>(null)
  const headGroup = useRef<THREE.Group>(null)
  const lickRef = useRef<THREE.Group>(null)
  const flaps = useRef<(THREE.Group | null)[]>([])
  const pop = useRef(0)
  const lunge = useRef(0)
  const startle = useRef(-100)
  const poked = useRef(false)
  const omen = useMemo(() => new Omen(14, 30, 1.3, 16), [])
  const color = useMemo(() => new THREE.Color(), [])
  const world = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime
    // he springs out as the marquee comes down
    const armed = stage.signDrop > 0.55
    if (armed && pop.current === 0) pop.current = 0.001
    if (armed) pop.current = Math.min(1, pop.current + dt / 1.1)
    const u = pop.current
    const out = u <= 0 ? 0 : 1 - Math.exp(-6 * u) * Math.cos(u * 15)

    if (poked.current) {
      poked.current = false
      startle.current = t
    }
    const p = omen.phase(t, stage.interactive)
    const scare = t - startle.current < 1.1 ? (t - startle.current) / 1.1 : p
    lunge.current = scare >= 0 ? Math.sin(Math.min(scare * 1.6, 1) * Math.PI) * Math.exp(-scare * 1.4) : 0

    const bob = Math.sin(t * 1.5) * 0.03 + (noise(t * 0.6) - 0.5) * 0.05
    const len = Math.max(0.02, out * SPRING_H * (1 + bob + lunge.current * 0.55))
    if (spring.current) spring.current.scale.y = len
    const h = headGroup.current
    if (h) {
      h.position.y = BOX + len + 0.32
      h.position.z = lunge.current * 0.55
      const s = 0.15 + 0.85 * THREE.MathUtils.clamp(out, 0, 1.1)
      h.scale.setScalar(s * (1 + lunge.current * 0.1))
      h.getWorldPosition(world)
      // keeps his face to the audience, a beat behind them
      const want = Math.atan2(camera.position.x - world.x, camera.position.z - world.z) - 0.3
      h.rotation.y = THREE.MathUtils.damp(h.rotation.y, want * 0.75, stage.flicker < 0.35 ? 24 : 1.6, dt)
      h.rotation.z = (noise(t * 0.5 + 9) - 0.5) * 0.16 + Math.sin(t * 6) * lunge.current * 0.12
      h.rotation.x = -lunge.current * 0.16 + stage.cursorY * 0.05
    }
    if (lickRef.current) {
      lickRef.current.rotation.x = 0.1 + Math.sin(t * 2.3) * 0.1 + lunge.current * 0.5
      lickRef.current.rotation.z = Math.sin(t * 1.7) * 0.12
    }
    flaps.current.forEach((f, i) => {
      if (!f) return
      const open = THREE.MathUtils.clamp(out, 0, 1)
      f.rotation.x = open * (FLAP_OPEN[i] + Math.sin(t * 0.8 + i) * 0.03)
    })
    // the eyes hold their light when everything else dies
    const dark = 1 - stage.flicker
    const e = THREE.MathUtils.clamp(stage.lights * 0.8 + dark * 2.2 + lunge.current * 2, 0, 3.4)
    res.eyeMat.color.copy(color.copy(EYE)).multiplyScalar(e)
    res.faceMat.emissiveIntensity = (0.1 + 0.16 * stage.lights) * stage.flicker
    res.tongueMat.emissiveIntensity = res.faceMat.emissiveIntensity
  })

  const c = BOX / 2 - 0.06
  const corners: [number, number, number][] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * c, BOX / 2 + y * c, z * c] as [number, number, number])))
  const [noseX, noseY, noseR] = art.nose
  const noseZ = 0.72
  const tb = art.tongue.box
  const tongueH = res.lick?.height ?? 0

  const startleHim = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 8 || !stage.interactive) return
    e.stopPropagation()
    poked.current = true
  }

  return (
    <group position={CLOWN_POS} rotation={[0, 0.34, 0]}>
      <mesh geometry={res.box} material={[res.wall, res.wall, res.pit, res.wall, res.wall, res.wall]} position={[0, BOX / 2, 0]} castShadow={shadows} receiveShadow />
      <Instances geometry={res.corner} material={res.gold} items={corners.map((p) => ({ p }))} />
      {[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a, i) => (
        <group key={a} rotation={[0, a, 0]}>
          <group position={[0, BOX, BOX / 2]} ref={(el) => void (flaps.current[i] = el)} rotation={[0, 0, 0]}>
            <group rotation={[0, Math.PI, 0]}>
              <mesh geometry={res.flap} material={res.flapMat} />
            </group>
          </group>
        </group>
      ))}
      <group ref={spring} position={[0, BOX - 0.05, 0]}>
        <mesh geometry={res.coil} material={res.coilMat} />
      </group>
      <group ref={headGroup} position={[0, BOX + 1, 0]}>
        {res.relief && (
          <group position={[0, 0.5, -0.1]} onClick={startleHim}>
            <mesh geometry={res.relief.geometry} material={res.faceMat} />
            <mesh geometry={res.relief.geometry} material={res.backMat} />
            <mesh geometry={res.nose} material={res.noseMat} position={[headX(noseX), headY(noseY), noseZ]} scale={[noseR * K * 1.5, noseR * K * 1.5, noseR * K * 1.2]} />
            {art.eyes.map(([x, y], i) => (
              <mesh key={i} geometry={res.eyeGeo} material={res.eyeMat} position={[headX(x), headY(y), noseZ - 0.09]} scale={[0.07, 0.036, 0.03]} rotation={[0, 0, i ? 0.3 : -0.3]} />
            ))}
            {res.lick && (
              <group ref={lickRef} position={[headX(tb[0] + tb[2] / 2), headY(tb[1]), noseZ - 0.1]}>
                <mesh geometry={res.lick.geometry} material={res.tongueMat} position={[0, -tongueH / 2, 0]} />
              </group>
            )}
          </group>
        )}
      </group>
    </group>
  )
}
