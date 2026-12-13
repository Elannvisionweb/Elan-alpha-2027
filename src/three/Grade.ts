import { wrapEffect } from '@react-three/postprocessing'
import { BlendFunction, Effect } from 'postprocessing'
import * as THREE from 'three'
import { PAL } from '../lib/palette'

/*
 * The curve AgX alone lacks: a true black point, a perceptual S-curve for punch, a cold lift in the deep
 * shadows (they lean blue-violet, never brown), and halation in the palette's lightHalo round the hottest highlights, the way
 * film's red layer bleeds under a lamp. Runs after tone mapping, on display-referred colour.
 */
const fragment = /* glsl */ `
  uniform float black;
  uniform float contrast;
  uniform vec3 shadowTint;
  uniform float halation;
  uniform vec3 haloTint;
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 c = max(inputColor.rgb - black, 0.0) / (1.0 - black);
    vec3 p = pow(c, vec3(1.0 / 2.2));
    vec3 s = p * p * (3.0 - 2.0 * p);
    p = mix(p, s, contrast);
    c = pow(max(p, 0.0), vec3(2.2));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, c * shadowTint, (1.0 - smoothstep(0.0, 0.06, l)) * 0.6);
    // halation: a lightHalo bloom under the brightest points, sampled in a small ring
    if (halation > 0.0) {
      vec3 h = vec3(0.0);
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785;
        vec2 o = vec2(cos(a), sin(a)) * texelSize * 6.0;
        vec3 t = texture2D(inputBuffer, uv + o).rgb;
        h += max(t - 0.82, 0.0);
      }
      c += haloTint * dot(h, vec3(0.33)) * halation;
    }
    outputColor = vec4(c, inputColor.a);
  }
`

/** the palette's halo colour, normalised so its brightest channel is 1 (linear) */
function haloTint() {
  const c = new THREE.Color(PAL.lightHalo)
  const m = Math.max(c.r, c.g, c.b) || 1
  return new THREE.Vector3(c.r / m, c.g / m, c.b / m)
}

class GradeEffect extends Effect {
  constructor({ black = 0.012, contrast = 0.35, shadowTint = new THREE.Color(0.78, 0.82, 1.15), halation = 0.18 } = {}) {
    super('GradeEffect', fragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['black', new THREE.Uniform(black)],
        ['contrast', new THREE.Uniform(contrast)],
        ['shadowTint', new THREE.Uniform(new THREE.Vector3(shadowTint.r, shadowTint.g, shadowTint.b))],
        ['halation', new THREE.Uniform(halation)],
        ['haloTint', new THREE.Uniform(haloTint())],
      ]),
    })
  }
}

export const Grade = wrapEffect(GradeEffect)
