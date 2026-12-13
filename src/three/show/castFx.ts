import * as THREE from 'three'
import { PAL } from '../../lib/palette'
import { actWorlds } from '../look'

/*
 * One magic motif per act, drawn procedurally on a single quad (one draw call):
 *   sparkle   the Ringmaster's card fan glints          (0)
 *   balloon   a balloon on a string from the Clown's hand (1)
 *   diamonds  mirrored harlequin diamonds by the Jester  (2)
 *   smoke     smoke curling up from the Magician's hand  (3)
 * Output is premultiplied, so the glints and smoke can add light (alpha below colour).
 */
export type FxKind = 'sparkle' | 'balloon' | 'diamonds' | 'smoke'
export const FX_MODE: Record<FxKind, number> = { sparkle: 0, balloon: 1, diamonds: 2, smoke: 3 }
/** the quad's size in metres, and where its anchor sits on it (uv) */
export const FX_SIZE: Record<FxKind, { w: number; h: number; anchor: [number, number] }> = {
  sparkle: { w: 0.9, h: 0.9, anchor: [0.5, 0.5] },
  balloon: { w: 0.5, h: 0.95, anchor: [0.5, 0.0] },
  diamonds: { w: 2.2, h: 1.0, anchor: [0.5, 0.5] },
  smoke: { w: 0.8, h: 1.6, anchor: [0.5, 0.04] },
}

