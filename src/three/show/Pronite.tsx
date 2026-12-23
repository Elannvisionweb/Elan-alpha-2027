import { useGLTF } from '@react-three/drei'
import { useFrame, useLoader } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Quality } from '../../lib/device'
import { prefersReducedMotion, aniso } from '../../lib/device'
import { PAL } from '../../lib/palette'
import { sound } from '../../lib/sound'
import { stage } from '../../lib/store'
import { useDisposable } from '../useDisposable'
import { mulberry } from './ringArt'
import { lure, lureNow } from './puddles'
import { seesOutside } from './Zone'
import { GROUND_Y } from './state'
import { windy } from './wind'
import { onEvictLanding } from '../../lib/evict'
import { BitmapTextureLoader } from '../bitmapTexture'

/*
 * The pro-nite stage, off to the left of the midway: a concert rig in the middle of a dead fair. A deck, box
 * truss, a big LED wall teasing the artists still to be announced (veiled silhouettes, never a face), ELAN and
 * nVision banners, moving-head beams fanning into the night, a few still figures waiting in front of it.
 * And when anyone clicks Register, fireworks over it.
 *
 * No real lights: every beam, wash and lens is unlit and additive, instanced into a handful of draws.
 */

const calm = typeof window !== 'undefined' && prefersReducedMotion()
export const STAGE_POS: [number, number, number] = [-37, GROUND_Y, 96]
export const STAGE_YAW = 0.5
const W = 30
const DECK_H = 3.4
const TRUSS_H = 23
const ARCH = 5
const TOP = DECK_H + TRUSS_H
// the LED wall
const SW = 20
const SH = 11.25
const SY = DECK_H + 8.8 + SH / 2
const COLORS = ['#ff2fb4', '#2fe6ff', '#8b5cff', '#ffb43a', PAL.signal, '#5cffb0'].map((c) => new THREE.Color(c))

/** The LED wall's art: three veiled performers (a singer, a DJ, a guitarist) and the two lines of type. */
function paintScreenAtlas() {
  const c = document.createElement('canvas')
  c.width = 1536
  c.height = 768
  // CPU-backed: the lettering is redrawn once the fonts are in, which reads the art back (getImageData); from a GPU
  // canvas that readback stalled the main thread ~280 ms right before the stage's warm-up
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.fillStyle = '#000'
  x.fillRect(0, 0, 1536, 768)
  x.fillStyle = '#fff'
  const person = (ox: number, pose: 'mic' | 'dj' | 'guitar') => {
    x.save()
    x.translate(ox + 256, 0)
    // head, neck, shoulders and torso, cut off at the hips like a poster
    x.beginPath()
    x.ellipse(0, 150, 50, 62, 0, 0, Math.PI * 2)
    x.fill()
    x.fillRect(-20, 200, 40, 40)
    x.beginPath()
    x.moveTo(-150, 512)
    x.bezierCurveTo(-150, 300, -120, 240, 0, 236)
    x.bezierCurveTo(120, 240, 150, 300, 150, 512)
    x.fill()
    if (pose === 'mic') {
      // arm raised, mic to the mouth
      x.beginPath()
      x.moveTo(90, 270)
      x.lineTo(150, 290)
      x.lineTo(70, 190)
      x.lineTo(40, 175)
      x.lineTo(50, 200)
      x.fill()
      x.lineWidth = 30
      x.strokeStyle = '#fff'
      x.beginPath()
      x.moveTo(130, 290)
      x.lineTo(60, 190)
      x.stroke()
      // the other fist up
      x.beginPath()
      x.moveTo(-110, 280)
      x.lineTo(-180, 80)
      x.lineTo(-150, 60)
      x.lineTo(-90, 250)
      x.fill()
      x.beginPath()
      x.arc(-168, 62, 26, 0, Math.PI * 2)
      x.fill()
    } else if (pose === 'dj') {
      // headphones and both hands down on the decks
      x.lineWidth = 16
      x.strokeStyle = '#fff'
      x.beginPath()
      x.arc(0, 140, 66, Math.PI * 1.05, Math.PI * 1.95)
      x.stroke()
      x.fillRect(-78, 130, 26, 50)
      x.fillRect(52, 130, 26, 50)
      x.fillRect(-230, 440, 460, 72)
      x.beginPath()
      x.moveTo(-140, 300)
      x.lineTo(-170, 450)
      x.lineTo(-120, 450)
      x.lineTo(-100, 300)
      x.fill()
      x.beginPath()
      x.moveTo(140, 300)
      x.lineTo(170, 450)
      x.lineTo(120, 450)
      x.lineTo(100, 300)
      x.fill()
    } else {
      // a guitar slung across, its neck up to the right
      x.save()
      x.translate(20, 400)
      x.rotate(-0.6)
      x.beginPath()
      x.ellipse(0, 0, 110, 75, 0, 0, Math.PI * 2)
      x.fill()
      x.fillRect(80, -14, 260, 28)
      x.fillRect(330, -26, 60, 52)
      x.restore()
      x.beginPath()
      x.ellipse(-60, 170, 70, 120, 0.3, 0, Math.PI * 2)
      x.fill()
    }
    x.restore()
  }
  person(0, 'mic')
  person(512, 'dj')
  person(1024, 'guitar')
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.font = '150px "Pirata One", Georgia, serif'
  x.fillText('WHO  IS  NEXT ?', 768, 588)
  x.font = '76px "Pirata One", Georgia, serif'
  x.fillText('ARTISTS  REVEALED  SOON', 768, 712)
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = aniso(4)
  document.fonts?.ready.then(() => {
    const keep = x.getImageData(0, 0, 1536, 512)
    x.fillStyle = '#000'
    x.fillRect(0, 0, 1536, 768)
    x.putImageData(keep, 0, 0)
    x.fillStyle = '#fff'
    x.font = '150px "Pirata One", Georgia, serif'
    x.fillText('WHO  IS  NEXT ?', 768, 588)
    x.font = '76px "Pirata One", Georgia, serif'
    x.fillText('ARTISTS  REVEALED  SOON', 768, 712)
    t.needsUpdate = true
  })
  return t
}

