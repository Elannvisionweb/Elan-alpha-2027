// @ts-nocheck — campus map module (see src/campus/README.md); geometry built at runtime, typed loosely like its neighbours
// first: the kit is fetched packed (three/packed.ts)
import '../../three/packed'
import { memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fest as FEST } from '../../data/fest'
import { prefersReducedMotion } from '../../lib/device'
import { mix, PAL } from '../../lib/palette'

/**
 * Fest night over the real campus, part two: the fest ground on the FOOTBALL + HOCKEY GROUND, laid out to the
 * organisers' blueprint (see LAYOUT), and a giant wheel beside the Old Hostel Mess (Mess A).
 *
 *  - the pro-nite stage at the east end, facing west down the ground, with a thrust into the pit: the kit's stage
 *    (public/models/campus-fest.glb, built by scripts/blender/campus_fest.py), dressed here with the LED wall, side
 *    screens, LED trim, ELAN / nVISION banners, moving-head beams and lasers (high tier) that take the show's colours
 *  - the crowd with phones up, the pit barrier, the camera riser and the front-of-house tower on the stage's axis
 *  - food stalls along the north and west edges, informals and experience-zone tents along the south, the informals
 *    arena, the backstage line with the green rooms and a generator behind it, three entry gates and the ways in
 *  - the rides on the plot south of the ground: a carousel, a pirate ship and a drop tower, all moving
 *  - floodlight masts and the stage's colour wash over the ground (additive pools, no real lights), festoons, fireworks
 *  - the giant wheel: LED rims and spokes chasing colour, every cabin lit, turning slowly
 *
 * The kit's static pieces are merged into one mesh per material (about twenty draw calls for the lot); the stage and
 * the rides' moving parts stay objects of their own. Frame budget: the map renders on demand, and the show's clock
 * asks for 30 fps on medium/high, 20 on low. Positions are map ENU metres from public/campus-data
 * (areas.json / buildings.json), converted with the campus transform (model x = east, z = -north).
 */

// the show's colours, as on the landing's stage, without its red (the map keeps red off the night)
const SHOW_HEX = ['#ff2fb4', '#2fe6ff', '#8b5cff', '#ffb43a', '#5cffb0', mix(PAL.lightHalo, PAL.lightCore, 0.4)]
const SHOW = SHOW_HEX.map((c) => new THREE.Color(c))
const WARM = new THREE.Color(mix(PAL.lightHalo, PAL.lightCore, 0.55))
const FLOOD = new THREE.Color('#fff1dc')
// THE FEST GROUND: the FOOTBALL GROUND (a-w742763408, e 576..667) and the HOCKEY GROUND (a-w742763409, e 663..741),
// n 479..620, taken as one venue and laid out to the organisers' blueprint of 2026-12-16. The blueprint (a marked-up
// satellite photo) was traced onto the map through the badminton hall and the basketball court beside the ground,
// ~3.4 px a metre, which agrees with its own 136 m and 100 m marks. Field metres from FIELD_ENU: x = east, z = south.
const FIELD_ENU = { e: 660, n: 550 }
// Old Hostel Mess (b-w742763407) spans e 331..405, n 648..692, so the wheel stands in the gap east of it
// (Ramanuja Hostel starts at e 440, n 710)
const WHEEL_ENU = { e: 423, n: 668 }
// the stage at the east end, facing west down the ground (the blueprint's "horizontal" stage): the deck's front is
// the backstage line (e 719.9), centred on the axis the pit, the camera riser and the FOH share (n 555)
const STAGE_AT = { x: 64.9, z: -5 }
const STAGE_YAW = -Math.PI / 2
// the kit's stage (scripts/blender/campus_fest.py): deck 24 x 10 m at 2.4 m, thrust to z 14.4, truss top 16 m,
// front truss at z 3.8, LED wall 16 x 9 m centred at y 8.1
const W = 24
const DECK_H = 2.4
const TOP = 16
const FRONT_Z = 3.8
const SW = 16
const SH = 9
const SY = 8.1
const BEAT_BPM = 124
const KIT_URL = '/models/campus-fest.glb'
useGLTF.preload(KIT_URL)

const calm = typeof window !== 'undefined' && prefersReducedMotion()

function rng(seed) {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}
const flat = (g) => {
  const n = g.index ? g.toNonIndexed() : g
  if (n.attributes.uv) n.deleteAttribute('uv')
  return n
}
const merge = (parts) => mergeGeometries(parts.map(flat))
/** Everything with a dispose() in the returned object is disposed when the component goes. */
function useRes(factory, deps) {
  const res = useMemo(factory, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      for (const v of Object.values(res)) {
        if (v && typeof v.dispose === 'function') v.dispose()
        if (v?.uniforms) for (const u of Object.values(v.uniforms)) if (u.value?.isTexture) u.value.dispose()
        if (v?.map?.isTexture) v.map.dispose()
      }
    },
    [res],
  )
  return res
}
const fullVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const additive = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, ...o })

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')
  draw(x)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  // the display face arrives late: paint again once it is in
  document.fonts?.ready.then(() => {
    x.clearRect(0, 0, w, h)
    draw(x)
    t.needsUpdate = true
  })
  return t
}
const FONT = '"Pirata One", Georgia, serif'

/* ───────────────────────────── shared shaders ───────────────────────────── */

// moving-head beams: open cones from the lens down -y (scaled per instance), soft edges, hazy
const beamVert = /* glsl */ `
  varying float vAlong; varying float vFace; varying vec3 vC; varying vec3 vW;
  void main() {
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
  }`
const beamFrag = /* glsl */ `
  uniform float uTime; uniform float uGain;
  varying float vAlong; varying float vFace; varying vec3 vC; varying vec3 vW;
  void main() {
    float t = clamp(vAlong, 0.0, 1.0);
    // crisp bright inner beam core wrapped in softer atmospheric scatter
    float core = pow(vFace, 3.6);
    float scatter = pow(vFace, 1.35) * 0.34;
    // hot fixture lens flare at the top + smooth fade into the night sky (no hard cut)
    float lens = exp(-t * 95.0) * 9.0;
    float along = pow(1.0 - t, 1.35) * smoothstep(1.0, 0.68, t) + lens;
    float haze = 0.78 + 0.22 * sin(vW.x * 0.14 + vW.y * 0.11 - uTime * 1.4) * sin(vW.z * 0.12 - uTime * 0.7);
    vec3 col = mix(vC, vC * 0.65 + vec3(0.45, 0.42, 0.38), core * 0.55 + clamp(lens * 0.12, 0.0, 0.7));
    gl_FragColor = vec4(col * (core + scatter) * along * haze * uGain, 1.0);
  }`
// bulbs, phones and lamps: one point each, never smaller than a couple of pixels so they read from far off
const bulbVert = /* glsl */ `
  attribute vec3 aCol; attribute float aPh; attribute float aSize;
  uniform float uTime; uniform float uScale; uniform float uMin;
  varying vec3 vC;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    // a slow twinkle; aPh > 10 marks a chaser (festoons run a wave along the string)
    float tw = aPh > 10.0 ? 0.45 + 0.55 * step(0.0, sin(aPh * 1.7 - uTime * 4.0)) : 0.7 + 0.3 * sin(uTime * (1.0 + aPh) + aPh * 17.0);
    vC = aCol * tw;
    gl_PointSize = max(aSize * uScale / max(-mv.z, 1.0), uMin);
  }`
const bulbFrag = /* glsl */ `
  varying vec3 vC;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float d = exp(-r * r * 3.5);
    if (d < 0.03) discard;
    gl_FragColor = vec4(vC * d, 1.0);
  }`
function bulbPoints(list) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((b) => [b.x, b.y, b.z]), 3))
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(list.flatMap((b) => [b.c.r * b.k, b.c.g * b.k, b.c.b * b.k]), 3))
  g.setAttribute('aPh', new THREE.Float32BufferAttribute(list.map((b) => b.ph), 1))
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(list.map((b) => b.s), 1))
  g.computeBoundingSphere()
  return g
}
const bulbMaterial = () => additive({ vertexShader: bulbVert, fragmentShader: bulbFrag, uniforms: { uTime: { value: 0 }, uScale: { value: 900 }, uMin: { value: 2 } } })
// a soft round glow for sprites: the light of the show in the haze
function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

/* ───────────────────────────── the stage ───────────────────────────── */

const screenFrag = /* glsl */ `
  uniform sampler2D uText; uniform float uTime; uniform float uBeat; uniform vec3 uA; uniform vec3 uB; uniform float uOn;
  varying vec2 vUv;
  float h1(float n) { return fract(sin(n * 91.7) * 43758.5453); }
  void main() {
    vec2 uv = vUv;
    float slot = mod(floor(uTime / 6.0), 3.0);
    float pulse = pow(1.0 - fract(uBeat), 3.0);
    vec3 col;
    if (slot < 0.5) {
      // the fest's name over a colour field washing across
      float sweep = 0.5 + 0.5 * sin(uv.x * 6.0 - uTime * 1.6 + sin(uv.y * 3.0 + uTime));
      col = mix(uA, uB, sweep) * (0.25 + 0.35 * uv.y);
      float txt = texture2D(uText, uv).r;
      col = mix(col, vec3(1.0, 0.97, 0.92) * (1.6 + pulse), txt);
    } else if (slot < 1.5) {
      // a tunnel of rings rushing out of the middle
      vec2 p = (uv - 0.5) * vec2(1.78, 1.0);
      float r = length(p);
      float a = atan(p.y, p.x);
      float ring = step(0.5, fract(1.0 / max(r, 0.04) * 0.35 - uTime * 1.2));
      float spokes = step(0.5, fract(a * 3.0 / 3.14159 + uTime * 0.2));
      col = mix(uA, uB, ring) * (0.35 + 0.65 * abs(ring - spokes)) * smoothstep(0.0, 0.5, r) * (1.0 + pulse);
    } else {
      // a spectrum jumping to the beat, the name small across the top
      float bars = 24.0;
      float bi = floor(uv.x * bars);
      float lvl = 0.15 + 0.6 * h1(bi + floor(uBeat * 2.0) * 13.0) * (0.6 + 0.4 * pulse);
      float cell = step(fract(uv.x * bars), 0.8) * step(fract(uv.y * 30.0), 0.7);
      col = mix(uB, uA, uv.y) * step(uv.y, lvl) * cell * 1.5 + mix(uA, uB, uv.x) * 0.08;
      float txt = texture2D(uText, vec2(uv.x, uv.y * 2.4 - 1.35)).r * step(0.56, uv.y);
      col = mix(col, vec3(1.0), txt * 0.9);
    }
    vec2 px = fract(vUv * vec2(160.0, 90.0));
    col *= 0.8 + 0.2 * smoothstep(0.5, 0.2, length(px - 0.5));
    gl_FragColor = vec4(col * uOn, 1.0);
  }`
