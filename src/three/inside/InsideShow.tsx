import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Quality } from '../../lib/device'
import { prefersReducedMotion } from '../../lib/device'
import { useDisposable } from '../useDisposable'
import { LAYER } from '../show/Zone'
import { show, TENT_R } from '../show/state'

/*
 * Inside the big top, fest night: modelled on the user's key art (design-refs/inside-ref.webp). The ring is the
 * stage; either side of it stands a painted scenery flat cut from that painting (scripts/inside-flats.py), alive:
 * the aerialists swing, the clowns bob on their springs, the monkeys rock to their saxophones, the knife wheel
 * turns, and the jester breathes fire from his torch. Over it all the canopy is painted as the painting's
 * stormy red sky, strung with bulbs, with fireworks bursting under it.
 *
 * No real lights (a light would change the light count and recompile every shader at the door): everything that
 * glows is unlit or additive. A handful of draws in all. On the low tier the fire and fireworks are lighter.
 */

const calm = typeof window !== 'undefined' && prefersReducedMotion()
const seesInside = (camera: THREE.Camera) => camera.layers.isEnabled(LAYER.inside)
const FIRE = new THREE.Color('#ff8a2a')
const BULB = new THREE.Color('#fff2c8')
const SHOW = ['#ff3d7a', '#ffb43a', '#ffe27a', '#ff6a2a', '#5cffb0', '#ffffff'].map((c) => new THREE.Color(c))

/* ───────────────────────────── the painted flats ───────────────────────────── */

/**
 * One moving part of a flat, in the reference painting's pixels: an ellipse (centre, radii) that sways round a
 * pivot, bobs up and down, or spins (the knife wheel). amp is radians (sway, spin speed) or a fraction of the
 * ellipse's height (bob).
 */
type Part = { c: [number, number]; r: [number, number]; kind: 'sway' | 'bob' | 'spin'; pivot?: [number, number]; amp: number; speed: number }
interface FlatSpec {
  url: string
  /** the crop in the reference painting (x0, y0, x1, y1); the flat is that crop at 1.5x */
  crop: [number, number, number, number]
  width: number
  pos: [number, number, number]
  parts: Part[]
  /** where the jester's torch is, in reference pixels (right flat only) */
  fire?: [number, number]
}
const FLATS: FlatSpec[] = [
  {
    url: '/assets/inside/flat-left.webp',
    crop: [0, 0, 660, 860],
    width: 24,
    pos: [-29, 2.5, -24],
    parts: [
      // the girl on the aerial hoop, swinging from the rigging
      { c: [445, 65], r: [62, 66], kind: 'sway', pivot: [440, 0], amp: 0.09, speed: 1.05 },
      // the trapeze flyer
      { c: [560, 232], r: [115, 62], kind: 'sway', pivot: [520, 110], amp: 0.05, speed: 1.3 },
      // the umbrella dancer, swaying from her feet
      { c: [372, 425], r: [92, 175], kind: 'sway', pivot: [380, 610], amp: 0.055, speed: 1.6 },
      // the killer clown on his spring
      { c: [276, 522], r: [84, 104], kind: 'bob', amp: 0.55, speed: 3.1 },
      // the saxophone monkey rocking to the tune
      { c: [112, 612], r: [135, 235], kind: 'sway', pivot: [120, 845], amp: 0.035, speed: 2.2 },
      // the juggled pins
      { c: [62, 230], r: [72, 150], kind: 'sway', pivot: [62, 230], amp: 0.14, speed: 2.6 },
    ],
  },
  {
    url: '/assets/inside/flat-right.webp',
    crop: [1300, 0, 2000, 880],
    width: 25.2,
    pos: [29, 2.5, -24],
    parts: [
      // the bear balancing his unicycle on the wire
      { c: [1572, 150], r: [142, 142], kind: 'sway', pivot: [1565, 292], amp: 0.07, speed: 1.25 },
      // the knife-thrower's wheel, turning with its girl strapped on
      { c: [1705, 365], r: [88, 166], kind: 'spin', amp: 0.35, speed: 1 },
      // the fire-eater, leaning into each breath
      { c: [1490, 410], r: [92, 142], kind: 'sway', pivot: [1482, 525], amp: 0.05, speed: 1.8 },
      // hands rattling the cage bars
      { c: [1868, 312], r: [62, 52], kind: 'bob', amp: 0.3, speed: 6.5 },
      // the second saxophone monkey
      { c: [1850, 600], r: [152, 250], kind: 'sway', pivot: [1850, 862], amp: 0.035, speed: 2.0 },
      // the clown leering beside him
      { c: [1712, 580], r: [62, 72], kind: 'bob', amp: 0.45, speed: 2.9 },
    ],
    fire: [1431, 283],
  },
]
const PARTS = 6

const flatFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uSize;
  uniform float uTime;
  uniform float uOn;
  uniform float uFire;
  uniform vec2 uFirePx;
  uniform vec4 uReg[${PARTS}];
  uniform vec4 uMot[${PARTS}];
  uniform float uKind[${PARTS}];
  varying vec2 vUv;
  vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
  void main() {
    vec2 px = vUv * uSize;
    vec2 q = px;
    for (int i = 0; i < ${PARTS}; i++) {
      vec4 R = uReg[i];
      vec4 M = uMot[i];
      if (R.z <= 0.0) continue;
      vec2 d = (px - R.xy) / R.zw;
      float r = length(d);
      float ph = uTime * M.w + float(i) * 1.7;
      if (uKind[i] > 1.5) {
        // a disc that turns: sample it turned back, so the painted wheel spins inside its own rim
        if (r < 1.0) q = R.xy + rot(d, -uTime * M.z) * R.zw;
      } else {
        float w = 1.0 - smoothstep(0.5, 1.0, r);
        if (w > 0.0) {
          if (uKind[i] > 0.5) q.y += w * M.z * sin(ph) * R.w * 0.08;
          else q = M.xy + rot(q - M.xy, -w * M.z * sin(ph));
        }
      }
    }
    vec4 c = texture2D(uMap, q / uSize);
    if (c.a < 0.02) discard;
    float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    float sat = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
    // the painted bulbs twinkle and chase
    float bulb = smoothstep(0.62, 0.85, lum) * (1.0 - smoothstep(0.18, 0.42, sat));
    float tw = 0.5 + 0.5 * sin(uTime * 3.2 + px.x * 0.045 - px.y * 0.02);
    vec3 col = c.rgb * uOn * (1.0 + bulb * 1.6 * tw);
    // the fire-eater's flame lights his corner of the painting
    vec2 fd = (px - uFirePx) / uSize.y;
    col += vec3(1.0, 0.5, 0.16) * uFire * exp(-dot(fd, fd) * 22.0) * 0.8;
    gl_FragColor = vec4(col, c.a);
    #include <colorspace_fragment>
  }
