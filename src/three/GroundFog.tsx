import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { LOOK, restyled } from './look'
import { show } from './show/state'
import { stage } from '../lib/store'
import { useDisposable } from './useDisposable'

const vert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const frag = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform float uSeed;
  varying vec2 vUv;
  varying vec3 vWorld;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 3; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
  void main() {
    vec2 p = vWorld.xz * 0.22 + vec2(uTime * 0.035, uTime * 0.012) + uSeed;
    float n = fbm(p + vec2(sin(uTime * 0.05 + p.y), cos(uTime * 0.04 + p.x)) * 0.6);
    float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
    float a = smoothstep(0.35, 0.85, n) * edge * uOpacity;
    gl_FragColor = vec4(uColor * a, a);
  }
`

/** Low, slow-rolling fog banks across the stage and the front of the house. */
export function GroundFog() {
  const res = useDisposable(() => {
    const geo = new THREE.PlaneGeometry(28, 16, 1, 1)
    geo.rotateX(-Math.PI / 2)
    const layers = [0, 1].map(
      (i) =>
        new THREE.ShaderMaterial({
          vertexShader: vert,
          fragmentShader: frag,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uTime: { value: 0 },
            uOpacity: { value: 0 },
            uSeed: { value: i * 7.3 },
            uColor: { value: new THREE.Color(LOOK.groundFog[i]) },
          },
        }),
    )
    return { geo, layers }
  })
  const baseColors = useMemo(() => LOOK.groundFog.map((c) => new THREE.Color(c)), [])
  useFrame(({ clock }) => {
    res.layers.forEach((m, i) => {
      // the act's colour seeps into the fog
      if (restyled) (m.uniforms.uColor.value as THREE.Color).copy(baseColors[i]).lerp(show.world.under, 0.22 * show.world.weight)
      m.uniforms.uTime.value = clock.elapsedTime * (1 + i * 0.3)
      m.uniforms.uOpacity.value = (0.25 + 0.75 * stage.lights) * (0.45 + 0.55 * stage.flicker) * (i === 1 ? 0.6 : 0.5)
    })
  })
  return (
    <group position={[0, 0, 1]}>
      {res.layers.map((m, i) => (
        <mesh key={i} geometry={res.geo} material={m} position={[0, 1.1 + i * 0.3, 0]} renderOrder={4} />
      ))}
    </group>
  )
}
