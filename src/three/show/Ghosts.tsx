import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../../lib/store'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { useDisposable } from '../useDisposable'
import { show } from './state'
import { EYE_DIM, EYE_HOT, GHOST_A, GHOST_B, GHOST_GLSL } from './ghost'

export interface GhostSeat {
  m: THREE.Matrix4
  seed: number
  variant: number
  r: number
  sector: number
}

export interface GhostFigure {
  geometry: THREE.BufferGeometry
  neck: number
  /** half the distance between the eyes, their height and how far forward (-z) they sit */
  eye: [number, number, number]
}

const hash = (n: number) => {
  const s = Math.sin(n) * 43758.5453
  return s - Math.floor(s)
}

/** The figure with its facets smoothed away (the ghosts are all soft edge), sharing nothing with the house's copy. */
export function softened(g: THREE.BufferGeometry) {
  const c = g.clone()
  c.deleteAttribute('normal')
  const m = mergeVertices(c, 1e-3)
  c.dispose()
  m.computeVertexNormals()
  m.computeBoundingSphere()
  return m
}

/** Where the eyes are on one of the Blender figures: the front of the head's skin, a little above the middle. */
export function eyesOf(g: THREE.BufferGeometry): [number, number, number] {
  const p = g.getAttribute('position')
  const c = g.getAttribute('color')
  const min = new THREE.Vector3(Infinity, Infinity, Infinity)
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity)
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    // head (red) and skin (green): the face
    if (c.getX(i) < 0.5 || c.getY(i) < 0.5) continue
    v.fromBufferAttribute(p, i)
    min.min(v)
    max.max(v)
  }
  if (!Number.isFinite(min.x)) return [0.045, 1.33, -0.13]
  return [Math.max(0.03, (max.x - min.x) * 0.2), min.y + (max.y - min.y) * 0.56, min.z - 0.004]
}

const bodyVert = /* glsl */ `
  attribute float aSeed;
  attribute vec4 color;
  uniform float uTime;
  uniform float uNeck;
  uniform float uApplause;
  uniform vec3 uCam;
  varying vec3 vN;
  varying vec3 vWorld;
  varying float vHead;
  varying float vSkin;
  varying float vSeed;
  varying float vY;
  varying float vPresence;
  #include <fog_pars_vertex>
  ${GHOST_GLSL}
  void main() {
    vec3 p = position;
    vec3 n = normal;
    float s = aSeed * 100.0;
    mat3 basis = mat3(instanceMatrix);
    if (color.r > 0.0) {
      vec3 cam = transpose(basis) * (uCam - instanceMatrix[3].xyz);
      float yaw = gYaw(s, cam, uTime) * color.r;
      p = gTurn(p, uNeck, yaw);
      n = gTurn(n + vec3(0.0, uNeck, 0.0), uNeck, yaw) - vec3(0.0, uNeck, 0.0);
    }
    float body = smoothstep(0.45, 0.9, position.y);
    // they drift, rather than breathe
    p.x += sin(uTime * 0.6 + s + position.y * 2.0) * 0.012 * body;
    p.y += sin(uTime * (0.5 + gHash(s + 1.0) * 0.5) + s) * 0.02 * body;
    p.y += uApplause * (0.02 + 0.04 * gHash(s + 4.0)) * (0.5 + 0.5 * sin(uTime * 9.0 + s)) * body;
    vec4 world = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vWorld = world.xyz;
    vN = normalize(mat3(modelMatrix) * basis * n);
    vHead = color.r;
    vSkin = color.g;
    vSeed = s;
    vY = position.y;
    vPresence = gPresence(s, uTime);
    vec4 mvPosition = viewMatrix * world;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`