`

function Flat({ spec, fire }: { spec: FlatSpec; fire: { k: number } }) {
  const tex = useLoader(THREE.TextureLoader, spec.url)
  const res = useDisposable(() => {
    const [x0, y0, x1, y1] = spec.crop
    const size = new THREE.Vector2((x1 - x0) * 1.5, (y1 - y0) * 1.5)
    // reference pixels → flat pixels (y up)
    const px = (x: number, y: number) => new THREE.Vector2((x - x0) * 1.5, (y1 - y0 - (y - y0)) * 1.5)
    const reg = Array.from({ length: PARTS }, () => new THREE.Vector4())
    const mot = Array.from({ length: PARTS }, () => new THREE.Vector4())
    const kind = new Array(PARTS).fill(0)
    spec.parts.slice(0, PARTS).forEach((p, i) => {
      const c = px(p.c[0], p.c[1])
      reg[i].set(c.x, c.y, p.r[0] * 1.5, p.r[1] * 1.5)
      const pv = p.pivot ? px(p.pivot[0], p.pivot[1]) : c
      mot[i].set(pv.x, pv.y, calm ? p.amp * 0.4 : p.amp, p.speed)
      kind[i] = p.kind === 'spin' ? 2 : p.kind === 'bob' ? 1 : 0
    })
    const t = tex.clone()
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    t.needsUpdate = true
    const firePx = spec.fire ? px(spec.fire[0], spec.fire[1]) : new THREE.Vector2(-1e4, -1e4)
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: flatFrag,
      uniforms: { uMap: { value: t }, uSize: { value: size }, uTime: { value: 0 }, uOn: { value: 1 }, uFire: { value: 0 }, uFirePx: { value: firePx }, uReg: { value: reg }, uMot: { value: mot }, uKind: { value: kind } },
      transparent: true,
      depthWrite: true,
      toneMapped: false,
      side: THREE.DoubleSide,
    })
    const h = (spec.width * size.y) / size.x
    const geo = new THREE.PlaneGeometry(spec.width, h)
    return { mat, geo, h, t }
  })
  useFrame(({ clock, camera }) => {
    if (!seesInside(camera)) return
    const u = res.mat.uniforms
    u.uTime.value = clock.elapsedTime
    u.uFire.value = fire.k
    // the house lights fade a little for the acts, never to black
    u.uOn.value = 1.05 - 0.25 * show.beat.close - 0.6 * show.cut
  })
  // each flat turns to face the aisle at the front of the house
  const yaw = Math.atan2(-spec.pos[0], 45 - spec.pos[2])
  return <mesh geometry={res.geo} material={res.mat} position={[spec.pos[0], spec.pos[1] + res.h / 2, spec.pos[2]]} rotation={[0, yaw, 0]} renderOrder={2} />
}

/* ───────────────────────────── the fire-eater's breath ───────────────────────────── */

const fireVert = /* glsl */ `
  attribute float aSeed;
  attribute vec3 aRnd;
  uniform float uTime;
  uniform float uScale;
  uniform float uMin;
  uniform float uPeriod;
  uniform vec3 uDir;
  varying vec3 vC;
  varying float vA;
  // the breath: a swig, a blast for a second and a half, then only the torch
  float breath(float t) {
    float ph = mod(t, uPeriod);
    return smoothstep(0.0, 0.12, ph) * (1.0 - smoothstep(1.25, 1.7, ph));
  }
  void main() {
    float life = 0.75 + 0.5 * aRnd.x;
    float age = mod(uTime + aSeed * 7.31, life);
    float e = breath(uTime - age);
    float k = age / life;
    // in a blast the flame roars out along the breath; otherwise a small torch flame licks upwards
    float speed = mix(1.6, 11.0, e);
    vec3 dir = normalize(mix(vec3(0.0, 1.0, 0.0), uDir, e));
    vec3 side = normalize(cross(dir, vec3(0.0, 0.0, 1.0)));
    vec3 up2 = cross(side, dir);
    float spread = (0.12 + 0.55 * k) * speed * age * mix(0.6, 1.0, e);
    vec3 p = dir * speed * age * (1.0 - 0.3 * k)
      + side * (aRnd.y - 0.5) * spread + up2 * (aRnd.z - 0.5) * spread * 0.6
      + vec3(0.0, 2.2 * age * age, 0.0)
      + vec3(sin(age * 9.0 + aSeed * 40.0), 0.0, cos(age * 7.0 + aSeed * 23.0)) * 0.25 * k * speed * 0.2;
    // the core is white-yellow, burning to orange, red and out
    vec3 c = mix(vec3(1.0, 0.95, 0.78) * 2.6, vec3(1.0, 0.55, 0.12) * 2.0, smoothstep(0.0, 0.3, k));
    c = mix(c, vec3(0.75, 0.13, 0.03) * 1.2, smoothstep(0.35, 0.8, k));
    vC = c;
    vA = pow(1.0 - k, 1.4) * mix(0.35, 1.0, e);
    float size = (0.18 + 1.9 * k) * mix(0.35, 1.0, e);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(size * uScale / max(-mv.z, 1.0), uMin);
  }
`
const fireFrag = /* glsl */ `
  varying vec3 vC;
  varying float vA;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float d = exp(-r * r * 3.0);
    if (vA * d < 0.01) discard;
    gl_FragColor = vec4(vC * d * vA * 0.85, 1.0);
  }
