import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../../lib/store'
import { useDisposable } from '../useDisposable'
import { restyled } from '../look'
import { PAL, mix, shade } from '../../lib/palette'
import { LANDING_R } from './layout'
import { rakeY, show, TENT_R } from './state'
import { eyesOf, Ghosts, softened, type GhostFigure } from './Ghosts'
import { onEvictLanding } from '../../lib/evict'

const URL = '/models/audience.glb'
/** dev-only A/B for frame-time checks: `?house=crowd` (the old instanced crowd) or `?house=empty` */
const HOUSE_AB = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('house') : null
/** fest night: the house is full and lit, a crowd in colour under the bulbs (?house=ghosts brings back the ghost house) */
const FEST = restyled && HOUSE_AB !== 'ghosts' && HOUSE_AB !== 'empty'

/** a hex colour as a GLSL vec3 in linear light, times k */
const vec3Of = (hex: string, k = 1) => {
  const c = new THREE.Color(hex)
  return `vec3(${(c.r * k).toFixed(4)}, ${(c.g * k).toFixed(4)}, ${(c.b * k).toFixed(4)})`
}
/** the silhouette house's clothes: near-black, with the palette's roles showing faintly through */
const CLOTH = [shade(PAL.bg, 1), shade(PAL.curtain, 0.35), shade(PAL.signal, 0.25), shade(PAL.metal, 0.3), shade(PAL.surface, 0.9), shade(PAL.fill, 0.18), shade(mix(PAL.curtain, PAL.surface, 0.5), 0.5)].map((c) => vec3Of(c))
useGLTF.preload(URL)
onEvictLanding(() => useGLTF.clear(URL))

/**
 * the figures, as modelled in scripts/blender/audience.py; the neck is where each head turns. Fest night is a
 * student crowd, so mostly bare heads and caps, with only a sprinkling of the period hats
 */
const VARIANTS = [
  { name: 'gent_top', neck: 1.14, weight: FEST ? 0.12 : 1 },
  { name: 'gent_bowler', neck: 1.14, weight: FEST ? 0.2 : 1 },
  { name: 'lady_bonnet', neck: 1.1, weight: FEST ? 0.1 : 1 },
  { name: 'lady_bun', neck: 1.1, weight: 0.9 },
  { name: 'child_cap', neck: 0.86, weight: FEST ? 0.9 : 0.35 },
  { name: 'gent_bare', neck: 1.14, weight: FEST ? 1.6 : 0.8 },
] as const

// the same aisle and stairs as the floor and the old cut-out rows
const AISLE = 2.7
const STAIR = 0.82
const SEAT_W = 0.68
/** the seating floor is a run of 2 m treads from the ring's edge */
const TREAD0 = 16.4
const TREAD = 2
/** beyond this radius the back drapes (BigTop, radius 36) hide everything past this angle */
const DRAPE_R = 36
const DRAPE_A = 1.34
/** the house is cut into wedges, so whatever is behind the camera is culled */
const SECTORS = 6
/**
 * In the dark look the house wraps further round the ring, up to the ring curtain (BigTop's back drapes
 * span π ± 0.47 at radius 34), so the wide shot has spectators across the ring as well as below it.
 */
const WRAP_A = 2.45
const WRAP_R = 34
/** the angle the wedges span */
const SPAN = restyled ? WRAP_A : 1.6

const hash = (n: number) => {
  const s = Math.sin(n) * 43758.5453
  return s - Math.floor(s)
}

interface Seat {
  m: THREE.Matrix4
  seed: number
  variant: number
  near: boolean
  empty: boolean
  sector: number
  r: number
}

