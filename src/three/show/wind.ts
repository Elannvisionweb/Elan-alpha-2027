import * as THREE from 'three'
import { prefersReducedMotion } from '../../lib/device'

/**
 * A draught through the tent: cloth (the ring curtain, the carousel's canvas and valance) breathes and
 * ripples on one shared clock. The time uniform is advanced by `tickWind`, called once a frame.
 */
const wind = { uWind: { value: 0 } }
const calm = typeof window !== 'undefined' && prefersReducedMotion()

export function tickWind(t: number) {
  wind.uWind.value = calm ? 0 : t
}

/**
 * Adds a slow ripple to a material's vertices. `amp` is in metres, `freq` the ripple's spatial frequency.
 * `hang` weights it towards the bottom edge, for things that hang (a valance, a hem).
 */
export function windy<T extends THREE.Material>(m: T, amp: number, freq: number, hang = false): T {
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r)
    s.uniforms.uWind = wind.uWind
    s.vertexShader = `uniform float uWind;\n${s.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        float gust = 0.6 + 0.4 * sin(uWind * 0.21 + wp.x * 0.05);
        float wave = sin(uWind * 0.9 + wp.x * ${freq.toFixed(3)} + wp.z * ${(freq * 0.7).toFixed(3)}) * 0.6
                   + sin(uWind * 1.7 - wp.y * ${(freq * 1.3).toFixed(3)} + wp.x * 0.4) * 0.4;
        float w = ${hang ? 'clamp(-position.y * 2.5, 0.0, 1.0)' : '1.0'};
        transformed += normal * wave * ${amp.toFixed(4)} * gust * w;
      }`,
    )
  }
  m.customProgramCacheKey = () => `windy-${amp}-${freq}-${hang}`
  return m
}