const screenFrag = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform float uTime;
  uniform float uSlot;
  uniform float uGlitch;
  uniform vec3 uA;
  uniform vec3 uB;
  uniform float uOn;
  varying vec2 vUv;
  float h1(float n) { return fract(sin(n * 91.7) * 43758.5453); }
  void main() {
    vec2 uv = vUv;
    // a glitch tears the picture into sliding bands
    float band = floor(uv.y * 24.0);
    uv.x += uGlitch * (h1(band + floor(uTime * 30.0)) - 0.5) * 0.18;
    // the wall: a colour field washing across, bars sweeping
    float sweep = 0.5 + 0.5 * sin(uv.x * 5.0 - uTime * 1.6 + sin(uv.y * 3.0 + uTime));
    vec3 bg = mix(uA, uB, sweep) * (0.2 + 0.5 * smoothstep(0.0, 0.6, uv.y));
    bg *= 0.75 + 0.25 * step(0.5, fract(uv.y * 6.0 - uTime * 0.7));
    // the veiled artist on the lower two thirds (a square cell of the atlas, centred), the type above
    float inFig = step(uv.y, 0.68);
    // the whole line-up at once, three cells across; the one being teased now stands out
    float cellI = floor(uv.x * 3.0);
    vec2 f = vec2((fract(uv.x * 3.0) - 0.5) * 1.12 + 0.5, uv.y / 0.68);
    float inside = inFig * step(0.0, f.x) * step(f.x, 1.0);
    vec2 fuv = vec2((clamp(f.x, 0.001, 0.999) + cellI) / 3.0, 1.0 / 3.0 + clamp(f.y, 0.0, 1.0) * 2.0 / 3.0);
    float fig = texture2D(uAtlas, fuv).r * inside;
    float hot = 1.0 - step(0.5, abs(cellI - uSlot));
    // the veil: static crawling over the figure
    float stat = h1(floor(uv.x * 160.0) + floor(uv.y * 90.0) * 160.0 + floor(uTime * 24.0));
    vec3 col = mix(bg, vec3(0.0), fig * (0.97 - 0.2 * stat));
    // a cold rim round the figure where the wall glows behind it
    float rimTap = texture2D(uAtlas, fuv + vec2(0.003, 0.005)).r * inside;
    col += max(fig - rimTap, 0.0) * mix(uB, vec3(1.0), 0.4) * (1.0 + 3.0 * hot);
    col *= mix(1.0, 0.55 + 0.45 * hot, inFig);
    // the type
    float txt = texture2D(uAtlas, vec2(uv.x, ((uv.y - 0.68) / 0.32) / 3.0)).r * (1.0 - inFig);
    col = mix(col * mix(1.0, 0.35, 1.0 - inFig), vec3(1.0, 0.97, 0.92) * 1.05, txt);
    // LED pixels
    vec2 px = fract(vUv * vec2(192.0, 108.0));
    col *= 0.8 + 0.2 * smoothstep(0.5, 0.2, length(px - 0.5));
    col *= uOn * (0.95 + 0.05 * sin(uTime * 50.0));
    gl_FragColor = vec4(col, 1.0);
  }
`

const beamVert = /* glsl */ `
  varying float vAlong;
  varying float vFace;
  varying vec3 vC;
  varying vec3 vW;
  void main() {
    // the cone runs from its apex at the origin down -y for 1 unit (scaled per instance)
    vAlong = -position.y;
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vFace = abs(dot(n, normalize(cameraPosition - w.xyz)));
    #ifdef USE_INSTANCING_COLOR
      vC = instanceColor;
    #else
      vC = vec3(1.0);
    #endif
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const beamFrag = /* glsl */ `
  uniform float uTime;
  varying float vAlong;
  varying float vFace;
  varying vec3 vC;
  varying vec3 vW;
  float bh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  void main() {
    // soft edges (grazing faces fade), bright at the lens, dying with distance; haze drifting through it
    float edge = pow(vFace, 2.2);
    // and a hot spot at the lens itself, so the fixture reads without a mesh of its own
    float fall = pow(1.0 - clamp(vAlong, 0.0, 1.0), 1.6) + exp(-vAlong * 90.0) * 6.0;
    float haze = 0.7 + 0.3 * sin(vW.x * 0.4 + vW.y * 0.3 + uTime * 0.8) * sin(vW.z * 0.35 - uTime * 0.5);
    gl_FragColor = vec4(vC * edge * fall * haze * 0.16, 1.0);
  }
`

/**
 * The LED trim and the two side screens, all one draw. Each strip carries `aU`, its distance along itself in
 * metres, so a chase can run along it; `aK` says what it is (0 trim, 1 side screen, 2 the arch).
 */
function stripGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const tag = (g: THREE.BufferGeometry, kind: number, u0: number, uLen: number, alongY: boolean) => {
    const p = g.attributes.position as THREE.BufferAttribute
    const uv = g.attributes.uv as THREE.BufferAttribute
    const aU = new Float32Array(p.count)
    const aK = new Float32Array(p.count).fill(kind)
    for (let i = 0; i < p.count; i++) aU[i] = u0 + (alongY ? uv.getY(i) : uv.getX(i)) * uLen
    g.setAttribute('aU', new THREE.BufferAttribute(aU, 1))
    g.setAttribute('aK', new THREE.BufferAttribute(aK, 1))
    return g.index ? g.toNonIndexed() : g
  }
  const tx = W / 2 - 1
  // up the front of each tower, across the top span, along the lip of the deck
  for (const s of [-1, 1]) parts.push(tag(new THREE.PlaneGeometry(0.34, TRUSS_H).translate(s * tx, DECK_H + TRUSS_H / 2, 1.36), 0, 0, TRUSS_H, true))
  parts.push(tag(new THREE.PlaneGeometry(W - 2, 0.34).translate(0, TOP - 0.05, 1.36), 0, TRUSS_H, W - 2, false))
  parts.push(tag(new THREE.PlaneGeometry(W, 0.26).translate(0, DECK_H - 0.2, 6.02), 0, 0, W, false))
  // a frame round the LED wall
  parts.push(tag(new THREE.PlaneGeometry(SW + 0.6, 0.22).translate(0, SY + SH / 2 + 0.2, -4.1), 0, 0, SW, false))
  parts.push(tag(new THREE.PlaneGeometry(SW + 0.6, 0.22).translate(0, SY - SH / 2 - 0.2, -4.1), 0, 0, SW, false))
  // the side screens, hung outside the towers
  for (const s of [-1, 1]) parts.push(tag(new THREE.PlaneGeometry(5.2, 9.2).translate(s * (W / 2 + 5.2), SY - 2.4, 0.5), 1, s < 0 ? 0 : 1, 1, false))
  // the arch: a ribbon following the roof's curve
  const seg = 48
  const pos: number[] = []
  const uvs: number[] = []
  const at = (s: number) => new THREE.Vector2((s - 0.5) * (W - 2), TOP + ARCH * Math.sin(Math.PI * s))
  for (let i = 0; i < seg; i++) {
    const a = at(i / seg)
    const b = at((i + 1) / seg)
    const n = new THREE.Vector2(-(b.y - a.y), b.x - a.x).normalize().multiplyScalar(0.2)
    const q = [a.clone().sub(n), b.clone().sub(n), b.clone().add(n), a.clone().add(n)]
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(q[k].x, q[k].y, 1.4)
      uvs.push((i + (k === 1 || k === 2 ? 1 : 0)) / seg, k >= 2 ? 1 : 0)
    }
  }
  const arc = new THREE.BufferGeometry()
  arc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  arc.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  parts.push(tag(arc, 2, 0, Math.PI * 0.5 * (W - 2 + ARCH), false))
  for (const g of parts) g.deleteAttribute('normal')
  return mergeGeometries(parts)!
}