function layout(near: number): Seat[] {
  const out: Seat[] = []
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  let n = 0
  for (let k = 0; ; k++) {
    const r0 = TREAD0 + k * TREAD
    if (r0 + TREAD > TENT_R - 3) break
    // the bench at the back of its tread, feet towards the ring
    const r = r0 + 1.3
    if (Math.abs(r - LANDING_R) < 3.2) continue
    const y = rakeY(r0 + TREAD)
    const gap = AISLE / r
    const stair = 0.9 / r
    const blocks: [number, number][] = [
      [gap, STAIR - stair],
      [STAIR + stair, 1.6],
      [-1.6, -STAIR - stair],
      [-STAIR + stair, -gap],
    ]
    if (restyled && r < WRAP_R) blocks.push([1.6 + stair, WRAP_A], [-WRAP_A, -1.6 - stair])
    for (const [a0, a1] of blocks) {
      const count = Math.floor(((a1 - a0) * r) / SEAT_W)
      for (let i = 0; i < count; i++) {
        const seed = hash(++n * 12.9898 + r * 78.233)
        const a = a0 + ((i + 0.5) * (a1 - a0)) / count + (hash(seed * 91) - 0.5) * 0.08 / r
        if (r > DRAPE_R && Math.abs(a) > DRAPE_A) continue
        const s = 0.95 + 0.1 * hash(seed * 31)
        q.setFromAxisAngle(up, a + (hash(seed * 17) - 0.5) * 0.22)
        const m = new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r), q, new THREE.Vector3(s, s, s))
        // pick a figure, children rarer
        let pick = hash(seed * 7) * VARIANTS.reduce((t, v) => t + v.weight, 0)
        let variant = 0
        while (pick > VARIANTS[variant].weight) pick -= VARIANTS[variant++].weight
        const sector = Math.min(SECTORS - 1, Math.max(0, Math.floor(((a + SPAN) / (2 * SPAN)) * SECTORS)))
        out.push({ m, seed, variant, near: r < near, empty: hash(seed * 53) < 0.06, sector, r })
      }
    }
  }
  return out
}

/** A loaded glTF mesh as plain float geometry in the file's space, ready to instance. */
function bakeGeometry(root: THREE.Object3D, name: string) {
  const mesh = root.getObjectByName(name) as THREE.Mesh | undefined
  if (!mesh) throw new Error(`audience.glb has no ${name}`)
  const g = mesh.geometry.clone()
  // quantised positions carry their scale on the node; unpack them and apply it
  for (const key of ['position', 'normal']) {
    const a = g.getAttribute(key) as THREE.BufferAttribute
    const f = new Float32Array(a.count * 3)
    for (let i = 0; i < a.count; i++) for (let c = 0; c < 3; c++) f[i * 3 + c] = a.getComponent(i, c)
    g.setAttribute(key, new THREE.BufferAttribute(f, 3))
  }
  mesh.updateWorldMatrix(true, false)
  g.applyMatrix4(mesh.matrixWorld)
  g.computeBoundingSphere()
  return g
}

