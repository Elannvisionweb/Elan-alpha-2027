import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../lib/store'
import { noise, Omen } from './dread'
import { reliefFromImage } from './relief'
import { STAGE_TOP } from './Stage'
import { fibreNoise, lace, spiralBall } from './textures'
import { useDisposable } from './useDisposable'

/* ───────────────────────── crescent moon with a face profile ───────────────────────── */

function crescentShape() {
  const R = 1.6
  const a0 = THREE.MathUtils.degToRad(112)
  const s = new THREE.Shape()
  s.moveTo(Math.cos(a0) * R, Math.sin(a0) * R)
  s.absarc(0, 0, R, a0, -a0, true)
  // inner edge, bottom tip → top tip: chin, lips, nose, brow, forehead
  const inner = [
    [-0.2, -1.25], [0.12, -0.95], [0.22, -0.74], [0.1, -0.6], [0.24, -0.5], [0.13, -0.42],
    [0.26, -0.35], [0.14, -0.28], [0.3, -0.18], [-0.02, -0.06], [0.3, 0.2], [0.4, 0.33],
    [0.27, 0.47], [0.26, 0.72], [0.08, 1.05], [-0.25, 1.36], [Math.cos(a0) * R, Math.sin(a0) * R],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  s.splineThru(inner)
  return s
}

function eightPointStar(r: number, inner = 0.22) {
  const s = new THREE.Shape()
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 2
    const rr = i % 2 ? r * inner : r * (i % 4 === 0 ? 1 : 0.62)
    const x = Math.cos(a) * rr
    const y = Math.sin(a) * rr
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  return s
}

const STARS: { p: [number, number, number]; s: number }[] = [
  { p: [3.0, 4.95, -2.1], s: 0.42 },
  { p: [4.95, 4.3, -2.2], s: 0.3 },
  { p: [-6.0, 7.7, -2.9], s: 0.32 },
  { p: [-2.4, 7.55, -3.3], s: 0.36 },
  { p: [1.9, 7.85, -3.4], s: 0.3 },
  { p: [-2.9, 5.0, -2.3], s: 0.24 },
  { p: [-1.1, 6.6, -3.9], s: 0.22 },
]

function HangingMoonAndStars() {
  const res = useDisposable(() => {
    const bump = fibreNoise(256, 61)
    bump.repeat.set(1.4, 1.4)
    const moonGeo = new THREE.ExtrudeGeometry(crescentShape(), { depth: 0.3, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.16, bevelSegments: 5, curveSegments: 40 })
    moonGeo.center()
    const moonMat = new THREE.MeshStandardMaterial({ color: '#d9ccae', roughness: 0.92, bumpMap: bump, bumpScale: 2.2 })
    const starGeo = new THREE.ExtrudeGeometry(eightPointStar(1), { depth: 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.05, bevelSegments: 2 })
    starGeo.center()
    const gold = new THREE.MeshStandardMaterial({ color: '#d6b064', metalness: 1, roughness: 0.28, emissive: '#3a2400', emissiveIntensity: 0.3 })
    const wire = new THREE.MeshBasicMaterial({ color: '#2a2622' })
    const wireGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 4)
    return { bump, moonGeo, moonMat, starGeo, gold, wire, wireGeo }
  })
  const moon = useRef<THREE.Group>(null)
  const stars = useRef<THREE.Group>(null)

  const spin = useMemo(() => ({ omen: new Omen(10, 26, 2.4, 14), which: 0, base: 0 }), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    // the moon creaks: held still, then a small uneven lurch
    if (moon.current) moon.current.rotation.z = (Math.floor(t * 0.7) % 2 ? 1 : -1) * 0.01 + (noise(t * 0.6) - 0.5) * 0.05
    const p = spin.omen.phase(t)
    if (p === 0) {
      spin.which = Math.floor(Math.random() * STARS.length)
      spin.base = stars.current?.children[spin.which].rotation.y ?? 0
    }
    stars.current?.children.forEach((c, i) => {
      if (p >= 0 && i === spin.which) {
        // whips round several times, then stops dead — no settling, no swing
        c.rotation.y = spin.base + Math.PI * 2 * 3 * (1 - Math.pow(1 - p, 3))
      } else {
        c.rotation.y = (noise(t * 0.25 + i * 3.3) - 0.5) * 0.9
      }
      c.position.y = STARS[i].p[1] + (noise(t * 0.4 + i * 5.1) - 0.5) * 0.08
    })
  })

  const top = 10.6
  return (
    <group>
      <group ref={moon} position={[-1.15, 4.95, -3.0]} scale={0.62}>
        <mesh geometry={res.moonGeo} material={res.moonMat} rotation={[0, -0.2, 0.05]} castShadow />
        {[-0.75, 0.85].map((x, i) => {
          const y0 = i === 0 ? 1.45 : 0.9
          const len = (top - 4.95) / 0.62 - y0
          return <mesh key={x} geometry={res.wireGeo} material={res.wire} position={[x, y0 + len / 2, 0]} scale={[1, len, 1]} />
        })}
      </group>
      <group ref={stars}>
        {STARS.map(({ p, s }, i) => (
          <group key={i} position={p}>
            <mesh geometry={res.starGeo} material={res.gold} scale={s} />
            <mesh geometry={res.wireGeo} material={res.wire} position={[0, (top - p[1]) / 2 + s * 0.9, 0]} scale={[1, top - p[1], 1]} />
          </group>
        ))}
      </group>
    </group>
  )
}