const stripVert = /* glsl */ `
  attribute float aU; attribute float aK; varying float vU; varying float vK; varying vec2 vUv;
  void main() { vU = aU; vK = aK; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const stripFrag = /* glsl */ `
  uniform float uTime; uniform float uBeat; uniform vec3 uA; uniform vec3 uB; uniform float uOn;
  varying float vU; varying float vK; varying vec2 vUv;
  float h1(float n) { return fract(sin(n * 91.7) * 43758.5453); }
  void main() {
    vec3 col;
    float pulse = pow(1.0 - fract(uBeat), 3.0);
    if (vK > 0.5) {
      // the side screens: bars to the beat under a colour field, framed
      float bars = 12.0;
      float bi = floor(vUv.x * bars);
      float lvl = 0.25 + 0.7 * h1(bi + floor(uBeat * 2.0) * 13.0 + vU * 7.0) * (0.6 + 0.4 * pulse);
      float cell = step(fract(vUv.x * bars), 0.8) * step(fract(vUv.y * 20.0), 0.75);
      col = mix(uA, uB, vUv.y) * 0.12 + mix(uB, uA, vUv.y) * step(vUv.y, lvl) * cell * 1.4;
      vec2 e = min(vUv, 1.0 - vUv);
      col = mix(col, vec3(0.02), step(min(e.x * 7.0, e.y * 10.0), 0.18));
    } else {
      // LED trim: dashes chasing along it, white on the beat
      float chase = 0.5 + 0.5 * sin(vU * 0.9 - uTime * 6.0);
      float dash = step(0.35, fract(vU * 1.4 - uTime * 1.5));
      col = mix(uA, uB, 0.5 + 0.5 * sin(vU * 0.2 + uTime)) * (0.4 + 0.9 * chase * dash) + vec3(1.0, 0.9, 0.8) * pulse * 0.35;
    }
    gl_FragColor = vec4(col * uOn, 1.0);
  }`
const laserVert = /* glsl */ `
  varying float vAlong; varying float vAcross; varying vec3 vC;
  void main() {
    vAlong = -position.y; vAcross = position.x * 2.0;
    #ifdef USE_INSTANCING_COLOR
      vC = instanceColor;
    #else
      vC = vec3(1.0);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`
const laserFrag = /* glsl */ `
  varying float vAlong; varying float vAcross; varying vec3 vC;
  void main() {
    float core = exp(-vAcross * vAcross * 28.0);
    float glow = exp(-vAcross * vAcross * 5.0) * 0.35;
    float fall = (1.0 - smoothstep(0.45, 1.0, vAlong)) * (0.4 + 0.6 * smoothstep(0.0, 0.04, vAlong));
    vec3 col = mix(vC, vec3(1.0, 0.98, 0.95), core * 0.45);
    gl_FragColor = vec4(col * (core + glow) * fall, 1.0);
  }`

function stripGeometry() {
  const parts = []
  const tag = (g, kind, u0, uLen, alongY) => {
    g = g.index ? g.toNonIndexed() : g
    const p = g.attributes.position
    const uv = g.attributes.uv
    const aU = new Float32Array(p.count)
    for (let i = 0; i < p.count; i++) aU[i] = u0 + (alongY ? uv.getY(i) : uv.getX(i)) * uLen
    g.setAttribute('aU', new THREE.BufferAttribute(aU, 1))
    g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(p.count).fill(kind), 1))
    g.deleteAttribute('normal')
    return g
  }
  const tx = W / 2 - 0.6
  const tall = TOP - DECK_H
  // LED trim up the front towers, along the front truss, and above and below the LED wall
  for (const s of [-1, 1]) parts.push(tag(new THREE.PlaneGeometry(0.4, tall).translate(s * tx, DECK_H + tall / 2, FRONT_Z + 0.32), 0, 0, tall, true))
  parts.push(tag(new THREE.PlaneGeometry(W - 1.6, 0.4).translate(0, TOP - 0.1, FRONT_Z + 0.3), 0, tall, W - 1.6, false))
  parts.push(tag(new THREE.PlaneGeometry(SW + 0.8, 0.3).translate(0, SY + SH / 2 + 0.35, -4.4), 0, 0, SW, false))
  parts.push(tag(new THREE.PlaneGeometry(SW + 0.8, 0.3).translate(0, SY - SH / 2 - 0.35, -4.4), 0, 0, SW, false))
  // the side screens, on their goal-post trusses either side of the wings
  for (const s of [-1, 1]) parts.push(tag(new THREE.PlaneGeometry(7.2, 4.05).translate(s * 22.4, 9.6, 0.14), 1, s < 0 ? 0 : 1, 1, false))
  return mergeGeometries(parts)
}

function bannerTexture() {
  return canvasTex(512, 1024, (bx) => {
    const one = (ox, word, a, b) => {
      const g = bx.createLinearGradient(0, 0, 0, 1024)
      g.addColorStop(0, a)
      g.addColorStop(1, b)
      bx.fillStyle = '#0b0710'
      bx.fillRect(ox, 0, 256, 1024)
      bx.fillStyle = g
      bx.fillRect(ox + 14, 14, 228, 996)
      bx.fillStyle = '#0b0710'
      bx.fillRect(ox + 26, 26, 204, 972)
      bx.fillStyle = g
      bx.textAlign = 'center'
      bx.textBaseline = 'middle'
      bx.font = `130px ${FONT}`
      const letters = [...word]
      letters.forEach((ch, i) => bx.fillText(ch, ox + 128, 120 + i * (700 / Math.max(letters.length - 1, 1))))
      bx.font = `40px ${FONT}`
      bx.fillStyle = '#ffffff'
      bx.fillText('PRO-NITE', ox + 128, 960)
    }
    one(0, 'ELAN', SHOW_HEX[0], SHOW_HEX[3])
    one(256, 'NVISION', SHOW_HEX[1], SHOW_HEX[2])
  })
}
function screenTexture() {
  const t = canvasTex(1024, 576, (x) => {
    x.fillStyle = '#000'
    x.fillRect(0, 0, 1024, 576)
    x.fillStyle = '#fff'
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.font = `150px ${FONT}`
    x.fillText('ELAN & nVISION', 512, 230)
    x.font = `86px ${FONT}`
    x.fillText(`PRO-NITE  ${FEST.year}`, 512, 400)
  })
  t.colorSpace = THREE.NoColorSpace
  return t
}

// how much of the show's colour each of the stage's materials catches (as emissive), and the kit's lit parts
const STAGE_TINT = { alu: 0.42, steel: 0.16, roof: 0.07, decktop: 0.12, deck: 0.06, speaker: 0.05, drape: 0.03 }

/** The kit piece's own material, the first time it is seen (later mounts must not start from a swapped one). */
const kitMat = (o) => o.userData.kitMat ?? (o.userData.kitMat = o.material)
/**
 * The kit's named pieces (its empties), found once: the stage and the rides' moving parts leave the glTF's tree when
 * they are mounted, so a later mount (or a hot reload) could not find them by name again.
 */
function kitPieces(kit) {
  if (!kit.userData.pieces) {
    const p = {}
    kit.traverse((o) => {
      if (o.name && !o.isMesh) p[o.name] = o
    })
    kit.userData.pieces = p
  }
  return kit.userData.pieces
}

function Stage({ quality, clock, piece }) {
  const nBeams = quality === 'high' ? 16 : quality === 'medium' ? 12 : 8
  const nFloor = quality === 'high' ? 8 : quality === 'medium' ? 4 : 0
  const nLasers = quality === 'high' ? 10 : quality === 'medium' ? 6 : 0
  const res = useRes(() => {
    // the kit's structure takes the show's colour, the way the code-built rig used to; its LED trim and the
    // moving heads' lenses glow in it
    // (made here, put on the meshes in the layout effect below: this factory may run twice in development)
    const tinted = []
    const swapped = new Map()
    piece.traverse((o) => {
      if (!o.isMesh) return
      const src = kitMat(o)
      if (swapped.has(src)) return
      let m
      if (src.name === 'glow' || src.name === 'lens') {
        m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0), toneMapped: false })
        tinted.push({ m, k: src.name === 'glow' ? 1.8 : 2.4, basic: true })
      } else {
        m = src.clone()
        m.emissive = new THREE.Color(0, 0, 0)
        m.emissiveIntensity = 1
        tinted.push({ m, k: STAGE_TINT[src.name] ?? 0.1, basic: false })
      }
      swapped.set(src, m)
    })
    // the pit: a crowd barrier 13.9 m out from the deck, 31.8 m wide, with returns back to the stage
    const P = LAYOUT.pit
    const front = 5 + P.depth
    const barrier = merge([
      new THREE.BoxGeometry(P.half * 2, 1.2, 0.5).translate(0, 0.6, front),
      new THREE.BoxGeometry(0.5, 1.2, P.depth).translate(-P.half, 0.6, 5 + P.depth / 2),
      new THREE.BoxGeometry(0.5, 1.2, P.depth).translate(P.half, 0.6, 5 + P.depth / 2),
      // the pit's rubber floor
      new THREE.BoxGeometry(P.half * 2 - 0.5, 0.06, P.depth - 0.3).translate(0, 0.03, 5 + P.depth / 2),
    ])
    const barrierMat = new THREE.MeshStandardMaterial({ color: '#4b4f58', metalness: 0.6, roughness: 0.5, emissive: new THREE.Color(0, 0, 0), emissiveIntensity: 1 })
    tinted.push({ m: barrierMat, k: 0.12, basic: false })
    const screenGeo = new THREE.PlaneGeometry(SW, SH)
    const screenMat = new THREE.ShaderMaterial({
      vertexShader: fullVert,
      fragmentShader: screenFrag,
      uniforms: { uText: { value: screenTexture() }, uTime: { value: 0 }, uBeat: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uOn: { value: 1.5 } },
      toneMapped: false,
    })
    const stripGeo = stripGeometry()
    const stripMat = new THREE.ShaderMaterial({
      vertexShader: stripVert,
      fragmentShader: stripFrag,
      uniforms: { uTime: { value: 0 }, uBeat: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uOn: { value: 1.6 } },
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    // ELAN and nVISION banners either side of the wall, between its frame and the towers
    const half = (left) => {
      const g = new THREE.PlaneGeometry(2.3, 11).translate(left ? -9.85 : 9.85, SY + 0.5, -4.8)
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (left ? 0 : 0.5))
      return g
    }
    const bannerGeo = mergeGeometries([half(true), half(false)])
    const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTexture(), side: THREE.DoubleSide, color: new THREE.Color(1.3, 1.3, 1.3), toneMapped: false })
    const beamGeo = new THREE.CylinderGeometry(0.005, 0.11, 1, 16, 1, true).translate(0, -0.5, 0)
    const beamMat = additive({ vertexShader: beamVert, fragmentShader: beamFrag, uniforms: { uTime: { value: 0 }, uGain: { value: 0.62 } }, side: THREE.FrontSide })
    const laserGeo = mergeGeometries([new THREE.PlaneGeometry(0.9, 1).translate(0, -0.5, 0), new THREE.PlaneGeometry(0.9, 1).translate(0, -0.5, 0).rotateY(Math.PI / 2)])
    const laserMat = additive({ vertexShader: laserVert, fragmentShader: laserFrag, side: THREE.DoubleSide })
    // the show's glow in the haze behind and above the rig (softly feathered on all 4 edges so it never clips the ground)
    const auraGeo = new THREE.PlaneGeometry(140, 96)
    const auraMat = additive({
      vertexShader: fullVert,
      fragmentShader: /* glsl */ `
        uniform vec3 uA; uniform vec3 uB; uniform float uTime; varying vec2 vUv;
        void main(){
          vec2 p = (vUv - vec2(0.5, 0.48)) * vec2(1.1, 1.35);
          float a = exp(-dot(p, p) * 5.2);
          float edgeY = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float edgeX = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          float ang = atan(p.y, p.x);
          float rays = 0.65 + 0.35 * sin(ang * 13.0 + uTime * 0.5) * sin(ang * 7.0 - uTime * 0.3);
          gl_FragColor = vec4(mix(uA, uB, vUv.x) * a * edgeX * edgeY * rays * 0.32, 1.0);
        }`,
      uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uTime: { value: 0 } },
      side: THREE.DoubleSide,
    })
    const kitMats = [...swapped.values()]
    return { tinted, swapped, kitMats: { dispose: () => kitMats.forEach((m) => m.dispose()) }, barrier, barrierMat, screenGeo, screenMat, stripGeo, stripMat, bannerGeo, bannerMat, beamGeo, beamMat, laserGeo, laserMat, auraGeo, auraMat }
  }, [piece])
  const invalidate = useThree((st) => st.invalidate)
  useLayoutEffect(() => {
    piece.traverse((o) => {
      if (o.isMesh) o.material = res.swapped.get(kitMat(o)) ?? o.material
    })
    invalidate()
  }, [piece, res, invalidate])
  const beams = useRef()
  const lasers = useRef()
  const o = useMemo(() => new THREE.Object3D(), [])
  const ca = useMemo(() => new THREE.Color(), [])
  const cb = useMemo(() => new THREE.Color(), [])
  const tmp = useMemo(() => new THREE.Color(), [])
  const green = useMemo(() => new THREE.Color('#3dff7a'), [])
  useFrame(() => {
    const t = clock.current.t
    const beat = (t * BEAT_BPM) / 60
    const bar = Math.floor(beat / 8)
    const look = Math.floor(beat / 16) % 4
    ca.copy(SHOW[bar % SHOW.length])
    cb.copy(SHOW[(bar + 2) % SHOW.length])
    clock.current.a.copy(ca)
    clock.current.b.copy(cb)
    for (const m of [res.screenMat, res.stripMat]) {
      m.uniforms.uTime.value = t
      m.uniforms.uBeat.value = calm ? 0.5 : beat
      m.uniforms.uA.value.copy(ca)
      m.uniforms.uB.value.copy(cb)
    }
    res.auraMat.uniforms.uA.value.copy(ca)
    res.auraMat.uniforms.uB.value.copy(cb)
    res.auraMat.uniforms.uTime.value = t
    res.beamMat.uniforms.uTime.value = t
    const pulse = 0.75 + 0.25 * Math.pow(1 - (beat % 1), 3)
    tmp.copy(ca).lerp(cb, 0.5)
    for (const { m, k, basic } of res.tinted) (basic ? m.color : m.emissive).copy(tmp).multiplyScalar(k * (basic ? pulse : 1))
    const b = beams.current
    if (b) {
      for (let i = 0; i < nBeams + nFloor; i++) {
        const fl = i >= nBeams
        const k = fl ? i - nBeams : i
        const n = fl ? nFloor : nBeams
        const u = n > 1 ? k / (n - 1) : 0.5
        const ph = i * 0.7
        let rx
        let rz
        if (look === 0) {
          rx = -(Math.PI - 0.25)
          rz = (u - 0.5) * 1.5 + Math.sin(beat * 0.25 + ph) * 0.15
        } else if (look === 1) {
          rx = -(Math.PI - 0.9) + Math.sin(beat * 0.5 + ph) * 0.25
          rz = Math.sin(beat * 0.5 + (i % 2 ? 0 : Math.PI)) * 0.6
        } else if (look === 2) {
          rx = -(Math.PI - 0.6 + Math.sin(beat * 0.5 + ph) * 0.45)
          rz = Math.cos(beat * 0.5 + ph) * 0.5
        } else {
          rx = -(Math.PI - 0.1 - Math.abs(Math.sin(beat * 0.125)) * 0.4)
          rz = (i % 2 ? 1 : -1) * (0.25 + 0.25 * Math.sin(beat * 0.25))
        }
        if (fl) {
          // floor heads along the deck's front edge, fanning up and out
          o.position.set((u - 0.5) * (W - 4), DECK_H + 0.3, 4.4)
          o.rotation.set(-(Math.PI - 0.35) + Math.sin(beat * 0.25 + ph) * 0.2, 0, (u - 0.5) * 1.2)
        } else {
          // the kit's moving heads hang under the front truss
          o.position.set((u - 0.5) * (W - 2), TOP - 0.95, FRONT_Z)
          o.rotation.set(rx, 0, rz)
        }
        const len = fl ? 75 : 92 + (i % 3) * 16
        o.scale.set(len * 0.32, len, len * 0.32)
        o.updateMatrix()
        b.setMatrixAt(i, o.matrix)
        b.setColorAt(i, tmp.copy(i % 2 ? ca : cb).multiplyScalar(pulse * 1.55))
      }
      b.instanceMatrix.needsUpdate = true
      if (b.instanceColor) b.instanceColor.needsUpdate = true
    }
    const lz = lasers.current
    if (lz) {
      const phrase = Math.floor(beat / 8) % 3
      const on = phrase !== 1 ? 1 : 0
      for (let i = 0; i < nLasers; i++) {
        const u = nLasers > 1 ? i / (nLasers - 1) : 0.5
        let rz = (u - 0.5) * 1.35 + Math.sin(beat * 0.5) * 0.35
        let rx = -(Math.PI - 0.45 - 0.3 * Math.sin(beat * 0.25 + u * 3))
        if (phrase === 2) {
          rz = (u - 0.5) * 1.7
          rx = -(Math.PI - 0.15 - 0.38 * (0.5 + 0.5 * Math.sin(beat * Math.PI * 0.5)))
        }
        o.position.set((u - 0.5) * 10, TOP - 0.7, FRONT_Z)
        o.rotation.set(rx, 0, rz)
        o.scale.set(1.1, 88, 1.1)
        o.updateMatrix()
        lz.setMatrixAt(i, o.matrix)
        lz.setColorAt(i, tmp.copy(i % 3 === 0 ? cb : i % 3 === 1 ? ca : green).multiplyScalar(on * 0.95 * pulse))
      }
      lz.instanceMatrix.needsUpdate = true
      if (lz.instanceColor) lz.instanceColor.needsUpdate = true
    }
  })
  return (
    <group position={[STAGE_AT.x, 0, STAGE_AT.z]} rotation={[0, STAGE_YAW, 0]}>
      <mesh geometry={res.auraGeo} material={res.auraMat} position={[0, TOP + 8, -9]} renderOrder={-1} />
      <primitive object={piece} />
      <mesh geometry={res.barrier} material={res.barrierMat} />
      <mesh geometry={res.screenGeo} material={res.screenMat} position={[0, SY, -4.5]} />
      <mesh geometry={res.stripGeo} material={res.stripMat} />
      <mesh geometry={res.bannerGeo} material={res.bannerMat} />
      <instancedMesh args={[res.beamGeo, res.beamMat, nBeams + nFloor]} ref={beams} frustumCulled={false} renderOrder={6} />
      {nLasers > 0 && <instancedMesh args={[res.laserGeo, res.laserMat, nLasers]} ref={lasers} frustumCulled={false} renderOrder={6} />}
    </group>
  )
}

/* ───────────────────────────── the ground: stalls, zones, crowd, gates, rides ───────────────────────────── */

// one sign atlas (2 x 9): the food stalls', the two service stalls', the experience zones', the informals arena's
const SIGNS = ['CHAAT', 'MOMOS', 'PIZZA', 'SHAWARMA', 'MAGGI', 'CHAI', 'BIRYANI', 'ICE CREAM', 'HELP DESK', 'FIRST AID', 'GAMING ARENA', 'VR ZONE', 'PHOTO BOOTH', 'ESCAPE ROOM', 'ART WALL', 'OPEN MIC', 'SPONSOR ZONE', 'INFORMALS']
const FOOD = 8
const ZONE0 = 10
const GATE_SIGNS = ['ELAN & nVISION  ·  MAIN ENTRANCE', 'PARTICIPANTS & ATTENDEES']
// a kit piece's front is its +z: these turn it to face that way
const FACING = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 }
/**
 * The blueprint in field metres. Stall rows run along the north edge (13, the two crossed out on the blueprint being
 * the help desk and first aid) and down the west edge (6); the informals and experience zones fill the south edge
 * (7 tents); the informals arena is the blue ellipse; FOH (the cyan box) and the camera riser sit on the stage's axis;
 * the backstage line runs north-south through the deck's front with the green rooms behind it; the rides take the
 * 40 m plot south of the ground. Entries: the main one off the west road, and participants and attendees at the
 * south-west corner.
 */
const LAYOUT = {
  north: { x0: -57.2, x1: 41.6, z: -51.5, n: 13 },
  west: { x: -59.5, z0: -37.6, z1: 10.8, n: 6 },
  south: { x0: -61.6, x1: 22.4, z: 50.5, n: 7 },
  arena: { x: -18.1, z: -30.1, a: 12.5, b: 9 },
  foh: { x: 4.7, z: -3.7 },
  camera: { x: 38.7, z: -5.8 },
  pit: { depth: 13.9, half: 15.9 },
  backstage: { x: 59.3, runs: [[-55.8, -31.8], [21.8, 53.3]] },
  cabins: [
    { x: 71.9, z: -29.4 },
    { x: 71.9, z: -22.8 },
  ],
  genset: { x: 74, z: -41 },
  gates: [
    { x: -80, z: 18, yaw: FACING.west, s: 1 },
    { x: -79, z: 60, yaw: FACING.west, s: 0.8 },
  ],
  rides: { x0: -24.8, x1: 15.1, z0: 71.5, z1: 104.8, carousel: { x: -14, z: 80 }, ship: { x: 4.5, z: 91, yaw: FACING.east }, drop: { x: -15, z: 97.5 } },
  // the public ways in from the west road
  routes: [
    { pts: [[-99, 18], [-85, 18]], c: '#ffb43a' },
    { pts: [[-99, 67], [-91, 63], [-84, 60]], c: '#ffb43a' },
  ],
}
const MASTS = [
  [-70, -60],
  [50, -60],
  [-70, 62],
  [50, 62],
]
// stage-local → field-local
const toField = (x, z) => ({ x: STAGE_AT.x + x * Math.cos(STAGE_YAW) + z * Math.sin(STAGE_YAW), z: STAGE_AT.z - x * Math.sin(STAGE_YAW) + z * Math.cos(STAGE_YAW) })
// where a point on a placed piece (x, z, yaw) sits on the field
const onPiece = (s, lx, ly, lz) => ({ x: s.x + lx * Math.cos(s.yaw) + lz * Math.sin(s.yaw), y: ly, z: s.z - lx * Math.sin(s.yaw) + lz * Math.cos(s.yaw) })

function buildGround(quality) {
  const R = rng(1101)
  const L = LAYOUT
  const stalls = []
  const cn = (L.north.x1 - L.north.x0) / L.north.n
  for (let i = 0; i < L.north.n; i++) stalls.push({ x: L.north.x0 + cn * (i + 0.5), z: L.north.z, yaw: FACING.south, slot: i < 2 ? FOOD + i : -1 })
  const cw = (L.west.z1 - L.west.z0) / L.west.n
  for (let i = 0; i < L.west.n; i++) stalls.push({ x: L.west.x, z: L.west.z0 + cw * (i + 0.5), yaw: FACING.east, slot: -1 })
  let food = 0
  stalls.forEach((s, i) => {
    s.c = SHOW[(i * 5 + (i >> 2)) % SHOW.length]
    if (s.slot < 0) s.slot = (food++ * 3 + 1) % FOOD
  })
  const zones = []
  const cs = (L.south.x1 - L.south.x0) / L.south.n
  for (let i = 0; i < L.south.n; i++) zones.push({ x: L.south.x0 + cs * (i + 0.5), z: L.south.z, yaw: FACING.north, slot: ZONE0 + i, c: SHOW[(i * 3 + 1) % SHOW.length] })

  const bulbs = []
  const bulb = (p, c, k, s, ph) => bulbs.push({ x: p.x, y: p.y, z: p.z, c, k, s, ph })
  for (const s of stalls) for (let i = 0; i < 7; i++) bulb(onPiece(s, -3 + i, 2.62, 2.42), i % 2 ? WARM : s.c, 2.2, 0.55, R())
  for (const z of zones) {
    for (let i = 0; i < 9; i++) bulb(onPiece(z, -4.8 + i * 1.2, 3.12, 5.22), i % 2 ? WARM : z.c, 2.2, 0.55, R())
    bulb(onPiece(z, 0, 7.1, 0), z.c, 3, 0.9, R())
  }
  // festoons: poles down each aisle, strings along it (chasing) and back to the stall fronts
  const poles = []
  const string = (a, b, sag, n, c0, chase) => {
    for (let i = 0; i <= n; i++) {
      const u = i / n
      bulb({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u - sag * 4 * u * (1 - u), z: a.z + (b.z - a.z) * u }, i % 3 ? WARM : c0, 2.4, 0.5, chase ? 11 + i : R())
    }
  }
  const aisle = (pts, toFront) => {
    let prev = null
    pts.forEach((p, i) => {
      const top = { x: p[0], y: 6, z: p[1] }
      poles.push(top)
      if (prev) string(prev, top, 0.9, 12, SHOW[i % SHOW.length], true)
      if (toFront) string(top, { ...toFront(top), y: 3 }, 0.5, 7, SHOW[(i + 1) % SHOW.length], false)
      prev = top
    })
  }
  aisle(Array.from({ length: 9 }, (_, i) => [-55 + i * 11.8, -44.5]), (t) => ({ x: t.x + 5.5, z: -49.1 }))
  aisle(Array.from({ length: 5 }, (_, i) => [-53, -36 + i * 11.4]), (t) => ({ x: -57.1, z: t.z + 5.5 }))
  aisle(Array.from({ length: 8 }, (_, i) => [-60 + i * 11.4, 41.5]), (t) => ({ x: t.x + 5.5, z: 45.2 }))
  // round the informals arena, and over the way in from the main gate
  {
    const A = L.arena
    const ring = Array.from({ length: 11 }, (_, i) => {
      const t = (i / 10) * Math.PI * 2
      return [A.x + (A.a + 1.6) * Math.cos(t), A.z + (A.b + 1.6) * Math.sin(t)]
    })
    aisle(ring.slice(0, 10), null)
    string({ x: ring[9][0], y: 6, z: ring[9][1] }, { x: ring[0][0], y: 6, z: ring[0][1] }, 0.9, 12, SHOW[3], true)
    for (const z of [13.5, 22.5]) string({ x: -78, y: 6, z }, { x: -63, y: 6, z }, 1, 16, SHOW[z > 18 ? 1 : 0], true)
    for (const z of [13.5, 22.5]) for (const x of [-78, -63]) poles.push({ x, y: 6, z })
    // the rides plot's edge
    const Rd = L.rides
    const edge = [
      [Rd.x0, Rd.z0],
      [Rd.x1, Rd.z0],
      [Rd.x1, Rd.z1],
      [Rd.x0, Rd.z1],
      [Rd.x0, Rd.z0],
    ]
    for (let i = 0; i < 4; i++) {
      const [ax, az] = edge[i]
      const [bx, bz] = edge[i + 1]
      poles.push({ x: ax, y: 6, z: az })
      string({ x: ax, y: 6, z: az }, { x: bx, y: 6, z: bz }, 1.2, Math.round(Math.hypot(bx - ax, bz - az) / 1.6), SHOW[i], true)
    }
  }
  // the crowd: a fan down the ground from the pit, kept off the stalls, the zones, the arena, FOH and the camera riser
  const nCrowd = quality === 'high' ? 3200 : quality === 'medium' ? 2100 : 1100
  const crowd = []
  const P = L.pit
  for (let tries = 0; crowd.length < nCrowd && tries < nCrowd * 5; tries++) {
    const z = 5 + P.depth + 0.8 + Math.pow(R(), 0.85) * 66
    const half = 13 + (z - 19) * 0.48
    const x = (R() - 0.5) * 2 * half
    // thicker at the barrier
    if (R() > 1.18 - z / 75) continue
    const f = toField(x, z)
    if (f.z < -45.5 || f.z > 42.5 || f.x < -52.5) continue
    if (Math.abs(f.x - L.foh.x) < 6.3 && Math.abs(f.z - L.foh.z) < 6.3) continue
    if (Math.abs(f.x - L.camera.x) < 2.7 && Math.abs(f.z - L.camera.z) < 2.7) continue
    const ex = (f.x - L.arena.x) / (L.arena.a + 1.4)
    const ez = (f.z - L.arena.z) / (L.arena.b + 1.4)
    if (ex * ex + ez * ez < 1) continue
    crowd.push({ x, z, s: 0.85 + R() * 0.3, ry: (R() - 0.5) * 0.8, shade: 0.45 + R() * 0.55 })
  }
  // phones and glow-sticks held up in the crowd
  for (const c of crowd)
    if (R() < 0.07) {
      const f = toField(c.x + (R() - 0.5) * 0.4, c.z)
      bulbs.push({ x: f.x, y: 2.1 * c.s, z: f.z, c: R() < 0.7 ? FLOOD : SHOW[(R() * SHOW.length) | 0], k: 1.6, s: 0.35, ph: R() * 3 })
    }
  // the floodlight masts' lamps
  for (const [mx, mz] of MASTS) for (let i = 0; i < 6; i++) bulbs.push({ x: mx - Math.sign(mx + 10) * 0.7, y: 26 + (i < 3 ? 0 : 1.1), z: mz + ((i % 3) - 1) * 1.3, c: FLOOD, k: 3.2, s: 1.4, ph: 0 })
  return { stalls, zones, bulbs, poles, crowd }
}

const washFrag = /* glsl */ `
  uniform vec3 uA; uniform vec3 uB; uniform vec2 uStage; uniform vec2 uDir; uniform float uTime;
  varying vec2 vP;
  float pool(vec2 c, float r) { vec2 d = vP - c; return exp(-dot(d, d) / (r * r)); }
  float line(vec2 a, vec2 b, float w) { vec2 pa = vP - a; vec2 ba = b - a; vec2 d = pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return exp(-dot(d, d) / w); }
  void main() {
    // the masts' pools, warm white
    float f = pool(vec2(-56.0, -46.0), 42.0) + pool(vec2(38.0, -46.0), 42.0) + pool(vec2(-56.0, 48.0), 42.0) + pool(vec2(38.0, 48.0), 42.0);
    vec3 col = vec3(1.0, 0.86, 0.66) * min(f, 1.6) * 0.1;
    // the stage's colour thrown down the ground
    vec2 q = vP - uStage;
    float along = dot(q, uDir);
    float across = dot(q, vec2(-uDir.y, uDir.x));
    float w = smoothstep(-4.0, 8.0, along) * exp(-along * along / 4200.0) * exp(-across * across / (420.0 + along * 20.0));
    col += mix(uA, uB, 0.5 + 0.5 * sin(across * 0.09 + uTime * 0.7)) * w * 0.4;
    // the stall rows and the zone tents glowing, the arena, the rides
    col += vec3(1.0, 0.7, 0.4) * (line(vec2(-57.0, -48.6), vec2(41.0, -48.6), 16.0) + line(vec2(-56.6, -37.0), vec2(-56.6, 10.5), 16.0) + line(vec2(-61.0, 45.0), vec2(22.0, 45.0), 24.0)) * 0.16;
    col += vec3(1.0, 0.82, 0.55) * pool(vec2(-18.0, -30.0), 11.0) * 0.14;
    col += mix(uA, uB, 0.5) * pool(vec2(-5.0, 88.0), 20.0) * 0.1;
    // fade out at the plane's edges
    vec2 e = 1.0 - smoothstep(vec2(78.0, 74.0), vec2(95.0, 90.0), abs(vP - vec2(0.0, 20.0)));
    gl_FragColor = vec4(col * e.x * e.y, 1.0);
  }`

// the ways in: chevrons sliding along the route, in its colour
const routeFrag = /* glsl */ `
  uniform float uTime; varying float vU; varying float vV; varying vec3 vC;
  void main() {
    float chev = step(0.55, fract(vU * 0.2 - abs(vV) * 0.45 - uTime * 0.55));
    float edge = 1.0 - smoothstep(0.7, 1.0, abs(vV));
    gl_FragColor = vec4(vC * (0.18 + 0.82 * chev) * edge * 0.9, 1.0);
  }`
function routeGeometry(routes) {
  const pos = []
  const u = []
  const v = []
  const col = []
  for (const r of routes) {
    const c = new THREE.Color(r.c)
    let s = 0
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i]
      const [bx, bz] = r.pts[i + 1]
      const len = Math.hypot(bx - ax, bz - az)
      const nx = (-(bz - az) / len) * 1.2
      const nz = ((bx - ax) / len) * 1.2
      const quad = [
        [ax - nx, az - nz, s, -1],
        [ax + nx, az + nz, s, 1],
        [bx + nx, bz + nz, s + len, 1],
        [ax - nx, az - nz, s, -1],
        [bx + nx, bz + nz, s + len, 1],
        [bx - nx, bz - nz, s + len, -1],
      ]
      for (const [x, z, uu, vv] of quad) {
        pos.push(x, 0, z)
        u.push(uu)
        v.push(vv)
        col.push(c.r, c.g, c.b)
      }
      s += len
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 1))
  g.setAttribute('aV', new THREE.Float32BufferAttribute(v, 1))
  g.setAttribute('aC', new THREE.Float32BufferAttribute(col, 3))
  g.computeBoundingSphere()
  return g
}

// how strongly each kit material lights itself (emissive, from its own colour warmed): the ground has no real lights
const SELF_LIT = { wall: 0.12, wood: 0.28, decktop: 0.14, deck: 0.08, steel: 0.16, alu: 0.26, speaker: 0.05, cabin: 0.2, teal: 0.4, gold: 0.4, horse: 0.45, hull: 0.32, genset: 0.14, carpet: 0.16, flag: 0.5, drape: 0.03, roof: 0.06 }
/** The kit's materials, made for a night with no lights: lit parts glow, the rest light themselves a little. */
function kitMaterials(kit) {
  const out = { canvasSolid: new THREE.MeshBasicMaterial({ color: new THREE.Color(WARM).lerp(new THREE.Color('#ffffff'), 0.5).multiplyScalar(0.8), side: THREE.DoubleSide }) }
  const meshes = []
  for (const piece of Object.values(kitPieces(kit))) for (const o of piece.children) if (o.isMesh) meshes.push(o)
  meshes.forEach((o) => {
    const src = kitMat(o)
    const name = src.name
    if (out[name]) return
    if (name === 'glow' || name === 'lens') out[name] = new THREE.MeshBasicMaterial({ color: new THREE.Color(WARM).multiplyScalar(1.4), toneMapped: false })
    else if (name === 'bulb') out[name] = new THREE.MeshBasicMaterial({ color: new THREE.Color(WARM).multiplyScalar(1.9), toneMapped: false })
    else if (name === 'glass') out[name] = new THREE.MeshBasicMaterial({ color: new THREE.Color(WARM).multiplyScalar(0.8), toneMapped: false })
    // canopies and tent cloth glow from the lamps inside, each in its own colour (per-vertex, set when merged)
    else if (name === 'canvas') out[name] = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
    else {
      const m = src.clone()
      m.emissive = src.color.clone().lerp(WARM, 0.55)
      m.emissiveIntensity = SELF_LIT[name] ?? 0.12
      out[name] = m
    }
  })
  return out
}

/**
 * Every placed static piece, merged into one mesh per material: a few dozen pieces cost about twenty draw calls.
 * `place` is [piece name, matrix, canvas colour?]. Only a piece's own meshes are taken: its moving parts (the empties
 * inside it) are drawn as objects of their own.
 */
function mergeKit(kit, place, mats) {
  const groups = {}
  const tmp = new THREE.Matrix4()
  for (const [name, matrix, tint] of place) {
    const root = kitPieces(kit)[name]
    if (!root) continue
    for (const o of root.children) {
      if (!o.isMesh) continue
      const mname = kitMat(o).name
      // plain float positions and normals (the packer may hand them over quantised or interleaved)
      const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
      const g = new THREE.BufferGeometry()
      for (const k of ['position', 'normal']) {
        const a = src.attributes[k]
        if (!a) continue
        const arr = new Float32Array(a.count * 3)
        for (let i = 0; i < a.count; i++) arr.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3)
        g.setAttribute(k, new THREE.BufferAttribute(arr, 3))
      }
      if (src !== o.geometry) src.dispose()
      g.applyMatrix4(tmp.multiplyMatrices(matrix, o.matrix))
      if (mname === 'canvas') {
        const c = tint ? new THREE.Color(tint).lerp(WARM, 0.25).multiplyScalar(0.78) : new THREE.Color(0.78, 0.74, 0.66)
        const a = new Float32Array(g.attributes.position.count * 3)
        for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i)
        g.setAttribute('color', new THREE.BufferAttribute(a, 3))
      }
      ;(groups[mname] ??= []).push(g)
    }
  }
  return Object.entries(groups).map(([mname, list]) => {
    const geo = mergeGeometries(list)
    for (const g of list) g.dispose()
    return { geo, mat: mats[mname], name: mname }
  })
}

function Ground({ quality, clock, kit }) {
  const L = LAYOUT
  const res = useRes(() => {
    const g = buildGround(quality)
    const mats = kitMaterials(kit)
    const Y = new THREE.Vector3(0, 1, 0)
    const M = (x, z, yaw, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(Y, yaw), new THREE.Vector3(s, s, s))
    const Rd = L.rides
    const place = [
      ...g.stalls.map((s) => ['stall', M(s.x, s.z, s.yaw), s.c]),
      ...g.zones.map((z) => ['tent', M(z.x, z.z, z.yaw), z.c]),
      ['arena', M(L.arena.x, L.arena.z, 0)],
      ['foh', M(L.foh.x, L.foh.z, FACING.east)],
      ['cam_riser', M(L.camera.x, L.camera.z, FACING.east)],
      ...L.cabins.map((c) => ['cabin', M(c.x, c.z, 0)]),
      ['genset', M(L.genset.x, L.genset.z, 0)],
      ...L.gates.map((gt) => ['gate', M(gt.x, gt.z, gt.yaw, gt.s)]),
      ['carousel', M(Rd.carousel.x, Rd.carousel.z, 0)],
      ['ship', M(Rd.ship.x, Rd.ship.z, Rd.ship.yaw)],
      ['drop_tower', M(Rd.drop.x, Rd.drop.z, 0)],
    ]
    const kitParts = mergeKit(kit, place, mats)
    // the rides' moving parts (their materials go on in the layout effect: this factory may run twice in development)
    const movers = ['carousel_spin', 'ship_swing', 'drop_ring'].map((n) => kitPieces(kit)[n])
    // the backstage line: black scrim fencing north and south of the stage's screens, and the arena sign's posts
    const scrim = merge([
      ...L.backstage.runs.map(([z0, z1]) => new THREE.BoxGeometry(0.15, 2.4, z1 - z0).translate(L.backstage.x, 1.2, (z0 + z1) / 2)),
      ...[-2.2, 2.2].map((dx) => new THREE.BoxGeometry(0.12, 3.2, 0.12).translate(L.arena.x + dx, 1.6, L.arena.z + L.arena.b + 0.6)),
    ])
    const scrimMat = new THREE.MeshStandardMaterial({ color: '#141018', roughness: 0.95, emissive: new THREE.Color(WARM), emissiveIntensity: 0.03 })
    // the lit field
    const washGeo = new THREE.PlaneGeometry(190, 180).rotateX(-Math.PI / 2).translate(0, 0, 20)
    const sp = toField(0, 8)
    const washMat = additive({
      vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: washFrag,
      uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uStage: { value: new THREE.Vector2(sp.x, sp.z) }, uDir: { value: new THREE.Vector2(Math.sin(STAGE_YAW), Math.cos(STAGE_YAW)) }, uTime: { value: 0 } },
    })
    const routeGeo = routeGeometry(L.routes)
    const routeMat = additive({
      vertexShader: /* glsl */ `attribute float aU; attribute float aV; attribute vec3 aC; varying float vU; varying float vV; varying vec3 vC;
        void main(){ vU = aU; vV = aV; vC = aC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: routeFrag,
      uniforms: { uTime: { value: 0 } },
    })
    // crowd: a little figure, head and shoulders, tinted by the show each frame
    const figGeo = merge([new THREE.BoxGeometry(0.5, 1.15, 0.3).translate(0, 0.62, 0), new THREE.BoxGeometry(0.26, 0.3, 0.26).translate(0, 1.4, 0)])
    const figMat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
    // lit signs: the stalls' boards, over each zone tent's mouth, at the arena's south gap
    const signs = [
      ...g.stalls.map((s) => ({ p: onPiece(s, 0, 3.25, 2.4), yaw: s.yaw, w: 3.8, slot: s.slot, c: s.c })),
      ...g.zones.map((z) => ({ p: onPiece(z, 0, 3.95, 5.35), yaw: z.yaw, w: 6, slot: z.slot, c: z.c })),
      { p: { x: L.arena.x, y: 2.7, z: L.arena.z + L.arena.b + 0.68 }, yaw: 0, w: 5, slot: SIGNS.length - 1, c: SHOW[1] },
    ]
    const signTex = canvasTex(1024, 1152, (x) => {
      x.fillStyle = '#000'
      x.fillRect(0, 0, 1024, 1152)
      x.fillStyle = '#fff'
      x.textAlign = 'center'
      x.textBaseline = 'middle'
      SIGNS.forEach((s, i) => {
        x.font = `${s.length > 9 ? 58 : s.length > 6 ? 72 : 92}px ${FONT}`
        x.fillText(s, (i % 2) * 512 + 256, Math.floor(i / 2) * 128 + 68)
      })
    })
    signTex.colorSpace = THREE.NoColorSpace
    const signGeo = new THREE.PlaneGeometry(1, 0.25)
    signGeo.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(signs.map((s) => s.slot)), 1))
    signGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(signs.flatMap((s) => [s.c.r, s.c.g, s.c.b])), 3))
    const signMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute float aSlot; attribute vec3 aCol; varying vec2 vUv; varying vec2 vQ; varying vec3 vC;
        void main(){
          vQ = uv; vC = aCol;
          vUv = vec2((uv.x + mod(aSlot, 2.0)) / 2.0, (uv.y + 8.0 - floor(aSlot / 2.0)) / 9.0);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uAtlas; varying vec2 vUv; varying vec2 vQ; varying vec3 vC;
        void main(){
          float t = texture2D(uAtlas, vUv).r;
          vec2 e = min(vQ, 1.0 - vQ);
          float frame = step(min(e.x * 4.0, e.y), 0.08);
          vec3 c = mix(vC * 0.22, vec3(1.0, 0.96, 0.88) * 1.7, t);
          gl_FragColor = vec4(mix(c, vC * 1.6, frame), 1.0);
        }`,
      uniforms: { uAtlas: { value: signTex } },
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    // the warm light inside each stall and tent
    const glows = [...g.stalls.map((s) => ({ p: onPiece(s, 0, 1.4, -2.2), yaw: s.yaw, w: 5.8, h: 2.2 })), ...g.zones.map((z) => ({ p: onPiece(z, 0, 1.6, -4.9), yaw: z.yaw, w: 9, h: 2.8 }))]
    const inside = new THREE.PlaneGeometry(1, 1)
    const insideMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(WARM).multiplyScalar(0.9), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.09, 6, 5).translate(0, 3, 0)
    const poleMat = new THREE.MeshBasicMaterial({ color: mix(PAL.surface, PAL.metal, 0.5) })
    // masts: a tapered pole with a lamp bank, and a soft cone of light down onto the ground
    const mastGeo = merge(
      MASTS.flatMap(([mx, mz]) => [
        new THREE.CylinderGeometry(0.35, 0.7, 26, 6).translate(mx, 13, mz),
        new THREE.BoxGeometry(1.2, 2.6, 4.4).translate(mx, 26.5, mz),
      ]),
    )
    const coneGeo = new THREE.CylinderGeometry(0.004, 0.16, 1, 14, 1, true).translate(0, -0.5, 0)
    const coneMat = additive({ vertexShader: beamVert, fragmentShader: beamFrag, uniforms: { uTime: { value: 0 }, uGain: { value: 0.07 } }, side: THREE.FrontSide })
    const bulbGeo = bulbPoints(g.bulbs)
    const bulbMat = bulbMaterial()
    // the gates' headers, one row of the atlas each
    const nGates = GATE_SIGNS.length
    const gateTex = canvasTex(1024, 192 * nGates, (x) => {
      GATE_SIGNS.forEach((s, i) => {
        const y0 = i * 192
        const gr = x.createLinearGradient(0, 0, 1024, 0)
        SHOW_HEX.slice(i, i + 4).forEach((c, k) => gr.addColorStop(k / 3, c))
        x.fillStyle = gr
        x.fillRect(0, y0, 1024, 192)
        x.fillStyle = '#0b0710'
        x.fillRect(10, y0 + 10, 1004, 172)
        x.fillStyle = '#fff4e0'
        x.textAlign = 'center'
        x.textBaseline = 'middle'
        x.font = `${s.length > 26 ? 70 : 84}px ${FONT}`
        x.fillText(s, 512, y0 + 100)
      })
    })
    const gateSignGeo = mergeGeometries(
      L.gates.map((gt, i) => {
        const p = new THREE.PlaneGeometry(11, 1.8)
        const uv = p.attributes.uv
        for (let k = 0; k < uv.count; k++) uv.setY(k, (uv.getY(k) + (nGates - 1) - i) / nGates)
        return p.translate(0, 7.0, 0.42).applyMatrix4(M(gt.x, gt.z, gt.yaw, gt.s))
      }),
    )
    const gateSignMat = new THREE.MeshBasicMaterial({ map: gateTex, side: THREE.DoubleSide, color: new THREE.Color(1.4, 1.4, 1.4), toneMapped: false })
    const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, fog: false })
    const kitMatList = Object.values(mats)
    return {
      g,
      mats,
      kitParts,
      movers,
      kitGeos: { dispose: () => kitParts.forEach((p) => p.geo.dispose()) },
      kitMats: { dispose: () => kitMatList.forEach((m) => m.dispose()) },
      scrim,
      scrimMat,
      washGeo,
      washMat,
      routeGeo,
      routeMat,
      figGeo,
      figMat,
      signs,
      signGeo,
      signMat,
      signTex,
      glows,
      inside,
      insideMat,
      poleGeo,
      poleMat,
      mastGeo,
      coneGeo,
      coneMat,
      bulbGeo,
      bulbMat,
      gateSignGeo,
      gateSignMat,
      gateTex,
      glowMat,
    }
  }, [quality, kit])
  const crowd = useRef()
  const signs = useRef()
  const glows = useRef()
  const poles = useRef()
  const cones = useRef()
  const { size, viewport, invalidate } = useThree()
  // place the instances once (before the first frame that shows them)
  useLayoutEffect(() => {
    // the rides' moving parts in the kit's night materials (cloth solid: these have no per-vertex colour)
    for (const mv of res.movers)
      mv?.traverse((m) => {
        if (!m.isMesh) return
        const n = kitMat(m).name
        m.material = n === 'canvas' ? res.mats.canvasSolid : res.mats[n]
      })
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    const { g } = res
    const fig = crowd.current
    if (fig) {
      g.crowd.forEach((p, i) => {
        o.position.set(p.x, 0, p.z)
        o.rotation.set(0, p.ry, 0)
        o.scale.setScalar(p.s)
        o.updateMatrix()
        fig.setMatrixAt(i, o.matrix)
        fig.setColorAt(i, c.setScalar(p.shade))
      })
      fig.instanceMatrix.needsUpdate = true
      if (fig.instanceColor) fig.instanceColor.needsUpdate = true
      fig.computeBoundingSphere()
    }
    const fill = (m, list, set) => {
      if (!m) return
      list.forEach((it, i) => {
        set(it)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      })
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
    fill(signs.current, res.signs, (s) => {
      o.position.set(s.p.x, s.p.y, s.p.z)
      o.rotation.set(0, s.yaw, 0)
      o.scale.set(s.w, s.w, 1)
    })
    fill(glows.current, res.glows, (s) => {
      o.position.set(s.p.x, s.p.y, s.p.z)
      o.rotation.set(0, s.yaw, 0)
      o.scale.set(s.w, s.h, 1)
    })
    fill(poles.current, g.poles, (p) => {
      o.position.set(p.x, 0, p.z)
      o.rotation.set(0, 0, 0)
      o.scale.setScalar(1)
    })
    const cm = cones.current
    if (cm) {
      // two lamps per mast, aimed down and in across the ground
      MASTS.forEach(([mx, mz], i) => {
        for (let k = 0; k < 2; k++) {
          o.position.set(mx, 26.5, mz + (k ? 1.4 : -1.4))
          const aimX = mx + (-10 - mx) * 0.5
          const aimZ = mz * 0.5 + (k ? 16 : -16)
          const d = new THREE.Vector3(aimX - mx, -26.5, aimZ - mz)
          const len = d.length()
          o.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize())
          o.scale.set(len * 0.55, len, len * 0.55)
          o.updateMatrix()
          cm.setMatrixAt(i * 2 + k, o.matrix)
          cm.setColorAt(i * 2 + k, c.copy(FLOOD))
        }
      })
      cm.instanceMatrix.needsUpdate = true
      if (cm.instanceColor) cm.instanceColor.needsUpdate = true
      o.quaternion.identity()
    }
    invalidate()
  }, [res, invalidate])
  const tint = useMemo(() => new THREE.Color(), [])
  useFrame(() => {
    const { t, a, b } = clock.current
    const u = res.washMat.uniforms
    u.uA.value.copy(a)
    u.uB.value.copy(b)
    u.uTime.value = t
    res.routeMat.uniforms.uTime.value = calm ? 0 : t
    res.coneMat.uniforms.uTime.value = t
    res.bulbMat.uniforms.uTime.value = t
    res.bulbMat.uniforms.uScale.value = size.height * viewport.dpr
    res.bulbMat.uniforms.uMin.value = 2.2 * viewport.dpr
    // the crowd catches the stage's colour
    res.figMat.color.setScalar(0.035).add(tint.copy(a).lerp(b, 0.5).multiplyScalar(0.13))
    res.glowMat.color.copy(a).lerp(b, 0.5).lerp(WARM, 0.3).multiplyScalar(0.2)
    // the rides: the carousel turns, the ship swings, the drop tower's ring climbs, holds and falls
    const [spin, swing, ring] = res.movers
    const slow = calm ? 0.4 : 1
    if (spin) spin.rotation.y = t * 0.32 * slow
    if (swing) swing.rotation.x = Math.sin((t * Math.PI * 2) / 6.2) * 0.95 * slow
    if (ring) {
      const c = (t + 4) % 16
      let y
      if (c < 8) y = 2.2 + 24.8 * (0.5 - 0.5 * Math.cos((c / 8) * Math.PI))
      else if (c < 10) y = 27
      else if (c < 11.3) y = 27 - 24.8 * Math.pow((c - 10) / 1.3, 2)
      else y = 2.2
      ring.position.y = calm ? 2.2 + 6 * (0.5 - 0.5 * Math.cos((t / 16) * Math.PI * 2)) : y
    }
  })
  const { g } = res
  const Rd = L.rides
  return (
    <group>
      <mesh geometry={res.washGeo} material={res.washMat} position={[0, 0.45, 0]} renderOrder={1} />
      <mesh geometry={res.routeGeo} material={res.routeMat} position={[0, 0.5, 0]} renderOrder={2} />
      <Stage quality={quality} clock={clock} piece={kitPieces(kit).stage} />
      <group position={[STAGE_AT.x, 0, STAGE_AT.z]} rotation={[0, STAGE_YAW, 0]}>
        <instancedMesh ref={crowd} args={[res.figGeo, res.figMat, g.crowd.length]} />
      </group>
      {res.kitParts.map((p) => (
        <mesh key={p.name} geometry={p.geo} material={p.mat} />
      ))}
      {res.movers[0] && (
        <group position={[Rd.carousel.x, 0, Rd.carousel.z]}>
          <primitive object={res.movers[0]} />
        </group>
      )}
      {res.movers[1] && (
        <group position={[Rd.ship.x, 0, Rd.ship.z]} rotation={[0, Rd.ship.yaw, 0]}>
          <primitive object={res.movers[1]} />
        </group>
      )}
      {res.movers[2] && (
        <group position={[Rd.drop.x, 0, Rd.drop.z]}>
          <primitive object={res.movers[2]} />
        </group>
      )}
      <mesh geometry={res.scrim} material={res.scrimMat} />
      <instancedMesh ref={signs} args={[res.signGeo, res.signMat, res.signs.length]} />
      <instancedMesh ref={glows} args={[res.inside, res.insideMat, res.glows.length]} renderOrder={2} />
      <instancedMesh ref={poles} args={[res.poleGeo, res.poleMat, g.poles.length]} />
      <mesh geometry={res.mastGeo} material={res.poleMat} />
      <instancedMesh ref={cones} args={[res.coneGeo, res.coneMat, MASTS.length * 2]} frustumCulled={false} renderOrder={5} />
      <points geometry={res.bulbGeo} material={res.bulbMat} renderOrder={7} />
      <mesh geometry={res.gateSignGeo} material={res.gateSignMat} />
      {/* the light of the show hanging in the haze over the ground */}
      <sprite material={res.glowMat} position={[toField(0, 6).x, 30, toField(0, 6).z]} scale={[120, 90, 1]} renderOrder={-1} />
    </group>
  )
}

/** The kit (scripts/blender/campus_fest.py) arrives on its own: until it does, the rest of the map is already up. */
function FestGround({ quality, clock }) {
  const { scene } = useGLTF(KIT_URL)
  return <Ground quality={quality} clock={clock} kit={scene} />
}

/* ───────────────────────────── fireworks ───────────────────────────── */

function Fireworks({ quality, clock, live }) {
  const BURSTS = quality === 'high' ? 8 : 5
  const n = quality === 'high' ? 200 : quality === 'medium' ? 140 : 100
  const res = useRes(() => {
    const R = rng(404)
    const count = BURSTS * n
    const dir = new Float32Array(count * 4 * 3)
    const burst = new Float32Array(count * 4)
    const seed = new Float32Array(count * 4)
    const kind = new Float32Array(count * 4)
    const corner = new Float32Array(count * 4 * 2)
    const idx = new Uint32Array(count * 6)
    const corners = [
      [-1, 0],
      [1, 0],
      [1, 1],
      [-1, 1],
    ]
    for (let b = 0; b < BURSTS; b++) {
      // alternate shell styles: 0 = chrysanthemum starburst, 1 = Saturn ring + core, 2 = golden weeping willow
      const shell = b % 3
      for (let i = 0; i < n; i++) {
        const k = b * n + i
        let dx
        let dy
        let dz
        let ringFlag = shell
        if (shell === 1 && i < Math.floor(n * 0.45)) {
          // crisp tilted equatorial ring inside the burst
          const th = (i / Math.floor(n * 0.45)) * Math.PI * 2
          const tilt = (b % 2 ? 1 : -1) * 0.42
          const rx = Math.cos(th)
          const rz = Math.sin(th)
          dx = rx
          dy = rz * Math.sin(tilt)
          dz = rz * Math.cos(tilt)
          ringFlag = 3
        } else {
          const y = 1 - (2 * (i + 0.5)) / n
          const r = Math.sqrt(Math.max(0, 1 - y * y))
          const a = i * 2.399963 + b * 1.7
          dx = Math.cos(a) * r
          dy = y
          dz = Math.sin(a) * r
        }
        const sd = R()
        for (let c = 0; c < 4; c++) {
          const v = k * 4 + c
          dir.set([dx, dy, dz], v * 3)
          burst[v] = b
          seed[v] = sd
          kind[v] = ringFlag
          corner.set(corners[c], v * 2)
        }
        const base = k * 4
        idx.set([base, base + 1, base + 2, base, base + 2, base + 3], k * 6)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 4 * 3), 3))
    geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3))
    geo.setAttribute('aBurst', new THREE.BufferAttribute(burst, 1))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 1))
    geo.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2))
    geo.setIndex(new THREE.BufferAttribute(idx, 1))
    const sel = Array.from({ length: BURSTS - 1 }, (_, i) => `if (b == ${i + 1}) { start = uStart[${i + 1}]; origin = uOrigin[${i + 1}]; c = uColor[${i + 1}]; c2 = uColor2[${i + 1}]; }`).join('\n')
    const mat = additive({
      vertexShader: /* glsl */ `
        attribute vec3 aDir; attribute float aBurst; attribute float aSeed; attribute float aKind; attribute vec2 aCorner;
        uniform float uTime; uniform float uStart[${BURSTS}]; uniform vec3 uOrigin[${BURSTS}]; uniform vec3 uColor[${BURSTS}]; uniform vec3 uColor2[${BURSTS}];
        varying vec3 vC; varying float vA; varying vec2 vUv; varying float vCore;
        vec3 sparkPos(vec3 origin, vec3 dir, float sp, float drag, float grav, float t) {
          float e = max(0.0, t);
          return origin + dir * sp * (1.0 - exp(-e * drag)) / drag + vec3(0.0, -0.5 * grav * e * e, 0.0);
        }
        void main() {
          int b = int(aBurst + 0.5);
          float start = uStart[0]; vec3 origin = uOrigin[0]; vec3 c = uColor[0]; vec3 c2 = uColor2[0];
          ${sel}
          float age = uTime - start;
          float rise = 1.05;
          vec3 base = vec3(origin.x, 2.0, origin.z);
          vec3 pHead = vec3(0.0, -9999.0, 0.0);
          vec3 pTail = pHead;
          float w = 0.0;
          float a = 0.0;
          float coreMix = 0.0;
          vec3 col = c;
          if (age > 0.0 && age < rise) {
            // glowing rising comet rocket trail
            float k = age / rise;
            float kTail = max(0.0, (age - 0.16) / rise);
            pHead = mix(base, origin, 1.0 - (1.0 - k) * (1.0 - k));
            pTail = mix(base, origin, 1.0 - (1.0 - kTail) * (1.0 - kTail));
            if (aSeed < 0.08) {
              w = 0.75 + aSeed * 5.0;
              a = 0.95;
              coreMix = 0.85;
              col = vec3(1.0, 0.84, 0.52);
            }
          } else if (age >= rise && age < rise + 3.4) {
            float e = age - rise;
            bool willow = aKind > 1.5 && aKind < 2.5;
            bool ring = aKind > 2.5;
            float life = willow ? 3.4 : 2.75;
            if (e < life) {
              float sp = ring ? 46.0 * (0.94 + 0.12 * aSeed) : willow ? 32.0 * (0.65 + 0.55 * aSeed) : 40.0 * (0.72 + 0.52 * aSeed);
              float drag = willow ? 1.55 : 2.25;
              float grav = willow ? 7.2 : 5.0;
              float dtTrail = willow ? 0.24 : 0.14;
              pHead = sparkPos(origin, aDir, sp, drag, grav, e);
              pTail = sparkPos(origin, aDir, sp, drag, grav, e - dtTrail);
              float fade = 1.0 - e / life;
              float twinkle = e > life * 0.52 ? (0.35 + 0.65 * step(0.45, fract(aSeed * 43.0 + uTime * 11.0))) : 1.0;
              a = pow(fade, 1.45) * twinkle * (smoothstep(0.0, 0.05, e) * 0.9 + 0.1);
              w = (willow ? 0.7 : 0.82) * (0.45 + 0.55 * fade);
              coreMix = (1.0 - smoothstep(0.0, 0.22, e)) * 0.9 + 0.18;
              vec3 gold = vec3(1.0, 0.78, 0.36);
              col = willow ? mix(gold, vec3(1.0, 0.45, 0.16), smoothstep(0.4, 2.8, e)) : ring ? c2 : (aSeed > 0.5 ? c2 : c);
              col = mix(col, vec3(1.0, 0.96, 0.88), coreMix);
            }
          }
          vec3 seg = pHead - pTail;
          float segLen = length(seg);
          vec3 fwd = segLen > 1e-4 ? seg / segLen : normalize(aDir + vec3(0.001));
          vec3 pos = mix(pTail, pHead, aCorner.y);
          vec3 toCam = normalize(cameraPosition - pos);
          vec3 side = cross(fwd, toCam);
          float sl = length(side);
          side = sl > 1e-4 ? side / sl : normalize(cross(fwd, vec3(0.0, 1.0, 0.01)));
          // taper tail to a point and round out the bright head
          float width = w * (0.28 + 0.72 * aCorner.y);
          pos += side * aCorner.x * width + fwd * (aCorner.y > 0.5 ? w * 0.5 : -w * 0.2);
          vC = col * 3.8;
          vA = a;
          vUv = vec2(aCorner.x, aCorner.y);
          vCore = coreMix;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA; varying vec2 vUv; varying float vCore;
        void main() {
          // crisp needle-sharp streak core + soft luminous halo along the tail
          float radial = exp(-vUv.x * vUv.x * 7.5);
          float tailFade = mix(0.08, 1.0, pow(vUv.y, 1.35));
          float headStar = exp(-pow((vUv.y - 0.9) * 5.0, 2.0) - vUv.x * vUv.x * 4.5);
          float d = radial * tailFade + headStar * (0.85 + 0.4 * vCore);
          float alpha = d * vA;
          if (alpha < 0.012) discard;
          gl_FragColor = vec4(vC * alpha, 1.0);
        }`,
      uniforms: {
        uTime: { value: 0 },
        uStart: { value: new Array(BURSTS).fill(-99) },
        uOrigin: { value: Array.from({ length: BURSTS }, () => new THREE.Vector3()) },
        uColor: { value: Array.from({ length: BURSTS }, () => new THREE.Color()) },
        uColor2: { value: Array.from({ length: BURSTS }, () => new THREE.Color()) },
      },
      side: THREE.DoubleSide,
    })
    return { geo, mat }
  }, [BURSTS, n])
  const next = useRef({ at: 0, i: 0, frozen: false })
  // shells go up from behind the stage and burst over it, across its width (field z) more than its depth
  const sc = toField(0, -6)
  const shoot = (b, t, rnd) => {
    const u = res.mat.uniforms
    u.uStart.value[b] = t
    u.uOrigin.value[b].set(sc.x - 28 + rnd() * 56, 78 + rnd() * 48, sc.z - 52 + rnd() * 104)
    u.uColor.value[b].copy(SHOW[Math.floor(rnd() * SHOW.length)])
    u.uColor2.value[b].copy(SHOW[Math.floor(rnd() * SHOW.length)])
  }
  useFrame(() => {
    const u = res.mat.uniforms
    const t = clock.current.t
    u.uTime.value = t
    const s = next.current
    if (!live) {
      // a still: three shells frozen mid-burst
      if (!s.frozen) {
        const R = rng(7)
        for (let b = 0; b < 3; b++) {
          shoot(b, 0, R)
          u.uStart.value[b] = t - (1.05 + 0.45 + b * 0.35)
        }
        s.frozen = true
      }
      return
    }
    if (t >= s.at) {
      shoot(s.i++ % BURSTS, t, Math.random)
      // volleys: mostly a shell a second, now and then a quick run of three
      s.at = t + (calm ? 2.2 + Math.random() : s.i % 7 < 3 ? 0.32 : 0.85 + Math.random() * 0.85)
    }
  })
  return <mesh geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={8} />
}

/* ───────────────────────────── the giant wheel ───────────────────────────── */

const WR = 22
const HUB = 26
const SPOKES = 24
const CABINS = 24
const FACE = 1.8

function wheelGeometry() {
  const parts = []
  const bar = (ax, ay, bx, by, z, w) => {
    const len = Math.hypot(bx - ax, by - ay)
    return new THREE.CylinderGeometry(w, w, len, 4)
      .rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2)
      .translate((ax + bx) / 2, (ay + by) / 2, z)
  }
  for (const z of [-FACE, FACE]) {
    parts.push(new THREE.TorusGeometry(WR, 0.4, 6, 128).translate(0, 0, z))
    parts.push(new THREE.TorusGeometry(WR * 0.86, 0.22, 5, 112).translate(0, 0, z))
    parts.push(new THREE.TorusGeometry(2.4, 0.5, 6, 24).translate(0, 0, z))
    for (let i = 0; i < SPOKES; i++) {
      const a = (i / SPOKES) * Math.PI * 2
      const a2 = ((i + 1) / SPOKES) * Math.PI * 2
      parts.push(bar(Math.cos(a) * 2.4, Math.sin(a) * 2.4, Math.cos(a) * WR, Math.sin(a) * WR, z, 0.16))
      parts.push(bar(Math.cos(a) * WR * 0.86, Math.sin(a) * WR * 0.86, Math.cos(a2) * WR, Math.sin(a2) * WR, z, 0.09))
    }
  }
  parts.push(new THREE.CylinderGeometry(0.8, 0.8, FACE * 2 + 2.4, 12).rotateX(Math.PI / 2))
  for (let i = 0; i < CABINS; i++) {
    const a = (i / CABINS) * Math.PI * 2
    parts.push(new THREE.CylinderGeometry(0.12, 0.12, FACE * 2 + 0.4, 4).rotateX(Math.PI / 2).translate(Math.cos(a) * WR, Math.sin(a) * WR, 0))
  }
  return merge(parts)
}
function standGeometry() {
  const parts = []
  const leg = (x0, z0, x1, y1, z1, w) => {
    const a = new THREE.Vector3(x0, 0, z0)
    const b = new THREE.Vector3(x1, y1, z1)
    const len = a.distanceTo(b)
    const g = new THREE.CylinderGeometry(w * 0.7, w, len, 6).translate(0, len / 2, 0)
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())))
    parts.push(g.translate(a.x, a.y, a.z))
  }
  for (const z of [-3.2, 3.2]) {
    leg(-11, z * 1.9, 0, HUB, z, 0.55)
    leg(11, z * 1.9, 0, HUB, z, 0.55)
    for (const h of [0.3, 0.6]) parts.push(new THREE.BoxGeometry(22 * (1 - h), 0.3, 0.3).translate(0, HUB * h, z * (1.9 - 0.9 * h)))
  }
  // loading platform, steps, ticket booth
  parts.push(new THREE.BoxGeometry(11, 1.2, 9).translate(0, 0.6, 0))
  parts.push(new THREE.BoxGeometry(4, 0.6, 2.6).translate(0, 0.3, 5.6))
  parts.push(new THREE.BoxGeometry(3.4, 3, 2.6).translate(8.5, 1.5, 4.5))
  parts.push(new THREE.ConeGeometry(2.8, 1.4, 4).rotateY(Math.PI / 4).translate(8.5, 3.7, 4.5))
  return merge(parts)
}
function cabinGeometry() {
  const parts = [
    new THREE.CylinderGeometry(0.08, 0.08, 1.4, 4).translate(0, -0.7, 0),
    new THREE.SphereGeometry(1.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, -1.8, 0),
    new THREE.CylinderGeometry(1.25, 1.0, 1.4, 8, 1, true).translate(0, -3.4, 0),
    new THREE.CylinderGeometry(1.0, 1.0, 0.14, 8).translate(0, -4.1, 0),
  ]
  return merge(parts)
}
function neonGeometry() {
  const pos = []
  const ar = []
  const aa = []
  const as = []
  const ax = []
  const quad = (p, z, rr, ang, s) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(p[k].x, p[k].y, z)
      ar.push(rr[k])
      aa.push(ang[k])
      as.push(s)
      ax.push(k === 0 || k === 1 ? -1 : 1)
    }
  }
  for (const z of [FACE + 0.5, -FACE - 0.5]) {
    for (let i = 0; i < SPOKES; i++) {
      const a = (i / SPOKES) * Math.PI * 2
      const d = new THREE.Vector2(Math.cos(a), Math.sin(a))
      const t = new THREE.Vector2(-d.y, d.x).multiplyScalar(0.3)
      const r0 = 3
      const r1 = WR - 0.6
      for (let k = 0; k < 8; k++) {
        const u0 = r0 + ((r1 - r0) * k) / 8
        const u1 = r0 + ((r1 - r0) * (k + 1)) / 8
        const p0 = d.clone().multiplyScalar(u0)
        const p1 = d.clone().multiplyScalar(u1)
        quad([p0.clone().sub(t), p1.clone().sub(t), p1.clone().add(t), p0.clone().add(t)], z, [u0 / WR, u1 / WR, u1 / WR, u0 / WR], [a, a, a, a], i)
      }
    }
    for (const [rr, ww] of [
      [WR, 0.8],
      [WR * 0.86, 0.5],
      [2.6, 0.8],
    ]) {
      const seg = rr < 5 ? 24 : 160
      for (let k = 0; k < seg; k++) {
        const a0 = (k / seg) * Math.PI * 2
        const a1 = ((k + 1) / seg) * Math.PI * 2
        const at = (a, rad) => new THREE.Vector2(Math.cos(a) * rad, Math.sin(a) * rad)
        quad([at(a0, rr - ww / 2), at(a1, rr - ww / 2), at(a1, rr + ww / 2), at(a0, rr + ww / 2)], z + Math.sign(z) * 0.05, [rr / WR, rr / WR, rr / WR, rr / WR], [a0, a1, a1, a0], -1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 1))
  g.setAttribute('aA', new THREE.Float32BufferAttribute(aa, 1))
  g.setAttribute('aS', new THREE.Float32BufferAttribute(as, 1))
  g.setAttribute('aX', new THREE.Float32BufferAttribute(ax, 1))
  g.computeBoundingSphere()
  return g
}
const neonFrag = /* glsl */ `
  uniform float uTime; uniform vec3 uC[6];
  varying float vR; varying float vA; varying float vS; varying float vX;
  vec3 pal(float x) {
    float i = mod(floor(x), 6.0);
    float f = fract(x);
    float j = mod(i + 1.0, 6.0);
    vec3 a = uC[0]; vec3 b = uC[1];
    for (int k = 0; k < 6; k++) { if (float(k) == i) a = uC[k]; if (float(k) == j) b = uC[k]; }
    return mix(a, b, smoothstep(0.7, 1.0, f));
  }
  void main() {
    float core = exp(-vX * vX * 2.5);
    vec3 c;
    float k;
    if (vS >= 0.0) {
      // spokes: a pulse climbing out from the hub, each spoke its own colour, the pattern rolling round
      float pulse = exp(-pow(vR - fract(uTime * 0.35 + vS * 0.083), 2.0) * 40.0);
      c = pal(vS * 0.25 + uTime * 0.15);
      k = 0.45 + 1.8 * pulse;
    } else {
      // rims: colour chasing round in dashes
      float seg = vA * 96.0 / 6.2831853;
      float dash = step(0.4, fract(seg - uTime * 2.0));
      c = pal(vA / 6.2831853 * 6.0 - uTime * 0.4);
      k = (0.35 + 1.1 * dash) * (vR > 0.95 ? 1.0 : vR < 0.2 ? 1.2 : 0.7);
    }
    gl_FragColor = vec4(c * k * core * 1.5, 1.0);
  }`

function GiantWheel({ position, yaw, clock, live }) {
  const res = useRes(() => {
    const iron = new THREE.MeshBasicMaterial({ color: mix(PAL.surface, PAL.metal, 0.45) })
    const neonMat = additive({
      vertexShader: /* glsl */ `
        attribute float aR; attribute float aA; attribute float aS; attribute float aX;
        varying float vR; varying float vA; varying float vS; varying float vX;
        void main() { vR = aR; vA = aA; vS = aS; vX = aX; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: neonFrag,
      uniforms: { uTime: { value: 0 }, uC: { value: SHOW.map((c) => c.clone()) } },
      side: THREE.DoubleSide,
    })
    const cabinMat = new THREE.MeshBasicMaterial({ color: mix(PAL.surface, PAL.canvasB, 0.3), side: THREE.DoubleSide })
    const glowGeo = new THREE.SphereGeometry(1.0, 8, 6).scale(1, 0.7, 1).translate(0, -3.2, 0)
    const glowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    const haloGeo = new THREE.PlaneGeometry(WR * 3, WR * 3)
    const haloMat = additive({
      vertexShader: fullVert,
      fragmentShader: /* glsl */ `
        uniform vec3 uC; varying vec2 vUv;
        void main(){
          float d = length(vUv - 0.5) * 3.0;
          float ring = exp(-pow(d - 1.0, 2.0) * 14.0) * 0.6 + exp(-d * d * 2.0) * 0.35;
          gl_FragColor = vec4(uC * ring * 0.22, 1.0);
        }`,
      uniforms: { uC: { value: new THREE.Color() } },
      side: THREE.DoubleSide,
    })
    // bulbs round the platform and up the booth
    const list = []
    for (let i = 0; i < 40; i++) {
      const u = i / 40
      const per = 2 * (11 + 9)
      let d = u * per
      let x
      let z
      if (d < 11) {
        x = -5.5 + d
        z = 4.5
      } else if ((d -= 11) < 9) {
        x = 5.5
        z = 4.5 - d
      } else if ((d -= 9) < 11) {
        x = 5.5 - d
        z = -4.5
      } else {
        d -= 11
        x = -5.5
        z = -4.5 + d
      }
      list.push({ x, y: 1.35, z, c: SHOW[i % SHOW.length], k: 2.2, s: 0.5, ph: 11 + i })
    }
    const bulbGeo = bulbPoints(list)
    const bulbMat = bulbMaterial()
    return { wheel: wheelGeometry(), stand: standGeometry(), cabin: cabinGeometry(), iron, neon: neonGeometry(), neonMat, cabinMat, glowGeo, glowMat, haloGeo, haloMat, bulbGeo, bulbMat }
  }, [])
  const spin = useRef()
  const cabins = useRef()
  const glows = useRef()
  const o = useMemo(() => new THREE.Object3D(), [])
  const col = useMemo(() => new THREE.Color(), [])
  const { size, viewport } = useThree()
  useFrame(() => {
    const t = clock.current.t
    const ang = live ? t * (calm ? 0.03 : 0.06) : 0.3
    if (spin.current) spin.current.rotation.z = ang
    res.neonMat.uniforms.uTime.value = t
    res.bulbMat.uniforms.uTime.value = t
    res.bulbMat.uniforms.uScale.value = size.height * viewport.dpr
    res.bulbMat.uniforms.uMin.value = 2 * viewport.dpr
    res.haloMat.uniforms.uC.value.copy(SHOW[Math.floor(t / 4) % SHOW.length]).lerp(WARM, 0.5)
    const c = cabins.current
    const g = glows.current
    if (!c || !g) return
    for (let i = 0; i < CABINS; i++) {
      const a = (i / CABINS) * Math.PI * 2 + ang
      o.position.set(Math.cos(a) * WR, Math.sin(a) * WR, 0)
      o.rotation.set(0, 0, live ? Math.sin(t * 0.8 + i) * 0.04 : 0)
      o.updateMatrix()
      c.setMatrixAt(i, o.matrix)
      g.setMatrixAt(i, o.matrix)
      g.setColorAt(i, col.copy(SHOW[i % SHOW.length]).lerp(WARM, 0.35).multiplyScalar(2.2 + 0.4 * Math.sin(t * 2 + i)))
    }
    c.instanceMatrix.needsUpdate = true
    g.instanceMatrix.needsUpdate = true
    if (g.instanceColor) g.instanceColor.needsUpdate = true
  })
  return (
    <group position={position} rotation={[0, yaw, 0]}>
      <mesh geometry={res.stand} material={res.iron} />
      <points geometry={res.bulbGeo} material={res.bulbMat} renderOrder={7} />
      <group position={[0, HUB, 0]}>
        <mesh geometry={res.haloGeo} material={res.haloMat} position={[0, 0, -FACE - 1.5]} renderOrder={-1} />
        <group ref={spin}>
          <mesh geometry={res.wheel} material={res.iron} />
          <mesh geometry={res.neon} material={res.neonMat} renderOrder={2} />
        </group>
        <instancedMesh ref={cabins} args={[res.cabin, res.cabinMat, CABINS]} frustumCulled={false} />
        <instancedMesh ref={glows} args={[res.glowGeo, res.glowMat, CABINS]} frustumCulled={false} />
      </group>
    </group>
  )
}