const vert = /* glsl */ `
  attribute float aSeed;
  attribute vec4 color;
  uniform float uTime;
  uniform float uApplause;
  uniform float uNeck;
  uniform vec3 uCam;
  varying vec3 vN;
  varying vec3 vWorld;
  varying vec3 vMask;
  varying float vSeed;
  #include <fog_pars_vertex>
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    vec3 p = position;
    vec3 n = normal;
    float s = aSeed * 100.0;
    mat3 basis = mat3(instanceMatrix);
    // only the head turns, so only head vertices pay for working out where to look
    if (color.r > 0.0) {
      // the visitor, in this figure's own frame (instances only turn and scale)
      vec3 cam = transpose(basis) * (uCam - instanceMatrix[3].xyz);
      float watch = smoothstep(15.0, 4.0, length(cam.xz));
      float toward = clamp(atan(-cam.x, -cam.z), -1.15, 1.15);
      // most keep their eyes on the ring; a few look about; the nearest follow you as you pass
      float idle = sin(uTime * (0.09 + 0.12 * hash(s)) + s * 7.0) * 0.5 * step(0.62, hash(s + 2.0));
      float yaw = mix(idle, toward, watch) * color.r;
      float c = cos(yaw), sn = sin(yaw);
      vec3 pivot = vec3(0.0, uNeck, 0.0);
      vec3 d = p - pivot;
      p = pivot + vec3(d.x * c + d.z * sn, d.y, -d.x * sn + d.z * c);
      n = vec3(n.x * c + n.z * sn, n.y, -n.x * sn + n.z * c);
    }
    float body = smoothstep(0.45, 0.9, position.y);
    p.y += sin(uTime * (0.7 + hash(s + 1.0) * 0.8) + s) * 0.006 * body;
    // the house rises a little when a card lands
    p.y += uApplause * (0.02 + 0.04 * hash(s + 4.0)) * (0.5 + 0.5 * sin(uTime * 9.0 + s)) * body;
    vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    vN = normalize(mat3(modelMatrix) * basis * n);
    vMask = color.rgb;
    vSeed = s;
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const frag = /* glsl */ `
  uniform float uLight;
  uniform float uTime;
  uniform float uBench;
  uniform vec3 uCam;
  varying vec3 vN;
  varying vec3 vWorld;
  varying vec3 vMask;
  varying float vSeed;
  #include <common>
  #include <fog_pars_fragment>
  float h1(float n) { return fract(sin(n) * 43758.5453); }
  vec3 cloth(float s) {
    float k = h1(s + 9.0);
  #ifdef FEST
    // a student crowd in the dark, as in the key art: black, charcoal, denim, olive, grey hoodies, a few maroon
    // and sand tees, the odd white shirt catching the light. Muted, so the ring keeps the colour
    if (k < 0.22) return vec3(0.03, 0.03, 0.035);
    if (k < 0.36) return vec3(0.075, 0.075, 0.08);
    if (k < 0.5) return vec3(0.05, 0.075, 0.15);
    if (k < 0.6) return vec3(0.1, 0.11, 0.06);
    if (k < 0.72) return vec3(0.2, 0.2, 0.21);
    if (k < 0.81) return vec3(0.22, 0.04, 0.05);
    if (k < 0.89) return vec3(0.33, 0.26, 0.18);
    if (k < 0.95) return vec3(0.26, 0.17, 0.05);
    return vec3(0.5, 0.48, 0.45);
  #endif
  #ifdef SILHOUETTE
    if (k < 0.3) return ${CLOTH[0]};
    if (k < 0.45) return ${CLOTH[1]};
    if (k < 0.57) return ${CLOTH[2]};
    if (k < 0.66) return ${CLOTH[3]};
    if (k < 0.8) return ${CLOTH[4]};
    if (k < 0.9) return ${CLOTH[5]};
    return ${CLOTH[6]};
  #endif
    // Sunday best gone dark: black coats, wine, bottle green, mustard, slate, navy, umber
    if (k < 0.3) return vec3(0.03, 0.026, 0.03);
    if (k < 0.45) return vec3(0.14, 0.022, 0.03);
    if (k < 0.57) return vec3(0.025, 0.07, 0.045);
    if (k < 0.66) return vec3(0.18, 0.11, 0.03);
    if (k < 0.8) return vec3(0.07, 0.07, 0.075);
    if (k < 0.9) return vec3(0.022, 0.03, 0.09);
    return vec3(0.1, 0.055, 0.03);
  }
  void main() {
    vec3 N = normalize(vN);
    float r = length(vWorld.xz);
    vec3 L = normalize(vec3(0.0, 9.0, 0.0) - vWorld);
    float wrap = max(dot(N, L) * 0.6 + 0.4, 0.0);
    float reach = pow(clamp(1.25 - r / 62.0, 0.04, 1.0), 2.0);
    float beam = 0.6 + 0.4 * sin(atan(vWorld.x, vWorld.z) * 3.0 + uTime * 0.2);
    float hat = step(0.9, vMask.r) * (1.0 - vMask.g);
    // skin: a range of browns, one per person
    vec3 skin = vec3(0.6, 0.4, 0.29) * (0.55 + 0.5 * h1(vSeed + 3.0));
    vec3 alb = uBench > 0.5 ? vec3(0.05, 0.028, 0.018) : mix(cloth(vSeed) * (1.0 - hat * 0.55), skin, vMask.g);
    float ao = mix(0.28, 1.0, vMask.b);
    vec3 warm = vec3(1.0, 0.5, 0.22);
    vec3 col = alb * (0.06 + warm * wrap * wrap * reach * beam * uLight * 1.6) * ao;
    // the truss lamps overhead put a line of light on shoulders and hat crowns
    float top = max(N.y, 0.0);
    col += alb * vec3(1.0, 0.62, 0.32) * top * top * top * 0.5 * uLight * ao;
  #ifdef SILHOUETTE
    // the dark look: an audience of silhouettes; only the nearer rows catch the moon on their edges
    vec3 V = normalize(uCam - vWorld);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 5.0);
    col = alb * (0.03 + wrap * reach * uLight * 0.25) * ao
      + ${vec3Of(PAL.fill)} * rim * reach * 0.26 * ao * (1.0 - uBench * 0.8)
      + ${vec3Of(PAL.fill)} * top * top * top * top * reach * 0.05 * ao * uLight;
  #endif
  #ifdef FEST
    // fest night, lit like the key art: the ring is the light. Faces and fronts turned to it glow warm, every
    // silhouette's edge on the ring's side catches a line of orange, the red canopy sky lies on shoulders and hair,
    // and a cold teal fill holds the shadows. The house itself stays dark and muted under the ring's colour.
    vec3 V2 = normalize(uCam - vWorld);
    vec3 toRing = normalize(vec3(0.0, 4.7, 0.0) - vWorld);
    float face = max(dot(N, toRing), 0.0);
    float edge = pow(1.0 - max(dot(N, V2), 0.0), 2.4) * smoothstep(-0.25, 0.55, dot(N, toRing));
    float ang = atan(vWorld.x, vWorld.z);
    vec3 ring = mix(vec3(1.0, 0.46, 0.2), vec3(1.0, 0.68, 0.32), 0.5 + 0.5 * sin(ang * 2.0 + uTime * 0.35));
    float lit = 0.55 + 0.45 * uLight;
    col = alb * (vec3(0.5, 0.11, 0.08) * top * 0.55 + vec3(0.05, 0.2, 0.19) * (1.0 - top) * 0.32
        + ring * face * face * (0.22 + 0.78 * reach) * beam * 1.25) * ao * lit
      + ring * edge * (0.12 + 0.42 * reach) * ao * (1.0 - uBench * 0.8) * lit;
    // the far rows sink into the warm haze of the tent, so the house has depth instead of reading as a wall
    float far = smoothstep(22.0, 78.0, distance(vWorld, uCam));
    col = mix(col, vec3(0.085, 0.03, 0.032) * lit, far * 0.55);
    col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))), 0.15);
    float phone = step(0.985, h1(vSeed * 13.1 + floor(uTime * 0.25 + vSeed * 7.0))) * vMask.g * (1.0 - uBench);
    col += vec3(0.55, 0.7, 1.0) * phone * 0.6;
  #endif
    // a camera flash, somewhere in the dark
    float f = fract(uTime * 4.0);
    float flash = step(0.9993, h1(floor(uTime * 4.0) + vSeed * 0.73)) * smoothstep(0.0, 0.05, f) * (1.0 - f);
    col += vec3(1.4, 1.35, 1.25) * flash * (0.25 + vMask.g * 0.75) * uLight * (1.0 - uBench);
    // the nearest are backs of heads in shadow, never lit faces filling the frame
  #ifdef FEST
    col *= mix(0.55, 1.0, smoothstep(3.0, 14.0, distance(vWorld, uCam)));
  #else
    col *= mix(0.32, 1.0, smoothstep(3.0, 14.0, distance(vWorld, uCam)));
  #endif
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

