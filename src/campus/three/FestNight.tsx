// @ts-nocheck — campus map module (see src/campus/README.md); geometry built at runtime, typed loosely like its neighbours
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fest as FEST } from '../../data/fest'
import { prefersReducedMotion } from '../../lib/device'
import { mix, PAL } from '../../lib/palette'

/**
 * Fest night over the real campus, part two: the pro-nite on the FOOTBALL GROUND and a giant wheel beside the
 * Old Hostel Mess (Mess A). Modelled on the landing's pro-nite rig (src/three/show/Pronite.tsx) and wheel
 * (src/three/show/Fairground.tsx), scaled up so they read from the map's camera, and built in code: no assets
 * to download, a couple of dozen draw calls in all.
 *
 *  - the field lit by four floodlight masts and the stage's colour wash (additive pools, no real lights)
 *  - a big stage: box truss, a roof, an LED wall, side screens, line arrays, ELAN / nVISION banners, LED trim,
 *    moving-head beams, lasers (high tier), a crowd with phones up, a barricade and the front-of-house desk
 *  - a food court down both touchlines and across the south end: striped canopies, lit signs, festoon lights
 *  - fireworks over the stage
 *  - the giant wheel: LED rims and spokes chasing colour, every cabin lit, turning slowly
 *
 * Frame budget: the map renders on demand. On medium/high the show runs at 30 fps, and only while the zone is in
 * view; on the low tier, or with reduced motion, it is a still (fireworks frozen mid-burst) and costs no frames.
 * Positions are map ENU metres from public/campus-data (areas.json / buildings.json), converted with the
 * campus transform (model x = east, z = -north).
 */

// the show's colours, as on the landing's stage, without its red (the map keeps red off the night)
const SHOW_HEX = ['#ff2fb4', '#2fe6ff', '#8b5cff', '#ffb43a', '#5cffb0', mix(PAL.lightHalo, PAL.lightCore, 0.4)]
const SHOW = SHOW_HEX.map((c) => new THREE.Color(c))
const WARM = new THREE.Color(mix(PAL.lightHalo, PAL.lightCore, 0.55))
const FLOOD = new THREE.Color('#fff1dc')
// FOOTBALL GROUND (a-w742763408) centroid; Old Hostel Mess (b-w742763407) spans e 331..405, n 648..692, so the
// wheel stands in the gap east of it (Ramanuja Hostel starts at e 440, n 710)
const FIELD_ENU = { e: 621.3, n: 549.3 }
const WHEEL_ENU = { e: 423, n: 668 }
// the stage sits at the north end, turned to face south-east (towards the map's home view)
const STAGE_AT = { x: 0, z: -50 }
const STAGE_YAW = 0.45
const W = 40
const DECK_H = 2.8
const TRUSS_H = 20
const TOP = DECK_H + TRUSS_H
const SW = 26
const SH = 14.6
const SY = DECK_H + 3 + SH / 2
const BEAT_BPM = 124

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

