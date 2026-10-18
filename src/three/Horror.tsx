import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../lib/store'
import { wingScrawl } from './Apparitions'
import { noise, Omen } from './dread'
import { chainItems, Instances, type Placement } from './Instances'
import { KEY_SPOTS } from './Lights'
import { STAGE_TOP } from './Stage'
import { useDisposable } from './useDisposable'

/**
 * Set dressing for the abandoned circus. GLB props are CC0 models from
 * Poly Haven (polyhaven.com), optimised with gltf-transform (meshopt + webp).
 * Everything else is modelled procedurally here.
 */
const MODELS = {
  chair: '/models/rockingchair.glb',
  chandelier: '/models/chandelier.glb',
  lantern: '/models/lantern.glb',
  mirror: '/models/ornate_mirror.glb',
}
Object.values(MODELS).forEach((m) => useGLTF.preload(m))

/** clone a loaded scene, age its materials and set shadow flags */
function useAged(url: string, opts: { tint?: string; rough?: number; env?: number; shadows: boolean }) {
  const { scene } = useGLTF(url)
  return useMemo(() => {
    const root = scene.clone(true)
    const tint = new THREE.Color(opts.tint ?? '#ffffff')
    root.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = opts.shadows
      mesh.receiveShadow = true
      let mat = (mesh.material as THREE.MeshStandardMaterial).clone()
      // glTF transmission makes three.js re-render the whole scene into a buffer every
      // frame — far too costly here. Old, grimy glass is just tinted and translucent.
      const phys = mat as THREE.MeshPhysicalMaterial
      if (phys.isMeshPhysicalMaterial && phys.transmission > 0) {
        const glass = /glass/i.test(mat.name)
        const plain = new THREE.MeshStandardMaterial({
          name: mat.name,
          map: mat.map,
          normalMap: mat.normalMap,
          roughnessMap: mat.roughnessMap,
          metalnessMap: mat.metalnessMap,
          color: glass ? new THREE.Color('#6a5040') : mat.color,
          roughness: glass ? 0.25 : mat.roughness,
          metalness: glass ? 0 : mat.metalness,
          transparent: glass,
          opacity: glass ? 0.32 : 1,
          depthWrite: !glass,
        })
        mat.dispose()
        mat = plain
      } else if (/glass/i.test(mat.name)) {
        mat.color.set('#6a5040')
        mat.opacity = 0.32
        mat.depthWrite = false
      }
      if (!mat.transparent) {
        mat.color.multiply(tint)
        if (opts.rough !== undefined) mat.roughness = Math.max(mat.roughness, opts.rough)
      }
      mat.envMapIntensity = opts.env ?? 0.5
      mesh.material = mat
    })
    return root
  }, [scene, opts.tint, opts.rough, opts.env, opts.shadows])
}

/* ───────────────────────── contact shadows (cheap, every tier) ───────────────────────── */

let blobTex: THREE.Texture | null = null
function blobTexture() {
  if (blobTex) return blobTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(0,0,0,0.85)')
  g.addColorStop(0.45, 'rgba(0,0,0,0.5)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  blobTex = new THREE.CanvasTexture(c)
  return blobTex
}

const BLOBS: [number, number, number, number][] = [
  // x, z, radius x, radius z
  [0, -1.7, 1.9, 1.6], // ringmaster drum
  [4.4, -1.35, 1.2, 1.0], // porcelain figure
  [-3.2, -0.5, 1.1, 1.0], // rocking chair
  [2.6, 0.95, 0.75, 0.7], // jack-in-the-box
  [-5.6, -3.0, 1.2, 0.8], // elephant
  [6.5, -2.4, 1.1, 0.6], // mirror
  [-2.6, 1.05, 0.65, 0.6],
  [5.75, 1.15, 0.45, 0.45],
  [-6.1, 0.35, 0.55, 0.5],
  [2.7, 0.55, 0.35, 0.35],
]

function ContactShadows() {
  const res = useDisposable(() => ({
    geo: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    mat: new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.9 }),
  }))
  return (
    <group position={[0, STAGE_TOP + 0.004, 0]}>
      {BLOBS.map(([x, z, rx, rz], i) => (
        <mesh key={i} geometry={res.geo} material={res.mat} position={[x, 0, z]} scale={[rx, 1, rz]} renderOrder={1} />
      ))}
    </group>
  )
}

