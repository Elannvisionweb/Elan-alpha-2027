import * as THREE from 'three'
import { aniso } from '../lib/device'

/**
 * Helpers for the ambient occlusion baked in Blender (scripts/blender/).
 *
 * three.js only lets `aoMap` dim indirect light, and the big top is lit almost entirely by spots and
 * point lights, so on its own the bake would barely show. `albedoAo` also multiplies it into the
 * surface colour, so mouldings, balusters and the foot of every wall sit in contact shadow under
 * direct light too.
 */
export function albedoAo<T extends THREE.MeshStandardMaterial>(material: T, ao: THREE.Texture, strength: number, channel = 0): T {
  material.aoMap = ao
  ao.channel = channel
  const prev = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer)
    shader.uniforms.uAoAlbedo = { value: strength }
    shader.fragmentShader = `uniform float uAoAlbedo;\n${shader.fragmentShader}`.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      diffuseColor.rgb *= mix(1.0, texture2D(aoMap, vAoMapUv).r, uAoAlbedo);`,
    )
  }
  material.customProgramCacheKey = () => `albedoAo${strength}`
  material.needsUpdate = true
  return material
}

/** the bakes are saved from Blender's 8-bit sRGB images */
export function prepareAo(t: THREE.Texture, flipY: boolean) {
  t.colorSpace = THREE.SRGBColorSpace
  t.flipY = flipY
  t.anisotropy = aniso(8)
  t.needsUpdate = true
  return t
}

/**
 * Top-down texture coordinates for the turntable bake (scripts/blender/turntable_ao.py): a horizontal
 * surface at (x, z) reads the map at (x / span + 0.5, -z / span + 0.5). Written to `uv1`.
 */
export const TURNTABLE_AO_SPAN = 2 * (15.2 + 0.3)
export function planarUv(geo: THREE.BufferGeometry, span = TURNTABLE_AO_SPAN) {
  const p = geo.getAttribute('position')
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / span + 0.5
    uv[i * 2 + 1] = -p.getZ(i) / span + 0.5
  }
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv, 2))
  return geo
}
