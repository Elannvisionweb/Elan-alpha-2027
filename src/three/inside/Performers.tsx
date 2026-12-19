import { useGLTF } from '@react-three/drei'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Quality } from '../../lib/device'
import { prefersReducedMotion, aniso } from '../../lib/device'
import { useDisposable } from '../useDisposable'
import { LAYER } from '../show/Zone'
import { show } from '../show/state'

/*
 * The performers either side of the stage, from the user's side art (design-refs/inside-layers/side.png) made into
 * 3D relief models in Blender (scripts/inside-models.py, then scripts/blender/inside_performers.py; the working
 * file is asset-src/blender/inside-performers.blend). Each figure is its own carved model with the painting on
 * it, staged at its own depth so the groups open up as the camera walks past, and each moves on its own: the
 * monkeys rock to their saxophones, the bear rocks on his unicycle, the troupe sways on the elephant, the pins
 * juggle, the caged hands rattle, and the jester leans back to breathe the painted fire.
 *
 * One draw per figure, one shared shader (painted colour, a soft key from above, the fire's glow), no lights.
 */

const calm = typeof window !== 'undefined' && prefersReducedMotion()
const seesInside = (camera: THREE.Camera) => camera.layers.isEnabled(LAYER.inside)
/** metres per pixel of the 4096-wide side layer (as in the Blender script) */
const S = 0.0135
const FIRE = new THREE.Color('#ff8a2a')

/* ───────────────────────────── the painted fire ───────────────────────────── */

/** the breath: a swig, a blast of about two seconds, then only a tongue of flame at the torch */
const PERIOD = 5.6
export const breathAt = (t: number) => {
  const ph = ((t % PERIOD) + PERIOD) % PERIOD
  return THREE.MathUtils.smoothstep(ph, 0, 0.18) * (1 - THREE.MathUtils.smoothstep(ph, 1.9, 2.5))
}
const BREATH_GLSL = /* glsl */ `
  float breath(float t) {
    float ph = mod(t, ${PERIOD.toFixed(2)});
    return smoothstep(0.0, 0.18, ph) * (1.0 - smoothstep(1.9, 2.5, ph));
  }
`

const flameFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uE;
  uniform float uOn;
  uniform vec2 uMouth;
  uniform vec2 uTip;
  uniform float uAspect;
  varying vec2 vUv;
  void main() {
    // the painted blast grows out of his mouth with the breath and licks and wavers as it goes
    vec2 axis = (uTip - uMouth) * vec2(uAspect, 1.0);
    float len = length(axis);
    vec2 dir = axis / len;
    vec2 nrm = vec2(-dir.y, dir.x);
    vec2 p = (vUv - uMouth) * vec2(uAspect, 1.0);
    float grow = mix(0.13, 1.0, uE) * (0.94 + 0.06 * sin(uTime * 23.0));
    float along = dot(p, dir) / (len * grow);
    float across = dot(p, nrm) / (len * grow);
    across += sin(along * 11.0 - uTime * 17.0) * 0.035 * along + sin(along * 23.0 - uTime * 29.0) * 0.012 * along;
    along -= 0.04 * sin(uTime * 9.0 + across * 20.0) * along;
    vec2 q = uMouth + (dir * along + nrm * across) * len / vec2(uAspect, 1.0);
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) discard;
    vec4 c = texture2D(uMap, q);
    float a = c.a * (0.85 + 0.15 * sin(uTime * 31.0 + along * 13.0));
    if (a < 0.02) discard;
    // the fire is light, not paint: brighter than anything else on the flat
    vec3 col = c.rgb * (1.2 + 0.6 * uE) * uOn;
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`

/** the fire layer, in the side layer's pixels: its crop, the jester's mouth and the tip of the painted blast */
const FLAME = { url: '/assets/inside/flame.webp', crop: [2150, 0, 3050, 700], mouth: [2990, 636], tip: [2150, 40] }

/** The painted blast, drawn about the jester's mouth (this group's origin), in his own frame. */
export function PaintedFire() {
  const tex = useLoader(THREE.TextureLoader, FLAME.url)
  const res = useDisposable(() => {
    const [x0, y0, x1, y1] = FLAME.crop
    const w = (x1 - x0) * S
    const h = (y1 - y0) * S
    const centre = new THREE.Vector2(((x0 + x1) / 2 - FLAME.mouth[0]) * S, (FLAME.mouth[1] - (y0 + y1) / 2) * S)
    const uvOf = (x: number, y: number) => new THREE.Vector2((x - x0) / (x1 - x0), (y1 - y) / (y1 - y0))
    const t = tex.clone()
    t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: flameFrag,
      uniforms: {
        uMap: { value: t },
        uTime: { value: 0 },
        uE: { value: 0 },
        uOn: { value: 1 },
        uMouth: { value: uvOf(FLAME.mouth[0], FLAME.mouth[1]) },
        uTip: { value: uvOf(FLAME.tip[0], FLAME.tip[1]) },
        uAspect: { value: w / h },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    })
    return { geo: new THREE.PlaneGeometry(w, h), mat, centre, t }
  })
  useFrame(({ clock, camera }) => {
    if (!seesInside(camera)) return
    const u = res.mat.uniforms
    u.uTime.value = clock.elapsedTime
    u.uE.value = calm ? 0.5 : breathAt(clock.elapsedTime)
    u.uOn.value = 1 - 0.5 * show.cut
  })
  return <mesh geometry={res.geo} material={res.mat} position={[res.centre.x, res.centre.y, 0.05]} renderOrder={4} />
}

/* ───────────────────────────── the fire-eater's breath ───────────────────────────── */

const fireVert = /* glsl */ `
  attribute float aSeed;
  attribute vec3 aRnd;
  uniform float uTime;
  uniform float uScale;
  uniform float uMin;
  uniform vec3 uDir;
  uniform float uK;
  varying vec3 vC;
  varying float vA;
  ${BREATH_GLSL}
  void main() {
    float life = 0.75 + 0.5 * aRnd.x;
    float age = mod(uTime + aSeed * 7.31, life);
    float e = breath(uTime - age);
    float k = age / life;
    // in a blast the flame roars out along the breath; otherwise a small torch flame licks upwards
    float speed = mix(1.6, 11.0, e);
    vec3 dir = normalize(mix(vec3(0.0, 1.0, 0.0), uDir, e));
    vec3 side = normalize(cross(dir, vec3(0.0, 0.0, 1.0)));
    vec3 up2 = cross(side, dir);
    float spread = (0.12 + 0.55 * k) * speed * age * mix(0.6, 1.0, e);
    vec3 p = dir * speed * age * (1.0 - 0.3 * k)
      + side * (aRnd.y - 0.5) * spread + up2 * (aRnd.z - 0.5) * spread * 0.6
      + vec3(0.0, 2.2 * age * age, 0.0)
      + vec3(sin(age * 9.0 + aSeed * 40.0), 0.0, cos(age * 7.0 + aSeed * 23.0)) * 0.25 * k * speed * 0.2;
    // the core is white-yellow, burning to orange, red and out
    vec3 c = mix(vec3(1.0, 0.95, 0.78) * 2.6, vec3(1.0, 0.55, 0.12) * 2.0, smoothstep(0.0, 0.3, k));
    c = mix(c, vec3(0.75, 0.13, 0.03) * 1.2, smoothstep(0.35, 0.8, k));
    vC = c;
    vA = pow(1.0 - k, 1.4) * mix(0.35, 1.0, e);
    float size = (0.18 + 1.9 * k) * mix(0.35, 1.0, e);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(size * uK * uScale / max(-mv.z, 1.0), uMin);
  }
`
const fireFrag = /* glsl */ `
  varying vec3 vC;
  varying float vA;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float d = exp(-r * r * 3.0);
    if (vA * d < 0.01) discard;
    gl_FragColor = vec4(vC * d * vA * 0.85, 1.0);
  }
