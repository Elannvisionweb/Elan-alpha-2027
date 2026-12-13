import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../lib/store'
import { noise } from './dread'
import { STAGE_TOP } from './Stage'
import { useDisposable } from './useDisposable'
import { restyled } from './look'
import { PAL } from '../lib/palette'

/* ───────────────────────── a clown, cut from darkness ───────────────────────── */

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 70, 4, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,0.9)')
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

function clownShapes() {
  const shapes: THREE.Shape[] = []
  const poly = (pts: [number, number][]) => {
    const s = new THREE.Shape()
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)))
    s.closePath()
    shapes.push(s)
  }
  const circle = (x: number, y: number, r: number) => {
    const s = new THREE.Shape()
    s.absarc(x, y, r, 0, Math.PI * 2, false)
    shapes.push(s)
  }
  // a narrow, too-tall body
  poly([[-0.36, 0], [0.36, 0], [0.27, 0.95], [0.25, 1.3], [-0.25, 1.3], [-0.27, 0.95]])
  // arms that hang far too low
  poly([[-0.3, 1.28], [-0.22, 1.25], [-0.36, 0.2], [-0.45, 0.24]])
  poly([[0.3, 1.28], [0.22, 1.25], [0.36, 0.2], [0.45, 0.24]])
  // fingers
  for (const s of [-1, 1]) for (let f = 0; f < 3; f++) poly([[s * (0.36 + f * 0.035), 0.24], [s * (0.39 + f * 0.035), 0.24], [s * (0.37 + f * 0.04), 0.06], [s * (0.35 + f * 0.04), 0.07]])
  // ruff
  const ruff: [number, number][] = []
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    const r = i % 2 ? 0.2 : 0.33
    ruff.push([Math.cos(a) * r * 1.15, 1.37 + Math.sin(a) * r * 0.42])
  }
  poly(ruff)
  // head, tilted hat, pompom
  circle(0, 1.63, 0.19)
  poly([[-0.17, 1.76], [0.16, 1.8], [0.3, 2.3], [0.26, 2.31]])
  circle(0.3, 2.33, 0.06)
  return shapes
}

type Haunt = {
  id: string
  pos: [number, number, number]
  rotY: number
  scale: number
  mask: 'porcelain' | 'jester'
  /** is the visitor looking from an angle that reveals this spot? */
  seen: () => boolean
  /** turn the head to face the camera once it is fully there */
  turns?: boolean
  /** hang from strings like a marionette */
  hangs?: boolean
  /** the light in the air behind it */
  glow: string
}

const HAUNTS: Haunt[] = [
  // upstage left, between the elephant and the rocking chair — found by looking from the right
  { id: 'wing-left', pos: [-4.75, STAGE_TOP, -2.3], rotY: 0.45, scale: 1.3, mask: 'porcelain', seen: () => stage.look > 0.35, turns: true, glow: restyled ? PAL.hot : '#c01820' },
  // stage-right corner, past the lantern — found by looking from the left
  { id: 'wing-right', pos: [6.85, STAGE_TOP, 0.95], rotY: -0.55, scale: 1.35, mask: 'jester', seen: () => stage.look < -0.35, turns: true, glow: restyled ? PAL.fill : '#5c7498' },
  // a marionette hanging up in the fly — only when you crouch and look up
  { id: 'fly', pos: [-5.35, 6.35, -2.6], rotY: 0.3, scale: 0.95, mask: 'porcelain', seen: () => stage.pitch < -0.3, hangs: true, glow: restyled ? PAL.fill : '#5c7498' },
  // peering over the cloud flats behind the drum — only when you rise and look down onto the stage
  { id: 'peeker', pos: [-1.75, STAGE_TOP, -3.3], rotY: 0.15, scale: 1.0, mask: 'jester', seen: () => stage.pitch > 0.3, turns: true, glow: restyled ? PAL.signal : '#b01418' },
]

/**
 * Figures in the dark. Each stands where only a particular camera angle can
 * see it; when you find that angle, sometimes — not always — it is there. It
 * fades in, and the moment you move or the lights stutter, it is simply gone.
 * One at a time, with long, uneven gaps.
 */