/* ───────────────────────── the rocking chair that rocks itself ───────────────────────── */

function RockingChair({ shadows }: { shadows: boolean }) {
  const model = useAged(MODELS.chair, { tint: '#6a5a50', rough: 0.8, shadows })
  const pivot = useRef<THREE.Group>(null)
  const phase = useRef(0)
  useFrame((_, dt) => {
    // rocks faster while the lights are out
    phase.current += dt * (1.2 + (1 - stage.flicker) * 2.4)
    if (pivot.current) pivot.current.rotation.x = Math.sin(phase.current) * (0.09 + (1 - stage.flicker) * 0.06)
  })
  return (
    <group position={[-3.2, STAGE_TOP - 0.22, -0.5]} rotation={[0, 0.55, 0]} scale={2.2}>
      <group ref={pivot}>
        <primitive object={model} />
      </group>
    </group>
  )
}

/* ───────────────────────── candles ───────────────────────── */

const flameVert = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uSeed;
  void main() {
    vUv = uv;
    vec3 p = position;
    p.x += sin(uTime * 9.0 + uSeed * 7.0) * 0.012 * uv.y;
    vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mv.xy += p.xy; // camera-facing billboard
    gl_Position = projectionMatrix * mv;
  }
`
const flameFrag = /* glsl */ `
  varying vec2 vUv;
  uniform float uLit;
  void main() {
    vec2 c = vUv - vec2(0.5, 0.32);
    c.x *= 2.2;
    float d = length(c * vec2(1.0, 0.75 + vUv.y * 0.9));
    float core = smoothstep(0.32, 0.0, d);
    vec3 col = mix(vec3(1.0, 0.35, 0.08), vec3(1.0, 0.9, 0.6), core);
    float a = smoothstep(0.5, 0.05, d) * uLit;
    gl_FragColor = vec4(col * a * 2.6, a);
  }