/** A square box truss along +y, `len` long, `w` wide (as on the landing's stage). */
function truss(len, w) {
  const parts = []
  const h = w / 2
  for (const [x, z] of [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ])
    parts.push(new THREE.CylinderGeometry(0.06, 0.06, len, 4).translate(x, len / 2, z))
  const n = Math.floor(len / w)
  const diag = Math.hypot(w, w)
  const ang = Math.atan2(w, w)
  for (let i = 0; i < n; i++) {
    const y = i * w + w / 2
    const f = i % 2 ? 1 : -1
    parts.push(new THREE.CylinderGeometry(0.035, 0.035, diag, 3).rotateZ(ang * f).translate(0, y, -h))
    parts.push(new THREE.CylinderGeometry(0.035, 0.035, diag, 3).rotateZ(-ang * f).translate(0, y, h))
    parts.push(new THREE.CylinderGeometry(0.035, 0.035, diag, 3).rotateX(ang * f).translate(-h, y, 0))
    parts.push(new THREE.CylinderGeometry(0.035, 0.035, diag, 3).rotateX(-ang * f).translate(h, y, 0))
  }
  return merge(parts)
}
function paint(g, hex) {
  const c = new THREE.Color(hex)
  const a = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}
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
    float edge = pow(vFace, 2.0);
    float fall = pow(1.0 - clamp(vAlong, 0.0, 1.0), 1.5) + exp(-vAlong * 60.0) * 5.0;
    float haze = 0.7 + 0.3 * sin(vW.x * 0.11 + vW.y * 0.09 + uTime * 0.8) * sin(vW.z * 0.1 - uTime * 0.5);
    gl_FragColor = vec4(vC * edge * fall * haze * uGain, 1.0);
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
  void main() { gl_FragColor = vec4(vC * exp(-vAcross * vAcross * 18.0) * (1.0 - smoothstep(0.55, 1.0, vAlong)), 1.0); }`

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
  const tx = W / 2 - 1
  for (const s of [-1, 1]) parts.push(tag(new THREE.PlaneGeometry(0.5, TRUSS_H).translate(s * tx, DECK_H + TRUSS_H / 2, 5.5), 0, 0, TRUSS_H, true))
  parts.push(tag(new THREE.PlaneGeometry(W - 2, 0.5).translate(0, TOP - 0.1, 5.55), 0, TRUSS_H, W - 2, false))
  parts.push(tag(new THREE.PlaneGeometry(W, 0.35).translate(0, DECK_H - 0.25, 7.02), 0, 0, W, false))
  parts.push(tag(new THREE.PlaneGeometry(SW + 0.8, 0.3).translate(0, SY + SH / 2 + 0.3, -5.3), 0, 0, SW, false))
  parts.push(tag(new THREE.PlaneGeometry(SW + 0.8, 0.3).translate(0, SY - SH / 2 - 0.3, -5.3), 0, 0, SW, false))
  // side screens outside the towers
  for (const s of [-1, 1]) parts.push(tag(new THREE.PlaneGeometry(7, 10.5).translate(s * (W / 2 + 6.2), SY - 1, 1.5), 1, s < 0 ? 0 : 1, 1, false))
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

function Stage({ quality, clock }) {
  const nBeams = quality === 'high' ? 16 : quality === 'medium' ? 12 : 8
  const nFloor = quality === 'high' ? 8 : 0
  const nLasers = quality === 'high' ? 6 : 0
  const res = useRes(() => {
    const deck = merge([
      new THREE.BoxGeometry(W, DECK_H, 14).translate(0, DECK_H / 2, 0),
      new THREE.BoxGeometry(7, DECK_H * 0.85, 10).translate(-W / 2 - 3.5, DECK_H * 0.42, -1),
      new THREE.BoxGeometry(7, DECK_H * 0.85, 10).translate(W / 2 + 3.5, DECK_H * 0.42, -1),
      // roof canopy and the back wall behind the LED wall
      new THREE.BoxGeometry(W + 2, 0.6, 14).translate(0, TOP + 1.6, -0.5),
      new THREE.BoxGeometry(W - 2, TOP - DECK_H, 0.4).translate(0, DECK_H + (TOP - DECK_H) / 2, -6.6),
      // line arrays flown either side, subs on the ground, the drum riser and DJ desk
      ...Array.from({ length: 10 }, (_, i) => new THREE.BoxGeometry(2.6, 1.0, 1.9).rotateX(-i * 0.03).translate(-W / 2 - 1.8, TOP - 2.2 - i * 1.05, 3.5)),
      ...Array.from({ length: 10 }, (_, i) => new THREE.BoxGeometry(2.6, 1.0, 1.9).rotateX(-i * 0.03).translate(W / 2 + 1.8, TOP - 2.2 - i * 1.05, 3.5)),
      new THREE.BoxGeometry(4.5, 2.6, 3).translate(-W / 2 + 3.5, 1.3, 9.2),
      new THREE.BoxGeometry(4.5, 2.6, 3).translate(W / 2 - 3.5, 1.3, 9.2),
      new THREE.BoxGeometry(8, 1.2, 4).translate(0, DECK_H + 0.6, -2),
      new THREE.BoxGeometry(3.4, 1.4, 1.8).translate(0, DECK_H + 1.9, -2),
      // the barricade, and the front-of-house desk under its tent mid-field
      new THREE.BoxGeometry(W + 10, 1.3, 0.25).translate(0, 0.65, 11.5),
      new THREE.BoxGeometry(7, 1.2, 4).translate(0, 0.6, 40),
      new THREE.ConeGeometry(5.6, 2.2, 4).rotateY(Math.PI / 4).translate(0, 4.3, 40),
    ])
    const tower = truss(TRUSS_H, 1.0)
    const span = truss(W - 1, 1.0).rotateZ(Math.PI / 2)
    const side = truss(11, 1.0).rotateX(Math.PI / 2)
    const rigTruss = merge([
      tower.clone().translate(-W / 2 + 1, DECK_H, 5.5),
      tower.clone().translate(W / 2 - 1, DECK_H, 5.5),
      tower.clone().translate(-W / 2 + 1, DECK_H, -5.5),
      tower.clone().translate(W / 2 - 1, DECK_H, -5.5),
      span.clone().translate((W - 1) / 2, TOP, 5.5),
      span.clone().translate((W - 1) / 2, TOP, 0),
      span.clone().translate((W - 1) / 2, TOP, -5.5),
      side.clone().translate(-W / 2 + 1, TOP, -5.5),
      side.clone().translate(W / 2 - 1, TOP, -5.5),
      // the FOH tent's legs
      ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.CylinderGeometry(0.08, 0.08, 3.4, 4).translate(sx * 3.6, 1.7, 40 + sz * 2.6))),
    ])
    const rig = mergeGeometries([paint(deck, mix(PAL.bg, PAL.surface, 0.5)), paint(rigTruss, '#7a7e88')])
    const rigMat = new THREE.MeshBasicMaterial({ vertexColors: true })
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
    // ELAN and nVISION banners either side of the wall
    const half = (left) => {
      const g = new THREE.PlaneGeometry(4.6, 15).translate(left ? -(SW / 2 + 3) : SW / 2 + 3, TOP - 0.8 - 7.5, -4.6)
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (left ? 0 : 0.5))
      return g
    }
    const bannerGeo = mergeGeometries([half(true), half(false)])
    const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTexture(), side: THREE.DoubleSide, color: new THREE.Color(1.3, 1.3, 1.3), toneMapped: false })
    const beamGeo = new THREE.CylinderGeometry(0.004, 0.16, 1, 16, 1, true).translate(0, -0.5, 0)
    const beamMat = additive({ vertexShader: beamVert, fragmentShader: beamFrag, uniforms: { uTime: { value: 0 }, uGain: { value: 0.34 } }, side: THREE.FrontSide })
    const laserGeo = mergeGeometries([new THREE.PlaneGeometry(0.8, 1).translate(0, -0.5, 0), new THREE.PlaneGeometry(0.8, 1).translate(0, -0.5, 0).rotateY(Math.PI / 2)])
    const laserMat = additive({ vertexShader: laserVert, fragmentShader: laserFrag, side: THREE.DoubleSide })
    // the show's glow in the haze behind and above the rig
    const auraGeo = new THREE.PlaneGeometry(120, 80)
    const auraMat = additive({
      vertexShader: fullVert,
      fragmentShader: /* glsl */ `
        uniform vec3 uA; uniform vec3 uB; uniform float uTime; varying vec2 vUv;
        void main(){
          vec2 p = (vUv - vec2(0.5, 0.45)) * vec2(1.0, 1.4);
          float a = exp(-dot(p, p) * 6.0);
          float ang = atan(p.y, p.x);
          float rays = 0.6 + 0.4 * sin(ang * 11.0 + uTime * 0.4) * sin(ang * 5.0 - uTime * 0.25);
          gl_FragColor = vec4(mix(uA, uB, vUv.x) * a * rays * 0.22, 1.0);
        }`,
      uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uTime: { value: 0 } },
      side: THREE.DoubleSide,
    })
    return { rig, rigMat, screenGeo, screenMat, stripGeo, stripMat, bannerGeo, bannerMat, beamGeo, beamMat, laserGeo, laserMat, auraGeo, auraMat }
  }, [])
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
    res.rigMat.color.setScalar(0.3).add(tmp.copy(ca).lerp(cb, 0.5).multiplyScalar(0.5))
    const pulse = 0.75 + 0.25 * Math.pow(1 - (beat % 1), 3)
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
          // floor heads along the deck lip, fanning up and out
          o.position.set((u - 0.5) * (W - 6), DECK_H + 0.3, 6.6)
          o.rotation.set(-(Math.PI - 0.35) + Math.sin(beat * 0.25 + ph) * 0.2, 0, (u - 0.5) * 1.2)
        } else {
          o.position.set((u - 0.5) * (W - 4), TOP - 0.6, 5.8)
          o.rotation.set(rx, 0, rz)
        }
        const len = fl ? 70 : 85 + (i % 3) * 15
        o.scale.set(len * 0.42, len, len * 0.42)
        o.updateMatrix()
        b.setMatrixAt(i, o.matrix)
        b.setColorAt(i, tmp.copy(i % 2 ? ca : cb).multiplyScalar(pulse * 1.4))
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
        let rz = (u - 0.5) * 1.2 + Math.sin(beat * 0.5) * 0.3
        let rx = -(Math.PI - 0.5 - 0.25 * Math.sin(beat * 0.25 + u * 3))
        if (phrase === 2) {
          rz = (u - 0.5) * 1.6
          rx = -(Math.PI - 0.15 - 0.35 * (0.5 + 0.5 * Math.sin(beat * Math.PI * 0.5)))
        }
        o.position.set((u - 0.5) * 8, TOP + 0.5, 5.8)
        o.rotation.set(rx, 0, rz)
        o.scale.set(1.2, 80, 1.2)
        o.updateMatrix()
        lz.setMatrixAt(i, o.matrix)
        lz.setColorAt(i, tmp.copy(i % 3 === 0 ? cb : green).multiplyScalar(on * 0.5))
      }
      lz.instanceMatrix.needsUpdate = true
      if (lz.instanceColor) lz.instanceColor.needsUpdate = true
    }
  })
  return (
    <group position={[STAGE_AT.x, 0, STAGE_AT.z]} rotation={[0, STAGE_YAW, 0]}>
      <mesh geometry={res.auraGeo} material={res.auraMat} position={[0, TOP + 8, -9]} renderOrder={-1} />
      <mesh geometry={res.rig} material={res.rigMat} />
      <mesh geometry={res.screenGeo} material={res.screenMat} position={[0, SY, -5.4]} />
      <mesh geometry={res.stripGeo} material={res.stripMat} />
      <mesh geometry={res.bannerGeo} material={res.bannerMat} />
      <instancedMesh args={[res.beamGeo, res.beamMat, nBeams + nFloor]} ref={beams} frustumCulled={false} renderOrder={6} />
      {nLasers > 0 && <instancedMesh args={[res.laserGeo, res.laserMat, nLasers]} ref={lasers} frustumCulled={false} renderOrder={6} />}
    </group>
  )
}

/* ───────────────────────────── the field, the crowd, the food court ───────────────────────────── */

const SIGNS = ['CHAAT', 'MOMOS', 'PIZZA', 'SHAWARMA', 'MAGGI', 'CHAI', 'BIRYANI', 'ICE CREAM']
const MASTS = [
  [-45, -30],
  [45, -30],
  [-45, 42],
  [45, 42],
]
// stage-local → field-local
const toField = (x, z) => ({ x: STAGE_AT.x + x * Math.cos(STAGE_YAW) + z * Math.sin(STAGE_YAW), z: STAGE_AT.z - x * Math.sin(STAGE_YAW) + z * Math.cos(STAGE_YAW) })

function buildGround(quality) {
  const R = rng(1101)
  // stalls: down both touchlines facing in, and across the south end either side of the gate
  const stalls = []
  for (let z = -36; z <= 52; z += 6.5) {
    stalls.push({ x: 38, z, yaw: -Math.PI / 2 })
    stalls.push({ x: -38, z, yaw: Math.PI / 2 })
  }
  for (const x of [-33, -26.5, -20, -13.5, 13.5, 20, 26.5, 33]) stalls.push({ x, z: 65, yaw: Math.PI })
  stalls.forEach((s, i) => {
    s.c = SHOW[(i * 5 + (i >> 2)) % SHOW.length]
    s.slot = (i * 3 + (i >> 1)) % SIGNS.length
  })
  // where a point on a stall sits on the field
  const at = (s, lx, ly, lz) => ({ x: s.x + lx * Math.cos(s.yaw) + lz * Math.sin(s.yaw), y: ly, z: s.z - lx * Math.sin(s.yaw) + lz * Math.cos(s.yaw) })
  const bulbs = []
  const bulb = (p, c, k, s, ph) => bulbs.push({ x: p.x, y: p.y, z: p.z, c, k, s, ph })
  for (const s of stalls) for (let i = 0; i < 6; i++) bulb(at(s, -2 + i * 0.8, 2.75, 1.9), i % 2 ? WARM : s.c, 2.2, 0.55, R())
  // festoons: poles down each aisle, strings along it and back to the stall fronts
  const poles = []
  const string = (a, b, sag, n, c0, chase) => {
    for (let i = 0; i <= n; i++) {
      const u = i / n
      bulb({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u - sag * 4 * u * (1 - u), z: a.z + (b.z - a.z) * u }, i % 3 ? WARM : c0, 2.4, 0.5, chase ? 11 + i : R())
    }
  }
  for (const sx of [-1, 1]) {
    let prev = null
    for (let z = -32; z <= 56; z += 11) {
      const top = { x: sx * 29.5, y: 6, z }
      poles.push(top)
      if (prev) string(prev, top, 0.9, 12, SHOW[(z + 40) % SHOW.length | 0], true)
      string(top, { x: sx * 36, y: 3, z: z + 5.5 }, 0.5, 8, SHOW[1], false)
      prev = top
    }
  }
  // across the south aisle and over the gate
  string({ x: -34, y: 6, z: 58 }, { x: -8, y: 6, z: 58 }, 1, 22, SHOW[0], true)
  string({ x: 8, y: 6, z: 58 }, { x: 34, y: 6, z: 58 }, 1, 22, SHOW[2], true)
  for (const x of [-34, -8, 8, 34]) poles.push({ x, y: 6, z: 58 })
  // the crowd: a fan in front of the stage, kept off the stalls, the aisles and the FOH desk
  const nCrowd = quality === 'high' ? 2600 : quality === 'medium' ? 1700 : 900
  const crowd = []
  for (let tries = 0; crowd.length < nCrowd && tries < nCrowd * 4; tries++) {
    const z = 12 + Math.pow(R(), 0.8) * 50
    const half = 15 + z * 0.42
    const x = (R() - 0.5) * 2 * half
    if (Math.abs(x) < 5 && Math.abs(z - 40) < 4.5) continue
    // thicker at the barrier
    if (R() > 1.15 - z / 60) continue
    const f = toField(x, z)
    if (Math.abs(f.x) > 26 || f.z > 54 || f.z < -68) continue
    crowd.push({ x, z, s: 0.85 + R() * 0.3, ry: (R() - 0.5) * 0.8, shade: 0.45 + R() * 0.55 })
  }
  // phones and glow-sticks held up in the crowd
  const phones = []
  for (const c of crowd)
    if (R() < 0.07) {
      const f = toField(c.x + (R() - 0.5) * 0.4, c.z)
      phones.push({ x: f.x, y: 2.1 * c.s, z: f.z, c: R() < 0.7 ? FLOOD : SHOW[(R() * SHOW.length) | 0], k: 1.6, s: 0.35, ph: R() * 3 })
    }
  for (const p of phones) bulbs.push(p)
  // the floodlight masts' lamps
  for (const [mx, mz] of MASTS) for (let i = 0; i < 6; i++) bulbs.push({ x: mx - Math.sign(mx) * 0.7, y: 26 + (i < 3 ? 0 : 1.1), z: mz + ((i % 3) - 1) * 1.3, c: FLOOD, k: 3.2, s: 1.4, ph: 0 })
  return { stalls, bulbs, poles, crowd, at }
}

const washFrag = /* glsl */ `
  uniform vec3 uA; uniform vec3 uB; uniform vec2 uStage; uniform vec2 uDir; uniform float uTime;
  varying vec2 vP;
  float pool(vec2 c, float r) { vec2 d = vP - c; return exp(-dot(d, d) / (r * r)); }
  void main() {
    // the masts' pools, warm white
    float f = pool(vec2(-30.0, -24.0), 34.0) + pool(vec2(30.0, -24.0), 34.0) + pool(vec2(-30.0, 36.0), 34.0) + pool(vec2(30.0, 36.0), 34.0);
    vec3 col = vec3(1.0, 0.86, 0.66) * min(f, 1.6) * 0.12;
    // the stage's colour thrown over the crowd
    vec2 q = vP - uStage;
    float along = dot(q, uDir);
    float across = dot(q, vec2(-uDir.y, uDir.x));
    float w = smoothstep(-4.0, 8.0, along) * exp(-along * along / 2400.0) * exp(-across * across / (420.0 + along * 18.0));
    col += mix(uA, uB, 0.5 + 0.5 * sin(across * 0.09 + uTime * 0.7)) * w * 0.4;
    // the food court glowing along the touchlines and the south end
    col += vec3(1.0, 0.7, 0.4) * (exp(-pow(abs(vP.x) - 37.0, 2.0) / 18.0) * step(-40.0, vP.y) * step(vP.y, 58.0) + exp(-pow(vP.y - 64.0, 2.0) / 14.0) * step(9.0, abs(vP.x)) * step(abs(vP.x), 37.0)) * 0.16;
    vec2 e = 1.0 - smoothstep(vec2(40.0, 66.0), vec2(50.0, 78.0), abs(vP));
    gl_FragColor = vec4(col * e.x * e.y, 1.0);
  }`

function Ground({ quality, clock }) {
  const res = useRes(() => {
    const g = buildGround(quality)
    // the lit field
    const washGeo = new THREE.PlaneGeometry(100, 156).rotateX(-Math.PI / 2)
    const sp = toField(0, 8)
    const washMat = additive({
      vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: washFrag,
      uniforms: { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uStage: { value: new THREE.Vector2(sp.x, sp.z) }, uDir: { value: new THREE.Vector2(Math.sin(STAGE_YAW), Math.cos(STAGE_YAW)) }, uTime: { value: 0 } },
    })
    // crowd: a little figure, head and shoulders, tinted by the show each frame
    const figGeo = merge([new THREE.BoxGeometry(0.5, 1.15, 0.3).translate(0, 0.62, 0), new THREE.BoxGeometry(0.26, 0.3, 0.26).translate(0, 1.4, 0)])
    const figMat = new THREE.MeshBasicMaterial({ color: '#ffffff' })
    // stalls: body (counter, back and sides), striped canopy, lit sign, the glow inside
    const body = merge([
      new THREE.BoxGeometry(4.2, 1.1, 0.8).translate(0, 0.55, 1.2),
      new THREE.BoxGeometry(4.2, 2.7, 0.12).translate(0, 1.35, -1.4),
      new THREE.BoxGeometry(0.1, 2.7, 3).translate(-2.1, 1.35, 0),
      new THREE.BoxGeometry(0.1, 2.7, 3).translate(2.1, 1.35, 0),
    ])
    const bodyMat = new THREE.MeshStandardMaterial({ color: mix(PAL.surface, PAL.canvasB, 0.35), roughness: 0.8, emissive: WARM, emissiveIntensity: 0.06 })
    const canopy = mergeGeometries([new THREE.BoxGeometry(4.6, 0.12, 3.8).rotateX(0.16).translate(0, 2.95, 0.1), new THREE.PlaneGeometry(4.6, 0.5).translate(0, 2.55, 2.0)].map((p) => (p.index ? p.toNonIndexed() : p)))
    const stripes = canvasTex(64, 8, (x) => {
      for (let i = 0; i < 8; i++) {
        x.fillStyle = i % 2 ? '#ffffff' : '#5a4a42'
        x.fillRect(i * 8, 0, 8, 8)
      }
    })
    stripes.colorSpace = THREE.SRGBColorSpace
    const canopyMat = new THREE.MeshBasicMaterial({ map: stripes, side: THREE.DoubleSide })
    const signTex = canvasTex(1024, 512, (x) => {
      x.fillStyle = '#000'
      x.fillRect(0, 0, 1024, 512)
      x.fillStyle = '#fff'
      x.textAlign = 'center'
      x.textBaseline = 'middle'
      SIGNS.forEach((s, i) => {
        x.font = `${s.length > 6 ? 72 : 92}px ${FONT}`
        x.fillText(s, (i % 2) * 512 + 256, Math.floor(i / 2) * 128 + 68)
      })
    })
    signTex.colorSpace = THREE.NoColorSpace
    const signGeo = new THREE.PlaneGeometry(3.8, 0.95)
    signGeo.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(g.stalls.map((s) => s.slot)), 1))
    signGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(g.stalls.flatMap((s) => [s.c.r, s.c.g, s.c.b])), 3))
    const signMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute float aSlot; attribute vec3 aCol; varying vec2 vUv; varying vec2 vQ; varying vec3 vC;
        void main(){
          vQ = uv; vC = aCol;
          vUv = vec2((uv.x + mod(aSlot, 2.0)) / 2.0, (uv.y + 3.0 - floor(aSlot / 2.0)) / 4.0);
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
    const inside = new THREE.PlaneGeometry(3.9, 2.2)
    const insideMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(WARM).multiplyScalar(0.9), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })
    const poleGeo = new THREE.CylinderGeometry(0.07, 0.09, 6, 5).translate(0, 3, 0)
    const poleMat = new THREE.MeshBasicMaterial({ color: mix(PAL.surface, PAL.metal, 0.5) })
    // masts: a tapered pole with a lamp bank, and a soft cone of light down onto the pitch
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
    // the gate at the south end
    const gateRig = merge([truss(10, 0.8).translate(-7.5, 0, 0), truss(10, 0.8).translate(7.5, 0, 0), truss(16, 0.8).rotateZ(Math.PI / 2).translate(8, 10, 0)])
    const gateTex = canvasTex(1024, 192, (x) => {
      const gr = x.createLinearGradient(0, 0, 1024, 0)
      SHOW_HEX.slice(0, 4).forEach((c, i) => gr.addColorStop(i / 3, c))
      x.fillStyle = gr
      x.fillRect(0, 0, 1024, 192)
      x.fillStyle = '#0b0710'
      x.fillRect(10, 10, 1004, 172)
      x.fillStyle = '#fff4e0'
      x.textAlign = 'center'
      x.textBaseline = 'middle'
      x.font = `104px ${FONT}`
      x.fillText('PRO-NITE  ·  FOOD COURT', 512, 100)
    })
    const gateSignGeo = new THREE.PlaneGeometry(15, 2.8)
    const gateSignMat = new THREE.MeshBasicMaterial({ map: gateTex, side: THREE.DoubleSide, color: new THREE.Color(1.4, 1.4, 1.4), toneMapped: false })
    const glowMat = new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, fog: false })
    return { g, washGeo, washMat, figGeo, figMat, body, bodyMat, canopy, canopyMat, stripes, signGeo, signMat, inside, insideMat, poleGeo, poleMat, mastGeo, coneGeo, coneMat, bulbGeo, bulbMat, gateRig, gateSignGeo, gateSignMat, gateTex, glowMat }
  }, [quality])
  const crowd = useRef()
  const parts = useRef([])
  const cones = useRef()
  const { size, viewport, invalidate } = useThree()
  // place the instances once (before the first frame that shows them)
  useLayoutEffect(() => {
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
    const [bodyM, canopyM, signM, insideM] = parts.current
    g.stalls.forEach((s, i) => {
      o.position.set(s.x, 0, s.z)
      o.rotation.set(0, s.yaw, 0)
      o.scale.setScalar(1)
      o.updateMatrix()
      bodyM?.setMatrixAt(i, o.matrix)
      canopyM?.setMatrixAt(i, o.matrix)
      canopyM?.setColorAt(i, c.copy(s.c).multiplyScalar(0.85))
      const p = g.at(s, 0, 3.55, 2.05)
      o.position.set(p.x, p.y, p.z)
      o.updateMatrix()
      signM?.setMatrixAt(i, o.matrix)
      const q = g.at(s, 0, 1.55, -1.32)
      o.position.set(q.x, q.y, q.z)
      o.updateMatrix()
      insideM?.setMatrixAt(i, o.matrix)
    })
    for (const m of parts.current) {
      if (!m) continue
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      m.computeBoundingSphere()
    }
    const pm = parts.current[4]
    if (pm) {
      g.poles.forEach((p, i) => {
        o.position.set(p.x, 0, p.z)
        o.rotation.set(0, 0, 0)
        o.updateMatrix()
        pm.setMatrixAt(i, o.matrix)
      })
      pm.instanceMatrix.needsUpdate = true
      pm.computeBoundingSphere()
    }
    const cm = cones.current
    if (cm) {
      // two lamps per mast, aimed down and in across the pitch
      MASTS.forEach(([mx, mz], i) => {
        for (let k = 0; k < 2; k++) {
          o.position.set(mx, 26.5, mz + (k ? 1.4 : -1.4))
          const aimX = -mx * 0.55
          const aimZ = mz + (k ? 18 : -18) - mz * 0.3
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
    res.coneMat.uniforms.uTime.value = t
    res.bulbMat.uniforms.uTime.value = t
    res.bulbMat.uniforms.uScale.value = size.height * viewport.dpr
    res.bulbMat.uniforms.uMin.value = 2.2 * viewport.dpr
    // the crowd catches the stage's colour
    res.figMat.color.setScalar(0.035).add(tint.copy(a).lerp(b, 0.5).multiplyScalar(0.13))
    res.glowMat.color.copy(a).lerp(b, 0.5).lerp(WARM, 0.3).multiplyScalar(0.2)
  })
  const { g } = res
  return (
    <group>
      <mesh geometry={res.washGeo} material={res.washMat} position={[0, 0.45, 0]} renderOrder={1} />
      <Stage quality={quality} clock={clock} />
      <group position={[STAGE_AT.x, 0, STAGE_AT.z]} rotation={[0, STAGE_YAW, 0]}>
        <instancedMesh ref={crowd} args={[res.figGeo, res.figMat, g.crowd.length]} />
      </group>
      <instancedMesh ref={(m) => { parts.current[0] = m }} args={[res.body, res.bodyMat, g.stalls.length]} />
      <instancedMesh ref={(m) => { parts.current[1] = m }} args={[res.canopy, res.canopyMat, g.stalls.length]} />
      <instancedMesh ref={(m) => { parts.current[2] = m }} args={[res.signGeo, res.signMat, g.stalls.length]} />
      <instancedMesh ref={(m) => { parts.current[3] = m }} args={[res.inside, res.insideMat, g.stalls.length]} renderOrder={2} />
      <instancedMesh ref={(m) => { parts.current[4] = m }} args={[res.poleGeo, res.poleMat, g.poles.length]} />
      <mesh geometry={res.mastGeo} material={res.poleMat} />
      <instancedMesh ref={cones} args={[res.coneGeo, res.coneMat, MASTS.length * 2]} frustumCulled={false} renderOrder={5} />
      <points geometry={res.bulbGeo} material={res.bulbMat} renderOrder={7} />
      <group position={[0, 0, 69]}>
        <mesh geometry={res.gateRig} material={res.poleMat} />
        <mesh geometry={res.gateSignGeo} material={res.gateSignMat} position={[0, 11.8, 0.6]} />
      </group>
      {/* the light of the show hanging in the haze over the field */}
      <sprite material={res.glowMat} position={[toField(0, 0).x, 34, toField(0, 0).z]} scale={[150, 110, 1]} renderOrder={-1} />
    </group>
  )
}

/* ───────────────────────────── fireworks ───────────────────────────── */

function Fireworks({ quality, clock, live }) {
  const BURSTS = quality === 'high' ? 8 : 5
  const n = quality === 'high' ? 220 : quality === 'medium' ? 150 : 120
  const res = useRes(() => {
    const R = rng(404)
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
        seed[k] = R()
      }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
    geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3))
    geo.setAttribute('aBurst', new THREE.BufferAttribute(burst, 1))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const sel = Array.from({ length: BURSTS - 1 }, (_, i) => `if (b == ${i + 1}) { start = uStart[${i + 1}]; origin = uOrigin[${i + 1}]; c = uColor[${i + 1}]; c2 = uColor2[${i + 1}]; }`).join('\n')
    const mat = additive({
      vertexShader: /* glsl */ `
        attribute vec3 aDir; attribute float aBurst; attribute float aSeed;
        uniform float uTime; uniform float uStart[${BURSTS}]; uniform vec3 uOrigin[${BURSTS}]; uniform vec3 uColor[${BURSTS}]; uniform vec3 uColor2[${BURSTS}];
        uniform float uScale; uniform float uMin;
        varying vec3 vC; varying float vA;
        void main() {
          int b = int(aBurst + 0.5);
          float start = uStart[0]; vec3 origin = uOrigin[0]; vec3 c = uColor[0]; vec3 c2 = uColor2[0];
          ${sel}
          float age = uTime - start;
          float rise = 1.1;
          vec3 base = vec3(origin.x, 0.0, origin.z);
          vec3 p = vec3(0.0, -9999.0, 0.0);
          float a = 0.0;
          float size = 0.0;
          if (age > 0.0 && age < rise) {
            float k = age / rise;
            p = mix(base, origin, 1.0 - (1.0 - k) * (1.0 - k));
            a = aSeed < 0.012 ? 1.0 : 0.0;
            size = 2.4;
            c = vec3(1.0, 0.8, 0.5);
          } else if (age >= rise && age < rise + 3.2) {
            float e = age - rise;
            float sp = 34.0 * (0.8 + 0.4 * aSeed);
            p = origin + aDir * sp * (1.0 - exp(-e * 2.0)) / 2.0 + vec3(0.0, -3.2 * e * e, 0.0);
            a = 1.0 - e / 3.2;
            a *= a;
            a *= e > 1.9 ? step(0.5, fract(aSeed * 31.0 + uTime * 9.0)) : 1.0;
            size = 2.6 * (1.0 - 0.4 * e / 3.2);
            c = mix(vec3(1.0, 0.95, 0.85), aSeed > 0.55 ? c2 : c, smoothstep(0.0, 0.12, e));
            a *= smoothstep(0.0, 0.08, e) * 0.85 + 0.15;
          }
          vC = c * 3.6;
          vA = a;
          vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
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
        uColor2: { value: Array.from({ length: BURSTS }, () => new THREE.Color()) },
        uScale: { value: 900 },
        uMin: { value: 1.5 },
      },
    })
    return { geo, mat }
  }, [BURSTS, n])
  const next = useRef({ at: 0, i: 0, frozen: false })
  const { size, viewport } = useThree()
  const sc = toField(0, 0)
  const shoot = (b, t, rnd) => {
    const u = res.mat.uniforms
    u.uStart.value[b] = t
    u.uOrigin.value[b].set(sc.x - 50 + rnd() * 100, 75 + rnd() * 45, sc.z - 30 + rnd() * 60)
    u.uColor.value[b].copy(SHOW[Math.floor(rnd() * SHOW.length)])
    u.uColor2.value[b].copy(rnd() < 0.5 ? u.uColor.value[b] : SHOW[Math.floor(rnd() * SHOW.length)])
  }
  useFrame(() => {
    const u = res.mat.uniforms
    const t = clock.current.t
    u.uTime.value = t
    u.uScale.value = size.height * viewport.dpr
    u.uMin.value = 1.5 * viewport.dpr
    const s = next.current
    if (!live) {
      // a still: three shells frozen mid-burst
      if (!s.frozen) {
        const R = rng(7)
        for (let b = 0; b < 3; b++) {
          shoot(b, 0, R)
          u.uStart.value[b] = t - (1.1 + 0.5 + b * 0.35)
        }
        s.frozen = true
      }
      return
    }
    if (t >= s.at) {
      shoot(s.i++ % BURSTS, t, Math.random)
      // volleys: mostly a shell a second, now and then a quick run of three
      s.at = t + (s.i % 7 < 3 ? 0.35 : 0.9 + Math.random() * 0.9)
    }
  })
  return <points geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={8} />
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
    const ang = live ? t * 0.06 : 0.3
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
 * One clock for the whole show. On medium/high (and without reduced motion) it asks the on-demand canvas for a
 * frame every 33 ms, but only while the pro-nite or the wheel is on screen; otherwise the map goes back to idle.
 * On low it holds a single moment, so the show costs nothing after the first frame.
 */