export function Apparitions({ porcelain, jester }: { porcelain: THREE.Texture | null; jester: THREE.Texture | null }) {
  const res = useDisposable(() => {
    const body = new THREE.ExtrudeGeometry(clownShapes(), { depth: 0.2, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 10 })
    body.translate(0, 0, -0.1)
    // masks a size too big for the heads they sit on
    const face = new THREE.PlaneGeometry(0.5, 0.66)
    const string = new THREE.CylinderGeometry(0.004, 0.004, 1, 3)
    const mats = HAUNTS.map((h) => ({
      // near-black but lit: the red and moon keys catch the edges, so it reads as a solid form
      body: new THREE.MeshStandardMaterial({ color: '#070506', roughness: 0.85, metalness: 0.1, transparent: true, opacity: 0 }),
      face: new THREE.MeshStandardMaterial({
        map: h.mask === 'porcelain' ? porcelain : jester,
        color: '#cfc6b4',
        emissive: '#ffffff',
        emissiveMap: h.mask === 'porcelain' ? porcelain : jester,
        emissiveIntensity: 0.12,
        roughness: 0.4,
        transparent: true,
        alphaTest: 0.05,
        opacity: 0,
        depthWrite: false,
      }),
    }))
    const stringMat = new THREE.MeshBasicMaterial({ color: '#2a2622', transparent: true, opacity: 0 })
    const glowTex = glowTexture()
    const glowGeo = new THREE.PlaneGeometry(3.4, 4.2)
    // over-bright on purpose: additive light hanging in the haze, so the figure reads as a silhouette against it
    const glows = HAUNTS.map((h) => new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(h.glow).multiplyScalar(2.4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
    return { body, face, string, mats, stringMat, glowTex, glowGeo, glows }
  })

  const groups = useRef<(THREE.Group | null)[]>([])
  const heads = useRef<(THREE.Group | null)[]>([])
  const state = useMemo(() => ({ active: -1, start: 0, hold: 0, nextAt: 14, lastLook: 0, lastPitch: 0 }), [])
  if (import.meta.env.DEV) Object.assign((window as unknown as { __elan: object }).__elan ?? {}, { haunt: state })
  const world = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime
    const s = state
    // how fast is the visitor moving the camera? a quick look makes things vanish
    const moving = (Math.abs(stage.look - s.lastLook) + Math.abs(stage.pitch - s.lastPitch)) / Math.max(dt, 1e-3)
    s.lastLook = stage.look
    s.lastPitch = stage.pitch

    if (s.active < 0 && stage.interactive && t > s.nextAt) {
      const candidates = HAUNTS.map((h, i) => (h.seen() ? i : -1)).filter((i) => i >= 0)
      // restrained: even when the angle is right, it is only sometimes there
      if (candidates.length && Math.random() < dt * 0.35) {
        s.active = candidates[Math.floor(Math.random() * candidates.length)]
        s.start = t
        s.hold = 1.6 + Math.random() * 2.6
      }
    }

    let opacity = 0
    if (s.active >= 0) {
      const h = HAUNTS[s.active]
      const age = t - s.start
      const gone = !h.seen() || moving > 2.2 || stage.flicker < 0.3 || age > 1.1 + s.hold
      if (gone) {
        // no fade out. it is just not there any more
        s.active = -1
        s.nextAt = t + 7 + Math.random() * 12
      } else {
        opacity = THREE.MathUtils.smoothstep(age, 0, 1.1) * (0.85 + 0.15 * noise(t * 7))
      }
    }

    HAUNTS.forEach((h, i) => {
      const m = res.mats[i]
      const o = i === s.active ? opacity : 0
      m.body.opacity = o
      m.face.opacity = o
      m.face.emissiveIntensity = 0.1 + 0.8 * o
      res.glows[i].opacity = o
      const g = groups.current[i]
      if (g) g.visible = o > 0.003
      if (!g || !g.visible) return
      if (h.hangs) {
        // marionette: hangs limp, rotating slowly on its strings
        g.rotation.y = h.rotY + (noise(t * 0.3) - 0.5) * 0.8
        g.rotation.z = (noise(t * 0.5 + 3) - 0.5) * 0.12
      }
      const head = heads.current[i]
      if (head && h.turns) {
        head.getWorldPosition(world)
        const want = Math.atan2(camera.position.x - world.x, camera.position.z - world.z) - g.rotation.y
        // the head only starts to turn once it is fully there — then far too far
        const turning = THREE.MathUtils.smoothstep(t - s.start, 1.0, 2.6)
        head.rotation.y = THREE.MathUtils.lerp(0, THREE.MathUtils.euclideanModulo(want + Math.PI, Math.PI * 2) - Math.PI, turning)
        head.rotation.z = turning * 0.35
      }
    })
    stringMatOpacity(res.stringMat, s.active >= 0 && HAUNTS[s.active].hangs ? opacity : 0)
  })

  return (
    <group>
      {HAUNTS.map((h, i) => (
        <group key={h.id} ref={(el) => void (groups.current[i] = el)} position={h.pos} rotation={[0, h.rotY, 0]} scale={h.scale} visible={false}>
          <mesh geometry={res.glowGeo} material={res.glows[i]} position={[0, 1.2, -0.9]} renderOrder={1} />
          <mesh geometry={res.body} material={res.mats[i].body} renderOrder={2} />
          {/* the head pivots on its own, so a mask can turn where the body does not */}
          <group ref={(el) => void (heads.current[i] = el)} position={[0, 1.63, 0]}>
            <mesh geometry={res.face} material={res.mats[i].face} position={[0, 0.04, 0.14]} renderOrder={3} />
          </group>
          {h.hangs &&
            [-0.4, 0, 0.4].map((x) => (
              <mesh key={x} geometry={res.string} material={res.stringMat} position={[x, 2.4 + 2.4, 0]} scale={[1, 4.8, 1]} />
            ))}
        </group>
      ))}
    </group>
  )
}