const stripVert = /* glsl */ `
  attribute float aU;
  attribute float aK;
  varying float vU;
  varying float vK;
  varying vec2 vUv;
  void main() {
    vU = aU; vK = aK; vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const stripFrag = /* glsl */ `
  uniform float uTime;
  uniform float uBeat;
  uniform vec3 uA;
  uniform vec3 uB;
  uniform float uOn;
  uniform float uLure;
  varying float vU;
  varying float vK;
  varying vec2 vUv;
  float h1(float n) { return fract(sin(n * 91.7) * 43758.5453); }
  void main() {
    vec3 col;
    if (vK > 0.5 && vK < 1.5) {
      // side screens: a spectrum of bars jumping to the beat, under a scrolling colour field
      float bars = 14.0;
      float bi = floor(vUv.x * bars);
      float lvl = 0.25 + 0.7 * h1(bi + floor(uBeat * 2.0) * 13.0 + vU * 7.0) * (0.6 + 0.4 * pow(1.0 - fract(uBeat), 2.0));
      float cell = step(fract(vUv.x * bars), 0.82) * step(fract(vUv.y * 22.0), 0.75);
      float lit = step(vUv.y, lvl) * cell;
      vec3 field = mix(uA, uB, vUv.y) * 0.12;
      col = field + mix(uB, uA, vUv.y) * lit * 1.4;
      col += vec3(1.0) * step(abs(vUv.y - lvl), 0.02) * cell * 0.8;
      // a frame
      vec2 e = min(vUv, 1.0 - vUv);
      col = mix(col, vec3(0.03), step(min(e.x * 5.2, e.y * 9.2), 0.18));
    } else {
      // trim: dashes chasing along the strip, colour sliding between the show's two, white on the beat
      float chase = 0.5 + 0.5 * sin(vU * 1.3 - uTime * 6.0);
      float dash = step(0.35, fract(vU * 2.2 - uTime * 1.5));
      float pulse = pow(1.0 - fract(uBeat), 3.0);
      col = mix(uA, uB, 0.5 + 0.5 * sin(vU * 0.25 + uTime)) * (0.35 + 0.9 * chase * dash);
      col += vec3(1.0, 0.9, 0.8) * pulse * 0.35;
      // the lure runs along it like a fuse
      col += vec3(1.0, 0.85, 0.6) * uLure * 2.0 * exp(-pow(vU - uLure * 40.0, 2.0) * 0.08);
      if (vK > 1.5) col *= 1.15;
    }
    gl_FragColor = vec4(col * uOn, 1.0);
  }