`
const PERIOD = 5.2

/** The flame, in the right flat's frame (x across the painting, y up, z out of it towards the house). */
function FireBreath({ quality, spec, fire }: { quality: Quality; spec: FlatSpec; fire: { k: number } }) {
  const n = quality === 'high' ? 700 : quality === 'medium' ? 420 : 220
  const { size, viewport } = useThree()
  const res = useDisposable(() => {
    let s = 9
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: n }, () => rnd()), 1))
    geo.setAttribute('aRnd', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, () => rnd()), 3))
    const mat = new THREE.ShaderMaterial({
      vertexShader: fireVert,
      fragmentShader: fireFrag,
      // up and to the left across the painting (the way his painted flame went), a little out towards the house
      uniforms: { uTime: { value: 0 }, uScale: { value: 900 }, uMin: { value: 1.5 }, uPeriod: { value: PERIOD }, uDir: { value: new THREE.Vector3(-0.86, 0.42, 0.36).normalize() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
    const glow = new THREE.SpriteMaterial({ map: glowTexture(), color: FIRE.clone(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })
    return { geo, mat, glow }
  })
  const sprite = useRef<THREE.Sprite>(null)
  useFrame(({ clock, camera }) => {
    if (!seesInside(camera)) return
    const t = clock.elapsedTime
    const u = res.mat.uniforms
    u.uTime.value = t
    u.uScale.value = size.height * viewport.dpr
    u.uMin.value = 1.2 * viewport.dpr
    const ph = t % PERIOD
    const e = Math.min(1, ph / 0.12) * (1 - THREE.MathUtils.smoothstep(ph, 1.25, 1.7))
    fire.k = 0.25 + 1.6 * e * (0.85 + 0.15 * Math.sin(t * 40))
    res.glow.opacity = 0.35 + 0.65 * e
    if (sprite.current) sprite.current.scale.setScalar(3 + 9 * e)
  })
  // the torch's place on the flat
  const [x0, y0, x1, y1] = spec.crop
  const w = spec.width
  const h = (w * (y1 - y0)) / (x1 - x0)
  const fx = ((spec.fire![0] - x0) / (x1 - x0) - 0.5) * w
  const fy = (1 - (spec.fire![1] - y0) / (y1 - y0) - 0.5) * h
  const yaw = Math.atan2(-spec.pos[0], 45 - spec.pos[2])
  return (
    <group position={[spec.pos[0], spec.pos[1] + h / 2, spec.pos[2]]} rotation={[0, yaw, 0]}>
      <group position={[fx, fy, 0.25]}>
        <points geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={8} />
        <sprite ref={sprite} material={res.glow} position={[-1.2, 1, 0.3]} renderOrder={7} />
      </group>
    </group>
  )
}

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.3, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

/* ───────────────────────────── the painted sky on the canopy ───────────────────────────── */

const skyFrag = /* glsl */ `
  uniform float uTime;
  uniform float uOn;
  varying vec3 vP;
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), u.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  void main() {
    // the canopy as the painting's sky: a stormy red-orange, torn clouds drifting, teal haze low at the sides
    float a = atan(vP.x, vP.z);
    float hgt = clamp((vP.y - 10.0) / 54.0, 0.0, 1.0);
    vec2 uv = vec2(a * 3.2, hgt * 5.0) + vec2(uTime * 0.012, 0.0);
    float cl = fbm(uv * 1.6);
    float streak = fbm(vec2(a * 9.0 + uTime * 0.02, hgt * 2.0));
    vec3 red = vec3(0.55, 0.08, 0.04);
    vec3 orange = vec3(1.0, 0.36, 0.08);
    vec3 dark = vec3(0.12, 0.02, 0.03);
    vec3 teal = vec3(0.05, 0.32, 0.24);
    vec3 col = mix(red, orange, smoothstep(0.45, 0.8, cl));
    col = mix(col, dark, smoothstep(0.55, 0.3, streak) * 0.7);
    col = mix(col, teal, (1.0 - smoothstep(0.0, 0.45, hgt)) * 0.55);
    // brightest towards the peak, where the light of the ring collects
    col *= 0.35 + 0.65 * smoothstep(0.1, 0.9, hgt) + 0.4 * pow(hgt, 3.0);
    // the gores of the canvas still read through it
    col *= 0.82 + 0.18 * smoothstep(0.0, 0.08, abs(fract(a * 32.0 / 6.2831853) - 0.5));
    gl_FragColor = vec4(col * uOn, 1.0);
  }
`

function CanopySky() {
  const res = useDisposable(() => {
    const WALL_H = 26
    const PEAK = 66
    const pts: THREE.Vector2[] = []
    // just inside the wall from the top of the seats, then up under the roof to the king pole
    pts.push(new THREE.Vector2(TENT_R - 1.2, 12), new THREE.Vector2(TENT_R - 1.2, WALL_H - 2.5))
    for (let i = 1; i <= 20; i++) {
      const t = i / 20
      const r = (TENT_R - 1.2) * (1 - t) + 3.2 * t
      pts.push(new THREE.Vector2(r, WALL_H - 2.5 + (PEAK - 4 - WALL_H) * Math.pow(t, 1.7)))
    }
    const geo = new THREE.LatheGeometry(pts, 96)
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: skyFrag,
      uniforms: { uTime: { value: 0 }, uOn: { value: 0.55 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      toneMapped: false,
    })
    return { geo, mat }
  })
  useFrame(({ clock, camera }) => {
    if (!seesInside(camera)) return
    res.mat.uniforms.uTime.value = clock.elapsedTime
    res.mat.uniforms.uOn.value = 0.6 - 0.2 * show.beat.close - 0.4 * show.cut
  })
  return <mesh geometry={res.geo} material={res.mat} renderOrder={-2} />
}

/* ───────────────────────────── strings of bulbs ───────────────────────────── */

const bulbVert = /* glsl */ `
  attribute float aPh;
  uniform float uTime;
  uniform float uScale;
  uniform float uMin;
  uniform float uOn;
  varying float vK;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    // a wave of light runs up each string to the king pole, and every bulb shimmers a little
    vK = uOn * (0.55 + 0.45 * step(0.0, sin(aPh * 0.9 - uTime * 3.5))) * (0.85 + 0.15 * sin(uTime * 11.0 + aPh * 7.0));
    gl_PointSize = max(0.55 * uScale / max(-mv.z, 1.0), uMin);
  }
