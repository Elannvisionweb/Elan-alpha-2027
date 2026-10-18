import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { stage } from '../lib/store'
import { BEAM_BASE_RADIUS, KEY_SPOTS } from './Lights'
import { softDot } from './textures'
import { useDisposable } from './useDisposable'

const vert = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uSrc[2];
  uniform vec3 uDir[2];
  uniform float uLen[2];
  uniform float uBaseR;
  varying float vGlow;
  void main() {
    vec3 p = position;
    float h = 9.0;
    p.y = 1.0 + mod(p.y - 1.0 + uTime * (0.05 + aSeed * 0.12), h);
    p.x += sin(uTime * 0.25 + aSeed * 31.0) * 0.35;
    p.z += cos(uTime * 0.21 + aSeed * 17.0) * 0.25;
    float glow = 0.0;
    for (int i = 0; i < 2; i++) {
      vec3 d = p - uSrc[i];
      float t = clamp(dot(d, uDir[i]), 0.0, uLen[i]);
      float r = mix(0.18, uBaseR, t / uLen[i]);
      float dist = length(d - uDir[i] * t);
      glow += 1.0 - smoothstep(r * 0.4, r, dist);
    }
    vGlow = 0.12 + glow * (0.6 + 0.4 * sin(uTime * 2.0 + aSeed * 50.0));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.6 + aSeed * 1.4) * 0.05 * uPixelRatio / -mv.z;
  }
`
const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  varying float vGlow;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    float a = t.a * vGlow * uOpacity;
    gl_FragColor = vec4(vec3(0.7, 0.76, 0.84) * a, a);
  }
`

/** Dust motes drifting through the spotlight cones — brighter inside the beams. */
export function Dust({ count }: { count: number }) {
  const dpr = useThree((s) => s.viewport.dpr)
  const height = useThree((s) => s.size.height)
  const res = useDisposable(() => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 15
      pos[i * 3 + 1] = 1 + Math.random() * 9
      pos[i * 3 + 2] = -3.5 + Math.random() * 9
      seed[i] = Math.random()
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const map = softDot()
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uMap: { value: map },
        uOpacity: { value: 0 },
        uSrc: { value: KEY_SPOTS.map((s) => s.from.clone()) },
        uDir: { value: KEY_SPOTS.map((s) => s.to.clone().sub(s.from).normalize()) },
        uLen: { value: KEY_SPOTS.map((s) => s.from.distanceTo(s.to)) },
        uBaseR: { value: BEAM_BASE_RADIUS },
      },
    })
    return { geo, mat, map }
  })
  useFrame(({ clock }) => {
    res.mat.uniforms.uTime.value = clock.elapsedTime
    res.mat.uniforms.uPixelRatio.value = dpr * height
    res.mat.uniforms.uOpacity.value = stage.dust
  })
  return <points geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={6} />
}