`
/** Sparks and heat from his mouth (this group's origin), over the painted fire. */
export function FireBreath({ quality, fire }: { quality: Quality; fire: { k: number } }) {
  const n = quality === 'high' ? 700 : quality === 'medium' ? 420 : 220
  const { size, viewport } = useThree()
  const res = useDisposable(() => {
    let s = 9
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: n }, () => rnd()), 1))
    geo.setAttribute('aRnd', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, () => rnd()), 3))
    const mat = new THREE.ShaderMaterial({
      vertexShader: fireVert,
      fragmentShader: fireFrag,
      // up and to the left across the painting (the way his painted flame went), a little out towards the house
      uniforms: { uTime: { value: 0 }, uScale: { value: 900 }, uMin: { value: 1.5 }, uK: { value: GROUP_K }, uDir: { value: new THREE.Vector3(-0.8, 0.56, 0.22).normalize() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
    const glow = new THREE.SpriteMaterial({ map: glowTexture(), color: FIRE.clone(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })
    return { geo, mat, glow }
  })
  const sprite = useRef<THREE.Sprite>(null)
  useFrame(({ clock, camera }) => {
    if (!seesInside(camera)) return
    const t = clock.elapsedTime
    const u = res.mat.uniforms
    u.uTime.value = t
    u.uScale.value = size.height * viewport.dpr
    u.uMin.value = 1.2 * viewport.dpr
    const e = calm ? 0.5 : breathAt(t)
    fire.k = 0.25 + 1.6 * e * (0.85 + 0.15 * Math.sin(t * 40))
    res.glow.opacity = 0.35 + 0.65 * e
    if (sprite.current) sprite.current.scale.setScalar(3 + 9 * e)
  })
  return (
    <group position={[0, 0, 0.2]}>
      <points geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={8} />
      <sprite ref={sprite} material={res.glow} position={[-2.2, 1.6, 0.3]} renderOrder={7} />
    </group>
  )
}

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.3, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}


/* ───────────────────────────── the figures ───────────────────────────── */

const URL = '/assets/inside/performers.glb'

/**
 * Each side of the stage is one group, turned to face the aisle; its figures keep their places in the painting
 * across and up, and step forward or back (z, metres towards the house) so the group has depth.
 * dy brings a figure down from its height in the painting to stand at seat level (the bear keeps to his wire, the
 * cage hangs). rock: [radians, speed, phase] about the figure's pivot; bob: [metres, speed].
 */
type Motion = { z: number; dy?: number; rock?: [number, number, number]; bob?: [number, number]; rattle?: boolean }
const MOTION: Record<string, Motion> = {
  monkeys_l: { z: 5, rock: [0.035, 2.2, 0] },
  pins: { z: -1.5, dy: -5, rock: [0.09, 2.6, 0.5], bob: [0.18, 5.2] },
  troupe: { z: 0, dy: -6, rock: [0.012, 0.9, 0], bob: [0.07, 1.8] },
  monkeys_r: { z: 5, rock: [0.035, 2.0, Math.PI] },
  jester: { z: 3.4, dy: -4.4, rock: [0.03, 1.8, 0] },
  wagon: { z: 2.4, dy: -4.4, bob: [0.025, 3.1] },
  bear: { z: 1.2, rock: [0.07, 1.25, 0] },
  wire: { z: 1.2 },
  cage: { z: -1.5, rattle: true },
}
/**
 * The two groups flank the ring as the painting has them: placed off the camera's resting view of the ring (the
 * wide shot, Direction.tsx: yaw -0.305, 25 m out), SIDE_D metres in front of the lens and SIDE_X either side of
 * its axis, so one stands at each edge of the frame between the ring and the front of the house, turned to the
 * audience. GROUP_K shrinks the painting's scale (1.35 cm a pixel) to fit them in beside the stage; `lift` puts
 * the lowest figure's feet on the floor. `centre` is the point of the painting (x across, metres) at the middle.
 */
const WIDE_YAW = -0.305
const WIDE_R = 25
const SIDE_D = 20
const SIDE_X = 11
const GROUP_K = 0.38
const WIDE_CAM = new THREE.Vector3(Math.sin(WIDE_YAW) * WIDE_R, 0, Math.cos(WIDE_YAW) * WIDE_R)
const sideAt = (dir: number) => {
  const fwd = WIDE_CAM.clone().negate().normalize()
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x)
  return WIDE_CAM.clone().addScaledVector(fwd, SIDE_D).addScaledVector(right, dir * SIDE_X)
}
const SIDES = {
  L: { at: sideAt(-1), centre: (725 - 2048) * S, lift: -(2304 - 2027) * S },
  R: { at: sideAt(1), centre: (3364 - 2048) * S, lift: -(2304 - 1999) * S },
}
const faceCam = (at: THREE.Vector3) => Math.atan2(WIDE_CAM.x - at.x, WIDE_CAM.z - at.z)
/** the jester's mouth in his own frame (pivot at his feet: layer px 3060, 1070) */
const MOUTH = new THREE.Vector3((2990 - 3060) * S, (1070 - 636) * S, 0.75)

const paintVert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const paintFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOn;
  uniform float uFire;
  uniform vec3 uFirePos;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vec4 c = texture2D(uMap, vUv);
    if (c.a < 0.1) discard;
    vec3 N = normalize(vN);
    // the painting keeps its own light; the carving adds a soft key from the canopy bulbs and a warm rim
    float key = max(dot(N, normalize(vec3(0.15, 0.85, 0.5))), 0.0);
    vec3 V = normalize(cameraPosition - vW);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 col = c.rgb * (0.62 + 0.55 * key) * uOn + vec3(1.0, 0.62, 0.32) * rim * 0.18 * uOn;
    // the jester's blast lights everything near him
    float d = distance(vW, uFirePos);
    col += c.rgb * vec3(1.0, 0.55, 0.2) * uFire * exp(-d * d / 6.0) * 1.3;
    gl_FragColor = vec4(col, c.a);
    #include <colorspace_fragment>
  }
`