/* ───────────────────────── sunburst backdrop (after the collage) ───────────────────────── */

const burstVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const burstFrag = /* glsl */ `
  uniform float uTime;
  uniform float uLight;
  uniform vec2 uSize;
  uniform vec2 uCenter;
  uniform vec3 uA;
  uniform vec3 uB;
  uniform vec3 uDark;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  void main() {
    vec2 p = (vUv - 0.5) * uSize - uCenter;
    float r = length(p);
    float ang = atan(p.y, p.x) + uTime * 0.025;
    float rays = smoothstep(0.42, 0.58, abs(fract(ang / 6.28318 * 30.0) - 0.5) * 2.0);
    vec3 col = mix(uA, uB, rays);
    // aged paper: grain + creases
    float g = hash(floor(vUv * vec2(900.0, 450.0)));
    col *= 0.86 + 0.14 * g;
    col *= 0.9 + 0.1 * sin(vUv.x * 40.0 + sin(vUv.y * 13.0) * 3.0);
    float fall = 1.0 - smoothstep(1.2, 8.5, r);
    float pool = 1.0 - smoothstep(0.5, 6.0, r);
    vec3 outCol = mix(uDark, col, pool * pool * (0.1 + 0.9 * uLight));
    // water damage and soot creeping up from the floor
    float stain = smoothstep(0.55, 0.0, vUv.y) * (0.5 + 0.5 * sin(vUv.x * 23.0 + sin(vUv.x * 7.0) * 3.0));
    outCol *= 1.0 - stain * 0.6;
    outCol *= 0.48;
    outCol += vec3(0.7, 0.06, 0.04) * pow(1.0 - smoothstep(0.0, 3.6, r), 2.0) * 0.16 * uLight;
    gl_FragColor = vec4(outCol, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function Sunburst() {
  const res = useDisposable(() => {
    const size = new THREE.Vector2(24, 12)
    const geo = new THREE.PlaneGeometry(size.x, size.y)
    const mat = new THREE.ShaderMaterial({
      vertexShader: burstVert,
      fragmentShader: burstFrag,
      uniforms: {
        uTime: { value: 0 },
        uLight: { value: 0 },
        uSize: { value: size },
        uCenter: { value: new THREE.Vector2(0, -1.6) },
        uA: { value: new THREE.Color('#2a0b0a') },
        uB: { value: new THREE.Color('#5c4e3c') },
        uDark: { value: new THREE.Color('#030102') },
      },
    })
    return { geo, mat }
  })
  useFrame(({ clock }) => {
    res.mat.uniforms.uTime.value = clock.elapsedTime
    res.mat.uniforms.uLight.value = stage.lights * (0.2 + 0.8 * stage.flicker)
  })
  return <mesh geometry={res.geo} material={res.mat} position={[0, 5.2, -4.5]} />
}

/* ───────────────────────── lace cloud flats ───────────────────────── */

function cloudShape(width: number, bump: number, height: number, phase: number) {
  const s = new THREE.Shape()
  s.moveTo(-width / 2, 0)
  const n = Math.round(width / (bump * 1.6))
  const step = width / n
  s.lineTo(-width / 2, height * 0.6)
  for (let i = 0; i < n; i++) {
    const x0 = -width / 2 + i * step
    const h = height * (0.75 + 0.25 * Math.sin(i * 1.3 + phase))
    s.bezierCurveTo(x0, h + bump * 0.9, x0 + step, h + bump * 0.9, x0 + step, height * 0.6)
  }
  s.lineTo(width / 2, 0)
  s.lineTo(-width / 2, 0)
  return s
}

function LaceClouds() {
  const res = useDisposable(() => {
    const tex = lace()
    tex.repeat.set(0.34, 0.6)
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, color: '#c2b6a8', side: THREE.DoubleSide })
    const ex = { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 16 }
    const back = new THREE.ExtrudeGeometry(cloudShape(15, 0.9, 1.3, 0), ex)
    const mid = new THREE.ExtrudeGeometry(cloudShape(14, 0.7, 0.95, 2), ex)
    const front = new THREE.ExtrudeGeometry(cloudShape(13.5, 0.55, 0.6, 4), ex)
    return { tex, mat, back, mid, front }
  })
  return (
    <group position={[0, STAGE_TOP - 0.05, 0]}>
      <mesh geometry={res.back} material={res.mat} position={[0.4, 0, -4.1]} receiveShadow />
      <mesh geometry={res.mid} material={res.mat} position={[-0.6, 0, -3.55]} receiveShadow />
      <mesh geometry={res.front} material={res.mat} position={[0.3, 0, -3.0]} receiveShadow />
    </group>
  )
}

/* ───────────────────────── clown mask on a striped pedestal ───────────────────────── */

function ruffGeometry() {
  const geo = new THREE.TorusGeometry(0.6, 0.16, 16, 160)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const ang = Math.atan2(v.y, v.x)
    const pleat = 1 + 0.22 * Math.sin(ang * 26)
    const radial = Math.hypot(v.x, v.y)
    const centre = 0.6
    const off = (radial - centre) * pleat + centre
    v.x = Math.cos(ang) * off
    v.y = Math.sin(ang) * off
    v.z *= pleat
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  geo.rotateX(Math.PI / 2)
  return geo
}

/** A plane bent into a shallow face-shaped shell; planar UVs keep the painted mask undistorted. */
function curvedMask(w: number, h: number, depth: number) {
  const geo = new THREE.PlaneGeometry(w, h, 36, 44)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (w / 2)
    const y = pos.getY(i) / (h / 2)
    // a faint ridge down the brow and nose
    const ridge = 0.2 * Math.exp(-(x * x) / 0.02) * Math.max(0, 1 - Math.abs(y + 0.1))
    pos.setZ(i, -depth * (x * x * 0.85 + y * y * 0.35) + ridge * depth)
  }
  geo.computeVertexNormals()
  return geo
}

function robeGeometry() {
  // tall cloak: narrow at the neck, flaring to the floor
  const pts = [
    [0.01, 2.36], [0.2, 2.34], [0.24, 2.2], [0.3, 1.9], [0.38, 1.4], [0.5, 0.8], [0.68, 0.25], [0.78, 0.02], [0.01, 0.0],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  return new THREE.LatheGeometry(pts, 40)
}

/**
 * A tall figure in a black robe wearing the cracked porcelain mask. Its head
 * turns, slowly, to follow the visitor; when the lights stutter it snaps to
 * face them with a crooked tilt.
 */
function PorcelainFigure({ map, shadows }: { map: THREE.Texture | null; shadows: boolean }) {
  const res = useDisposable(() => {
    const robe = robeGeometry()
    const cloth = new THREE.MeshPhysicalMaterial({ color: '#0b0809', roughness: 0.85, sheen: 1, sheenColor: new THREE.Color('#4a1015'), sheenRoughness: 0.5 })
    const ruff = ruffGeometry()
    const ruffMat = new THREE.MeshStandardMaterial({ color: '#2a0a0d', roughness: 0.7, side: THREE.DoubleSide })
    const hood = new THREE.SphereGeometry(0.36, 32, 24)
    const hoodPoint = new THREE.ConeGeometry(0.3, 1.1, 24, 1, true)
    hoodPoint.translate(0, 0.55, 0)
    const relief = map ? reliefFromImage(map.image as HTMLImageElement, { width: 0.66, inflate: 0.1, dome: 0.12, detail: 0.07, cutDarkBelow: 0.36, holeRegion: [0.15, 0.3, 0.85, 0.55] }) : null
    const mask = relief?.geometry ?? curvedMask(0.6, 0.83, 0.16)
    const maskMat = new THREE.MeshStandardMaterial({ map: relief?.map ?? null, alphaTest: 0.45, roughness: 0.32, side: THREE.FrontSide, color: map ? '#f2ece0' : '#e9e2d4' })
    const maskBack = new THREE.MeshStandardMaterial({ map: relief?.map ?? null, alphaTest: 0.45, roughness: 0.9, side: THREE.BackSide, color: '#140d0c' })
    // a black void behind the eye holes
    const void_ = new THREE.MeshBasicMaterial({ color: '#000000' })
    const voidGeo = new THREE.SphereGeometry(0.26, 20, 14)
    return { robe, cloth, ruff, ruffMat, hood, hoodPoint, mask, maskMat, maskBack, void_, voidGeo, relief }
  })
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const world = useMemo(() => new THREE.Vector3(), [])
  const tilt = useRef(0)
  useFrame(({ camera, clock }, dt) => {
    const h = head.current
    if (!h || !body.current) return
    h.getWorldPosition(world)
    // yaw toward the camera (relative to the body), plus a lazy lean toward the cursor
    const toCam = Math.atan2(camera.position.x - world.x, camera.position.z - world.z) - body.current.rotation.y
    const dark = stage.flicker < 0.35
    const want = toCam + (dark ? 0 : stage.cursorX * 0.35)
    h.rotation.y = THREE.MathUtils.damp(h.rotation.y, want, dark ? 30 : 1.1, dt)
    if (dark) tilt.current = 0.38
    tilt.current = THREE.MathUtils.damp(tilt.current, 0.06 * Math.sin(clock.elapsedTime * 0.5), 0.35, dt)
    h.rotation.z = tilt.current
    h.rotation.x = THREE.MathUtils.damp(h.rotation.x, stage.cursorY * 0.15, 1.2, dt)
  })
  return (
    <group ref={body} position={[2.75, STAGE_TOP, -2.0]} rotation={[0, -0.25, 0]} scale={1.12}>
      <mesh geometry={res.robe} material={res.cloth} castShadow={shadows} receiveShadow />
      <mesh geometry={res.ruff} material={res.ruffMat} position={[0, 2.34, 0]} scale={[0.75, 0.9, 0.75]} />
      <group ref={head} position={[0, 2.82, 0]}>
        <mesh geometry={res.hood} material={res.cloth} scale={[1, 1.15, 1]} position={[0, 0, -0.08]} />
        <mesh geometry={res.hoodPoint} material={res.cloth} position={[0, 0.25, -0.18]} rotation={[-0.55, 0, 0.1]} />
        <mesh geometry={res.voidGeo} material={res.void_} position={[0, 0.02, 0.12]} scale={[1, 1.15, 0.5]} />
        <group position={[0, -0.02, 0.2]}>
          <mesh geometry={res.mask} material={res.maskMat} castShadow={shadows} />
          <mesh geometry={res.mask} material={res.maskBack} />
        </group>
      </group>
    </group>
  )
}

/** The grinning Venetian jester, hung over stage left on wires. */
function HangingJesterMask({ map }: { map: THREE.Texture | null }) {
  const res = useDisposable(() => {
    const w = 2.1
    const relief = map ? reliefFromImage(map.image as HTMLImageElement, { width: w, inflate: 0.32, dome: 0.16, detail: 0.14, cutDarkBelow: 0.12, holeRegion: [0.3, 0.42, 0.72, 0.82] }) : null
    const h = relief?.height ?? w * (668 / 536)
    const geo = relief?.geometry ?? curvedMask(w, h, 0.12)
    const mat = new THREE.MeshStandardMaterial({ map: relief?.map ?? map, alphaTest: 0.4, roughness: 0.42, metalness: 0.2, emissive: '#ffffff', emissiveMap: relief?.map ?? map, emissiveIntensity: 0.06 })
    const back = new THREE.MeshStandardMaterial({ map: relief?.map ?? map, alphaTest: 0.4, roughness: 0.9, side: THREE.BackSide, color: '#120a08' })
    const wire = new THREE.MeshBasicMaterial({ color: '#1e1a17' })
    const wireGeo = new THREE.CylinderGeometry(0.008, 0.008, 1, 4)
    return { geo, mat, back, wire, wireGeo, h, relief }
  })
  const g = useRef<THREE.Group>(null)
  const watch = useMemo(() => new Omen(11, 24, 6, 10), [])
  const turn = useRef(0)
  const twitch = useRef(0)
  const world = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock, camera }, dt) => {
    const gr = g.current
    if (!gr) return
    const t = clock.elapsedTime
    const p = watch.phase(t, stage.interactive)
    gr.getWorldPosition(world)
    const toCam = Math.atan2(camera.position.x - world.x, camera.position.z - world.z)
    const idleYaw = 0.18 + (noise(t * 0.2) - 0.5) * 0.3
    if (p >= 0 && p < 0.8) {
      // turns to look at you, far slower than anything hanging should move
      turn.current = THREE.MathUtils.damp(turn.current, 1, 0.9, dt)
    } else if (p >= 0.8 && turn.current > 0.5) {
      // …and snaps away
      turn.current = 0
      twitch.current = 1
    } else {
      turn.current = THREE.MathUtils.damp(turn.current, 0, 2, dt)
    }
    twitch.current = THREE.MathUtils.damp(twitch.current, 0, 6, dt)
    gr.rotation.y = THREE.MathUtils.lerp(idleYaw, toCam, turn.current) + twitch.current * 0.5
    gr.rotation.z = (noise(t * 0.35 + 4) - 0.5) * 0.08 + twitch.current * 0.18
    res.mat.emissiveIntensity = 0.015 + 0.04 * stage.flicker
  })
  if (!map) return null
  const top = 10.6
  const y = 4.9
  const len = top - y - res.h * 0.4
  return (
    <group ref={g} position={[-5.75, y, -1.0]}>
      <mesh geometry={res.geo} material={res.mat} castShadow />
      <mesh geometry={res.geo} material={res.back} />
      {[-0.55, 0.55].map((x) => (
        <mesh key={x} geometry={res.wireGeo} material={res.wire} position={[x, res.h * 0.4 + len / 2, -0.05]} scale={[1, len, 1]} />
      ))}
    </group>
  )
}

/**
 * Faces in the dark. Practically invisible while the lights hold, they stare
 * out of the tent shadows — and from between the seats — whenever the rig blacks out.
 */
const WATCHERS: { p: [number, number, number]; s: number }[] = [
  { p: [-10.6, 5.4, 2.6], s: 1.4 },
  { p: [10.3, 4.3, 3.0], s: 1.2 },
  { p: [-6.8, 12.2, -9], s: 1.3 },
  { p: [7.6, 9.6, -12], s: 1.5 },
  { p: [3.35, 1.05, 8.75], s: 0.42 },
]

function Watchers({ map }: { map: THREE.Texture | null }) {
  const res = useDisposable(() => ({
    geo: new THREE.PlaneGeometry(0.72, 1),
    mat: new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: '#d9d0bf', opacity: 0, fog: false }),
  }))
  const group = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    const dark = 1 - stage.flicker
    res.mat.opacity = stage.interactive ? 0.035 + dark * 0.9 : 0
    group.current?.children.forEach((c) => c.lookAt(camera.position))
  })
  if (!map) return null
  return (
    <group ref={group}>
      {WATCHERS.map((w, i) => (
        <mesh key={i} geometry={res.geo} material={res.mat} position={w.p} scale={w.s} renderOrder={7} />
      ))}
    </group>
  )
}

/* ───────────────────────── painted elephant flat + 3D balls ───────────────────────── */

function ElephantFlat({ map }: { map: THREE.Texture | null }) {
  const res = useDisposable(() => {
    const w = 2.25
    const relief = map ? reliefFromImage(map.image as HTMLImageElement, { width: w, inflate: 0.42, detail: 0.1 }) : null
    const geo = relief?.geometry ?? new THREE.PlaneGeometry(w, w * 1.4)
    const mat = new THREE.MeshStandardMaterial({ map: relief?.map ?? map, alphaTest: 0.5, roughness: 0.8, color: '#9c9184' })
    const back = new THREE.MeshStandardMaterial({ map: relief?.map ?? map, alphaTest: 0.5, roughness: 0.9, side: THREE.BackSide, color: '#2a221c' })
    const brace = new THREE.BoxGeometry(0.08, 2.2, 0.08)
    const wood = new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.9 })
    return { geo, mat, back, brace, wood, relief, h: relief?.height ?? w * 1.4 }
  })
  if (!map) return null
  return (
    <group position={[-5.6, STAGE_TOP, -3.0]} rotation={[0, 0.3, 0]} scale={0.8}>
      <mesh geometry={res.geo} material={res.mat} position={[0, res.h / 2, 0]} castShadow />
      <mesh geometry={res.geo} material={res.back} position={[0, res.h / 2, 0]} />
      <mesh geometry={res.brace} material={res.wood} position={[0.1, 1.0, -0.45]} rotation={[0.45, 0, 0]} />
    </group>
  )
}

function Balls({ shadows, withHeroBall }: { shadows: boolean; withHeroBall: boolean }) {
  const res = useDisposable(() => {
    const red = spiralBall('#6e0e13', '#b9b09c')
    const teal = spiralBall('#24413c', '#a89f8a')
    const azure = spiralBall('#111014', '#8e1a1f')
    const geo = new THREE.SphereGeometry(1, 48, 32)
    const mats = [red, teal, azure].map((map) => new THREE.MeshPhysicalMaterial({ map, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.4 }))
    return { red, teal, azure, geo, mats }
  })
  const balls = useMemo(() => {
    const b: { p: [number, number, number]; r: number; m: number }[] = [
      { p: [-4.75, 0, 1.45], r: 0.52, m: 0 },
      { p: [6.55, 0, 1.2], r: 0.34, m: 1 },
      { p: [-6.1, 0, 0.35], r: 0.4, m: 2 },
      { p: [2.35, 0, 1.1], r: 0.24, m: 0 },
    ]
    if (withHeroBall) b.push({ p: [-4.35, 0, -1.2], r: 0.78, m: 0 })
    return b
  }, [withHeroBall])
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    group.current?.children.forEach((c, i) => {
      c.rotation.z = Math.sin(clock.elapsedTime * 0.35 + i) * 0.25
    })
  })
  return (
    <group ref={group}>
      {balls.map((b, i) => (
        <mesh key={i} geometry={res.geo} material={res.mats[b.m]} position={[b.p[0], STAGE_TOP + b.r, b.p[2]]} scale={b.r} castShadow={shadows} receiveShadow />
      ))}
    </group>
  )
}

export function Props({
  shadows,
  elephant,
  jesterMask,
  porcelainMask,
  watcherFace,
}: {
  shadows: boolean
  elephant: THREE.Texture | null
  jesterMask: THREE.Texture | null
  porcelainMask: THREE.Texture | null
  watcherFace: THREE.Texture | null
}) {
  return (
    <group>
      <Sunburst />
      <LaceClouds />
      <HangingMoonAndStars />
      <PorcelainFigure map={porcelainMask} shadows={shadows} />
      <HangingJesterMask map={jesterMask} />
      <Watchers map={watcherFace} />
      <ElephantFlat map={elephant} />
      <Balls shadows={shadows} withHeroBall={!elephant} />
    </group>
  )
}