`

type Cluster = { at: [number, number, number]; candles: [number, number, number][]; light: boolean }
const CLUSTERS: Cluster[] = [
  { at: [0, STAGE_TOP + 0.52, -1.7], candles: [[-0.75, 0.55, 0.3], [-0.55, 0.32, 0.55], [0.7, 0.42, 0.25], [0.9, 0.24, -0.2], [0.15, 0.2, 0.8]], light: true },
  { at: [-4.7, STAGE_TOP, 0.9], candles: [[0, 0.7, 0], [0.22, 0.45, 0.12], [-0.2, 0.32, 0.18], [0.1, 0.22, 0.32]], light: true },
  { at: [3.6, STAGE_TOP, 1.6], candles: [[0, 0.5, 0], [0.18, 0.3, 0.1], [-0.16, 0.62, -0.12]], light: false },
]

function Candles({ lights }: { lights: boolean }) {
  const res = useDisposable(() => {
    const wax = new THREE.MeshStandardMaterial({ color: '#d7cdb6', roughness: 0.55, emissive: '#3a1a08', emissiveIntensity: 0.25 })
    const stub = new THREE.CylinderGeometry(1, 1.06, 1, 14)
    stub.translate(0, 0.5, 0)
    const drip = new THREE.SphereGeometry(1, 10, 8)
    const flameGeo = new THREE.PlaneGeometry(0.16, 0.34)
    flameGeo.translate(0, 0.14, 0)
    return { wax, stub, drip, flameGeo }
  })
  const flames = useMemo(
    () =>
      CLUSTERS.flatMap((c) =>
        c.candles.map(
          (_, i) =>
            new THREE.ShaderMaterial({
              vertexShader: flameVert,
              fragmentShader: flameFrag,
              transparent: true,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
              uniforms: { uTime: { value: 0 }, uSeed: { value: Math.random() * 10 + i }, uLit: { value: 0 } },
            }),
        ),
      ),
    [],
  )
  useLayoutEffect(() => () => flames.forEach((f) => f.dispose()), [flames])
  const lightRefs = useRef<(THREE.PointLight | null)[]>([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    flames.forEach((f, i) => {
      f.uniforms.uTime.value = t
      // candles light one after another during the reveal
      f.uniforms.uLit.value = THREE.MathUtils.clamp(stage.candles * flames.length - i * 0.8, 0, 1) * (0.85 + 0.15 * Math.sin(t * 17 + i * 3))
    })
    lightRefs.current.forEach((l, i) => {
      if (l) l.intensity = stage.candles * (8 + Math.sin(t * 11 + i) * 1.1 + Math.sin(t * 23.7 + i) * 0.7)
    })
  })
  const stubs = useMemo<Placement[]>(
    () => CLUSTERS.flatMap((c) => c.candles.map(([x, h, z]) => ({ p: [c.at[0] + x, c.at[1], c.at[2] + z] as [number, number, number], s: [0.05 + h * 0.05, h, 0.05 + h * 0.05] as [number, number, number] }))),
    [],
  )
  const drips = useMemo<Placement[]>(
    () =>
      CLUSTERS.flatMap((c) =>
        c.candles.map(([x, h, z]) => {
          const r = (0.05 + h * 0.05) * 1.6
          return { p: [c.at[0] + x, c.at[1] + 0.02, c.at[2] + z] as [number, number, number], s: [r, 0.05, r] as [number, number, number] }
        }),
      ),
    [],
  )
  let n = 0
  return (
    <group>
      <Instances geometry={res.stub} material={res.wax} items={stubs} />
      <Instances geometry={res.drip} material={res.wax} items={drips} />
      {CLUSTERS.map((c, ci) => (
        <group key={ci} position={c.at}>
          {c.candles.map(([x, h, z], i) => (
            <mesh key={i} geometry={res.flameGeo} material={flames[n++]} position={[x, h + 0.02, z]} renderOrder={8} />
          ))}
          {lights && c.light && ci === 0 && <pointLight ref={(el) => void (lightRefs.current[ci] = el)} position={[0, 0.9, 0.2]} color="#ff8a3a" distance={7} decay={2} intensity={0} />}
        </group>
      ))}
    </group>
  )
}

/* ───────────────────────── chandelier over the house ───────────────────────── */

function Chandelier({ shadows, practical }: { shadows: boolean; practical: boolean }) {
  const model = useAged(MODELS.chandelier, { tint: '#8a7660', shadows })
  const g = useRef<THREE.Group>(null)
  const light = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (g.current) {
      g.current.rotation.z = Math.sin(t * 0.37) * 0.035
      g.current.rotation.x = Math.sin(t * 0.29 + 1) * 0.025
      g.current.rotation.y += 0.0008
    }
    if (light.current) light.current.intensity = stage.candles * (14 + Math.sin(t * 9) * 1.5) * (0.25 + 0.75 * stage.flicker)
  })
  return (
    <group ref={g} position={[0, 13.8, 6.4]}>
      <group scale={3.1}>
        <primitive object={model} />
      </group>
      {practical && <pointLight ref={light} position={[0, -2.2, 0]} color="#ff9a52" distance={14} decay={2} intensity={0} />}
    </group>
  )
}

/* ───────────────────────── lanterns ───────────────────────── */

function Lanterns({ shadows, practical }: { shadows: boolean; practical: boolean }) {
  const a = useAged(MODELS.lantern, { tint: '#9a8a70', shadows })
  const b = useMemo(() => a.clone(true), [a])
  const hang = useRef<THREE.Group>(null)
  const light = useRef<THREE.PointLight>(null)
  const bump = useMemo(() => new Omen(13, 28, 3, 16), [])
  const glow = useDisposable(() => ({
    geo: new THREE.SphereGeometry(0.035, 10, 8),
    mat: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.55, 0.22), toneMapped: false }),
  }))
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const p = bump.phase(t)
    if (hang.current) {
      const kick = p >= 0 ? Math.sin(p * Math.PI * 7) * Math.exp(-p * 3.2) * 0.32 : 0
      hang.current.rotation.z = (noise(t * 0.4) - 0.5) * 0.04 + kick
      hang.current.rotation.x = p >= 0 ? Math.sin(p * Math.PI * 5) * Math.exp(-p * 3) * 0.12 : 0
    }
    if (light.current) light.current.intensity = stage.candles * 3.2 * (0.6 + 0.4 * noise(t * 6))
  })
  return (
    <>
      <group position={[5.4, STAGE_TOP, 2.05]} scale={3}>
        <primitive object={a} />
        <mesh geometry={glow.geo} material={glow.mat} position={[0, 0.12, 0]} />
        {practical && <pointLight ref={light} position={[0, 0.14, 0]} color="#ffa04a" distance={5} decay={2} intensity={0} />}
      </group>
      <group ref={hang} position={[-6.45, 7.4, 1.95]}>
        <mesh position={[0, 0.6, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 1.2, 4]} />
          <meshBasicMaterial color="#1a1512" />
        </mesh>
        <group scale={2.6} position={[0, -0.75, 0]}>
          <primitive object={b} />
          <mesh geometry={glow.geo} material={glow.mat} position={[0, 0.12, 0]} />
        </group>
      </group>
    </>
  )
}

/* ───────────────────────── the mirror (something lives in it) ───────────────────────── */

function HauntedMirror({ shadows, face }: { shadows: boolean; face: THREE.Texture | null }) {
  const model = useAged(MODELS.mirror, { tint: '#4a423a', rough: 0.42, env: 0.18, shadows })
  const ghost = useDisposable(() => ({
    geo: new THREE.PlaneGeometry(0.3, 0.42),
    mat: new THREE.MeshBasicMaterial({ map: face, transparent: true, opacity: 0, depthWrite: false, color: '#c9c2b4' }),
  }))
  useFrame(({ clock }) => {
    // barely there, until the lights die
    ghost.mat.opacity = face ? 0.04 + (1 - stage.flicker) * 0.75 + Math.max(0, Math.sin(clock.elapsedTime * 0.21)) * 0.06 : 0
  })
  return (
    <group position={[6.55, STAGE_TOP + 1.33, -2.45]} rotation={[-0.07, -0.55, 0]} scale={3.2}>
      <primitive object={model} />
      <mesh geometry={ghost.geo} material={ghost.mat} position={[0, -0.02, 0.03]} />
    </group>
  )
}

/* ───────────────────────── jack-in-the-box ───────────────────────── */

function evilFace() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#e7ddca'
  ctx.fillRect(0, 0, 512, 256)
  const g = ctx.createRadialGradient(256, 128, 20, 256, 128, 260)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(60,30,20,0.45)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 512, 256)
  // hollow black eyes with diamond paint
  for (const [x, d] of [[222, -1], [290, 1]] as const) {
    // bruised sockets
    const s = ctx.createRadialGradient(x, 104, 2, x, 104, 30)
    s.addColorStop(0, 'rgba(40,10,14,0.9)')
    s.addColorStop(1, 'rgba(40,10,14,0)')
    ctx.fillStyle = s
    ctx.fillRect(x - 32, 72, 64, 64)
    ctx.fillStyle = '#050304'
    ctx.beginPath()
    ctx.ellipse(x, 104, 9, 6, d * 0.25, 0, Math.PI * 2)
    ctx.fill()
    // tear streaks
    ctx.strokeStyle = 'rgba(20,12,16,0.8)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(x, 112)
    ctx.lineTo(x + d * 2, 150)
    ctx.stroke()
  }
  // a wide stitched grin
  ctx.strokeStyle = '#7a0a10'
  ctx.lineWidth = 9
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(160, 150)
  ctx.quadraticCurveTo(256, 228, 352, 150)
  ctx.stroke()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#2a0204'
  for (let x = 196; x <= 316; x += 15) {
    const y = 150 + Math.sin(((x - 160) / 192) * Math.PI) * 38
    ctx.beginPath()
    ctx.moveTo(x, y - 9)
    ctx.lineTo(x, y + 9)
    ctx.stroke()
  }
  ctx.fillStyle = '#9c0f16'
  ctx.beginPath()
  ctx.arc(256, 140, 12, 0, Math.PI * 2)
  ctx.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function JackInTheBox({ shadows }: { shadows: boolean }) {
  const res = useDisposable(() => {
    const box = new THREE.BoxGeometry(0.8, 0.8, 0.8)
    const boxMat = new THREE.MeshStandardMaterial({ color: '#3a0a0e', roughness: 0.7 })
    const trim = new THREE.MeshStandardMaterial({ color: '#7a6230', roughness: 0.45, metalness: 0.8 })
    const lid = new THREE.BoxGeometry(0.84, 0.05, 0.84)
    lid.translate(0, 0, 0.42)
    const crank = new THREE.TorusGeometry(0.12, 0.02, 6, 16, Math.PI * 1.4)
    const coil = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.9) * 0.14, i / 60, Math.sin(i * 0.9) * 0.14))),
      240,
      0.018,
      6,
      false,
    )
    const face = evilFace()
    const head = new THREE.SphereGeometry(0.3, 32, 24)
    const headMat = new THREE.MeshStandardMaterial({ map: face, roughness: 0.35 })
    const cone = new THREE.ConeGeometry(0.11, 0.5, 16)
    cone.translate(0, 0.25, 0)
    const hatA = new THREE.MeshStandardMaterial({ color: '#4a070b', roughness: 0.6 })
    const hatB = new THREE.MeshStandardMaterial({ color: '#151216', roughness: 0.6 })
    const bell = new THREE.SphereGeometry(0.05, 10, 8)
    const ruff = new THREE.TorusGeometry(0.2, 0.07, 8, 24)
    return { box, boxMat, trim, lid, crank, coil, face, head, headMat, cone, hatA, hatB, bell, ruff }
  })
  const lid = useRef<THREE.Group>(null)
  const spring = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const crank = useRef<THREE.Mesh>(null)
  const world = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock, camera }, dt) => {
    const t = clock.elapsedTime
    // every ~11s the clown lurches up, then sinks back and sways
    const cyc = (t % 11) / 11
    const pop = cyc < 0.06 ? THREE.MathUtils.smoothstep(cyc, 0, 0.06) : 1 - THREE.MathUtils.smoothstep(cyc, 0.5, 0.9) * 0.55
    const wobble = Math.sin(t * 7) * Math.exp(-((t % 11) * 1.3)) * 0.25
    if (spring.current) spring.current.scale.y = (0.45 + pop * 0.85) * (1 + wobble * 0.3)
    if (lid.current) lid.current.rotation.x = -1.9 + Math.sin(t * 0.7) * 0.05
    if (crank.current) crank.current.rotation.z -= dt * (0.6 + (1 - stage.flicker) * 6)
    const h = head.current
    if (h && spring.current) {
      h.position.y = 0.4 + spring.current.scale.y * 1 + 0.05
      h.getWorldPosition(world)
      const want = Math.atan2(camera.position.x - world.x, camera.position.z - world.z) + 0.5
      h.rotation.y = THREE.MathUtils.damp(h.rotation.y, want, stage.flicker < 0.35 ? 30 : 1.5, dt)
      h.rotation.z = wobble + Math.sin(t * 1.3) * 0.12
    }
  })
  return (
    <group position={[2.6, STAGE_TOP, 0.95]} rotation={[0, -0.5, 0]}>
      <mesh geometry={res.box} material={res.boxMat} position={[0, 0.4, 0]} castShadow={shadows} receiveShadow />
      {[-0.4, 0.4].map((y) => (
        <mesh key={y} position={[0, 0.4 + y, 0]} material={res.trim}>
          <boxGeometry args={[0.83, 0.04, 0.83]} />
        </mesh>
      ))}
      <group ref={lid} position={[0, 0.8, -0.42]}>
        <mesh geometry={res.lid} material={res.boxMat} castShadow={shadows} />
      </group>
      <mesh ref={crank} geometry={res.crank} material={res.trim} position={[0.43, 0.45, 0]} rotation={[0, Math.PI / 2, 0]} />
      <group ref={spring} position={[0, 0.4, 0]}>
        <mesh geometry={res.coil} material={res.trim} />
      </group>
      <group ref={head}>
        <mesh geometry={res.ruff} material={res.boxMat} position={[0, -0.27, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={res.head} material={res.headMat} rotation={[0, -Math.PI / 2, 0]} castShadow={shadows} />
        <group position={[0, 0.2, 0]}>
          {[-0.7, 0, 0.7].map((r, i) => (
            <group key={r} rotation={[0, 0, r]}>
              <mesh geometry={res.cone} material={i === 1 ? res.hatB : res.hatA} position={[0, 0.02, 0]} />
              <mesh geometry={res.bell} material={res.trim} position={[0, 0.52, 0]} />
            </group>
          ))}
        </group>
      </group>
    </group>
  )
}

/* ───────────────────────── chains, cobwebs, bunting ───────────────────────── */

function Chains() {
  const res = useDisposable(() => ({
    link: new THREE.TorusGeometry(0.08, 0.02, 6, 12),
    hook: new THREE.TorusGeometry(0.16, 0.03, 6, 16, Math.PI * 1.3),
    iron: new THREE.MeshStandardMaterial({ color: '#1c1512', roughness: 0.6, metalness: 0.8 }),
  }))
  const chains: [number, number, number, number][] = [
    [-5.3, 11, -0.2, 4.3],
    [5.6, 11, 0.25, 3.4],
    [-1.8, 11, -2.6, 2.2],
  ]
  const refs = useRef<(THREE.Group | null)[]>([])
  const tug = useMemo(() => ({ omen: new Omen(8, 20, 2.6, 9), which: 0 }), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const p = tug.omen.phase(t)
    if (p === 0) tug.which = Math.floor(Math.random() * 3)
    refs.current.forEach((g, i) => {
      if (!g) return
      let z = (noise(t * 0.3 + i * 4.7) - 0.5) * 0.05
      let y = 0
      if (p >= 0 && i === tug.which) {
        // yanked upward by something out of sight, then dropped
        const e = Math.exp(-p * 5)
        y = (p < 0.08 ? p / 0.08 : e) * 0.35
        z += Math.sin(p * 30) * 0.12 * e
      }
      g.rotation.z = z
      g.position.y = 11 + y
    })
  })
  return (
    <>
      {chains.map(([x, y, z, len], ci) => {
        const n = Math.round(len / 0.13)
        return (
          <group key={ci} ref={(el) => void (refs.current[ci] = el)} position={[x, y, z]}>
            <Instances geometry={res.link} material={res.iron} items={chainItems(len, 0.13)} />
            <mesh geometry={res.hook} material={res.iron} position={[0.1, -n * 0.13 - 0.1, 0]} rotation={[0, 0, Math.PI * 0.6]} />
          </group>
        )
      })}
    </>
  )
}

function cobweb(r: number, spokes: number) {
  const pts: number[] = []
  const angles = Array.from({ length: spokes }, (_, i) => (i / (spokes - 1)) * (Math.PI / 2))
  for (const a of angles) pts.push(0, 0, 0, Math.cos(a) * r, -Math.sin(a) * r, 0)
  for (let ring = 1; ring <= 7; ring++) {
    const rr = (ring / 7) * r
    for (let i = 0; i < spokes - 1; i++) {
      const a0 = angles[i]
      const a1 = angles[i + 1]
      const sag = rr * 0.12
      const mx = Math.cos((a0 + a1) / 2) * (rr - sag)
      const my = -Math.sin((a0 + a1) / 2) * (rr - sag)
      pts.push(Math.cos(a0) * rr, -Math.sin(a0) * rr, 0, mx, my, 0, mx, my, 0, Math.cos(a1) * rr, -Math.sin(a1) * rr, 0)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  return g
}

function Cobwebs() {
  const res = useDisposable(() => ({
    web: cobweb(1.4, 7),
    small: cobweb(0.8, 6),
    mat: new THREE.LineBasicMaterial({ color: '#8a8478', transparent: true, opacity: 0.35, depthWrite: false }),
  }))
  return (
    <>
      <lineSegments geometry={res.web} material={res.mat} position={[-6.15, 8.6, 0.78]} />
      <lineSegments geometry={res.web} material={res.mat} position={[6.15, 8.6, 0.78]} scale={[-1, 1, 1]} />
      <lineSegments geometry={res.small} material={res.mat} position={[-7.0, 1.05, 1.3]} scale={[1, -1, 1]} />
      <lineSegments geometry={res.small} material={res.mat} position={[7.7, 9.0, 1.2]} scale={[-1, 1, 1]} rotation={[0, 0.4, 0]} />
    </>
  )
}

/** torn pennants strung between the two pillars, in front of the sign */
function Bunting() {
  const res = useDisposable(() => {
    const flag = new THREE.BufferGeometry()
    flag.setAttribute('position', new THREE.Float32BufferAttribute([-0.22, 0, 0, 0.22, 0, 0, 0, -0.55, 0], 3))
    flag.computeVertexNormals()
    const a = new THREE.MeshStandardMaterial({ color: '#4a070b', roughness: 0.9, side: THREE.DoubleSide })
    const b = new THREE.MeshStandardMaterial({ color: '#6f6656', roughness: 0.9, side: THREE.DoubleSide })
    const wire = new THREE.LineBasicMaterial({ color: '#1a1512' })
    return { flag, a, b, wire }
  })
  const pts = useMemo(() => {
    const A = new THREE.Vector3(-7.35, 9.75, 1.6)
    const B = new THREE.Vector3(7.35, 9.75, 1.6)
    return Array.from({ length: 33 }, (_, i) => {
      const t = i / 32
      const p = A.clone().lerp(B, t)
      p.y -= 1.0 * 4 * t * (1 - t)
      return p
    })
  }, [])
  const wireGeo = useMemo(() => new THREE.BufferGeometry().setFromPoints(pts), [pts])
  useLayoutEffect(() => () => wireGeo.dispose(), [wireGeo])
  const flags = useMemo(() => {
    const a: Placement[] = []
    const b: Placement[] = []
    pts.slice(1, -1).forEach((p, i) => {
      if (i % 7 === 3 || i % 11 === 6) return // torn away
      ;(i % 2 ? b : a).push({ p, r: [Math.sin(i * 1.7) * 0.25, 0, 0], s: i % 5 === 2 ? [1, 0.6, 1] : 1 })
    })
    return { a, b }
  }, [pts])
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (g.current) g.current.rotation.x = Math.sin(clock.elapsedTime * 0.9) * 0.012
  })
  return (
    <group ref={g}>
      <line>
        <primitive object={wireGeo} attach="geometry" />
        <primitive object={res.wire} attach="material" />
      </line>
      <Instances geometry={res.flag} material={res.a} items={flags.a} />
      <Instances geometry={res.flag} material={res.b} items={flags.b} />
    </group>
  )
}

/* ───────────────────────── light rig hardware ───────────────────────── */

function SpotFixture({ from, to }: { from: THREE.Vector3; to: THREE.Vector3 }) {
  const q = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), to.clone().sub(from).normalize()), [from, to])
  return (
    <group position={from} quaternion={q}>
      <mesh>
        <cylinderGeometry args={[0.36, 0.42, 1.1, 20]} />
        <meshStandardMaterial color="#141110" roughness={0.5} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.56]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.34, 24]} />
        <meshBasicMaterial color={new THREE.Color(2.2, 1.9, 1.5)} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** an abandoned follow-spot on a tripod at house left — the nearest thing to the camera */
function FollowSpotRig({ shadows }: { shadows: boolean }) {
  const res = useDisposable(() => ({
    leg: new THREE.CylinderGeometry(0.035, 0.035, 3.3, 8),
    metal: new THREE.MeshStandardMaterial({ color: '#121010', roughness: 0.45, metalness: 0.85 }),
    body: new THREE.CylinderGeometry(0.42, 0.5, 1.5, 24),
    lens: new THREE.CircleGeometry(0.4, 24),
    lensMat: new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.15, metalness: 0.3, emissive: '#ff6a2a', emissiveIntensity: 0.15 }),
  }))
  const lamp = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (lamp.current) lamp.current.rotation.y = 0.55 + Math.sin(clock.elapsedTime * 0.2) * 0.04
    res.lensMat.emissiveIntensity = 0.08 + (1 - stage.flicker) * 0.6
  })
  return (
    <group position={[-9.2, 0, 7.4]}>
      {[0, 2.1, 4.2].map((a) => (
        <mesh key={a} geometry={res.leg} material={res.metal} position={[Math.sin(a) * 0.55, 1.55, Math.cos(a) * 0.55]} rotation={[Math.cos(a) * 0.17, 0, -Math.sin(a) * 0.17]} castShadow={shadows} />
      ))}
      <group ref={lamp} position={[0, 3.45, 0]} rotation={[0, 0.55, 0]}>
        <group rotation={[Math.PI / 2 - 0.12, 0, 0]}>
          <mesh geometry={res.body} material={res.metal} castShadow={shadows} />
          <mesh geometry={res.lens} material={res.lensMat} position={[0, -0.76, 0]} rotation={[Math.PI / 2, 0, 0]} />
        </group>
      </group>
    </group>
  )
}

/** closes the stage house so the sides and fly are never empty, whatever the angle */
function StageHouse() {
  const res = useDisposable(() => {
    // the writing sits low on each wall, where an angled look past the proscenium lands
    const left = wingScrawl(
      [
        ['THEY NEVER', 40, 560, 74, '#7e0d12'],
        ['LEFT', 120, 650, 96, '#7e0d12'],
        ['smile for them', 70, 760, 44, '#9a9286'],
      ],
      3,
    )
    const right = wingScrawl(
      [
        ['DONT LOOK', 50, 560, 78, '#7e0d12'],
        ['BEHIND YOU', 30, 650, 70, '#7e0d12'],
        ['seat 13 is taken', 60, 770, 40, '#9a9286'],
      ],
      7,
    )
    const wallMat = (t: { map: THREE.Texture; emissive: THREE.Texture }) =>
      new THREE.MeshStandardMaterial({ map: t.map, emissive: '#ffffff', emissiveMap: t.emissive, emissiveIntensity: 0.05, roughness: 0.95 })
    return {
      wall: new THREE.PlaneGeometry(5.2, 11.5),
      ceil: new THREE.PlaneGeometry(16.4, 5.2),
      mat: new THREE.MeshStandardMaterial({ color: '#0a0607', roughness: 1, side: THREE.DoubleSide }),
      leftMat: wallMat(left),
      rightMat: wallMat(right),
      left,
      right,
    }
  })
  useFrame(({ clock }) => {
    // the paint glimmers faintly, worst during a blackout
    const k = 0.03 + (1 - stage.flicker) * 0.12 + noise(clock.elapsedTime * 0.3) * 0.02
    res.leftMat.emissiveIntensity = k
    res.rightMat.emissiveIntensity = k
  })
  return (
    <>
      <mesh geometry={res.wall} material={res.leftMat} position={[-8.05, 5.75, -2.2]} rotation={[0, Math.PI / 2, 0]} />
      <mesh geometry={res.wall} material={res.rightMat} position={[8.05, 5.75, -2.2]} rotation={[0, -Math.PI / 2, 0]} />
      <mesh geometry={res.ceil} material={res.mat} position={[0, 10.9, -2.2]} rotation={[Math.PI / 2, 0, 0]} />
    </>
  )
}

export function Horror({ shadows, practicalLights, face }: { shadows: boolean; practicalLights: boolean; face: THREE.Texture | null }) {
  return (
    <group>
      <StageHouse />
      <ContactShadows />
      <RockingChair shadows={shadows} />
      <HauntedMirror shadows={shadows} face={face} />
      <JackInTheBox shadows={shadows} />
      <Candles lights={practicalLights} />
      <Chandelier shadows={false} practical={practicalLights} />
      <Lanterns shadows={false} practical={practicalLights} />
      <Chains />
      <Cobwebs />
      <Bunting />
      {KEY_SPOTS.map((s, i) => (
        <SpotFixture key={i} from={s.from} to={s.to} />
      ))}
      <FollowSpotRig shadows={shadows} />
    </group>
  )
}