`

const laserVert = /* glsl */ `
  varying float vAlong;
  varying float vAcross;
  varying vec3 vC;
  void main() {
    vAlong = -position.y;
    vAcross = position.x * 2.0;
    #ifdef USE_INSTANCING_COLOR
      vC = instanceColor;
    #else
      vC = vec3(1.0);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`
const laserFrag = /* glsl */ `
  varying float vAlong;
  varying float vAcross;
  varying vec3 vC;
  void main() {
    float core = exp(-vAcross * vAcross * 18.0);
    float fall = 1.0 - smoothstep(0.55, 1.0, vAlong);
    gl_FragColor = vec4(vC * core * fall, 1.0);
  }
`

const auraFrag = /* glsl */ `
  uniform vec3 uA; uniform vec3 uB; uniform float uTime; uniform float uOn; varying vec2 vUv;
  void main(){
    vec2 p = (vUv - vec2(0.5, 0.55)) * vec2(1.0, 1.35);
    float a = exp(-dot(p, p) * 7.0);
    // the rays of light breaking up through the haze behind the rig
    float ang = atan(p.y, p.x);
    float rays = 0.6 + 0.4 * sin(ang * 11.0 + uTime * 0.4) * sin(ang * 5.0 - uTime * 0.25);
    vec3 c = mix(uA, uB, vUv.x + 0.25 * sin(uTime * 0.5));
    gl_FragColor = vec4(c * a * rays * 0.17 * uOn, 1.0);
  }
`


/* ────────────────────────── the Blender-built rig ────────────────────────── */

const RIG_URL = '/models/pronite-stage.glb'
useGLTF.preload(RIG_URL)
onEvictLanding(() => useGLTF.clear(RIG_URL))

/** Where things fire from, in the world, filled in once the stage model has loaded (see `prepRig`). */
export const stageFx = { launchers: [] as THREE.Vector3[] }

type Lit = { mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; k: number; base?: THREE.Color }

/**
 * Takes the stage model apart: lit materials that catch the show's colour, unlit ones for the LEDs and lenses, and
 * the named markers (moving heads, flame mouths, CO2 mouths, firework tubes) the effects hang off.
 */
function prepRig(src: THREE.Object3D, flat: boolean) {
  const root = src.clone(true)
  const lit: Lit[] = []
  const glow = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
  const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.0, 2.6), toneMapped: false })
  const cache = new Map<string, THREE.Material>()
  // how much each kind of surface picks up the colour of the show
  const catches: Record<string, number> = { alu: 0.17, steel: 0.1, brass: 0.16, grille: 0.09, deck_top: 0.1, tape: 0.16, flame_red: 0.1 }
  const heads: THREE.Object3D[] = []
  const flames: THREE.Vector3[] = []
  const co2: THREE.Vector3[] = []
  const launch: THREE.Vector3[] = []
  const markers: THREE.Object3D[] = []
  const pick = (m: THREE.Material): THREE.Material => {
    const name = m.name
    const hit = cache.get(name)
    if (hit) return hit
    let out: THREE.Material
    if (name === 'glow') out = glow
    else if (name === 'lens') out = lensMat
    else {
      const o = m as THREE.MeshStandardMaterial
      if (flat) {
        // weak machines: no per-pixel lighting on the rig (the scene has a dozen lights), just its colour and the show's tint
        const b = new THREE.MeshBasicMaterial({ color: o.color })
        b.name = name
        lit.push({ mat: b, k: catches[name] ?? 0.035, base: o.color.clone() })
        cache.set(name, b)
        return b
      }
      const std = new THREE.MeshStandardMaterial({ color: o.color, metalness: o.metalness, roughness: o.roughness, envMapIntensity: 1.1 })
      std.name = name
      lit.push({ mat: std, k: catches[name] ?? 0.035 })
      out = std
    }
    cache.set(name, out)
    return out
  }
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh) {
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(pick) : pick(mesh.material)
      mesh.frustumCulled = true
    }
    const h = /^head_(\d+)$/.exec(o.name)
    if (h) heads[+h[1]] = o
    const f = /^flame_(\d+)$/.exec(o.name)
    if (f) flames[+f[1]] = o.position
    const c = /^co2_(\d+)$/.exec(o.name)
    if (c) co2[+c[1]] = o.position
    const l = /^launcher_(\d+)$/.exec(o.name)
    if (l) launch[+l[1]] = o.position
    if (f || c || l) markers.push(o)
  })
  markers.forEach((m) => m.parent?.remove(m))
  // the mortar mouths in the world, for the fireworks
  const yaw = new THREE.Vector3(0, 1, 0)
  stageFx.launchers = launch.map((p) => p.clone().applyAxisAngle(yaw, STAGE_YAW).add(new THREE.Vector3(...STAGE_POS)))
  return { root, lit, glow, heads, flames, co2 }
}

/* flame jets and CO2: crossed ribbons, one instanced draw each */

const jetVert = /* glsl */ `
  attribute vec2 aFx;
  varying vec2 vUv;
  varying float vEnv;
  varying float vSeed;
  void main() {
    vUv = uv; vEnv = aFx.x; vSeed = aFx.y;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`
const noiseGlsl = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`
const flameFrag = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vEnv;
  varying float vSeed;
  ${noiseGlsl}
  void main() {
    float x = (vUv.x - 0.5) * 2.0;
    float y = vUv.y;
    // a tongue: wide at the nozzle, licking to a point, swaying as it climbs
    float sway = (vnoise(vec2(y * 3.0 - uTime * 4.0, vSeed * 9.0)) - 0.5) * 0.9 * y;
    float w = mix(0.82, 0.1, pow(y, 0.75));
    float d = abs(x - sway) / max(w, 0.02);
    float body = smoothstep(1.0, 0.15, d);
    float turb = vnoise(vec2(x * 2.5 + vSeed * 5.0, y * 4.0 - uTime * 7.0)) * 0.6 + vnoise(vec2(x * 6.0, y * 9.0 - uTime * 12.0)) * 0.4;
    float tip = 1.0 - smoothstep(0.5, 1.0, y + (turb - 0.5) * 0.7);
    float f = body * tip * smoothstep(0.0, 0.05, y);
    vec3 cool = vec3(0.75, 0.1, 0.02);
    vec3 mid = vec3(1.0, 0.5, 0.1);
    vec3 hot = vec3(1.0, 0.93, 0.65);
    vec3 col = mix(cool, mid, smoothstep(0.05, 0.5, f + (1.0 - y) * 0.25));
    col = mix(col, hot, smoothstep(0.5, 0.95, f * (1.0 - y * 0.55)));
    gl_FragColor = vec4(col * f * vEnv * 2.4, 1.0);
  }
`
const mistFrag = /* glsl */ `
  uniform float uTime;
  uniform vec3 uTint;
  varying vec2 vUv;
  varying float vEnv;
  varying float vSeed;
  ${noiseGlsl}
  void main() {
    float x = (vUv.x - 0.5) * 2.0;
    float y = vUv.y;
    // a plume: a tight jet at the mouth billowing wider and thinner with height
    float w = 0.18 + 0.8 * pow(y, 0.6);
    float n = vnoise(vec2(x * 3.0 + vSeed * 7.0, y * 4.0 - uTime * 2.2)) * 0.65 + vnoise(vec2(x * 7.0, y * 8.0 - uTime * 3.5)) * 0.35;
    float body = smoothstep(1.0, 0.2, abs(x) / w + (n - 0.5) * 0.7);
    float fade = (1.0 - smoothstep(0.35, 1.0, y)) * smoothstep(0.0, 0.04, y);
    float a = body * fade * (0.55 + 0.45 * n);
    gl_FragColor = vec4((vec3(0.55, 0.62, 0.7) + uTint * 0.9) * a * vEnv * 0.5, 1.0);
  }
`

/** The LEDs breathe with the beat: brightest on the kick, never fully dark. */
function pulseGlow(beat: number) {
  return 0.55 + 0.45 * Math.pow(1 - (beat % 1), 2.5)
}

/** A flame's strength, 0..1, at `beat`. Even phrases: everything at once on the downbeat; odd: a chase along the row; every fourth is a rest. */
function flameEnv(i: number, beat: number) {
  const ph = Math.floor(beat / 8)
  if (ph % 4 === 3) return 0
  const b8 = beat % 8
  const start = ph % 2 === 0 ? (i >= 8 ? 0.3 : 0) : i >= 8 ? 4.4 : 0.4 + i * 0.42
  const dur = ph % 2 === 0 ? 1.6 : 1.0
  const t = b8 - start
  if (t < 0 || t > dur) return 0
  return Math.min(1, t / 0.07) * Math.pow(1 - t / dur, 0.55)
}

/** CO2 jets: all together on the middle of every phrase, and a big blast on the rest phrase's downbeat. */
function co2Env(i: number, beat: number) {
  const ph = Math.floor(beat / 8)
  const b8 = beat % 8
  const rest = ph % 4 === 3
  const start = rest ? i * 0.05 : 4
  const dur = rest ? 2.4 : 1.5
  const t = b8 - start
  if (t < 0 || t > dur) return 0
  return Math.min(1, t / 0.12) * Math.pow(1 - t / dur, 0.7)
}

export const PRONITE_LOGO = '/assets/design/logo.webp'

/** The pro-nite stage. */
export function ProniteStage({ quality }: { quality: Quality }) {
  const logo = useLoader(BitmapTextureLoader, PRONITE_LOGO)
  const nBeams = quality === 'low' ? 4 : quality === 'medium' ? 8 : 10
  const nLasers = quality === 'low' ? 0 : quality === 'medium' ? 6 : 8
  const gltf = useGLTF(RIG_URL)
  const rig = useMemo(() => prepRig(gltf.scene, quality !== 'high'), [gltf, quality])
  useEffect(
    () => () => {
      rig.lit.forEach((l) => l.mat.dispose())
      rig.glow.dispose()
    },
    [rig],
  )
  // flame jets and CO2 plumes: crossed ribbons from each nozzle, one instanced draw apiece
  const jets = useDisposable(() => {
    const ribbon = () => mergeGeometries([new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY(Math.PI / 2)])!
    const rnd = mulberry(9)
    const make = (n: number) => {
      const g = ribbon()
      const fx = new Float32Array(n * 2)
      for (let i = 0; i < n; i++) fx[i * 2 + 1] = rnd()
      g.setAttribute('aFx', new THREE.InstancedBufferAttribute(fx, 2))
      return g
    }
    const base = { vertexShader: jetVert, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false }
    return {
      flameGeo: make(rig.flames.length),
      mistGeo: make(rig.co2.length),
      flameMat: new THREE.ShaderMaterial({ ...base, fragmentShader: flameFrag, uniforms: { uTime: { value: 0 } } }),
      mistMat: new THREE.ShaderMaterial({ ...base, fragmentShader: mistFrag, uniforms: { uTime: { value: 0 }, uTint: { value: new THREE.Color() } } }),
    }
  })
  const flameMesh = useRef<THREE.InstancedMesh>(null)
  const mistMesh = useRef<THREE.InstancedMesh>(null)
  const res = useDisposable(() => {
    const rnd = mulberry(55)
    // the LED wall
    const screenGeo = new THREE.PlaneGeometry(SW, SH)
    const screenMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: screenFrag,
      uniforms: { uAtlas: { value: paintScreenAtlas() }, uTime: { value: 0 }, uSlot: { value: 0 }, uGlitch: { value: 0 }, uA: { value: COLORS[0].clone() }, uB: { value: COLORS[1].clone() }, uOn: { value: 1 } },
      toneMapped: false,
    })
    // LED trim, the arch and the side screens
    const stripGeo = stripGeometry()
    const stripMat = new THREE.ShaderMaterial({
      vertexShader: stripVert,
      fragmentShader: stripFrag,
      uniforms: { uTime: { value: 0 }, uBeat: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uOn: { value: 1 }, uLure: { value: 0 } },
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    // the ELAN and nVision banners either side of the wall: both painted on one canvas, one draw
    // painted at twice the layout size so the lettering stays crisp when the banners fill the view
    const bc = document.createElement('canvas')
    bc.width = 1024
    bc.height = 1536
    const bx = bc.getContext('2d')!
    bx.scale(2, 2)
    const paintBanner = (ox: number, word: string, sub: string, a: THREE.Color, b: THREE.Color) => {
      const g = bx.createLinearGradient(0, 0, 0, 768)
      g.addColorStop(0, `#${a.getHexString()}`)
      g.addColorStop(1, `#${b.getHexString()}`)
      bx.fillStyle = '#0b0710'
      bx.fillRect(ox, 0, 256, 768)
      bx.fillStyle = g
      bx.fillRect(ox + 14, 14, 228, 740)
      bx.fillStyle = '#0b0710'
      bx.fillRect(ox + 24, 24, 208, 720)
      bx.fillStyle = g
      bx.textAlign = 'center'
      bx.textBaseline = 'middle'
      bx.font = '120px "Honey Star", "Pirata One", Georgia, serif'
      const letters = [...word]
      letters.forEach((ch, i) => bx.fillText(ch, ox + 128, 110 + i * ((560 - 40) / Math.max(letters.length - 1, 1))))
      bx.font = '34px "Honey Star", "Pirata One", Georgia, serif'
      bx.fillStyle = '#ffffff'
      bx.fillText(sub, ox + 128, 715)
    }
    const paintBanners = () => {
      paintBanner(0, 'ELAN', 'PRO-NITE', COLORS[0], COLORS[3])
      paintBanner(256, 'NVISION', 'PRO-NITE', COLORS[1], COLORS[2])
    }
    paintBanners()
    const bannerTex = new THREE.CanvasTexture(bc)
    bannerTex.colorSpace = THREE.SRGBColorSpace
    bannerTex.anisotropy = aniso(8)
    // Honey Star only downloads once something asks for it: ask, then repaint with it
    Promise.resolve(document.fonts?.load('120px "Honey Star"'))
      .catch(() => undefined)
      .then(() => {
        paintBanners()
        bannerTex.needsUpdate = true
      })
    // between the screen and the towers, hung from the top span
    const half = (left: boolean) => {
      const g = new THREE.PlaneGeometry(3.4, 10.2, 4, 12).translate(left ? -(SW / 2 + 2.6) : SW / 2 + 2.6, TOP - 0.7 - 5.1, -3.6)
      const uv = g.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (left ? 0 : 0.5))
      return g
    }
    const bannerGeo = mergeGeometries([half(true), half(false)])!
    const bannerMat = windy(new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide, color: new THREE.Color(1.25, 1.25, 1.25) }), 0.1, 0.6, true)
    // the logo, lit, hung under the arch
    const logoGeo = new THREE.PlaneGeometry(8, 3.9)
    const logoTex = logo.clone()
    logoTex.colorSpace = THREE.SRGBColorSpace
    logoTex.needsUpdate = true
    const logoMat = new THREE.MeshBasicMaterial({ map: logoTex, transparent: true, color: new THREE.Color(2.4, 2.1, 1.8), toneMapped: false, depthWrite: false })
    // beams: open cones from the lens, unit length, scaled per instance
    const beamGeo = new THREE.CylinderGeometry(0.004, 0.16, 1, 18, 1, true).translate(0, -0.5, 0)
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      // front faces only: the far wall of each cone would double the fill for almost nothing
      side: THREE.FrontSide,
      fog: false,
    })
    // lasers: a crossed pair of thin ribbons per instance, so they read from any angle
    const laserGeo = mergeGeometries([new THREE.PlaneGeometry(0.5, 1).translate(0, -0.5, 0), new THREE.PlaneGeometry(0.5, 1).translate(0, -0.5, 0).rotateY(Math.PI / 2)])!
    const laserMat = new THREE.ShaderMaterial({
      vertexShader: laserVert,
      fragmentShader: laserFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: false,
    })
    // the glow of the show in the haze behind the rig
    const auraGeo = new THREE.PlaneGeometry(90, 62)
    const auraMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: auraFrag,
      uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uTime: { value: 0 }, uOn: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    // the wash on the ground in front, the colour of whatever the beams are
    const washGeo = new THREE.PlaneGeometry(56, 30).rotateX(-Math.PI / 2)
    const washMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uA; uniform vec3 uB; varying vec2 vUv;
        void main(){
          vec2 p = (vUv - vec2(0.5, 0.75)) * vec2(1.0, 1.6);
          float a = exp(-dot(p, p) * 5.0);
          gl_FragColor = vec4(mix(uA, uB, vUv.x) * a * 0.16, 1.0);
        }`,
      uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    // the crowd that came and never left: still figures facing the stage, their backs to you; a few with arms up
    const crowd: { x: number; z: number; s: number; flip: boolean; up: boolean }[] = []
    // hidden behind the midway's banners and fence from the landing view, so none for now: kept for a closer camera
    const nCrowd = 0
    for (let i = 0; i < nCrowd; i++) crowd.push({ x: (rnd() - 0.5) * (W + 6), z: 11.5 + rnd() * 12, s: 0.9 + rnd() * 0.25, flip: rnd() < 0.5, up: rnd() < 0.3 })
    const figC = document.createElement('canvas')
    figC.width = 256
    figC.height = 256
    const fx = figC.getContext('2d')!
    fx.fillStyle = '#fff'
    for (const ox of [0, 128]) {
      fx.beginPath()
      fx.ellipse(ox + 64, 40, 20, 24, 0, 0, Math.PI * 2)
      fx.fill()
      fx.beginPath()
      fx.moveTo(ox + 18, 256)
      fx.bezierCurveTo(ox + 14, 120, ox + 30, 72, ox + 64, 70)
      fx.bezierCurveTo(ox + 98, 72, ox + 114, 120, ox + 110, 256)
      fx.fill()
    }
    // the second one has both hands in the air
    fx.lineWidth = 13
    fx.lineCap = 'round'
    fx.strokeStyle = '#fff'
    fx.beginPath()
    fx.moveTo(128 + 34, 100)
    fx.lineTo(128 + 14, 6)
    fx.moveTo(128 + 94, 100)
    fx.lineTo(128 + 118, 10)
    fx.stroke()
    const figTex = new THREE.CanvasTexture(figC)
    const figGeo = new THREE.PlaneGeometry(0.9, 1.8).translate(0, 0.9, 0)
    const figMat = new THREE.MeshBasicMaterial({ color: '#030205', alphaMap: figTex, alphaTest: 0.5, side: THREE.DoubleSide })
    // the two poses are the two halves of the canvas: one geometry each, one material, so one program
    const halfUv = (g: THREE.BufferGeometry, k: number) => {
      const uv = g.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + k) * 0.5)
      return g
    }
    const figUpGeo = halfUv(figGeo.clone(), 1)
    halfUv(figGeo, 0)
    const crowdDown = crowd.filter((c) => !c.up)
    const crowdUp = crowd.filter((c) => c.up)
    return { screenGeo, screenMat, stripGeo, stripMat, bannerGeo, bannerMat, logoGeo, logoMat, beamGeo, beamMat, laserGeo, laserMat, auraGeo, auraMat, washGeo, washMat, crowdDown, crowdUp, figGeo, figUpGeo, figMat }
  })
  const beams = useRef<THREE.InstancedMesh>(null)
  const lasers = useRef<THREE.InstancedMesh>(null)
  const figs = useRef<THREE.InstancedMesh>(null)
  const figsUp = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    for (const [f, list] of [
      [figs.current, res.crowdDown],
      [figsUp.current, res.crowdUp],
    ] as const) {
      if (!f) continue
      list.forEach((c, i) => {
        o.position.set(c.x, 0, c.z)
        o.scale.set(c.flip ? -c.s : c.s, c.s, c.s)
        o.updateMatrix()
        f.setMatrixAt(i, o.matrix)
      })
      f.instanceMatrix.needsUpdate = true
      f.computeBoundingSphere()
    }
    for (let i = 0; i < nBeams; i++) beams.current?.setColorAt(i, new THREE.Color(0, 0, 0))
    for (let i = 0; i < nLasers; i++) lasers.current?.setColorAt(i, new THREE.Color(0, 0, 0))
  }, [res, nBeams, nLasers])
  const o = useMemo(() => new THREE.Object3D(), [])
  const ca = useMemo(() => new THREE.Color(), [])
  const cb = useMemo(() => new THREE.Color(), [])
  const tmp = useMemo(() => new THREE.Color(), [])
  const green = useMemo(() => new THREE.Color('#3dff7a'), [])
  const last = useRef(-1)
  useFrame(({ clock, camera }) => {
    if (!seesOutside(camera)) return
    const t = calm ? 12 : clock.elapsedTime
    if (t - last.current < 1 / 30 && !calm) return
    last.current = t
    // the show runs at 124 bpm: colours change every two bars, the look every four
    const beat = (t * 124) / 60
    const bar = Math.floor(beat / 8)
    const look = Math.floor(beat / 16) % 4
    ca.copy(COLORS[bar % COLORS.length])
    cb.copy(COLORS[(bar + 2) % COLORS.length])
    const L = 0.25 + 0.75 * stage.lights
    // the lure reaches the stage too: everything snaps to point at the tent for a moment
    const lureAge = lureNow() - lure.t0
    const lured = lureAge > 0 && lureAge < 1.6 ? Math.sin((lureAge / 1.6) * Math.PI) : 0
    const sm = res.screenMat.uniforms
    sm.uTime.value = t
    sm.uA.value.copy(ca)
    sm.uB.value.copy(cb)
    const slotPhase = (t / 4.5) % 3
    sm.uSlot.value = Math.floor(slotPhase)
    const into = slotPhase % 1
    sm.uGlitch.value = calm ? 0 : into < 0.08 || into > 0.96 ? 1 : (Math.sin(t * 7.1) > 0.985 ? 0.6 : 0)
    // bright enough to glow, not so bright the glow pass smears its lettering
    sm.uOn.value = 1.15 * L
    const st = res.stripMat.uniforms
    st.uTime.value = t
    st.uBeat.value = calm ? 0.5 : beat
    st.uA.value.copy(ca)
    st.uB.value.copy(cb)
    st.uOn.value = 1.5 * L
    st.uLure.value = lureAge > 0 && lureAge < 1.4 ? lureAge / 1.4 : 0
    const au = res.auraMat.uniforms
    au.uA.value.copy(ca)
    au.uB.value.copy(cb)
    au.uTime.value = t
    au.uOn.value = L * (0.85 + 0.15 * Math.pow(1 - (beat % 1), 2))
    res.washMat.uniforms.uA.value.copy(ca).multiplyScalar(L)
    res.washMat.uniforms.uB.value.copy(cb).multiplyScalar(L)
    // the rig catches the colour of the show (and the glow of any flame)
    tmp.copy(ca).lerp(cb, 0.5).multiplyScalar(L)
    let fire = 0
    for (let i = 0; i < rig.flames.length; i++) fire = Math.max(fire, flameEnv(i, calm ? 0 : beat))
    for (const l of rig.lit) {
      const target = l.base ? l.mat.color.copy(l.base).multiplyScalar(0.8) : (l.mat as THREE.MeshStandardMaterial).emissive.setScalar(0)
      target.r += tmp.r * l.k + fire * l.k * 0.9
      target.g += tmp.g * l.k + fire * l.k * 0.35
      target.b += tmp.b * l.k
    }
    rig.glow.color.copy(tmp).multiplyScalar(1.7 * pulseGlow(beat))
    const strobe = !calm && beat % 32 < 2 && Math.floor(beat * 4) % 2 === 0 ? 2 : 1
    const pulse = 0.75 + 0.25 * Math.pow(1 - (beat % 1), 3)
    const b = beams.current
    // heads without a beam of their own (lower quality) point at the sky
    for (const hd of rig.heads) hd?.rotation.set(-(Math.PI - 0.12), 0, 0)
    if (b?.instanceColor) {
      for (let i = 0; i < nBeams; i++) {
        const u = nBeams > 1 ? i / (nBeams - 1) : 0.5
        const ph = i * 0.7
        let rx: number
        let rz: number
        if (look === 0) {
          // a fan up into the sky, breathing
          rx = -(Math.PI - 0.25)
          rz = (u - 0.5) * 1.4 + Math.sin(beat * 0.25 + ph) * 0.15
        } else if (look === 1) {
          // crossing sweeps over the crowd
          rx = -0.75 + Math.sin(beat * 0.5 + ph) * 0.2
          rz = Math.sin(beat * 0.5 + (i % 2 ? 0 : Math.PI)) * 0.6
        } else if (look === 2) {
          // ballyhoo: every head circling
          rx = -(Math.PI - 0.6 + Math.sin(beat * 0.5 + ph) * 0.45)
          rz = Math.cos(beat * 0.5 + ph) * 0.5
        } else {
          // a tight V searching the sky
          rx = -(Math.PI - 0.1 - Math.abs(Math.sin(beat * 0.125)) * 0.4)
          rz = (i % 2 ? 1 : -1) * (0.25 + 0.25 * Math.sin(beat * 0.25))
        }
        if (lured > 0) {
          // across the midway towards the tent door (stage-local +x)
          rx = THREE.MathUtils.lerp(rx, -0.15, lured)
          rz = THREE.MathUtils.lerp(rz, 1.42, lured)
        }
        // each beam leaves a real moving head, which turns to follow it
        const hd = rig.heads[nBeams > 1 ? Math.round((i * 9) / (nBeams - 1)) : 4]
        if (hd) {
          o.position.copy(hd.position)
          hd.rotation.set(rx, 0, rz)
        } else o.position.set((u - 0.5) * 26, TOP + 1, 1.6)
        o.rotation.set(rx, 0, rz)
        const len = 36 + (i % 3) * 7
        o.scale.set(len * 0.48, len, len * 0.48)
        o.updateMatrix()
        b.setMatrixAt(i, o.matrix)
        // strobe on the downbeat of every fourth bar, otherwise steady with a pulse on the beat
        tmp.copy(i % 2 ? ca : cb).multiplyScalar(L * pulse * strobe * 1.3)
        b.setColorAt(i, tmp)
      }
      b.instanceMatrix.needsUpdate = true
      b.instanceColor.needsUpdate = true
      res.beamMat.uniforms.uTime.value = t
    }
    // flame jets and CO2 plumes, on the beat
    const fm = flameMesh.current
    if (fm) {
      const fa = fm.geometry.getAttribute('aFx') as THREE.InstancedBufferAttribute
      for (let i = 0; i < rig.flames.length; i++) {
        const e = calm ? 0 : flameEnv(i, beat)
        const big = i >= 8
        const h = (big ? 7.5 : 5.2) * (0.35 + 0.65 * e)
        const w = (big ? 2.6 : 1.7) * (0.6 + 0.4 * e)
        const p = rig.flames[i]
        o.position.set(p.x, p.y, p.z)
        o.rotation.set(0, 0, 0)
        o.scale.set(e > 0.015 ? w : 0.0001, e > 0.015 ? h : 0.0001, e > 0.015 ? w : 0.0001)
        o.updateMatrix()
        fm.setMatrixAt(i, o.matrix)
        fa.setX(i, e)
      }
      fm.instanceMatrix.needsUpdate = true
      fa.needsUpdate = true
    }
    const mm = mistMesh.current
    if (mm) {
      const fa = mm.geometry.getAttribute('aFx') as THREE.InstancedBufferAttribute
      for (let i = 0; i < rig.co2.length; i++) {
        const e = calm ? 0 : co2Env(i, beat)
        const p = rig.co2[i]
        o.position.set(p.x, p.y, p.z)
        o.rotation.set(0, 0, 0)
        const on = e > 0.015
        o.scale.set(on ? 3.4 * (0.5 + 0.5 * e) : 0.0001, on ? 9 * (0.4 + 0.6 * e) : 0.0001, on ? 3.4 * (0.5 + 0.5 * e) : 0.0001)
        o.updateMatrix()
        mm.setMatrixAt(i, o.matrix)
        fa.setX(i, e)
      }
      mm.instanceMatrix.needsUpdate = true
      fa.needsUpdate = true
      jets.mistMat.uniforms.uTime.value = t
      jets.mistMat.uniforms.uTint.value.copy(tmp.copy(ca).lerp(cb, 0.5).multiplyScalar(L))
    }
    jets.flameMat.uniforms.uTime.value = t
    // lasers from the deck: a fan that sweeps and stabs on alternate phrases, dark while the beams lead
    const lz = lasers.current
    if (lz?.instanceColor) {
      const phrase = Math.floor(beat / 8) % 3
      const on = phrase !== 1 || lured > 0 ? 1 : 0
      for (let i = 0; i < nLasers; i++) {
        const u = nLasers > 1 ? i / (nLasers - 1) : 0.5
        let rz = -0.35 + (u - 0.5) * 1.1 + Math.sin(beat * 0.5) * 0.3
        let rx = -(Math.PI - 0.5 - 0.25 * Math.sin(beat * 0.25 + u * 3))
        if (phrase === 2) {
          rz = -0.3 + (u - 0.5) * 1.5
          rx = -(Math.PI - 0.15 - 0.35 * (0.5 + 0.5 * Math.sin(beat * Math.PI * 0.5)))
        }
        if (lured > 0) {
          rx = THREE.MathUtils.lerp(rx, -0.2, lured)
          rz = THREE.MathUtils.lerp(rz, 1.42, lured)
        }
        o.position.set((u - 0.5) * 6, TOP + 0.74, -1.2)
        o.rotation.set(rx, 0, rz)
        o.scale.set(1, 44, 1)
        o.updateMatrix()
        lz.setMatrixAt(i, o.matrix)
        const flick = phrase === 2 ? (Math.floor(beat * 2 + i) % 2 === 0 ? 1 : 0.15) : 1
        lz.setColorAt(i, tmp.copy(i % 3 === 0 ? cb : green).multiplyScalar(on * flick * L * 0.9))
      }
      lz.instanceMatrix.needsUpdate = true
      lz.instanceColor.needsUpdate = true
    }
  })
  return (
    <group position={STAGE_POS} rotation={[0, STAGE_YAW, 0]}>
      <mesh geometry={res.auraGeo} material={res.auraMat} position={[0, TOP - 4, -9]} renderOrder={-1} />
      <primitive object={rig.root} />
      <mesh geometry={res.screenGeo} material={res.screenMat} position={[0, SY, -4.2]} />
      <mesh geometry={res.stripGeo} material={res.stripMat} />
      <mesh geometry={res.bannerGeo} material={res.bannerMat} />
      <mesh geometry={res.logoGeo} material={res.logoMat} position={[0, TOP + ARCH * 0.42, 1.2]} />
      {quality !== 'low' && <mesh geometry={res.washGeo} material={res.washMat} position={[0, 0.05, 13]} renderOrder={1} />}
      {res.crowdDown.length > 0 && <instancedMesh ref={figs} args={[res.figGeo, res.figMat, res.crowdDown.length]} />}
      {res.crowdUp.length > 0 && <instancedMesh ref={figsUp} args={[res.figUpGeo, res.figMat, res.crowdUp.length]} />}
      <instancedMesh ref={flameMesh} args={[jets.flameGeo, jets.flameMat, rig.flames.length]} frustumCulled={false} renderOrder={8} />
      <instancedMesh ref={mistMesh} visible={quality !== 'low'} args={[jets.mistGeo, jets.mistMat, rig.co2.length]} frustumCulled={false} renderOrder={5} />
      <instancedMesh ref={beams} args={[res.beamGeo, res.beamMat, nBeams]} frustumCulled={false} renderOrder={6} />
      {nLasers > 0 && <instancedMesh ref={lasers} args={[res.laserGeo, res.laserMat, nLasers]} frustumCulled={false} renderOrder={6} />}
    </group>
  )
}

/* ────────────────────────────── fireworks ────────────────────────────── */

const BURSTS = 9
const SPARKS = 150

/**
 * Fireworks over the stage: a salvo from the roof's mortar racks every so often, and a volley when anyone clicks a
 * Register button. All on the GPU: each spark's path is a function of its burst's start time, so the CPU only
 * writes a few uniforms per burst.
 */
export function Fireworks({ quality }: { quality: Quality }) {
  const n = quality === 'low' ? 90 : SPARKS
  const res = useDisposable(() => {
    const rnd = mulberry(404)
    const count = BURSTS * n
    const dir = new Float32Array(count * 3)
    const burst = new Float32Array(count)
    const seed = new Float32Array(count)
    for (let b = 0; b < BURSTS; b++)
      for (let i = 0; i < n; i++) {
        const k = b * n + i
        // evenly over a sphere, with a little scatter in speed
        const y = 1 - (2 * (i + 0.5)) / n
        const r = Math.sqrt(1 - y * y)
        const a = i * 2.399963 + b
        dir.set([Math.cos(a) * r, y, Math.sin(a) * r], k * 3)
        burst[k] = b
        seed[k] = rnd()
      }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3))
    geo.setAttribute('aBurst', new THREE.BufferAttribute(burst, 1))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute vec3 aDir; attribute float aBurst; attribute float aSeed;
        uniform float uTime; uniform float uStart[${BURSTS}]; uniform vec3 uOrigin[${BURSTS}]; uniform vec3 uBase[${BURSTS}];
        uniform vec3 uColor[${BURSTS}]; uniform vec3 uColor2[${BURSTS}];
        uniform float uScale;
        varying vec3 vC; varying float vA;
        void main() {
          int b = int(aBurst + 0.5);
          float start = uStart[b]; vec3 origin = uOrigin[b]; vec3 base = uBase[b];
          // two colours per shell, split between the sparks
          vec3 c = mix(uColor[b], uColor2[b], step(0.55, aSeed));
          float age = uTime - start;
          float rise = 1.05;
          vec3 p;
          float a = 0.0;
          float size = 0.0;
          if (age > 0.0 && age < rise) {
            // the shell climbing from its mortar tube: a bright head and a short tail of sparks behind it
            float tail = aSeed < 0.07 ? aSeed / 0.07 : 0.0;
            float k = clamp(age / rise - tail * 0.16, 0.0, 1.0);
            p = mix(base, origin, 1.0 - (1.0 - k) * (1.0 - k));
            p += (tail > 0.0 ? vec3(sin(aSeed * 91.0), 0.0, cos(aSeed * 57.0)) * 0.25 * tail : vec3(0.0));
            a = aSeed < 0.07 ? (1.0 - tail) : 0.0;
            size = 1.3 - 0.7 * tail;
            c = vec3(1.0, 0.8, 0.5);
          } else if (age >= rise && age < rise + 3.0) {
            float e = age - rise;
            float sp = 21.0 * (0.8 + 0.4 * aSeed);
            p = origin + aDir * sp * (1.0 - exp(-e * 2.2)) / 2.2 + vec3(0.0, -2.6 * e * e, 0.0);
            a = (1.0 - e / 3.0);
            a *= a;
            // the tail end crackles
            a *= e > 1.7 ? step(0.5, fract(aSeed * 31.0 + uTime * 9.0)) : 1.0;
            size = 1.1 * (1.0 - 0.4 * e / 3.0);
            c = mix(vec3(1.0, 0.95, 0.85), c, smoothstep(0.0, 0.3, e));
          } else {
            p = vec3(0.0, -9999.0, 0.0);
          }
          vC = c * 6.0;
          vA = a;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = size * uScale / max(-mv.z, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float d = exp(-r * r * 5.0);
          if (vA * d < 0.004) discard;
          gl_FragColor = vec4(vC * d * vA, 1.0);
        }`,
      uniforms: {
        uTime: { value: 0 },
        uStart: { value: new Array(BURSTS).fill(-99) },
        uOrigin: { value: Array.from({ length: BURSTS }, () => new THREE.Vector3()) },
        uBase: { value: Array.from({ length: BURSTS }, () => new THREE.Vector3()) },
        uColor: { value: Array.from({ length: BURSTS }, () => new THREE.Color()) },
        uColor2: { value: Array.from({ length: BURSTS }, () => new THREE.Color()) },
        uScale: { value: 900 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      toneMapped: false,
    })
    return { geo, mat }
  })
  const queue = useRef<{ at: number; sound: boolean }[]>([])
  const pts = useRef<THREE.Points>(null)
  const next = useRef(0)
  const salvo = useRef(-1)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest('a, button')
      if (!el) return
      const label = (el.textContent ?? '').toLowerCase()
      const href = el.getAttribute('href') ?? ''
      if (!label.includes('register') && !el.classList.contains('ticket-btn') && !el.classList.contains('reg-art') && !/register|#tickets/i.test(href)) return
      const now = performance.now() / 1000
      // a short volley: five shells, staggered
      for (let i = 0; i < 5; i++) queue.current.push({ at: now + i * 0.38 + Math.random() * 0.15, sound: true })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])
  const fallback = useMemo(() => new THREE.Vector3(STAGE_POS[0], STAGE_POS[1] + TOP, STAGE_POS[2]), [])
  useFrame(({ clock, size, viewport, camera }) => {
    const u = res.mat.uniforms
    const now = performance.now() / 1000
    const t = clock.elapsedTime
    u.uTime.value = t
    u.uScale.value = size.height * viewport.dpr
    // a salvo off the roof every 32 beats, once the first strobe has passed (only while the stage is in sight)
    if (!calm && quality !== 'low' && seesOutside(camera)) {
      const sal = Math.floor(((t * 124) / 60 - 2) / 32)
      if (salvo.current < 0) salvo.current = sal
      else if (sal !== salvo.current) {
        salvo.current = sal
        for (let i = 0; i < 7; i++) queue.current.push({ at: now + i * 0.34 + Math.random() * 0.12, sound: false })
      }
    }
    while (queue.current.length && queue.current[0].at <= now) {
      const shot = queue.current.shift()!
      const b = next.current++ % BURSTS
      u.uStart.value[b] = t
      const rnd = Math.random
      const tubes = stageFx.launchers
      const base = tubes.length ? tubes[Math.floor(rnd() * tubes.length)] : fallback
      u.uBase.value[b].copy(base)
      // up and a little outward, over the crowd and the midway
      u.uOrigin.value[b].set(base.x + (rnd() - 0.5) * 22, base.y + 24 + rnd() * 20, base.z + (rnd() - 0.2) * 14)
      const c1 = COLORS[Math.floor(rnd() * COLORS.length)]
      u.uColor.value[b].copy(c1)
      u.uColor2.value[b].copy(rnd() < 0.5 ? c1 : COLORS[Math.floor(rnd() * COLORS.length)]).lerp(new THREE.Color(1, 0.9, 0.7), 0.15)
      if (shot.sound) window.setTimeout(() => sound.firework(), 1050)
    }
    // drawn only while a shell is in the air
    if (pts.current) pts.current.visible = (u.uStart.value as number[]).some((s0) => t - s0 < 4.2)
  })
  return <points ref={pts} geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={7} visible={false} />
}