interface Figure {
  name: string
  side: 'L' | 'R'
  mesh: THREE.Mesh
  home: THREE.Vector3
  motion: Motion
}

export function Performers({ quality }: { quality: Quality }) {
  const { scene } = useGLTF(URL)
  const fire = useMemo(() => ({ k: 0 }), [])
  const res = useDisposable(() => {
    const shared = { uOn: { value: 1 }, uFire: { value: 0 }, uFirePos: { value: new THREE.Vector3() } }
    const figures: Figure[] = []
    const mats: THREE.ShaderMaterial[] = []
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      // the Ferris-wheel sketch and its smoke stay in the .blend but are not staged: real wheels stand outside
      if (!m.isMesh || m.name.startsWith('ferris')) return
      const src = m.material as THREE.MeshStandardMaterial
      const map = src.map!
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = aniso(4)
      const mat = new THREE.ShaderMaterial({ vertexShader: paintVert, fragmentShader: paintFrag, uniforms: { ...shared, uMap: { value: map } }, transparent: true, toneMapped: false })
      mats.push(mat)
      const mesh = new THREE.Mesh(m.geometry, mat)
      mesh.renderOrder = 2
      const name = m.name.replace(/[._]\d+$/, '')
      const side: 'L' | 'R' = (o.userData.side ?? (o.position.x < 0 ? 'L' : 'R')) === 'L' ? 'L' : 'R'
      const motion = MOTION[name] ?? { z: 0 }
      figures.push({ name, side, mesh, home: new THREE.Vector3(o.position.x - SIDES[side].centre, o.position.y + SIDES[side].lift + (motion.dy ?? 0), motion.z), motion })
    })
    return { shared, figures, mats }
  })
  const refs = useRef<Record<string, THREE.Group | null>>({})
  const mouth = useRef<THREE.Group>(null)
  useFrame(({ clock, camera }) => {
    if (!seesInside(camera)) return
    const t = calm ? 0 : clock.elapsedTime
    const e = calm ? 0 : breathAt(clock.elapsedTime)
    for (const f of res.figures) {
      const g = refs.current[f.name]
      if (!g) continue
      const m = f.motion
      g.position.copy(f.home)
      g.rotation.z = m.rock ? Math.sin(t * m.rock[1] + m.rock[2]) * m.rock[0] : 0
      if (m.bob) g.position.y += Math.abs(Math.sin(t * m.bob[1])) * m.bob[0]
      // the caged hands give the bars a shake now and then
      if (m.rattle) g.position.x += Math.sin(t * 38) * 0.03 * Math.max(0, Math.sin(t * 0.7) - 0.6)
      // the jester leans back into each blast
      if (f.name === 'jester') g.rotation.z -= 0.06 * e
    }
    const u = res.shared
    u.uFire.value = fire.k
    u.uOn.value = 1.05 - 0.25 * show.beat.close - 0.6 * show.cut
    mouth.current?.getWorldPosition(u.uFirePos.value)
  })
  return (
    <group>
      {(['L', 'R'] as const).map((side) => (
        <group key={side} position={SIDES[side].at} rotation={[0, faceCam(SIDES[side].at), 0]} scale={GROUP_K}>
          {res.figures
            .filter((f) => f.side === side)
            .map((f) => (
              <group key={f.name} ref={(g) => { refs.current[f.name] = g }} position={f.home}>
                <primitive object={f.mesh} />
                {f.name === 'jester' && (
                  <group ref={mouth} position={MOUTH}>
                    <PaintedFire />
                    <FireBreath quality={quality} fire={fire} />
                  </group>
                )}
              </group>
            ))}
        </group>
      ))}
    </group>
  )
}

useGLTF.preload(URL)
