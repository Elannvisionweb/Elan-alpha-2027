import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion } from '../../lib/device'
import { smoother } from '../../lib/showTimeline'
import { LOOK } from '../look'
import { useDisposable } from '../useDisposable'
import { DECK_Y, markPoint, rakeY, show } from './state'
import { tickWind } from './wind'

const { damp } = THREE.MathUtils

/** Value noise in GLSL, for dust drifting through light cones (shared with the follow-spot's cone). */
export const CONE_NOISE = /* glsl */ `
  float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  // slow-drifting dust: brighter motes over a soft haze
  float dust(vec3 p, float t) {
    float a = n3(p * 0.55 + vec3(0.0, -t * 0.12, t * 0.05));
    float b = n3(p * 2.3 + vec3(t * 0.07, -t * 0.3, 0.0));
    return 0.55 + 0.6 * a * a + 0.5 * smoothstep(0.72, 0.95, b);
  }
`

/** the current act's light, for the practicals (Halos) and anything else that wants it; written by ActWorld */
export const actLight = { key: new THREE.Color(), haze: new THREE.Color(), lift: 0 }

const hazeFrag = /* glsl */ `
  uniform vec3 uKey;
  uniform vec3 uHaze;
  uniform float uK;
  uniform float uTime;
  varying vec2 vUv;
  ${CONE_NOISE}
  void main() {
    vec2 p = (vUv - vec2(0.5, 0.4)) * vec2(1.0, 1.6);
    float r = length(p);
    // smoke the act's light hangs in, rolling slowly
    float n = n3(vec3(vUv * vec2(5.0, 3.0), uTime * 0.07)) * 0.6 + n3(vec3(vUv * vec2(11.0, 7.0) + 3.0, uTime * 0.11)) * 0.4;
    float a = exp(-r * r * 4.5) * (0.45 + 0.75 * n) * uK;
    vec3 c = mix(uKey, uHaze, smoothstep(0.05, 0.55, r));
    gl_FragColor = vec4(c * a, 1.0);
  }
`
const poolFrag = /* glsl */ `
  uniform vec3 uKey;
  uniform float uK;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float a = (exp(-r * r * 3.0) - 0.05) * uK;
    gl_FragColor = vec4(uKey * max(a, 0.0), 1.0);
  }
`
const uvVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

/** a role as a linear colour with its brightest channel at 1 */
const norm = (c: THREE.Color, out: THREE.Color) => out.copy(c).multiplyScalar(1 / Math.max(c.r, c.g, c.b, 1e-4))

/**
 * Blends the current act's colour world in over the moonlit base as the camera reaches the ring,
 * and back out for the outro. ShowLights, the ground fog and the scene fog read the result.
 * On stage it also hangs the act's light in the air: a haze of its colour behind the performer, a pool of
 * it on the sawdust under the banner, and denser, tinted fog, all of which flare as the banner lands.
 */