function houseMaterial(neck: number, bench: boolean, shared: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    fog: true,
    defines: FEST ? { FEST: '' } : restyled ? { SILHOUETTE: '' } : {},
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...shared, uNeck: { value: neck }, uBench: { value: bench ? 1 : 0 } },
  })
}

function Crowd({ geometry, material, seats }: { geometry: THREE.BufferGeometry; material: THREE.Material; seats: Seat[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const seeds = new Float32Array(seats.length)
    seats.forEach((s, i) => {
      m.setMatrixAt(i, s.m)
      seeds[i] = s.seed
    })
    m.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1))
    m.instanceMatrix.needsUpdate = true
    // heads turn and the house rises, so give the bounds some room
    m.computeBoundingSphere()
    m.boundingSphere!.radius += 1.5
  }, [seats])
  if (!seats.length) return null
  return <instancedMesh ref={ref} args={[geometry, material, seats.length]} renderOrder={1} />
}

/**
 * The house, seated: about five thousand modelled figures on benches up the rake, as instanced draws
 * per figure and wedge of the house, so the wedges behind the camera are culled. Lit only by what the
 * ring throws back, the nearest ones turn their heads to watch the visitor go past. `near` is the
 * radius inside which the full figures are drawn; beyond it the decimated ones take over.
 */