function useShowClock(live, spheres) {
  const { invalidate } = useThree()
  const clock = useRef({ t: 6, a: SHOW[0].clone(), b: SHOW[2].clone() })
  const pending = useRef(false)
  const alive = useRef(true)
  const frustum = useMemo(() => new THREE.Frustum(), [])
  const m = useMemo(() => new THREE.Matrix4(), [])
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  useFrame(({ camera, clock: c }) => {
    if (!live) return
    clock.current.t = c.elapsedTime
    m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(m)
    const seen = spheres.some((s) => frustum.intersectsSphere(s) && camera.position.distanceTo(s.center) < 6000)
    if (seen && !pending.current) {
      pending.current = true
      setTimeout(() => {
        pending.current = false
        if (alive.current) invalidate()
      }, 33)
    }
  }, -1)
  return clock
}

const FestNight = memo(function FestNight({ transform, quality }) {
  const live = !calm && quality !== 'low'
  const field = useMemo(() => transform.mapToModel(FIELD_ENU.e, FIELD_ENU.n), [transform])
  const wheel = useMemo(() => transform.mapToModel(WHEEL_ENU.e, WHEEL_ENU.n), [transform])
  const spheres = useMemo(
    () => [new THREE.Sphere(new THREE.Vector3(field.x, 40, field.z), 160), new THREE.Sphere(new THREE.Vector3(wheel.x, HUB, wheel.z), WR + 12)],
    [field, wheel],
  )
  const clock = useShowClock(live, spheres)
  // the wheel turns its face to the map's home view (from the east-south-east)
  return (
    <group>
      <group position={[field.x, 0, field.z]}>
        <Ground quality={quality} clock={clock} />
        <Fireworks quality={quality} clock={clock} live={live} />
      </group>
      <GiantWheel position={[wheel.x, 0, wheel.z]} yaw={1.15} clock={clock} live={live} />
    </group>
  )
})

export default FestNight
