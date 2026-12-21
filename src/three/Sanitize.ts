import type * as THREE from 'three'
import type { BloomEffect, DepthOfFieldEffect } from 'postprocessing'

/*
 * Why the stage could show big flickering black rectangles on some PCs (seen on Linux desktops):
 *
 * Some GPU drivers let a shader write a NaN or Inf into the scene's HDR buffer here and there: a 0/0, a zero-length
 * normalize, a pow of a negative, a half-float overflow where glowing layers stack. ANGLE on Windows (Direct3D)
 * mostly hides this, which is why it never showed here; ANGLE on Vulkan, and the Linux and Mac drivers, don't. On
 * its own a bad pixel is one dark dot. But bloom's mip chain and the depth of field's blur read the raw scene
 * buffer, and any NaN inside a filter's footprint makes that filter's whole output NaN, level after level. So one
 * bad pixel comes out as a large black block that flickers frame to frame.
 *
 * The fix cleans each value where those passes read the scene, so no blur ever sees one. It is a few ALU ops in
 * passes that already run, not a pass of its own (that cost ~0.5 ms a frame on an integrated GPU).
 *
 * NaN and Inf are spotted by their bits (exponent all ones), not with isnan(): several drivers compile isnan() and
 * `x != x` away under their fast-math rules. A select (?:), never mix(), puts the zero in: NaN times zero is still
 * NaN. Negatives go to 0 and runaway values are capped, so a stray one can't push a bloom block either.
 */
export const CLEAN_GLSL = /* glsl */ `
  float cleanF(highp float x) { return ((floatBitsToUint(x) >> 23u) & 0xffu) == 0xffu ? 0.0 : x; }
  vec3 cleanRgb(vec3 c) { return clamp(vec3(cleanF(c.r), cleanF(c.g), cleanF(c.b)), 0.0, 1024.0); }
  vec4 cleanRgba(vec4 c) { return vec4(cleanRgb(c.rgb), clamp(cleanF(c.a), 0.0, 1.0)); }
`

const DECL = 'uniform lowp sampler2D inputBuffer;\n#endif\n'
const READ = /texture2D\(\s*inputBuffer\s*,/g
const patched = new WeakSet<THREE.Material>()

/**
 * Routes every read of `inputBuffer` in one of postprocessing's own pass materials through cleanRgba(). Returns
 * false (and changes nothing) if the shader no longer has the shape it is matched against, so a library update can
 * only lose the protection, never break the shader.
 */
export function cleanInputReads(material: THREE.ShaderMaterial): boolean {
  if (patched.has(material)) return true
  const src = material.fragmentShader
  if (!src.includes(DECL) || !READ.test(src)) return false
  READ.lastIndex = 0
  const body = src.replace(READ, 'cleanInput(')
  material.fragmentShader = body.replace(DECL, `${DECL}${CLEAN_GLSL}\nvec4 cleanInput(vec2 uv) { return cleanRgba(texture2D(inputBuffer, uv)); }\n`)
  material.needsUpdate = true
  patched.add(material)
  return true
}

/** Ref callback for <Bloom>: its luminance pass is the only one that reads the scene (the mip blur reads that pass). */
export function cleanBloom(effect: BloomEffect | null) {
  if (!effect) return
  const m = effect.luminancePass.fullscreenMaterial as THREE.ShaderMaterial
  if (!cleanInputReads(m) && import.meta.env.DEV) console.warn('Sanitize: bloom luminance shader changed shape; NaN guard not applied')
}

/** The depth of field's two passes that read the scene: the far-field mask and the near-field bokeh. */
export function cleanDepthOfField(effect: DepthOfFieldEffect) {
  const passes = effect as unknown as { maskPass: { fullscreenMaterial: THREE.ShaderMaterial }; bokehNearBasePass: { fullscreenMaterial: THREE.ShaderMaterial } }
  const ok = cleanInputReads(passes.maskPass.fullscreenMaterial) && cleanInputReads(passes.bokehNearBasePass.fullscreenMaterial)
  if (!ok && import.meta.env.DEV) console.warn('Sanitize: depth of field shaders changed shape; NaN guard not applied')
}