`
const bulbFrag = /* glsl */ `
  uniform vec3 uColor;
  varying float vK;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float d = exp(-r * r * 3.5);
    if (d < 0.03) discard;
    gl_FragColor = vec4(uColor * d * vK * 2.2, 1.0);
  }
`

function Garlands({ count }: { count: number }) {
  const { size, viewport } = useThree()
  const res = useDisposable(() => {
    const pos: number[] = []
    const ph: number[] = []
    const per = 44
    for (let g = 0; g < count; g++) {
      const a = (g / count) * Math.PI * 2 + 0.07
      const top = new THREE.Vector3(Math.sin(a) * 3, 55, Math.cos(a) * 3)
      const end = new THREE.Vector3(Math.sin(a) * (TENT_R - 3), 24, Math.cos(a) * (TENT_R - 3))
      for (let i = 0; i <= per; i++) {
        const u = i / per
        const p = top.clone().lerp(end, u)
        p.y -= Math.sin(Math.PI * u) * 5.5
        pos.push(p.x, p.y, p.z)
        ph.push(per - i + g * 0.37)
      }
    }
    // and one ring of them round the top of the wall
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2
      pos.push(Math.sin(a) * (TENT_R - 3.2), 23.6 - Math.abs(Math.sin(a * 16)) * 1.4, Math.cos(a) * (TENT_R - 3.2))
      ph.push(i * 0.5)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1))
    geo.computeBoundingSphere()
    const mat = new THREE.ShaderMaterial({
      vertexShader: bulbVert,
      fragmentShader: bulbFrag,
      uniforms: { uTime: { value: 0 }, uScale: { value: 900 }, uMin: { value: 2 }, uOn: { value: 1 }, uColor: { value: BULB.clone() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
    return { geo, mat }
  })
  useFrame(({ clock, camera }) => {
    if (!seesInside(camera)) return
    const u = res.mat.uniforms
    u.uTime.value = calm ? 2 : clock.elapsedTime
    u.uScale.value = size.height * viewport.dpr
    u.uMin.value = 1.6 * viewport.dpr
    u.uOn.value = 1 - 0.3 * show.beat.close - 0.7 * show.cut
  })
  return <points geometry={res.geo} material={res.mat} renderOrder={6} />
}

/* ───────────────────────────── fireworks under the canopy ───────────────────────────── */

function Pyro({ quality }: { quality: Quality }) {
  const BURSTS = quality === 'high' ? 6 : 4
  const n = quality === 'high' ? 180 : quality === 'medium' ? 130 : 90
  const { size, viewport } = useThree()
  const res = useDisposable(() => {
    const count = BURSTS * n
    const dir = new Float32Array(count * 3)
    const burst = new Float32Array(count)
    const seed = new Float32Array(count)
    for (let b = 0; b < BURSTS; b++)
      for (let i = 0; i < n; i++) {
        const k = b * n + i
        const y = 1 - (2 * (i + 0.5)) / n
        const r = Math.sqrt(1 - y * y)
        const a = i * 2.399963 + b
        dir.set([Math.cos(a) * r, y, Math.sin(a) * r], k * 3)
        burst[k] = b
        seed[k] = ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1
      }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3))
    geo.setAttribute('aBurst', new THREE.BufferAttribute(burst, 1))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const sel = Array.from({ length: BURSTS - 1 }, (_, i) => `if (b == ${i + 1}) { start = uStart[${i + 1}]; origin = uOrigin[${i + 1}]; c = uColor[${i + 1}]; }`).join('\n')
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute vec3 aDir; attribute float aBurst; attribute float aSeed;
        uniform float uTime; uniform float uStart[${BURSTS}]; uniform vec3 uOrigin[${BURSTS}]; uniform vec3 uColor[${BURSTS}];
        uniform float uScale; uniform float uMin;
        varying vec3 vC; varying float vA;
        void main() {
          int b = int(aBurst + 0.5);
          float start = uStart[0]; vec3 origin = uOrigin[0]; vec3 c = uColor[0];
          ${sel}
          float age = uTime - start;
          vec3 p = vec3(0.0, -9999.0, 0.0);
          float a = 0.0;
          float size = 0.0;
          float rise = 0.7;
          if (age > 0.0 && age < rise) {
            float k = age / rise;
            p = mix(vec3(origin.x * 0.6, 4.0, origin.z * 0.6), origin, 1.0 - (1.0 - k) * (1.0 - k));
            a = aSeed < 0.02 ? 1.0 : 0.0;
            size = 0.5;
            c = vec3(1.0, 0.8, 0.5);
          } else if (age >= rise && age < rise + 2.6) {
            float e = age - rise;
            float sp = 9.0 * (0.75 + 0.5 * aSeed);
            p = origin + aDir * sp * (1.0 - exp(-e * 2.2)) / 2.2 + vec3(0.0, -2.4 * e * e, 0.0);
            a = 1.0 - e / 2.6;
            a *= a;
            a *= e > 1.5 ? step(0.5, fract(aSeed * 31.0 + uTime * 9.0)) : 1.0;
            size = 0.42 * (1.0 - 0.4 * e / 2.6);
            c = mix(vec3(1.0, 0.95, 0.85), c, smoothstep(0.0, 0.15, e));
          }
          vC = c * 3.2;
          vA = a;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = a > 0.0 ? max(size * uScale / max(-mv.z, 1.0), uMin) : 0.0;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float d = exp(-r * r * 4.0);
          if (vA * d < 0.004) discard;
          gl_FragColor = vec4(vC * d * vA, 1.0);
        }`,
      uniforms: {
        uTime: { value: 0 },
        uStart: { value: new Array(BURSTS).fill(-99) },
        uOrigin: { value: Array.from({ length: BURSTS }, () => new THREE.Vector3()) },
        uColor: { value: Array.from({ length: BURSTS }, () => new THREE.Color()) },
        uScale: { value: 900 },
        uMin: { value: 1.5 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
    return { geo, mat }
  })
  const st = useRef({ at: 0, i: 0 })
  useFrame(({ clock, camera }) => {
    const u = res.mat.uniforms
    const t = clock.elapsedTime
    u.uTime.value = t
    u.uScale.value = size.height * viewport.dpr
    u.uMin.value = 1.3 * viewport.dpr
    if (!seesInside(camera) || calm) return
    const s = st.current
    if (t < s.at) return
    const b = s.i++ % BURSTS
    // shells over the house and the ring, high under the canopy; fewer once an act holds the stage
    // over the far side of the house, behind the ring as the camera sees it, under the canopy
    const a = Math.PI + (Math.random() - 0.5) * 2.4
    const r = 22 + Math.random() * 20
    u.uStart.value[b] = t
    u.uOrigin.value[b].set(Math.sin(a) * r, 20 + Math.random() * 12, Math.cos(a) * r)
    u.uColor.value[b].copy(SHOW[Math.floor(Math.random() * SHOW.length)])
    const busy = show.beat.close > 0.5 ? 2.5 : 1
    s.at = t + (s.i % 5 < 2 ? 0.4 : 1.1 + Math.random() * 1.2) * busy
  })
  return <points geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={8} />
}

/* ───────────────────────────── all of it ───────────────────────────── */

export function InsideShow({ quality }: { quality: Quality }) {
  // shared between the flame and the right flat, which it lights
  const fire = useMemo(() => ({ k: 0 }), [])
  const group = useRef<THREE.Group>(null)
  useLayoutEffect(() => {
    // drawn only from inside the tent (the Zone wrapper also tags it; this covers the first frame)
    group.current?.traverse((o) => o.layers.set(LAYER.inside))
  }, [])
  return (
    <group ref={group}>
      <CanopySky />
      <Garlands count={quality === 'low' ? 12 : 20} />
      {FLATS.map((f) => (
        <Flat key={f.url} spec={f} fire={fire} />
      ))}
      <FireBreath quality={quality} spec={FLATS[1]} fire={fire} />
      <Pyro quality={quality} />
    </group>
  )
}
