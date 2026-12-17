import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../../lib/store'
import { mix, PAL } from '../../lib/palette'
import { useDisposable } from '../useDisposable'

/**
 * The house curtain on the midway: two velvet panels, a swagged valance and a glow behind the gap, carried
 * in front of the lens so they fill the frame at any aspect ratio. Everything is shaped in the vertex shader
 * from a handful of uniforms (no cloth sim, no CPU vertex work): the folds live in the fabric's own
 * coordinate, so as a panel gathers towards the wing they bunch and deepen; the hem follows on a spring, so
 * it lags, swings and bounces into the tie-back. Driven by `stage.curtain` (0 closed → 1 open); it is not
 * drawn at all once open.
 *
 * stage.curtain:  0 … 0.8  parting   ·   0.72 … 0.9  tie-backs (with one small bounce)   ·   0.86 … 1  the
 * gathered drapes slide out past the frame as the camera "goes through"
 */

/** distance from the lens, in metres: far enough for the near plane, close enough that nothing gets in between */
const D = 1.1
const SX = 150
const SY = 64

const linear = (hex: string) => new THREE.Color(hex)

const COMMON = /* glsl */ `
  uniform vec2 uHalf;      // half width / height of the frame at the curtain's distance
  uniform float uLambda;   // fold wavelength (metres of fabric)
  uniform float uSide;     // -1 left panel, +1 right panel
  uniform float uOpen;     // parting at the track 0..1
  uniform float uHem;      // parting at the hem (spring-follows uOpen)
  uniform float uSwing;    // hem swing (towards the lens)
  uniform float uTie;      // tie-back pinch 0..1 (overshoots)
  uniform float uTime;
  uniform vec3 uPress;     // amount, centre x, centre y (frame space) of something pushing from behind
  varying vec3 vPos;
  varying vec3 vN;
  varying vec2 vFab;       // fabric coordinates: along the cloth from the leading edge, height above the hem
  varying float vFold;     // -1 valley … +1 crest
  varying float vA;
`

const PANEL_SHAPE = /* glsl */ `
  // panel extents in frame space
  float yTop() { return uHalf.y * 1.04; }
  float yHem() { return -uHalf.y * 0.84; }
  float yBot() { return -uHalf.y * 0.955; } // bottom of the fringe
  float panelW() { return uHalf.x * 1.06; }
  float xWing() { return uHalf.x * 1.03; }

  vec3 shape(vec2 uv, out float fold) {
    float a = uSide < 0.0 ? 1.0 - uv.x : uv.x; // 0 leading edge (the seam) … 1 the wing
    float y = mix(yBot(), yTop(), uv.y);
    float hemY = yHem();
    float h = clamp((y - hemY) / (yTop() - hemY), 0.0, 1.0); // 0 hem … 1 track
    // the hem lags the track and swings on its own
    float o = mix(uHem, uOpen, smoothstep(0.0, 1.0, pow(h, 0.55)));
    // gathered width: a traveller's bunch at the track, pinched at the tie, belling out below it
    float g = 0.15;
    g -= uTie * 0.085 * exp(-pow((h - 0.34) / 0.12, 2.0));
    g += uTie * 0.05 * smoothstep(0.3, 0.0, h);
    float w = 1.0 - o * (1.0 - g);
    float s = a * panelW(); // fabric coordinate
    float x = uSide * (xWing() - (1.0 - a) * panelW() * w);
    // pleats: phase in the fabric, so gathering compresses them; deeper as the cloth bunches
    float L = uLambda;
    float k = 6.2831853 / L;
    float ph = s * k + 1.5708 + 0.9 * sin(s * k * 0.23 + uSide * 2.1) + 0.35 * sin(s * k * 0.071 + 4.0);
    float f = sin(ph) + 0.28 * sin(ph * 2.13 + 1.7);
    fold = clamp(f / 1.1, -1.0, 1.0);
    float amp = L * (0.3 + 0.45 * o) * (0.75 + 0.25 * sin(s * k * 0.37 + 3.0));
    amp *= mix(1.0, 0.72, smoothstep(0.86, 1.0, h)); // tighter box pleats under the track
    float z = amp * f;
    // the hem kicks towards the lens a touch, and swings as it travels
    float low = pow(1.0 - h, 2.2);
    z += low * L * 0.12 + uSwing * low;
    // the gathered bunch hangs a little forward of the track
    z += o * L * 0.25 * (1.0 - a);
    // a body pressing from behind: the folds flatten across it and the cloth bellies towards you
    vec2 dp = vec2(x - uPress.y, y - uPress.z) / (uHalf.y * vec2(0.16, 0.26));
    float bump = exp(-dot(dp, dp));
    z = mix(z, z * 0.35, bump * min(uPress.x * 1.5, 1.0)) + uPress.x * bump * uHalf.y * 0.24;
    // a draught along the floor
    z += low * L * 0.05 * sin(uTime * 0.7 + s * 2.3 + uSide);
    // the right panel overlaps the left at the seam
    z += uSide > 0.0 ? 0.006 : 0.0;
    return vec3(x, y, z);
  }
  vec2 fabric(vec2 uv) {
    float a = uSide < 0.0 ? 1.0 - uv.x : uv.x;
    return vec2(a * panelW(), mix(yBot(), yTop(), uv.y) - yHem());
  }
`