/** `closeCull`: weak GPUs stop drawing the house once the camera is in close on an act (only a sliver shows behind the card) */
export function House({ near, closeCull = false }: { near: number; closeCull?: boolean }) {
  const { scene } = useGLTF(URL)
  const camera = useThree((s) => s.camera)
  const res = useDisposable(() => {
    const shared = { uTime: { value: 0 }, uLight: { value: 0 }, uApplause: { value: 0 }, uCam: { value: new THREE.Vector3() } }
    const figures = VARIANTS.map((v) => ({
      full: bakeGeometry(scene, v.name),
      lod: bakeGeometry(scene, `${v.name}_lod`),
      mat: houseMaterial(v.neck, false, shared),
    }))
    const bench = { geo: bakeGeometry(scene, 'bench'), mat: houseMaterial(0, true, shared) }
    return { shared, figures, bench }
  })
  const seats = useMemo(() => layout(near), [near])
  // the ghost house: the nearer and middle rows, thinning with distance; fewer where the GPU has less room
  const rich = near >= 40
  const far = rich ? 46 : 38
  const ghostFigures = useDisposable<GhostFigure[]>(() => res.figures.map((f, v) => ({ geometry: softened(f.full), neck: VARIANTS[v].neck, eye: eyesOf(f.full) })))
  const ghosts = useMemo(() => {
    if (!restyled || FEST || HOUSE_AB) return []
    const keep = (r: number) => (r < 24 ? 0.4 : r < 32 ? 0.26 : 0.15) * (rich ? 1 : 0.7)
    return seats.filter((s) => !s.empty && s.r < far && hash(s.seed * 29) < keep(s.r))
  }, [seats, far, rich])
  // one instanced draw per figure, detail level and wedge of the house; each gets its own geometry
  // wrapper (sharing the vertex buffers) because the per-seat attribute differs
  const crowds = useMemo(() => {
    const out: { key: string; geometry: THREE.BufferGeometry; material: THREE.Material; seats: Seat[] }[] = []
    for (let sector = 0; sector < SECTORS; sector++) {
      const here = seats.filter((s) => s.sector === sector)
      out.push({ key: `bench${sector}`, geometry: res.bench.geo.clone(), material: res.bench.mat, seats: here })
      // the dark look: the seats hold ghosts instead (Ghosts.tsx)
      if (restyled && !FEST && HOUSE_AB !== 'crowd') continue
      res.figures.forEach((f, v) => {
        for (const near of [true, false]) {
          const list = here.filter((s) => !s.empty && s.variant === v && s.near === near)
          if (list.length) out.push({ key: `${VARIANTS[v].name}${near ? '' : '_lod'}${sector}`, geometry: (near ? f.full : f.lod).clone(), material: f.mat, seats: list })
        }
      })
    }
    return out
  }, [seats, res])
  useEffect(() => () => crowds.forEach((c) => c.geometry.dispose()), [crowds])

  const root = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const b = show.beat
    if (root.current) root.current.visible = !(closeCull && b.close > 0.985)
    const u = res.shared
    u.uTime.value = clock.elapsedTime
    u.uLight.value = stage.lights * (0.4 + 0.6 * stage.flicker) * (1 - b.outro * 0.8)
    u.uApplause.value = Math.sin(Math.PI * Math.min(1, b.hold * 2.2)) * (b.leave < 1 ? 1 : 0)
    u.uCam.value.copy(camera.position)
  })

  return (
    <group ref={root}>
      {crowds.map((c) => (
        <Crowd key={c.key} geometry={c.geometry} material={c.material} seats={c.seats} />
      ))}
      {restyled && <Ghosts seats={ghosts} figures={ghostFigures} far={far} sectors={SECTORS} />}
      {restyled && <Programmes seats={seats} />}
      {restyled && <Watcher geometry={res.figures[0].full} />}
    </group>
  )
}