export function ActWorld() {
  const scene = useThree((s) => s.scene)
  const base = useMemo(() => ({ ambient: new THREE.Color(LOOK.hemi[0]), fog: new THREE.Color(LOOK.fog), under: new THREE.Color(LOOK.under[0]) }), [])
  const acts = useMemo(() => LOOK.acts.map((a) => ({ ambient: new THREE.Color(a.ambient), fog: new THREE.Color(a.fog), under: new THREE.Color(a.under), key: new THREE.Color(a.key ?? a.under), haze: new THREE.Color(a.haze ?? a.fog) })), [])
  const want = useMemo(() => ({ ambient: new THREE.Color(), fog: new THREE.Color(), under: new THREE.Color() }), [])
  const w = show.world
  const res = useDisposable(() => {
    const haze = new THREE.ShaderMaterial({
      vertexShader: uvVert,
      fragmentShader: hazeFrag,
      uniforms: { uKey: { value: new THREE.Color() }, uHaze: { value: new THREE.Color() }, uK: { value: 0 }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    const pool = new THREE.ShaderMaterial({
      vertexShader: uvVert,
      fragmentShader: poolFrag,
      uniforms: { uKey: { value: new THREE.Color() }, uK: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      fog: false,
    })
    return { haze, pool, hazeGeo: new THREE.PlaneGeometry(26, 15), poolGeo: new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), tmp: new THREE.Vector3(), mark: markPoint() }
  })
  const hazeRef = useRef<THREE.Mesh>(null)
  const poolRef = useRef<THREE.Mesh>(null)
  const fog0 = useRef(-1)
  // start from the moonlit base, so the first frames do not fade in from black
  useEffect(() => {
    w.ambient.copy(base.ambient)
    w.fog.copy(base.fog)
    w.under.copy(base.under)
  }, [w, base])
  useFrame(({ clock, camera }, dt) => {
    tickWind(clock.elapsedTime)
    if (!acts.length) return
    const b = show.beat
    const k = smoother(b.arrive) * (1 - smoother(b.outro))
    // between acts the colour turns over with the ring, as the next performer comes onto the mark
    const act = acts[Math.min(b.act > 0 && b.swap < 0.45 ? b.act - 1 : b.act, acts.length - 1)]
    want.ambient.copy(base.ambient).lerp(act.ambient, k)
    want.fog.copy(base.fog).lerp(act.fog, k)
    want.under.copy(base.under).lerp(act.under, k)
    // the change between acts happens in the beat of dark between them, not as a slow fade
    const rate = 1 - Math.exp(-dt * (show.cut > 0.5 ? 12 : b.act > 0 ? 2.6 : 4))
    w.ambient.lerp(want.ambient, rate)
    w.fog.lerp(want.fog, rate)
    w.under.lerp(want.under, rate)
    w.weight = damp(w.weight, k, 4, dt)
    actLight.key.lerp(act.key, rate)
    actLight.haze.lerp(act.haze, rate)
    // the banner lands about two-thirds of the way through the approach: the act's light flares up with it
    const land = b.close > 0 ? smoother((b.approach - 0.5) / 0.2) * (1 - smoother((b.approach - 0.72) / 0.28)) : 0
    actLight.lift = (b.close * 0.75 + land * 0.9) * (1 - show.cut) * (1 - b.outro)
    const fog = scene.fog as THREE.FogExp2 | null
    if (fog) {
      fog.color.copy(w.fog)
      if (fog0.current < 0) fog0.current = fog.density
      // on stage the air thickens with the act's colour; the wide shot and the walk stay clear
      fog.density = fog0.current * (1 + 1.4 * b.close * (1 - b.outro))
    }
    const h = hazeRef.current
    const p = poolRef.current
    if (!h || !p) return
    const on = actLight.lift > 0.003
    h.visible = p.visible = on
    if (!on) return
    // the haze hangs a few metres behind the performer, square to the lens
    res.tmp.subVectors(res.mark, camera.position).setY(0).normalize()
    h.position.copy(res.mark).addScaledVector(res.tmp, 7.5)
    h.position.y = DECK_Y + 4.2
    h.quaternion.copy(camera.quaternion)
    p.position.set(res.mark.x, DECK_Y + 0.2, res.mark.z)
    const calm = prefersReducedMotion()
    norm(actLight.key, res.haze.uniforms.uKey.value)
    norm(actLight.haze, res.haze.uniforms.uHaze.value)
    res.haze.uniforms.uK.value = 0.42 * actLight.lift
    res.haze.uniforms.uTime.value = calm ? 0 : clock.elapsedTime
    norm(actLight.key, res.pool.uniforms.uKey.value)
    res.pool.uniforms.uK.value = 0.55 * actLight.lift
  }, -1)
  return (
    <>
      <mesh ref={hazeRef} geometry={res.hazeGeo} material={res.haze} renderOrder={1} frustumCulled={false} visible={false} />
      <mesh ref={poolRef} geometry={res.poolGeo} material={res.pool} renderOrder={1} frustumCulled={false} visible={false} />
    </>
  )
}

const shaftVert = /* glsl */ `
  varying vec3 vPosW;
  varying vec3 vNormalW;
  varying float vAlong;
  void main() {
    vAlong = uv.y;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vPosW = w.xyz;
    vNormalW = normalize(transpose(inverse(mat3(modelMatrix))) * normal); // the cones are scaled along their length: normals need the inverse transpose
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const shaftFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  varying vec3 vPosW;
  varying vec3 vNormalW;
  varying float vAlong;
  ${CONE_NOISE}
  void main() {
    vec3 v = normalize(cameraPosition - vPosW);
    // soft at the cone's edge, brightest through its core
    float facing = pow(abs(dot(normalize(vNormalW), v)), 2.2);
    // strong where it comes through the canvas, thinning as it falls
    float fall = mix(0.25, 1.0, smoothstep(0.0, 0.85, vAlong)) * smoothstep(0.0, 0.08, vAlong);
    float a = clamp(facing * fall * dust(vPosW, uTime) * uIntensity, 0.0, 1.0);
    gl_FragColor = vec4(uColor * a, 1.0);
  }
`

/** where each shaft of moonlight lands; they all fall along the moon's direction from the tears in the roof */
const LANDINGS: [number, number][] = [
  [0.6, 40], // across the aisle
  [5, 4], // across the ring, in front of the carousel
  [-30, 12], // the seats, house left
  [27, 24], // the seats, house right
  [6, -44], // behind the ring curtain
]
/** the moon's light travels this way (from ShowLights' moon, which sits at +x, high, behind the ring) */
const MOON_DIR = new THREE.Vector3(-18, -60, 40).normalize()

/**
 * Moonlight falling through the tears in the roof as visible shafts, with dust drifting in them.
 * Unlike the house lights they never fail: in a blackout they are most of what is left.
 */
export function MoonShafts({ count }: { count: number }) {
  const res = useDisposable(() => {
    const geo = new THREE.CylinderGeometry(1.1, 2.4, 1, 28, 1, true)
    geo.translate(0, -0.5, 0)
    const mat = new THREE.ShaderMaterial({
      vertexShader: shaftVert,
      fragmentShader: shaftFrag,
      uniforms: { uColor: { value: new THREE.Color(LOOK.moon[0]) }, uIntensity: { value: 0 }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    })
    return { geo, mat }
  })
  const shafts = useMemo(
    () =>
      LANDINGS.slice(0, count).map(([x, z]) => {
        const r = Math.hypot(x, z)
        const land = new THREE.Vector3(x, r > 16 ? rakeY(r) : 0, z)
        // back up the beam until it meets the roof (about 42 m up over most of the tent)
        const len = (42 - land.y) / -MOON_DIR.y
        const from = land.clone().addScaledVector(MOON_DIR, -len)
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), MOON_DIR)
        return { from, len, q }
      }),
    [count],
  )
  const calm = useMemo(() => prefersReducedMotion(), [])
  useFrame(({ clock }) => {
    res.mat.uniforms.uTime.value = calm ? 0 : clock.elapsedTime
    // a cloud crossing the moon now and then
    const cloud = 0.75 + 0.25 * Math.sin(clock.elapsedTime * 0.11) * Math.sin(clock.elapsedTime * 0.043)
    res.mat.uniforms.uIntensity.value = 0.045 * cloud * (1 - show.beat.outro * 0.6) * (1 - 0.6 * show.beat.close) * (1 - 0.85 * show.cut)
  })
  if (!count) return null
  return (
    <>
      {shafts.map((s, i) => (
        <mesh key={i} geometry={res.geo} material={res.mat} position={s.from} quaternion={s.q} scale={[1, s.len, 1]} renderOrder={5} frustumCulled={false} />
      ))}
    </>
  )
}