/* ───────────────────────────── the clock ───────────────────────────── */

/**
 * One clock for the whole fest night (this show and the campus dressing's lights). The map renders on demand, so
 * the clock asks for a frame on a timer: 30 fps on medium/high, 20 fps on low. Nothing else changes per frame on
 * the CPU beyond a few dozen instance matrices; the rest is shader time. It stops when the page unmounts, and
 * browsers already stop the canvas while the tab is hidden.
 */
function useShowClock(fps) {
  const { invalidate } = useThree()
  const clock = useRef({ t: 6, a: SHOW[0].clone(), b: SHOW[2].clone() })
  const pending = useRef(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    invalidate()
    return () => {
      alive.current = false
    }
  }, [invalidate])
  useFrame(({ clock: c }) => {
    clock.current.t = c.elapsedTime
    if (pending.current) return
    pending.current = true
    setTimeout(() => {
      pending.current = false
      if (alive.current) invalidate()
    }, 1000 / fps)
  }, -1)
  return clock
}

const FestNight = memo(function FestNight({ transform, quality }) {
  // the show always runs (the fest is the point of this map); low gets fewer frames, reduced motion a gentler show
  const live = true
  const field = useMemo(() => transform.mapToModel(FIELD_ENU.e, FIELD_ENU.n), [transform])
  const wheel = useMemo(() => transform.mapToModel(WHEEL_ENU.e, WHEEL_ENU.n), [transform])
  const clock = useShowClock(quality === 'low' ? 20 : 30)
  // the wheel turns its face to the map's home view (from the south-south-east, HOME_VIEW in CampusMapApp)
  return (
    <group>
      <group position={[field.x, 0, field.z]}>
        <Suspense fallback={null}>
          <FestGround quality={quality} clock={clock} />
        </Suspense>
        <Fireworks quality={quality} clock={clock} live={live} />
      </group>
      <GiantWheel position={[wheel.x, 0, wheel.z]} yaw={0.6} clock={clock} live={live} />
    </group>
  )
})

export default FestNight