/** Programmes left on the benches, pale in the dark: the only sign anyone was ever here. */
function Programmes({ seats }: { seats: Seat[] }) {
  const res = useDisposable(() => {
    const geo = new THREE.PlaneGeometry(0.2, 0.28).rotateX(-Math.PI / 2)
    const mat = new THREE.MeshStandardMaterial({ color: mix(PAL.text, PAL.metal, 0.4), roughness: 0.95 })
    return { geo, mat }
  })
  const picks = useMemo(() => seats.filter((s) => hash(s.seed * 51) < 0.05).slice(0, 260), [seats])
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    const p = new THREE.Vector3()
    picks.forEach((s, i) => {
      p.setFromMatrixPosition(s.m)
      o.position.set(p.x, p.y + 0.46, p.z)
      o.rotation.set(0, hash(s.seed * 7) * 6.28, 0)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [picks])
  return <instancedMesh ref={ref} args={[res.geo, res.mat, picks.length]} />
}

/**
 * One figure in the empty house, still, in silhouette. Only the eyes catch the light. It is somewhere
 * different every act: always across the ring from you, a few rows back, never quite where you looked.
 */
/** the watcher's eyes (only drawn in the restyled look): the palette's poison accent, over-bright */
const EYE = new THREE.Color(PAL.poison).multiplyScalar(1.5 / Math.max(0.01, ...new THREE.Color(PAL.poison).toArray()))

function Watcher({ geometry }: { geometry: THREE.BufferGeometry }) {
  const res = useDisposable(() => ({
    body: new THREE.MeshBasicMaterial({ color: PAL.bg }),
    eye: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
    eyeGeo: new THREE.SphereGeometry(0.022, 8, 6),
  }))
  const g = useRef<THREE.Group>(null)
  const st = useRef({ act: -2 })
  useFrame(({ clock }) => {
    const o = g.current
    if (!o) return
    const b = show.beat
    const act = b.arrive < 0.99 ? -1 : b.act
    if (act !== st.current.act && (show.cut > 0.6 || st.current.act === -2 || b.arrive < 1)) {
      st.current.act = act
      // across the ring from the mark the camera works at, offset per act
      const offs = [0.2, -0.32, 0.45, -0.12]
      const a = act < 0 ? 0.62 : -0.46 + Math.PI + offs[act]
      const r = act < 0 ? 24.3 : 20.3 + act * 2
      o.position.set(Math.sin(a) * r, rakeY(r + 0.7), Math.cos(a) * r)
      o.rotation.y = a
    }
    // the eyes: dim, brighter in the dark, and a blink now and then
    const t = clock.elapsedTime
    const blink = Math.sin(t * 0.37) > 0.995 ? 0 : 1
    const k = (0.5 + 1.8 * (1 - stage.flicker) + 2.2 * show.cut + 1.5 * b.outro) * blink
    res.eye.color.copy(EYE).multiplyScalar(k)
  })
  return (
    <group ref={g}>
      <mesh geometry={geometry} material={res.body} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={res.eyeGeo} material={res.eye} position={[s * 0.045, 1.33, -0.13]} />
      ))}
    </group>
  )
}