function stringMatOpacity(m: THREE.MeshBasicMaterial, o: number) {
  m.opacity = o * 0.8
}

/* ───────────────────────── hidden writing in the wings ───────────────────────── */

/** Scrawled on the inside walls of the wings: you only find it from a steep angle, or with the follow-spot. */
export function wingScrawl(lines: [string, number, number, number, string][], seed = 1) {
  const W = 512
  const H = 1024
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#0b0708'
  ctx.fillRect(0, 0, W, H)
  // water stains
  let s = seed * 9301
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 30; i++) {
    const x = rnd() * W
    const y = rnd() * H
    const r = 30 + rnd() * 120
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, 'rgba(30,20,16,0.6)')
    g.addColorStop(1, 'rgba(30,20,16,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // emissive layer is drawn separately so only the paint glimmers
  const e = document.createElement('canvas')
  e.width = W
  e.height = H
  const ex = e.getContext('2d')!
  for (const [text, x, y, size, color] of lines) {
    for (const k of [ctx, ex]) {
      k.save()
      k.translate(x, y)
      k.rotate((rnd() - 0.5) * 0.12)
      k.font = `${size}px Creepster, Impact, sans-serif`
      k.fillStyle = color
      k.globalAlpha = k === ex ? 0.55 : 0.85
      k.fillText(text, 0, 0)
      // runs
      if (color.startsWith('#7') || color.startsWith('#8')) {
        k.fillRect(rnd() * size * 3, 4, 3, 20 + rnd() * 60)
        k.fillRect(rnd() * size * 4, 4, 2, 10 + rnd() * 40)
      }
      k.restore()
    }
  }
  // handprints and tally marks
  for (const k of [ctx, ex]) {
    k.fillStyle = '#5a0a0e'
    k.globalAlpha = k === ex ? 0.4 : 0.8
    for (let i = 0; i < 3; i++) {
      const x = 80 + rnd() * 340
      const y = 640 + rnd() * 300
      k.beginPath()
      k.ellipse(x, y, 26, 32, 0, 0, Math.PI * 2)
      k.fill()
      for (let f = 0; f < 5; f++) {
        const a = -Math.PI / 2 + (f - 2) * 0.32
        k.save()
        k.translate(x + Math.cos(a) * 30, y + Math.sin(a) * 34)
        k.rotate(a + Math.PI / 2)
        k.fillRect(-5, -34, 10, 34)
        k.restore()
      }
    }
    k.globalAlpha = k === ex ? 0.3 : 0.7
    k.fillStyle = '#b8b0a0'
    for (let g = 0; g < 7; g++) for (let m = 0; m < 5; m++) k.fillRect(60 + g * 52 + m * 8, 120 + (g % 3) * 6, 3, 44)
  }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const emissive = new THREE.CanvasTexture(e)
  emissive.colorSpace = THREE.SRGBColorSpace
  return { map, emissive }
}

/* ───────────────────────── haze hanging in the house ───────────────────────── */

const hazeFrag = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  void main() {
    vec2 p = vUv * vec2(6.0, 3.0) + vec2(uTime * 0.02, -uTime * 0.008);
    float n = noise(p) * 0.6 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 - 1.3) * 0.1;
    float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x) * smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
    float a = smoothstep(0.3, 0.8, n) * edge * uOpacity;
    gl_FragColor = vec4(uColor * a, a);
  }
`
const hazeVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

/**
 * Two drifting veils of haze hung across the house, between the audience and
 * the stage. As the camera moves they slide against the stage behind them,
 * which is what sells depth in the air rather than a filter on the screen.
 */
export function HouseHaze() {
  const res = useDisposable(() => {
    const geo = new THREE.PlaneGeometry(1, 1)
    const mats = [0, 1].map(
      (i) =>
        new THREE.ShaderMaterial({
          vertexShader: hazeVert,
          fragmentShader: hazeFrag,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: { value: i * 40 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color(i ? (restyled ? PAL.curtain : '#3a1416') : '#2c3442') } },
        }),
    )
    return { geo, mats }
  })
  useFrame((_, dt) => {
    res.mats.forEach((m, i) => {
      m.uniforms.uTime.value += dt * (1 + i * 0.4)
      m.uniforms.uOpacity.value = (0.3 + 0.7 * stage.lights) * (0.5 + 0.5 * stage.flicker) * (1 - stage.scroll) * (i ? 0.5 : 0.65)
    })
  })
  return (
    <>
      <mesh geometry={res.geo} material={res.mats[0]} position={[0, 5.5, 6.7]} scale={[26, 11, 1]} renderOrder={4} />
      <mesh geometry={res.geo} material={res.mats[1]} position={[0, 4.2, 3.4]} scale={[20, 7, 1]} renderOrder={4} />
    </>
  )
}