const VALANCE_SHAPE = /* glsl */ `
  uniform float uSwags;
  float vTop() { return uHalf.y * 1.12; }
  float vBase() { return uHalf.y * 0.74; }     // where the swags' cusps hang
  float vDepth() { return uHalf.y * 0.13; }    // how far each swag sags below its cusps
  float vBottom() { return vBase() - vDepth() - uHalf.y * 0.2; }
  float vHalfW() { return uHalf.x * 1.12; }
  float swagT(float x) { return fract((x + vHalfW()) / (2.0 * vHalfW()) * uSwags); }
  float edgeY(float x) { return vBase() - vDepth() * sin(3.14159 * swagT(x)); }

  vec3 shape(vec2 uv, out float fold) {
    float x = (uv.x * 2.0 - 1.0) * vHalfW();
    float y = mix(vBottom(), vTop(), uv.y);
    float t = swagT(x);
    float sag = sin(3.14159 * t);
    float e = edgeY(x);
    // folds run parallel to the swag's lower edge, shallow at the top and full at the belly
    float d = max(y - e, 0.0);
    float span = vTop() - e;
    float r = clamp(d / span, 0.0, 1.0);
    float f = sin(r * 6.2831853 * 2.6 + 0.4) * (1.0 - r) ;
    fold = f;
    float z = uLambda * 0.22 * f * (0.35 + 0.65 * sag) + uLambda * 0.6 * sag * (1.0 - r) * (1.0 - r);
    // a jabot at each cusp: the cloth is caught up, pleats vertical
    // below the edge (fringe, tassels) hang straight down from it
    z = y < e ? uLambda * 0.6 * sag * 1.0 + 0.0 : z;
    return vec3(x, y, z + 0.04);
  }
  vec2 fabric(vec2 uv) {
    float x = (uv.x * 2.0 - 1.0) * vHalfW();
    float y = mix(vBottom(), vTop(), uv.y);
    return vec2(x, y - edgeY(x));
  }
`

const VERT = (body: string) => /* glsl */ `
  ${COMMON}
  ${body}
  void main() {
    float fold, f1, f2;
    vec3 p = shape(uv, fold);
    vec3 px = shape(uv + vec2(${(1 / SX).toFixed(5)}, 0.0), f1);
    vec3 py = shape(uv + vec2(0.0, ${(1 / SY).toFixed(5)}), f2);
    vec3 n = normalize(cross(px - p, py - p));
    vFab = fabric(uv);
    vFold = fold;
    vA = uv.x;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vPos = mv.xyz;
    vN = normalize(normalMatrix * n);
    gl_Position = projectionMatrix * mv;
  }
`

