import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Quality } from '../../lib/device'
import { prefersReducedMotion } from '../../lib/device'
import { useDisposable } from '../useDisposable'
import { LAYER } from '../show/Zone'
import { show, TENT_R } from '../show/state'
import { PrintedCurtains } from './PrintedCurtains'

/*
 * Inside the big top, fest night, after the user's key art (design-refs/inside-layers/circus.png): the canopy
 * painted as the art's stormy red sky, strung with bulbs, fireworks bursting under it.
 * The side performers (Performers.tsx) and the painted crowd (PaintedHouse.tsx) are kept but not staged.
 *
 * No real lights (a light would change the light count and recompile every shader at the door): everything that
 * glows is unlit or additive. On the low tier the fire and fireworks are lighter.
 */

const calm = typeof window !== 'undefined' && prefersReducedMotion()
const seesInside = (camera: THREE.Camera) => camera.layers.isEnabled(LAYER.inside)
const BULB = new THREE.Color('#fff2c8')
const SHOW = ['#ff3d7a', '#ffb43a', '#ffe27a', '#ff6a2a', '#5cffb0', '#ffffff'].map((c) => new THREE.Color(c))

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
  const group = useRef<THREE.Group>(null)
  useLayoutEffect(() => {
    // drawn only from inside the tent (the Zone wrapper also tags it; this covers the first frame)
    group.current?.traverse((o) => o.layers.set(LAYER.inside))
  }, [])
  return (
    <group ref={group}>
      <CanopySky />
      <PrintedCurtains />
      <Garlands count={quality === 'low' ? 12 : 20} />
      <Pyro quality={quality} />
    </group>
  )
}
