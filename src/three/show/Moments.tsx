import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion } from '../../lib/device'
import { stage } from '../../lib/store'
import { PAL, mix, rgba, shade } from '../../lib/palette'
import { useDisposable } from '../useDisposable'
import { LANDING_R } from './layout'
import { CAM_START_Z, GROUND_Y, rakeY, show } from './state'
import { OUTSIDE_LIGHT } from './Zone'

/**
 * One balloon (the palette's hot accent) on a string, drifting *up* the aisle towards the visitor, against the draught,
 * while everything else drifts the other way. It passes them just before the ring.
 */
export function RedBalloon() {
  const res = useDisposable(() => {
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const a = t * Math.PI
      // a balloon: fuller at the top, pinched to the knot
      pts.push(new THREE.Vector2(Math.sin(a) * 0.32 * (0.75 + 0.25 * t), -Math.cos(a) * 0.4 - 0.05 * (1 - t)))
    }
    pts.push(new THREE.Vector2(0.03, -0.47), new THREE.Vector2(0, -0.49))
    const skin = new THREE.LatheGeometry(pts.reverse(), 28)
    const mat = new THREE.MeshStandardMaterial({ color: PAL.hot, roughness: 0.28, metalness: 0, emissive: shade(PAL.hot, 0.22), emissiveIntensity: 0.6 })
    const string = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 16 }, (_, i) => new THREE.Vector3(Math.sin(i * 0.9) * 0.03, -0.5 - i * 0.09, 0)))
    const line = new THREE.LineBasicMaterial({ color: mix(PAL.text, PAL.metal, 0.4), transparent: true, opacity: 0.6 })
    return { skin, mat, string, line }
  })
  const group = useRef<THREE.Group>(null)
  const calm = useMemo(() => prefersReducedMotion(), [])
  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const t = clock.elapsedTime
    const a = show.beat.aisle
    // it sets off from the ring end as the walk begins and is past the camera by the time it ends
    const z = THREE.MathUtils.lerp(22, CAM_START_Z + 4, Math.min(1, a * 1.15))
    g.visible = a > 0.02 && a < 0.92 && stage.lights > 0.2
    g.position.set(Math.sin(t * 0.4) * 0.5 + 0.9, rakeY(z) + 2.4 + (calm ? 0 : Math.sin(t * 0.9) * 0.15), z)
    g.rotation.z = calm ? 0 : Math.sin(t * 0.7) * 0.12
  })
  return (
    <group ref={group} visible={false}>
      <mesh geometry={res.skin} material={res.mat} />
      <line>
        <primitive object={res.string} attach="geometry" />
        <primitive object={res.line} attach="material" />
      </line>
    </group>
  )
}

/** Fluorescent paint that only shows under the blacklight: writing and handprints, drawn once. */
function uvPaint(text: string, hands: number, w = 1024, h = 512) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')!
  x.shadowColor = rgba(PAL.lightHalo, 1)
  x.shadowBlur = 24
  x.fillStyle = rgba(mix(PAL.lightHalo, PAL.lightCore, 0.4), 0.95)
  x.font = `${Math.round(h * 0.42)}px "Pirata One", Georgia, serif`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.fillText(text, w / 2, h / 2)
  // drips running from the letters
  for (let i = 0; i < 18; i++) {
    const dx = w * 0.15 + Math.random() * w * 0.7
    x.fillRect(dx, h * 0.62, 3, Math.random() * h * 0.3)
  }
  // handprints: a palm and four fingers, smeared
  for (let k = 0; k < hands; k++) {
    const hx = (k + 0.5) * (w / hands) + (Math.random() - 0.5) * 60
    const hy = h * (0.15 + Math.random() * 0.7)
    x.save()
    x.translate(hx, hy)
    x.rotate((Math.random() - 0.5) * 0.8)
    x.globalAlpha = 0.55
    x.beginPath()
    x.ellipse(0, 0, 26, 32, 0, 0, Math.PI * 2)
    x.fill()
    for (let f = 0; f < 4; f++) {
      x.beginPath()
      x.ellipse(-21 + f * 14, -50, 6, 18, (f - 1.5) * 0.12, 0, Math.PI * 2)
      x.fill()
    }
    x.beginPath()
    x.ellipse(32, -6, 6, 14, 0.9, 0, Math.PI * 2)
    x.fill()
    x.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const DECALS: { text: string; hands: number; p: [number, number, number]; r: number; s: [number, number] }[] = [
  // across the ring curtain, where the performers come in
  // handprints climbing the ring curb: real paint on a real surface (floating words read as a glitch)
  { text: '', hands: 6, p: [0, 3.0, 11.3], r: 0, s: [6, 2.2] },
]

/**
 * Paint that the house lights hide: when the lights die it is what is left, glowing ultraviolet.
 */
export function UvPaint() {
  const res = useDisposable(() => {
    const geo = new THREE.PlaneGeometry(1, 1)
    const mats = DECALS.map(
      (d) =>
        new THREE.MeshBasicMaterial({
          map: uvPaint(d.text, d.hands),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
          fog: false,
          side: THREE.DoubleSide,
        }),
    )
    return { geo, mats }
  })
  useFrame(() => {
    // dark house, bright paint; it also fades up for the outro, when the bulbs die one by one
    const dark = Math.max(1 - stage.flicker, (1 - stage.lights) * 0.8, show.beat.outro, show.cut * 0.85)
    const k = Math.min(1, Math.max(0, dark - 0.1) * 1.6)
    res.mats.forEach((m) => (m.opacity = k * 0.9))
  })
  return (
    <>
      {DECALS.map((d, i) => (
        <mesh key={i} geometry={res.geo} material={res.mats[i]} position={d.p} rotation={[0, d.r, 0]} scale={[d.s[0], d.s[1], 1]} renderOrder={7} />
      ))}
    </>
  )
}

/** Gas lamps on the landing: the palette's lamp light on the midway. */
export function GasLamps() {
  // among the stalls, which now stand out on the midway (see StageScene: the Midway group)
  const y = GROUND_Y + 3.2
  const z = LANDING_R + 63
  return (
    <>
      <pointLight layers={OUTSIDE_LIGHT} position={[-9, y, z]} color={PAL.lightHalo} intensity={45} distance={16} decay={2} />
      <pointLight layers={OUTSIDE_LIGHT} position={[12, y, z]} color={PAL.lightHalo} intensity={45} distance={16} decay={2} />
    </>
  )
}