const bodyFrag = /* glsl */ `
  uniform float uTime;
  uniform float uLight;
  uniform float uCut;
  uniform float uFar;
  uniform float uGain;
  uniform vec3 uCam;
  varying vec3 vN;
  varying vec3 vWorld;
  varying float vHead;
  varying float vSkin;
  varying float vSeed;
  varying float vY;
  varying float vPresence;
  #include <common>
  #include <fog_pars_fragment>
  float h1(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(uCam - vWorld);
    float ndv = abs(dot(N, V));
    // a soft silhouette: bright at the edges, a faint glow through the body, the head glowing most
    float rim = pow(1.0 - ndv, 1.8);
    float glow = 0.04 + 0.07 * vSkin * vHead;
    // hats and bonnets are the dimmest part of them
    float hat = step(0.9, vHead) * (1.0 - vSkin);
    rim *= 1.0 - 0.45 * hat;
    // from the lap down they are not quite there
    float legs = smoothstep(0.35, 1.05, vY);
    // some are barely there at all
    float strength = 0.3 + 0.7 * h1(vSeed + 31.0) * h1(vSeed + 37.0) + 0.25 * step(0.85, h1(vSeed + 41.0));
    // ectoplasm: slow patches climbing through them, so parts of a figure come and go
    vec3 q = vWorld * vec3(5.0, 3.2, 5.0) + vec3(vSeed, -uTime * 0.9, vSeed * 0.7);
    float n = sin(q.x + sin(q.y * 1.3)) * sin(q.y + sin(q.z * 1.7)) * sin(q.z * 1.1 + q.x * 0.6);
    float wisp = 0.45 + 0.55 * smoothstep(-0.45, 0.5, n);
    vec3 tint = mix(${GHOST_A}, ${GHOST_B}, h1(vSeed + 21.0) * 0.8);
    float d = distance(vWorld, uCam);
    // the far rows dissolve into the haze; the ones you brush past in the aisle fade before they fill the frame
    float haze = smoothstep(uFar, uFar * 0.62, length(vWorld.xz));
    float near = smoothstep(1.4, 4.5, d);
    // a little more across the ring, where they are only a few pixels tall
    float k = vPresence * haze * near * (1.0 - uCut) * (0.5 + 0.5 * uLight) * uGain * mix(1.0, 1.6, smoothstep(10.0, 30.0, d));
    vec3 col = tint * (rim * 0.6 + glow) * legs * wisp * strength * k;
  #ifdef USE_FOG
    // additive: fog takes light away rather than adding the fog colour
    #ifdef FOG_EXP2
      float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogF = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    col *= 1.0 - fogF * 0.85;
  #endif
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const eyeVert = /* glsl */ `
  attribute float aSeed;
  attribute vec4 aEye;
  attribute float aHot;
  attribute float aSide;
  uniform float uTime;
  uniform float uCut;
  uniform float uDark;
  uniform float uFar;
  uniform float uPx;
  uniform vec3 uCam;
  varying vec2 vUv;
  varying float vLevel;
  varying float vHot;
  ${GHOST_GLSL}
  void main() {
    float s = aSeed * 100.0;
    mat3 basis = mat3(instanceMatrix);
    vec3 cam = transpose(basis) * (uCam - instanceMatrix[3].xyz);
    float yaw = gYaw(s, cam, uTime);
    vec3 e = gTurn(vec3(aSide * aEye.x, aEye.y, aEye.z), aEye.w, yaw);
    vec3 fwd = vec3(-sin(yaw), 0.0, -cos(yaw));
    vec4 world = modelMatrix * instanceMatrix * vec4(e, 1.0);
    vec3 toCam = uCam - world.xyz;
    float dist = length(toCam);
    // only from in front: no eyes glowing through the back of a head
    float facing = smoothstep(0.1, 0.45, dot(normalize(mat3(modelMatrix) * basis * fwd), toCam / dist));
    float pres = gPresence(s, uTime);
    float blink = step(sin(uTime * (0.21 + 0.3 * gHash(s + 3.0)) + s * 9.0), 0.985);
    // dim glints, a few burning pairs; in the dark and in the cuts every pair lights, body or no body
    float lit = pres * (0.035 + 1.7 * aHot) * (1.0 - uCut) + uCut * (0.55 + 1.6 * aHot) + uDark * (0.12 + 0.9 * aHot);
    float haze = smoothstep(uFar * 1.05, uFar * 0.6, length(world.xz));
    float near = smoothstep(1.2, 3.0, dist);
    // never smaller than about a pixel and a half, with the light spread over the larger glint
    float size = max(0.03, dist * uPx * 1.6);
    vLevel = lit * blink * facing * haze * near * (0.03 / size) * (0.03 / size);
    vHot = aHot;
    vUv = position.xy;
    vec4 mv = viewMatrix * world;
    mv.xy += position.xy * size;
    gl_Position = projectionMatrix * mv;
    if (vLevel < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
`

const eyeFrag = /* glsl */ `
  varying vec2 vUv;
  varying float vLevel;
  varying float vHot;
  void main() {
    float d = dot(vUv, vUv);
    float a = exp(-d * 5.0) - 0.0067;
    if (a <= 0.0) discard;
    vec3 c = mix(${EYE_DIM}, ${EYE_HOT}, vHot);
    gl_FragColor = vec4(c * a * vLevel * 3.0, 1.0);
    #include <colorspace_fragment>
  }
`

function GhostDraw({ geometry, material, seats }: { geometry: THREE.BufferGeometry; material: THREE.Material; seats: GhostSeat[] }) {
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
    m.computeBoundingSphere()
    m.boundingSphere!.radius += 1.5
  }, [seats])
  return <instancedMesh ref={ref} args={[geometry, material, seats.length]} renderOrder={4} />
}

function EyeDraw({ geometry, material, seats }: { geometry: THREE.BufferGeometry; material: THREE.Material; seats: GhostSeat[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    seats.forEach((s, i) => m.setMatrixAt(i, s.m))
    m.instanceMatrix.needsUpdate = true
  }, [seats])
  return <instancedMesh ref={ref} args={[geometry, material, seats.length]} frustumCulled={false} renderOrder={5} />
}

/** two soft quads per spectator, one draw for the whole house */
function eyeGeometry(seats: GhostSeat[], figures: GhostFigure[]) {
  const base = new THREE.InstancedBufferGeometry()
  const pos: number[] = []
  const side: number[] = []
  const idx: number[] = []
  for (const sd of [-1, 1]) {
    const o = pos.length / 3
    pos.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0)
    side.push(sd, sd, sd, sd)
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  base.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1))
  base.setIndex(idx)
  const seed = new Float32Array(seats.length)
  const eye = new Float32Array(seats.length * 4)
  const hot = new Float32Array(seats.length)
  seats.forEach((s, i) => {
    const f = figures[s.variant]
    seed[i] = s.seed
    eye.set([f.eye[0], f.eye[1], f.eye[2], f.neck], i * 4)
    // a few pairs, mostly in the nearer rows, really look at you
    hot[i] = hash(s.seed * 61) < (s.r < 30 ? 0.13 : 0.06) ? 0.6 + 0.4 * hash(s.seed * 67) : 0
  })
  base.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1))
  base.setAttribute('aEye', new THREE.InstancedBufferAttribute(eye, 4))
  base.setAttribute('aHot', new THREE.InstancedBufferAttribute(hot, 1))
  return base
}

/**
 * The ghost audience: the house closed in 1927, and it is still full. A few hundred translucent
 * spectators (additive, so no sorting and no depth writes) drawn per figure and wedge so the wedges
 * behind the camera are culled; heads turn to follow the visitor; in the cuts only their eyes stay lit.
 */
export function Ghosts({ seats, figures, far, sectors }: { seats: GhostSeat[]; figures: GhostFigure[]; far: number; sectors: number }) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const res = useDisposable(() => {
    const shared = {
      uTime: { value: 0 },
      uLight: { value: 0 },
      uCut: { value: 0 },
      uDark: { value: 0 },
      uApplause: { value: 0 },
      uFar: { value: far },
      uGain: { value: 1 },
      uPx: { value: 0.001 },
      uCam: { value: new THREE.Vector3() },
    }
    const bodies = figures.map(
      (f) =>
        new THREE.ShaderMaterial({
          vertexShader: bodyVert,
          fragmentShader: bodyFrag,
          fog: true,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...shared, uNeck: { value: f.neck } },
        }),
    )
    const eyes = new THREE.ShaderMaterial({
      vertexShader: eyeVert,
      fragmentShader: eyeFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: shared,
    })
    return { shared, bodies, eyes }
  })
  const draws = useMemo(() => {
    const out: { key: string; geometry: THREE.BufferGeometry; material: THREE.Material; seats: GhostSeat[] }[] = []
    for (let sector = 0; sector < sectors; sector++) {
      figures.forEach((f, v) => {
        const list = seats.filter((s) => s.sector === sector && s.variant === v)
        if (list.length) out.push({ key: `g${v}-${sector}`, geometry: f.geometry.clone(), material: res.bodies[v], seats: list })
      })
    }
    return out
  }, [seats, figures, sectors, res])
  useEffect(() => () => draws.forEach((d) => d.geometry.dispose()), [draws])
  const eyeGeo = useMemo(() => eyeGeometry(seats, figures), [seats, figures])
  useEffect(() => () => eyeGeo.dispose(), [eyeGeo])

  useFrame(({ clock }) => {
    const b = show.beat
    const u = res.shared
    u.uTime.value = clock.elapsedTime
    u.uLight.value = stage.lights * (0.4 + 0.6 * stage.flicker) * (1 - b.outro * 0.6)
    u.uCut.value = show.cut
    u.uDark.value = Math.max(1 - stage.flicker, b.outro * 0.8)
    u.uApplause.value = Math.sin(Math.PI * Math.min(1, b.hold * 2.2)) * (b.leave < 1 ? 1 : 0)
    u.uCam.value.copy(camera.position)
    const cam = camera as THREE.PerspectiveCamera
    // radians per pixel, for the eyes' minimum size
    u.uPx.value = THREE.MathUtils.degToRad(cam.fov ?? 40) / Math.max(1, size.height)
  })

  return (
    <group>
      {draws.map((d) => (
        <GhostDraw key={d.key} geometry={d.geometry} material={d.material} seats={d.seats} />
      ))}
      {seats.length > 0 && <EyeDraw geometry={eyeGeo} material={res.eyes} seats={seats} />}
    </group>
  )
}
