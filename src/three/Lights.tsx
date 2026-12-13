import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion } from '../lib/device'
import { emit, stage } from '../lib/store'
import { flicker, noise } from './dread'
import { useDisposable } from './useDisposable'
import { restyled } from './look'
import { PAL, mix } from '../lib/palette'

// Warm theatre key from the left, cool moon-blue fill from the right. The dread
// lives in the red under-light, the red back light and the occasional stutter.
export const KEY_SPOTS = [
  { from: new THREE.Vector3(-7.5, 14, 8), to: new THREE.Vector3(-0.6, 1, -1.2), color: restyled ? PAL.lightCore : '#ead9b0' },
  { from: new THREE.Vector3(7.5, 14, 8), to: new THREE.Vector3(1.6, 1, -1.0), color: restyled ? PAL.fill : '#9cc2d8' },
]
export const BEAM_BASE_RADIUS = 2.4

const beamVert = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying float vAlong;
  void main() {
    vAlong = uv.y;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vPosW = w.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const beamFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying float vAlong;
  void main() {
    vec3 v = normalize(cameraPosition - vPosW);
    float facing = abs(dot(normalize(vNormalW), v));
    float core = pow(facing, 2.5);
    float along = mix(0.12, 1.0, pow(vAlong, 1.4));
    float a = core * along * uIntensity;
    gl_FragColor = vec4(uColor * a, a);
  }
`

function Beam({ from, to, color, seed, scale = 1 }: { from: THREE.Vector3; to: THREE.Vector3; color: string; seed: number; scale?: number }) {
  const gain = useRef(1)
  const res = useDisposable(() => {
    const len = from.distanceTo(to)
    const geo = new THREE.CylinderGeometry(0.18, BEAM_BASE_RADIUS * scale, len, 48, 1, true)
    const mat = new THREE.ShaderMaterial({
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      uniforms: { uColor: { value: new THREE.Color(color) }, uIntensity: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    return { geo, mat }
  })
  const { position, quaternion } = useMemo(() => {
    const dir = from.clone().sub(to).normalize()
    return {
      position: from.clone().add(to).multiplyScalar(0.5),
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir),
    }
  }, [from, to])
  useFrame(({ clock }) => {
    // a faint unsteadiness, never a dropout — the beams stay readable
    gain.current = 0.85 + 0.15 * (seed === 0 ? noise(clock.elapsedTime * 0.12) : flicker(seed, clock.elapsedTime))
    res.mat.uniforms.uIntensity.value = 0.2 * stage.lights * stage.flicker * gain.current * (1 - stage.scroll * 0.6)
  })
  return <mesh geometry={res.geo} material={res.mat} position={position} quaternion={quaternion} renderOrder={5} />
}

/**
 * Haunted lighting. Every few seconds the rig stutters into a near-blackout —
 * a burst of irregular dips — then recovers. The result is published as
 * `stage.flicker` so bulbs, the backdrop and the watchers in the dark can react.
 */
function useBlackouts() {
  const state = useRef({ next: -1, start: 0 })
  const calm = useMemo(() => prefersReducedMotion(), [])
  return (t: number) => {
    const st = state.current
    if (!stage.interactive || calm) return 1
    // let the audience settle in before the first stutter
    if (st.next < 0) st.next = t + 6 + Math.random() * 3
    if (t > st.next) {
      st.start = t
      st.next = t + 6 + Math.random() * 6
      emit('blackout')
    }
    // at most two dips, each at least 0.35s apart — under the 3-flashes-per-second threshold
    const e = t - st.start
    if (e < 0.4) return 0.06
    if (e < 0.75) return 0.5
    if (e < 1.15) return 0.04
    return 1
  }
}

export function Lights({ shadows }: { shadows: boolean }) {
  const keyA = useRef<THREE.SpotLight>(null)
  const keyB = useRef<THREE.SpotLight>(null)
  const seam = useRef<THREE.SpotLight>(null)
  const foot = useRef<THREE.SpotLight>(null)
  const back = useRef<THREE.PointLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const blackout = useBlackouts()
  const smooth = useRef(1)
  const follow = useRef(0)
  const targets = useMemo(
    () => ({
      a: new THREE.Object3D(),
      b: new THREE.Object3D(),
      seam: new THREE.Object3D(),
      foot: new THREE.Object3D(),
    }),
    [],
  )

  useEffect(() => {
    targets.a.position.copy(KEY_SPOTS[0].to)
    targets.b.position.copy(KEY_SPOTS[1].to)
    targets.seam.position.set(0, 4.6, -0.5)
    targets.foot.position.set(0, 6, -0.6)
    if (keyA.current) keyA.current.target = targets.a
    if (keyB.current) keyB.current.target = targets.b
    if (seam.current) seam.current.target = targets.seam
    if (foot.current) foot.current.target = targets.foot
  }, [targets])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const target = blackout(t)
    // snap down instantly, recover a little slower — like a failing filament
    smooth.current = target < smooth.current ? target : THREE.MathUtils.damp(smooth.current, target, 18, dt)
    stage.flicker = smooth.current
    const F = smooth.current
    const L = stage.lights * (1 - stage.scroll * 0.55)
    // the lamps breathe unevenly and, rarely, stutter — but they never sink into darkness
    const unease = (seed: number) => 0.88 + 0.12 * flicker(seed, t)
    if (keyA.current) keyA.current.intensity = 1000 * L * unease(0) * F
    if (keyB.current) keyB.current.intensity = 760 * L * unease(1) * F
    // after the intro the seam spot becomes a follow-spot the visitor steers with the cursor
    // (it drifts on its own on touch screens); it stays lit through blackouts
    follow.current = THREE.MathUtils.damp(follow.current, stage.interactive ? 1 - stage.scroll : 0, 1.4, dt)
    const followOn = follow.current
    if (stage.interactive) {
      const idle = stage.cursorX === 0 && stage.cursorY === 0
      const tx = idle ? Math.sin(t * 0.21) * 3.6 : stage.cursorX * 5.6
      const ty = idle ? 2.4 + Math.sin(t * 0.33) * 0.8 : 1.3 + ((1 - stage.cursorY) / 2) * 4.6
      targets.seam.position.x = THREE.MathUtils.damp(targets.seam.position.x, tx, 2.4, dt)
      targets.seam.position.y = THREE.MathUtils.damp(targets.seam.position.y, ty, 2.4, dt)
      targets.seam.position.z = THREE.MathUtils.damp(targets.seam.position.z, -1.2, 2.4, dt)
    }
    if (seam.current) seam.current.intensity = Math.max(2400 * stage.seamSpot, 1900 * followOn * unease(2))
    // red under-lighting barely dims in a blackout, so faces stay lit from below
    if (foot.current) foot.current.intensity = 110 * (0.25 + 0.75 * L) * unease(3) * (0.55 + 0.45 * F)
    if (back.current) back.current.intensity = 95 * L * (0.7 + 0.3 * F) * unease(4)
    if (hemi.current) hemi.current.intensity = (0.03 + 0.1 * L) * F
  })

  return (
    <>
      <primitive object={targets.a} />
      <primitive object={targets.b} />
      <primitive object={targets.seam} />
      <primitive object={targets.foot} />
      <hemisphereLight ref={hemi} args={restyled ? [PAL.fill, PAL.bg, 0.1] : ['#8a9aa8', '#140404', 0.1]} />
      <spotLight
        ref={keyA}
        position={KEY_SPOTS[0].from}
        color={KEY_SPOTS[0].color}
        angle={0.25}
        penumbra={0.5}
        decay={2}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-near={6}
        shadow-camera-far={30}
      />
      <spotLight ref={keyB} position={KEY_SPOTS[1].from} color={KEY_SPOTS[1].color} angle={0.25} penumbra={0.5} decay={2} />
      <spotLight ref={seam} position={[0, 13, 11]} color={restyled ? PAL.lightCore : '#f2e8d8'} angle={0.13} penumbra={0.6} decay={2} />
      <spotLight ref={foot} position={[0, 1.15, 3.6]} color={restyled ? PAL.signal : '#ff3a1a'} angle={0.9} penumbra={0.9} decay={2} />
      <pointLight ref={back} position={[0, 4.2, -3.6]} color={restyled ? mix(PAL.signal, PAL.hot, 0.5) : '#ff1e10'} distance={14} decay={2} />
      {KEY_SPOTS.map((s, i) => (
        <Beam key={i} {...s} seed={i} />
      ))}
    </>
  )
}