const FRAG = (valance: boolean) => /* glsl */ `
  ${COMMON}
  uniform vec3 uVelvet;
  uniform vec3 uSheen;
  uniform vec3 uMetal;
  uniform vec3 uSpotCol;
  uniform vec3 uSpill;
  uniform vec3 uWarm;
  uniform float uSpot;     // the follow-spot on the seam 0..1
  uniform float uSpillAmt; // light through the gap
  uniform float uGap;      // half-width of the opening at the seam, frame space
  uniform float uLights;   // the midway coming up behind
  uniform float uGain;
  uniform vec2 uSpotC;     // spot centre, frame space
  ${valance ? 'uniform float uSwags;' : ''}

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  void main() {
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    vec3 V = normalize(-vPos);
    float L = uLambda;
    float s = vFab.x;
    float hy = vFab.y; // height above the hem (panel) / above the swag edge (valance)

    // frame-space position for the spot (the curtain group is the camera's own space)
    vec2 fp = vPos.xy;
    // the follow-spot: a hard-ish ellipse on the seam, a little breathing in its edge
    vec2 dq = (fp - uSpotC) / (uHalf.y * vec2(0.6, 0.56));
    float dl = length(dq);
    float edge = 0.08 + 0.02 * sin(uTime * 1.3);
    float pool = uSpot * (smoothstep(1.0 + edge, 1.0 - edge * 2.5, dl) * 0.9 + 0.1 * exp(-dl * dl * 0.6));
    pool *= 0.94 + 0.06 * vnoise(fp * 9.0 + uTime * 0.6); // dust in the beam
    vec3 Ld = normalize(vec3(-0.55 + (uSpotC.x - fp.x) * 0.2, 0.35, 0.8));
    float diff = max(dot(n, Ld), 0.0);
    diff = pow(diff, 1.4);
    // footlights along the lip: a low warm glow that catches the hem and its fringe
    float foot = uSpot * 0.5 * exp(-max(fp.y + uHalf.y * 0.9, 0.0) / (uHalf.y * 0.22));

    // velvet: the pile reads at grazing angles, crushed in uneven patches
    float crush = vnoise(vec2(s, hy) * vec2(5.0, 2.2) / L) * 0.6 + vnoise(vec2(s, hy) * 22.0 / L) * 0.4;
    float rim = pow(1.0 - max(dot(n, V), 0.0), 2.4);
    float sheen = rim * (0.25 + 0.7 * crush);
    float cavity = pow(0.1 + 0.9 * smoothstep(-0.95, 0.85, vFold), 1.6);

    vec3 base = uVelvet * (0.82 + 0.3 * crush);
    // a faint damask woven into the pile: only shows in the light
    vec2 dm = vec2(s, hy) / (L * 1.3);
    vec2 cell = fract(dm) - 0.5;
    float lattice = smoothstep(0.03, 0.0, abs(abs(cell.x) + abs(cell.y) - 0.42));
    base = mix(base, uMetal * 0.4, lattice * 0.07);

    vec3 col = vec3(0.0);
    vec3 spot = uSpotCol * pool * uGain;
    col += base * (spot * (diff * 1.5 + 0.08) * cavity);
    col += uSheen * sheen * (pool * uGain * 0.7 + uLights * 0.1 + uSpot * 0.08) * cavity;
    // the spot's bounce and the footlights: the folds read faintly beyond the pool
    col += base * uWarm * (foot * 1.2 * (0.4 + diff)) * cavity;
    col += base * (0.035 * uLights + 0.035 * uSpot + 0.006) * cavity;
    ${valance ? 'col += (base * 0.5 + uSheen * sheen) * uSpot * 0.35 * cavity * uGain * smoothstep(uHalf.x * 1.1, 0.0, abs(fp.x));' : ''}
    // the midway's warm light coming up behind spills round the leading edges
    ${
      valance
        ? 'float lead = 0.0;'
        : 'float lead = exp(-s / (uHalf.y * 0.07)) * uSpillAmt + exp(-s / (uHalf.y * 0.35)) * uLights * 0.25;'
    }
    col += (uSpill * base * 6.0 + uSpill * 0.25 * rim) * lead;

    // ── trims: a braid along the hem / swag edge, bullion fringe, tassels ──
    float alpha = 1.0;
    ${
      valance
        ? /* glsl */ `
    float braidH = uHalf.y * 0.022;
    float fringeL = uHalf.y * 0.075;
    float x = vPos.x; // valance is not scaled sideways
    float halfW = uHalf.x * 1.12;
    float t = fract((x + halfW) / (2.0 * halfW) * uSwags);
    float sw = 2.0 * halfW / uSwags;
    float dc = min(t, 1.0 - t) * sw; // distance to the nearest cusp
    float yb = -hy;                   // depth below the edge
    bool trim = false;
    vec3 tcol = uMetal;
    float tlit = 0.0;
    // a tassel at each cusp
    float ty = hy + uHalf.y * 0.13 * sin(3.14159 * t); // depth below the cusp line
    ty = -ty;
    float tl = uHalf.y * 0.12;
    if (dc < uHalf.y * 0.05 && ty > 0.0 && ty < tl) {
      // cord, a turned head, a skirt of bullion that flares a little
      float u = ty / tl;
      float hw = u < 0.22 ? 0.0035 : u < 0.42 ? 0.004 + 0.016 * sqrt(max(0.0, 1.0 - pow((u - 0.32) / 0.1, 2.0))) : 0.009 + 0.012 * (u - 0.42) / 0.58;
      float rr = dc / (hw * uHalf.y);
      if (rr > 1.0) discard;
      tlit = (u > 0.42 ? 0.6 + 0.4 * sin(dc / (uHalf.y * 0.0022)) : 1.0) * (0.45 + 0.55 * sqrt(1.0 - rr * rr));
      trim = true;
    } else if (hy < 0.0) {
      // bullion fringe below the edge
      float id = floor(x / (uHalf.y * 0.011));
      float len = fringeL * (0.88 + 0.12 * hash(vec2(id, 3.0)));
      float fx = fract(x / (uHalf.y * 0.011));
      if (yb > len || abs(fx - 0.5) > 0.36) discard;
      tlit = 0.55 + 0.45 * sin(fx * 3.14159) ;
      tlit *= 0.7 + 0.3 * sin(yb / (uHalf.y * 0.006) + id);
      trim = true;
    } else if (hy < braidH) {
      tlit = 0.6 + 0.4 * sin((x * 1.0 + hy * 2.0) / (uHalf.y * 0.006));
      trim = true;
    }
    if (trim) {
      float spec = pow(max(dot(reflect(-Ld, n), V), 0.0), 18.0);
      col = tcol * tlit * (spot * (0.9 + 1.4 * spec) + 0.05 * uLights + 0.008);
    }
    `
        : /* glsl */ `
    float braidH = uHalf.y * 0.05;
    float border = uHalf.y * 0.13;
    if (hy < 0.0) {
      // bullion fringe: twisted metal strands, ragged lengths
      float id = floor(s / (uHalf.y * 0.01));
      float fx = fract(s / (uHalf.y * 0.01));
      float len = uHalf.y * 0.115 * (0.86 + 0.14 * hash(vec2(id, uSide)));
      if (-hy > len || abs(fx - 0.5) > 0.38) discard;
      float tw = 0.65 + 0.35 * sin(-hy / (uHalf.y * 0.007) + id * 1.7);
      float spec = pow(max(dot(reflect(-Ld, n), V), 0.0), 14.0);
      col = uMetal * tw * sin(fx * 3.14159) * ((spot + uWarm * foot * 1.5) * (1.0 + 1.6 * spec) + 0.05 * uLights + 0.01);
    } else if (hy < braidH) {
      // a heavy rope braid along the hem
      float r = sin((s * 1.3 + hy * 2.5) / (uHalf.y * 0.012));
      float tw = 0.55 + 0.45 * r;
      float spec = pow(max(dot(reflect(-Ld, n), V), 0.0), 16.0);
      col = uMetal * tw * ((spot + uWarm * foot * 1.5) * (1.0 + 1.8 * spec) * cavity + 0.05 * uLights + 0.01);
    } else if (hy < border) {
      // an embroidered border above the braid: scrolls in metal thread
      float bx = s / (uHalf.y * 0.09);
      float by = (hy - braidH) / (border - braidH);
      float scroll = abs(sin(bx * 3.14159) * 0.36 + 0.5 - by);
      float thread = smoothstep(0.07, 0.02, scroll) + smoothstep(0.05, 0.0, abs(by - 0.92)) ;
      col = mix(col, uMetal * (spot * diff * 1.1 * cavity + 0.02 * uLights), clamp(thread, 0.0, 1.0) * 0.55);
    }
    `
    }
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const GLOW_FRAG = /* glsl */ `
  uniform vec3 uSpill;
  uniform float uSpillAmt;
  uniform float uGap;
  uniform vec2 uHalf;
  varying vec2 vUv;
  void main() {
    float x = (vUv.x * 2.0 - 1.0) * uHalf.x * 1.2;
    float y = (vUv.y * 2.0 - 1.0) * uHalf.y * 1.2;
    float w = uGap + uHalf.y * 0.03;
    float band = exp(-pow(x / w, 2.0) * 3.0) * 0.22;
    // brighter low, where the midway's bulbs are
    float v = band * (0.55 + 0.45 * smoothstep(uHalf.y, -uHalf.y * 0.6, y));
    gl_FragColor = vec4(uSpill * v * uSpillAmt, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const backOut = (x: number, s = 1.9) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export function MidwayCurtain() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const group = useRef<THREE.Group>(null)
  const panels = useRef<THREE.Group>(null)
  const valance = useRef<THREE.Mesh>(null)
  const glow = useRef<THREE.Mesh>(null)

  const res = useDisposable(() => {
    const shared = {
      uHalf: { value: new THREE.Vector2(1, 1) },
      uLambda: { value: 0.2 },
      uOpen: { value: 0 },
      uHem: { value: 0 },
      uSwing: { value: 0 },
      uTie: { value: 0 },
      uTime: { value: 0 },
      uPress: { value: new THREE.Vector3() },
      uVelvet: { value: linear(PAL.curtain) },
      uSheen: { value: linear(mix(PAL.curtain, PAL.lightHalo, 0.45)) },
      uMetal: { value: linear(mix(PAL.metal, PAL.lightHalo, 0.35)) },
      uSpotCol: { value: linear(mix(PAL.lightCore, PAL.fill, 0.3)) },
      uSpill: { value: linear(mix(PAL.lightHalo, PAL.signal, 0.25)) },
      uWarm: { value: linear(PAL.lightHalo) },
      uSpot: { value: 0 },
      uSpillAmt: { value: 0 },
      uGap: { value: 0 },
      uLights: { value: 0 },
      uGain: { value: 3.2 },
      uSpotC: { value: new THREE.Vector2() },
      uSwags: { value: 5 },
    }
    const panel = (side: number) =>
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uSide: { value: side } },
        vertexShader: VERT(PANEL_SHAPE),
        fragmentShader: FRAG(false),
        side: THREE.DoubleSide,
      })
    const val = new THREE.ShaderMaterial({
      uniforms: { ...shared, uSide: { value: 1 } },
      vertexShader: VERT(VALANCE_SHAPE),
      fragmentShader: FRAG(true),
      side: THREE.DoubleSide,
    })
    const glow = new THREE.ShaderMaterial({
      uniforms: { uSpill: shared.uSpill, uSpillAmt: shared.uSpillAmt, uGap: shared.uGap, uHalf: shared.uHalf },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: GLOW_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    return {
      shared,
      left: panel(-1),
      right: panel(1),
      val,
      glow,
      geo: new THREE.PlaneGeometry(1, 1, SX, SY),
      vgeo: new THREE.PlaneGeometry(1, 1, 160, 40),
      qgeo: new THREE.PlaneGeometry(2, 2),
    }
  })

  const spring = useRef({ x: 0, v: 0 })

  useFrame(({ clock, size }, dt) => {
    const g = group.current
    if (!g) return
    const c = stage.curtain
    const on = c < 0.995
    g.visible = on
    if (!on) {
      spring.current = { x: 1, v: 0 }
      return
    }
    // ride with the lens
    g.position.copy(camera.position)
    g.quaternion.copy(camera.quaternion)

    const u = res.shared
    const halfH = D * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const aspect = size.width / Math.max(1, size.height)
    const halfW = halfH * aspect
    u.uHalf.value.set(halfW, halfH)
    u.uLambda.value = halfH * 0.15 * THREE.MathUtils.clamp(aspect / 1.6, 0.62, 1)
    const swags = Math.max(2, Math.round((halfW * 2.24) / (halfH * 0.62)))
    // landscape stills (mid: 5, wide: 9) put a swag belly at centre; snap landscape counts odd so 16:10 / 16:9
    // screens don't pop a centre tassel during HeroBridge's closed-curtain cross-fade
    u.uSwags.value = aspect >= 1.1 && swags % 2 === 0 ? swags + 1 : swags
    u.uTime.value = clock.elapsedTime

    const part = clamp01(c / 0.76)
    // the hem on an under-damped spring: it lags, overshoots a little and settles
    const d = Math.min(dt, 1 / 30)
    const sp = spring.current
    if (Math.abs(part - sp.x) > 0.6) sp.x = part // a jump (skip, rearm): no wild swing
    const k = 46
    sp.v += (k * (part - sp.x) - 2 * Math.sqrt(k) * 0.42 * sp.v) * d
    sp.x += sp.v * d
    u.uOpen.value = part
    u.uHem.value = clamp01(sp.x * 1.02) * 0.985 + part * 0.015
    u.uSwing.value = THREE.MathUtils.clamp(-sp.v * halfH * 0.05, -halfH * 0.08, halfH * 0.08)
    u.uTie.value = c <= 0.66 ? 0 : backOut(clamp01((c - 0.66) / 0.16))
    // the gap at the seam, in frame space
    const gap = part * halfW * 1.06 * 0.85
    u.uGap.value = gap
    // coloured light through the opening before it is wide, giving way to the midway itself
    u.uSpillAmt.value = smoothstep(0.0, 0.05, part) * (1 - smoothstep(0.12, 0.55, part)) + 0.15 * stage.lights * (1 - part)
    u.uSpot.value = stage.seamSpot
    u.uLights.value = stage.lights
    u.uSpotC.value.set(0, halfH * 0.1)
    // a shoulder and a face, just left of the seam, low in the spot
    u.uPress.value.set(stage.curtainPress, -halfH * 0.24, -halfH * 0.12)

    // going through: the gathered drapes slide out past the edges, the valance flies out
    const push = smoothstep(0.85, 1, c)
    if (panels.current) panels.current.scale.set(1 + push * 0.9, 1 + push * 0.12, 1)
    if (valance.current) valance.current.position.y = push * halfH * 0.75
    // the glow sits a fifth further back, so its quad is 1.2x the frame there
    glow.current?.scale.set(halfW * 1.44, halfH * 1.44, 1)
  })

  return (
    <group ref={group} renderOrder={-1}>
      <group position={[0, 0, -D]}>
        <group ref={panels}>
          <mesh geometry={res.geo} material={res.left} frustumCulled={false} />
          <mesh geometry={res.geo} material={res.right} frustumCulled={false} />
        </group>
        <mesh ref={valance} geometry={res.vgeo} material={res.val} frustumCulled={false} />
        <mesh ref={glow} geometry={res.qgeo} material={res.glow} position={[0, 0, -D * 0.2]} frustumCulled={false} />
      </group>
    </group>
  )
}
