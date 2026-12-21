import { wrapEffect } from '@react-three/postprocessing'
import { Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'
import { CLEAN_GLSL } from './Sanitize'

const fragment = /* glsl */ `
  ${CLEAN_GLSL}
  uniform float amount;
  uniform vec2 split;
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    // every tap cleaned of NaN/Inf (see Sanitize.ts): a bad pixel stays one dark dot, never a cross of five
    vec3 c = inputColor.rgb;
    // the colour channels only part during a blackout stutter
    if (split != vec2(0.0)) {
      c.r = texture2D(inputBuffer, uv + split).r;
      c.b = texture2D(inputBuffer, uv - split).b;
    }
    c = cleanRgb(c);
    vec3 n = cleanRgb(texture2D(inputBuffer, uv + vec2(0.0, texelSize.y)).rgb);
    vec3 s = cleanRgb(texture2D(inputBuffer, uv - vec2(0.0, texelSize.y)).rgb);
    vec3 e = cleanRgb(texture2D(inputBuffer, uv + vec2(texelSize.x, 0.0)).rgb);
    vec3 w = cleanRgb(texture2D(inputBuffer, uv - vec2(texelSize.x, 0.0)).rgb);
    vec3 lo = min(c, min(n, min(s, min(e, w))));
    vec3 hi = max(c, max(n, max(s, max(e, w))));
    // the headroom left before clipping sets the strength, so bulbs and bloom never ring
    vec3 k = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-4), 0.0, 1.0)) * -amount * 0.2;
    outputColor = vec4(max((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), 0.0), inputColor.a);
  }
`

/**
 * Contrast-adaptive sharpening: restores edge and texture detail, most of all when a dense
 * screen is drawing the stage below its native resolution. It adapts to local contrast, so
 * it adds definition without halos or amplifying grain.
 *
 * The blackout's colour split lives in the same shader: as separate effects they would each
 * need their own full-screen pass. Keep this first in the chain, so the neighbouring samples
 * match the centre pixel (bloom and grading are added after it).
 */
class SharpenEffect extends Effect {
  constructor({ amount = 0.6, split = new THREE.Vector2() }: { amount?: number; split?: THREE.Vector2 } = {}) {
    super('SharpenEffect', fragment, {
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, THREE.Uniform>([
        ['amount', new THREE.Uniform(amount)],
        ['split', new THREE.Uniform(split)],
      ]),
    })
  }
}

export const Sharpen = wrapEffect(SharpenEffect)
