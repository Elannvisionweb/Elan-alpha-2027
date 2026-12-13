import * as THREE from 'three'
import { restyled } from './look'
import { PAL, shade } from '../lib/palette'

/** the layer showing through chips: warm umber in the gilt look, the palette's dark surface otherwise */
const UNDER = restyled ? shade(PAL.surface, 0.9) : '#3a2a1c'

/*
 * Law 2 of the brief: nothing smooth. A material patch that ages any MeshStandardMaterial in world space,
 * so it needs no UVs and costs no textures: colour variation in the paint, roughness that breaks up
 * (hand oil, damp, dust), chips through the paint to what is underneath, and grime that pools low.
 * It chains onto any patch already on the material (the baked-AO patch, for one).
 */

export interface Wear {
  /** pattern size in metres */
  scale?: number
  /** how much the colour varies */
  mottle?: number
  /** roughness break-up, ± */
  rough?: number
  /** share of the surface chipped through to `under` (0 = none) */
  chips?: number
  /** what shows through a chip: wood for painted wood, rust for iron, plaster for enamel */
  under?: THREE.ColorRepresentation
  seed?: number
}

const NOISE = /* glsl */ `
  float wHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float wNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float wFbm(vec3 p) { return 0.5 * wNoise(p) + 0.3 * wNoise(p * 2.13 + 1.7) + 0.2 * wNoise(p * 4.41 + 3.1); }
`

let count = 0

export function weathered<T extends THREE.MeshStandardMaterial>(m: T, w: Wear = {}): T {
  const { scale = 2.5, mottle = 0.3, rough = 0.25, chips = 0, under = UNDER, seed = count++ * 7.31 } = w
  const prev = m.onBeforeCompile
  const u = new THREE.Color(under)
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r)
    s.vertexShader = `varying vec3 vWear;\n${s.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWear = (modelMatrix * wp).xyz;
      }`,
    )
    s.fragmentShader = `varying vec3 vWear;\n${NOISE}\n${s.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 q = vWear / ${scale.toFixed(3)} + vec3(${seed.toFixed(2)});
          float n = wFbm(q);
          float fine = wNoise(q * 9.0);
          diffuseColor.rgb *= mix(1.0 - ${mottle.toFixed(3)}, 1.0 + ${(mottle * 0.4).toFixed(3)}, n) * (0.94 + 0.12 * fine);
          ${chips > 0 ? `float chip = smoothstep(${(1 - chips).toFixed(3)}, ${(1 - chips + 0.04).toFixed(3)}, wNoise(q * 4.0 + 11.0) * 0.6 + fine * 0.4);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${u.r.toFixed(3)}, ${u.g.toFixed(3)}, ${u.b.toFixed(3)}) * (0.7 + 0.5 * fine), chip);` : ''}
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        {
          float rn = wFbm(vWear / ${(scale * 0.6).toFixed(3)} + vec3(${(seed + 5).toFixed(2)}));
          roughnessFactor = clamp(roughnessFactor + (rn - 0.5) * ${(rough * 2).toFixed(3)}, 0.06, 1.0);
        }`,
      )
  }
  const key = m.customProgramCacheKey?.bind(m)
  m.customProgramCacheKey = () => `${key ? key() : ''}|wear-${scale}-${mottle}-${rough}-${chips}`
  return m
}