const vert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const frag = /* glsl */ `
  uniform float uTime;
  uniform float uMode;
  uniform float uOpacity;
  uniform float uBurst;
  uniform vec3 uKey;
  uniform vec3 uSecond;
  uniform vec3 uHalo;
  uniform vec3 uMetal;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; }
    return s;
  }
  vec4 sparkle(vec2 uv) {
    vec3 c = vec3(0.0);
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      vec2 p = vec2(hash(vec2(fi, 1.3)), hash(vec2(fi, 7.1))) * 0.7 + 0.15;
      float ph = uTime * (0.9 + hash(vec2(fi, 3.0))) + fi * 2.1;
      float tw = pow(max(0.0, sin(ph)), 6.0) + uBurst;
      vec2 d = (uv - p) * 9.0;
      float star = 0.02 / (abs(d.x * d.y) + 0.02) * exp(-dot(d, d) * 0.5) + exp(-dot(d, d) * 3.0);
      c += mix(uHalo, uKey, hash(vec2(fi, 9.0)) * 0.5) * star * tw * 0.55;
    }
    return vec4(c, 0.0);
  }
  vec4 balloon(vec2 uv) {
    // the balloon bobs at the top of the quad, its string down to the anchor at the bottom
    float bob = sin(uTime * 0.9) * 0.015;
    float sway = sin(uTime * 0.6) * 0.03;
    vec2 c = vec2(0.5 + sway, 0.74 + bob);
    vec2 q = (uv - c) * vec2(1.0, 0.47 / 0.36);
    // a little narrower at the bottom: an egg
    q.x *= 1.0 + 0.25 * clamp(-q.y / 0.3, 0.0, 1.0);
    float r = length(q) / 0.3;
    float body = smoothstep(1.0, 0.97, r);
    vec3 n = vec3(q / 0.3, sqrt(max(0.0, 1.0 - r * r)));
    float lit = 0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(-0.5, 0.6, 0.6))));
    float spec = pow(max(0.0, dot(reflect(-normalize(vec3(-0.5, 0.6, 0.6)), n), vec3(0.0, 0.0, 1.0))), 30.0);
    vec3 col = uKey * lit * (0.55 + 0.45 * n.z) + uHalo * spec * 0.8;
    // the knot
    vec2 kq = (uv - vec2(c.x, c.y - 0.235)) * vec2(1.0, 1.6);
    float knot = smoothstep(0.02, 0.012, length(kq));
    col = mix(col, uKey * 0.6, knot * (1.0 - body));
    body = max(body, knot);
    // the string: a gentle S from the knot to the anchor
    float sy = clamp(uv.y / (c.y - 0.24), 0.0, 1.0);
    float sx = mix(0.5, c.x, sy) + sin(sy * 6.0 + uTime * 1.3) * 0.012 * sy;
    float str = smoothstep(0.006, 0.0, abs(uv.x - sx)) * step(uv.y, c.y - 0.235);
    vec3 outc = mix(uMetal * 0.7 * str, col, body);
    float a = max(body, str * 0.8);
    return vec4(outc * a, a);
  }
  float diamond(vec2 p, vec2 c, vec2 r) { vec2 d = abs(p - c) / r; return d.x + d.y; }
  vec4 diamonds(vec2 uv) {
    // a column of three diamonds either side, mirrored: one side in the key, its twin in the second colour
    float side = uv.x < 0.5 ? -1.0 : 1.0;
    vec2 p = vec2(abs(uv.x - 0.5), uv.y);
    vec4 acc = vec4(0.0);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float ph = uTime * 0.7 + fi * 2.094 + (side > 0.0 ? 3.14159 : 0.0);
      vec2 c = vec2(0.36 + 0.05 * sin(ph * 0.5) + fi * 0.035, 0.22 + fi * 0.28 + 0.02 * sin(ph));
      float s = 0.85 + 0.15 * sin(ph);
      float d = diamond(p, c, vec2(0.05, 0.11) * s);
      float fillA = smoothstep(1.0, 0.94, d);
      float edge = smoothstep(0.08, 0.0, abs(d - 1.0)) ;
      float glow = exp(-max(d - 1.0, 0.0) * 6.0) * 0.35;
      vec3 c1 = (mod(fi + (side > 0.0 ? 1.0 : 0.0), 2.0) < 1.0) ? uKey : uSecond;
      float pulse = 0.55 + 0.45 * sin(ph * 1.3);
      vec3 col = c1 * fillA * (0.5 + 0.5 * pulse) + uMetal * edge + c1 * glow * pulse;
      float a = max(fillA * 0.85, edge);
      acc = acc + vec4(col, a) * (1.0 - acc.a);
    }
    return acc;
  }
  vec4 smoke(vec2 uv) {
    // a thin wisp rises from the anchor, curling and widening as it climbs, thinning out at the top
    float y = uv.y;
    float t = uTime * 0.35;
    float curl = sin(y * 7.0 - uTime * 1.1) * 0.08 * y + (fbm(vec2(y * 3.0 - t, t)) - 0.5) * 0.25 * y;
    float w = 0.025 + 0.15 * y;
    float dx = (uv.x - 0.5 - curl) / w;
    float n = fbm(vec2(uv.x * 6.0 - curl * 4.0, y * 5.0 - uTime * 0.7));
    // a ribbon, not a cone: dense only along a thin curling core, broken up by the noise
    float core = exp(-dx * dx * 2.2);
    float wisp = smoothstep(0.35, 0.8, n) * core;
    float dens = wisp * smoothstep(0.0, 0.06, y) * smoothstep(1.0, 0.3, y);
    dens = clamp(dens * (0.55 + 0.8 * uBurst), 0.0, 1.0);
    vec3 col = mix(uKey, uSecond, smoothstep(0.2, 0.9, y) * 0.5) * 0.8;
    return vec4(col * dens * 0.7, dens * 0.4);
  }
  void main() {
    vec4 c;
    if (uMode < 0.5) c = sparkle(vUv);
    else if (uMode < 1.5) c = balloon(vUv);
    else if (uMode < 2.5) c = diamonds(vUv);
    else c = smoke(vUv);
    // soft edges, so the quad never shows
    vec2 e = smoothstep(vec2(0.0), vec2(0.06), vUv) * smoothstep(vec2(1.0), vec2(0.94), vUv);
    gl_FragColor = c * uOpacity * e.x * e.y;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function fxMaterial(kind: FxKind, act: number, time: { value: number }) {
  const worlds = actWorlds(PAL)
  const w = worlds[act] ?? worlds[0]
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      uTime: time,
      uMode: { value: FX_MODE[kind] },
      uOpacity: { value: 0 },
      uBurst: { value: 0 },
      uKey: { value: new THREE.Color(w.key) },
      uSecond: { value: new THREE.Color(w.haze) },
      uHalo: { value: new THREE.Color(PAL.lightHalo) },
      uMetal: { value: new THREE.Color(PAL.metal) },
    },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
  })
}
