import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Quality } from '../../lib/device'
import { prefersReducedMotion, aniso } from '../../lib/device'
import { PAL, mix, rgba, shade } from '../../lib/palette'
import { useScenes } from '../../lib/scenes'
import { stage } from '../../lib/store'
import { bulb } from '../dread'
import { useDisposable } from '../useDisposable'
import { weathered } from '../weathered'
import { NO_MIRROR, reflFrag, reflVert, STREAK_FADE } from './Outside'
import { OUTSIDE_LIGHT, seesOutside } from './Zone'
import { lure, lureAt, lureNow, PUDDLE_GLSL } from './puddles'
import { mulberry } from './ringArt'
import { GROUND_Y, OUT_Z, TENT_R } from './state'

/*
 * The fairground around the midway: the land itself out to the horizon, old lamp posts walking you to the
 * door, footprints in the mud, a dead Ferris wheel against the moon and the far skyline of rides nobody runs.
 *
 * Performance rules (the landing must not lose a frame): no new lights, every repeated thing instanced or
 * merged into one draw, glows additive and unlit, per-frame work at 30 Hz or less, lighter on 'low'.
 */

const calm = typeof window !== 'undefined' && prefersReducedMotion()
const IRON = shade(PAL.bg, 1.6)

function v3(hex: string, k = 1) {
  const c = new THREE.Color(hex).multiplyScalar(k)
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`
}

/* ────────────────────────────── the lure: scroll sends light to the tent ────────────────────────────── */

/** Listens for scroll gestures and scene changes and starts a ripple down the festoons (see puddles.ts). */
export function Lure() {
  useEffect(() => {
    if (calm) return
    const fire = () => {
      const now = lureNow()
      if (now - lure.t0 > 0.9) lure.t0 = now
    }
    const wheel = (e: WheelEvent) => Math.abs(e.deltaY) > 4 && fire()
    const key = (e: KeyboardEvent) => ['ArrowDown', 'PageDown', ' ', 'ArrowUp', 'PageUp'].includes(e.key) && fire()
    let ty = 0
    const ts = (e: TouchEvent) => (ty = e.touches[0]?.clientY ?? 0)
    const tm = (e: TouchEvent) => Math.abs((e.touches[0]?.clientY ?? 0) - ty) > 24 && fire()
    window.addEventListener('wheel', wheel, { passive: true })
    window.addEventListener('keydown', key)
    window.addEventListener('touchstart', ts, { passive: true })
    window.addEventListener('touchmove', tm, { passive: true })
    const unsub = useScenes.subscribe((s, p) => s.scene !== p.scene && fire())
    // once on arrival, so the lights show you the way before you have touched anything
    const first = window.setTimeout(fire, 1800)
    return () => {
      window.removeEventListener('wheel', wheel)
      window.removeEventListener('keydown', key)
      window.removeEventListener('touchstart', ts)
      window.removeEventListener('touchmove', tm)
      unsub()
      window.clearTimeout(first)
    }
  }, [])
  return null
}

/* ────────────────────────────── the land: out to the horizon ────────────────────────────── */

/** Dark fields around the avenue and the tent, fading into the horizon; holes where the avenue and the tent are. */
export function FarField() {
  const res = useDisposable(() => {
    // the land with one hole cut out of it: the avenue's own ground and the tent, as a single outline (no
    // per-pixel discard, so the depth test can still throw away what the avenue covers)
    const shape = new THREE.Shape()
    const H = 900
    // shape space is (x, -z)
    shape.moveTo(-H, -(60 - H))
    shape.lineTo(H, -(60 - H))
    shape.lineTo(H, -(60 + H))
    shape.lineTo(-H, -(60 + H))
    shape.closePath()
    const AX = 54.5
    const AZ0 = 74
    const AZ1 = 229
    const R = TENT_R + 0.2
    const cut = Math.sqrt(R * R - AZ0 * AZ0)
    const hole = new THREE.Path()
    hole.moveTo(-AX, -AZ1)
    hole.lineTo(AX, -AZ1)
    hole.lineTo(AX, -AZ0)
    hole.lineTo(cut, -AZ0)
    // round the back of the tent, the long way
    const a0 = Math.atan2(-AZ0, cut)
    const a1 = Math.atan2(-AZ0, -cut)
    for (let i = 1; i < 64; i++) {
      const a = a0 + ((a1 + Math.PI * 2 - a0) % (Math.PI * 2)) * (i / 64)
      hole.lineTo(Math.cos(a) * R, Math.sin(a) * R)
    }
    hole.lineTo(-cut, -AZ0)
    hole.lineTo(-AX, -AZ0)
    hole.closePath()
    shape.holes.push(hole)
    const geo = new THREE.ShapeGeometry(shape, 1).rotateX(-Math.PI / 2)
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW;
        ${PUDDLE_GLSL}
        void main() {
          // flat and cheap: it is all far away and nearly black; a slow swell so it is not a dead plane
          float n = 0.5 + 0.25 * sin(vW.x * 0.031 + sin(vW.z * 0.023) * 2.0) + 0.25 * sin(vW.z * 0.047 + vW.x * 0.011);
          vec3 col = ${v3(mix(PAL.bg, PAL.surface, 0.5), 0.55)} * (0.7 + 0.6 * n);
          float d = length(vW.xz - cameraPosition.xz);
          col = mix(col, ${v3(mix(PAL.fill, PAL.lightHalo, 0.35), 0.012)}, smoothstep(120.0, 560.0, d));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      fog: false,
    })
    return { geo, mat }
  })
  return <mesh geometry={res.geo} material={res.mat} position={[0, GROUND_Y - 0.04, 0]} />
}

/* ────────────────────────────── footprints in the mud ────────────────────────────── */

function printTexture(kind: 'boot' | 'clown') {
  const W = 128
  const H = 256
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  const rnd = mulberry(kind === 'boot' ? 3 : 9)
  x.fillStyle = '#fff'
  if (kind === 'boot') {
    // sole and heel, pressed in: a dark fill with a rim of pushed-up mud
    x.beginPath()
    x.ellipse(W / 2, H * 0.32, W * 0.3, H * 0.24, 0, 0, Math.PI * 2)
    x.fill()
    x.beginPath()
    x.ellipse(W / 2, H * 0.78, W * 0.24, H * 0.14, 0, 0, Math.PI * 2)
    x.fill()
    // tread
    x.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 9; i++) {
      x.fillStyle = 'rgba(0,0,0,0.55)'
      x.fillRect(W * 0.22, H * (0.13 + i * 0.045), W * 0.56, H * 0.014)
    }
    for (let i = 0; i < 4; i++) x.fillRect(W * 0.3, H * (0.7 + i * 0.045), W * 0.4, H * 0.012)
  } else {
    // a long, round-toed clown shoe: far too big for whoever wore it
    x.beginPath()
    x.ellipse(W / 2, H * 0.36, W * 0.44, H * 0.34, 0, 0, Math.PI * 2)
    x.fill()
    x.beginPath()
    x.ellipse(W / 2, H * 0.82, W * 0.26, H * 0.13, 0, 0, Math.PI * 2)
    x.fill()
  }
  // crumbs of mud breaking the edge
  x.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 260; i++) {
    x.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.6})`
    const s = 2 + rnd() * 6
    x.fillRect(rnd() * W, rnd() * H, s, s)
  }
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = aniso(4)
  return t
}

interface Step {
  x: number
  z: number
  a: number
  s: number
}

/** a walk: alternating feet along a wandering line from a to b */
function walk(ax: number, az: number, bx: number, bz: number, stride: number, gait: number, seed: number, scale: number): Step[] {
  const rnd = mulberry(seed)
  const len = Math.hypot(bx - ax, bz - az)
  const n = Math.floor(len / stride)
  const out: Step[] = []
  for (let i = 0; i < n; i++) {
    const t = i / n
    const wob = Math.sin(t * 9 + seed) * 0.35
    const cx = ax + (bx - ax) * t + wob
    const cz = az + (bz - az) * t
    const a = Math.atan2(bx - ax, bz - az) + (rnd() - 0.5) * 0.25
    const side = i % 2 ? 1 : -1
    out.push({ x: cx + Math.cos(a) * gait * side, z: cz - Math.sin(a) * gait * side, a, s: scale * (0.92 + rnd() * 0.16) })
  }
  return out
}

/** Footprints: someone walked in, someone walked back out, and something in clown shoes crossed and stopped. */
export function Footprints() {
  const res = useDisposable(() => {
    const trails = {
      boot: [...walk(0.9, OUT_Z - 3, 0.3, TENT_R + 3, 0.8, 0.16, 4, 1), ...walk(-1.6, TENT_R + 8, -2.6, OUT_Z - 26, 0.86, 0.17, 11, 1.05)],
      // in from the dark beside the banners, across the road, and then nothing
      clown: walk(9.5, OUT_Z - 14, 0.6, OUT_Z - 44, 1.0, 0.24, 7, 1),
    }
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    const mk = (kind: 'boot' | 'clown') =>
      new THREE.MeshBasicMaterial({
        color: shade(PAL.bg, 0.6),
        alphaMap: printTexture(kind),
        transparent: true,
        opacity: kind === 'boot' ? 0.75 : 0.85,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    return { trails, geo, boot: mk('boot'), clown: mk('clown') }
  })
  const boot = useRef<THREE.InstancedMesh>(null)
  const clown = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    const fill = (m: THREE.InstancedMesh | null, steps: Step[], w: number, l: number) => {
      if (!m) return
      steps.forEach((s, i) => {
        o.position.set(s.x, GROUND_Y + 0.015, s.z)
        o.rotation.set(0, s.a + Math.PI, 0)
        o.scale.set(w * s.s, 1, l * s.s)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      })
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
    fill(boot.current, res.trails.boot, 0.13, 0.3)
    fill(clown.current, res.trails.clown, 0.24, 0.52)
  }, [res])
  return (
    <group>
      <instancedMesh ref={boot} args={[res.geo, res.boot, res.trails.boot.length]} renderOrder={1} userData={NO_MIRROR} />
      <instancedMesh ref={clown} args={[res.geo, res.clown, res.trails.clown.length]} renderOrder={1} userData={NO_MIRROR} />
    </group>
  )
}

/* ────────────────────────────── lamp posts to the door ────────────────────────────── */

const LAMPS: [number, number][] = [
  [-5.4, 146],
  [5.6, 138],
  [-5.4, 130],
  [5.6, 122],
  [-5.4, 114],
  [5.6, 106],
  [-5.4, 98],
  [5.6, 90],
]
const LAMP_H = 4.45

/** One old cast-iron lamp post, base at the origin, as a single geometry. */
function lampGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const at = (g: THREE.BufferGeometry, y: number) => parts.push(g.translate(0, y, 0))
  at(new THREE.CylinderGeometry(0.2, 0.28, 0.5, 8), 0.25)
  at(new THREE.CylinderGeometry(0.13, 0.2, 0.35, 8), 0.65)
  at(new THREE.CylinderGeometry(0.06, 0.09, 3.3, 8), 2.4)
  at(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 8), 4.08)
  // the lamplighter's ladder bar
  at(new THREE.BoxGeometry(0.62, 0.04, 0.04), 3.62)
  // the lantern: base plate, four corner posts, a hipped roof and a finial
  at(new THREE.BoxGeometry(0.42, 0.04, 0.42), 4.15)
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    parts.push(new THREE.BoxGeometry(0.03, 0.56, 0.03).translate(sx * 0.18, LAMP_H, sz * 0.18))
  at(new THREE.ConeGeometry(0.33, 0.3, 4).rotateY(Math.PI / 4), 4.88)
  at(new THREE.SphereGeometry(0.05, 6, 4), 5.06)
  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!
}

/** Old lamp posts down both sides, staggered, leading you to the door. Glass glows; no real lights. */
export function LampPosts({ quality }: { quality: Quality }) {
  // on the weakest tier only the posts and their glass: no pools, no reflections
  const rich = quality !== 'low'
  const res = useDisposable(() => {
    const one = lampGeometry()
    const posts = mergeGeometries(
      LAMPS.map(([x, z], i) => {
        const g = one.clone()
        // they have settled into the mud, each at its own angle
        g.rotateZ(((i * 37) % 7) * 0.008 - 0.024)
        g.rotateY(i * 0.7)
        return g.translate(x, GROUND_Y, z)
      }),
    )!
    const postMat = weathered(new THREE.MeshStandardMaterial({ color: IRON, roughness: 0.6, metalness: 0.5 }), { scale: 0.4, mottle: 0.5, chips: 0.18, under: '#4a2a18' })
    const glassGeo = new THREE.BoxGeometry(0.33, 0.5, 0.33)
    const glassMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    // light pooled on the mud under each lamp, stronger where it is wet
    const poolGeo = new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2)
    const poolMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vW; varying vec3 vC;
        void main(){
          vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
          #ifdef USE_INSTANCING_COLOR
            vC = instanceColor;
          #else
            vC = vec3(1.0);
          #endif
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vW; varying vec3 vC;
        void main(){
          float r = length(vUv - 0.5) * 2.0;
          float a = exp(-r * r * 4.0) * (1.0 - smoothstep(0.8, 1.0, r));
          gl_FragColor = vec4(vC * a * 0.025, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    const reflGeo = new THREE.PlaneGeometry(1, 1)
    const reflMat = new THREE.ShaderMaterial({
      vertexShader: reflVert,
      fragmentShader: reflFrag,
      uniforms: { uGround: { value: GROUND_Y }, uK: { value: 0.05 }, uWater: { value: 0.8 }, uFade: STREAK_FADE },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    return { posts, postMat, glassGeo, glassMat, poolGeo, poolMat, reflGeo, reflMat }
  })
  const glass = useRef<THREE.InstancedMesh>(null)
  const pool = useRef<THREE.InstancedMesh>(null)
  const refl = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    LAMPS.forEach(([x, z], i) => {
      o.position.set(x, GROUND_Y + LAMP_H, z)
      o.updateMatrix()
      glass.current?.setMatrixAt(i, o.matrix)
      refl.current?.setMatrixAt(i, o.matrix)
      glass.current?.setColorAt(i, new THREE.Color(0, 0, 0))
      o.position.set(x, GROUND_Y + 0.03, z)
      o.updateMatrix()
      pool.current?.setMatrixAt(i, o.matrix)
      pool.current?.setColorAt(i, new THREE.Color(0, 0, 0))
    })
    for (const m of [glass.current, pool.current, refl.current]) if (m) m.instanceMatrix.needsUpdate = true
    if (refl.current && glass.current) refl.current.instanceColor = glass.current.instanceColor
  }, [res])
  const col = useMemo(() => new THREE.Color(), [])
  const warm = useMemo(() => new THREE.Color(PAL.lightCore).lerp(new THREE.Color(PAL.lightHalo), 0.55), [])
  const last = useRef(-1)
  useFrame(({ clock, camera }) => {
    if (!seesOutside(camera)) return
    const t = clock.elapsedTime
    if (t - last.current < 1 / 30) return
    last.current = t
    const g = glass.current
    const p = pool.current
    if (!g?.instanceColor) return
    const now = lureNow()
    const L = (0.2 + 0.8 * stage.lights) * (0.4 + 0.6 * stage.flicker)
    LAMPS.forEach(([, z], i) => {
      // gas mantles: mostly steady, one stutters, one is dead until the lure passes
      let k = i === 5 ? 0.04 : i === 2 ? (Math.sin(t * 23) > 0.6 || Math.sin(t * 1.7) > 0 ? 1 : 0.15) : 0.85 + 0.15 * bulb(i * 13 + 5, t, 0)
      k += 2.2 * lureAt(z, now, OUT_Z + 2, TENT_R)
      k *= L
      g.setColorAt(i, col.copy(warm).multiplyScalar(k * 3.2))
      p?.setColorAt(i, col.copy(warm).multiplyScalar(k))
    })
    g.instanceColor.needsUpdate = true
    if (p?.instanceColor) p.instanceColor.needsUpdate = true
  })
  return (
    <group>
      <mesh geometry={res.posts} material={res.postMat} />
      <instancedMesh ref={glass} args={[res.glassGeo, res.glassMat, LAMPS.length]} />
      {rich && <instancedMesh ref={pool} args={[res.poolGeo, res.poolMat, LAMPS.length]} renderOrder={1} userData={NO_MIRROR} />}
      {rich && <instancedMesh ref={refl} args={[res.reflGeo, res.reflMat, LAMPS.length]} frustumCulled={false} renderOrder={1} userData={NO_MIRROR} />}
    </group>
  )
}

/* ────────────────────────────── the dead Ferris wheel ────────────────────────────── */

const WHEEL = { x: 86, z: 20, hub: 34, r: 29, yaw: -0.42, cabins: 16, spokes: 16 }
const FACE = 1.9

/** The wheel itself (rims, spokes, bracing), centred on its hub, axis along z. Bold enough to read at 150 m. */
function wheelGeometry() {
  const { r } = WHEEL
  const parts: THREE.BufferGeometry[] = []
  // a cylinder from a to b (in the wheel's plane, at depth z)
  const bar = (ax: number, ay: number, bx: number, by: number, z: number, w: number, sides = 4) => {
    const len = Math.hypot(bx - ax, by - ay)
    const g = new THREE.CylinderGeometry(w, w, len, sides)
    g.rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2)
    return g.translate((ax + bx) / 2, (ay + by) / 2, z)
  }
  for (const z of [-FACE, FACE]) {
    parts.push(new THREE.TorusGeometry(r, 0.5, 6, 128).translate(0, 0, z))
    parts.push(new THREE.TorusGeometry(r * 0.86, 0.26, 5, 112).translate(0, 0, z))
    parts.push(new THREE.TorusGeometry(r * 0.42, 0.22, 5, 64).translate(0, 0, z))
    parts.push(new THREE.TorusGeometry(2.6, 0.6, 6, 24).translate(0, 0, z))
    const n = WHEEL.spokes
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const a2 = ((i + 1) / n) * Math.PI * 2
      // the radial spoke
      parts.push(bar(Math.cos(a) * 2.6, Math.sin(a) * 2.6, Math.cos(a) * r, Math.sin(a) * r, z, 0.2))
      // tangent bracing: a star between the hub ring and the inner ring, and a lattice between the rims
      parts.push(bar(Math.cos(a) * 2.6, Math.sin(a) * 2.6, Math.cos(a2) * r * 0.42, Math.sin(a2) * r * 0.42, z, 0.12))
      parts.push(bar(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, Math.cos(a2) * r, Math.sin(a2) * r, z, 0.11))
      parts.push(bar(Math.cos(a2) * r * 0.86, Math.sin(a2) * r * 0.86, Math.cos(a) * r, Math.sin(a) * r, z, 0.11))
    }
  }
  // the axle and the cross-members tying the two faces together
  parts.push(new THREE.CylinderGeometry(0.9, 0.9, FACE * 2 + 2.4, 12).rotateX(Math.PI / 2))
  for (let i = 0; i < WHEEL.cabins; i++) {
    const a = (i / WHEEL.cabins) * Math.PI * 2
    parts.push(new THREE.CylinderGeometry(0.16, 0.16, FACE * 2 + 0.4, 4).rotateX(Math.PI / 2).translate(Math.cos(a) * r, Math.sin(a) * r, 0))
  }
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => (p.deleteAttribute('uv'), p)))!
}

/** The A-frame legs, from the ground to the hub, either side. */
function standGeometry() {
  const { hub } = WHEEL
  const parts: THREE.BufferGeometry[] = []
  const leg = (x0: number, z0: number, x1: number, y1: number, z1: number, w: number) => {
    const a = new THREE.Vector3(x0, 0, z0)
    const b = new THREE.Vector3(x1, y1, z1)
    const len = a.distanceTo(b)
    const g = new THREE.CylinderGeometry(w * 0.7, w, len, 6)
    g.translate(0, len / 2, 0)
    g.applyMatrix4(new THREE.Matrix4().lookAt(new THREE.Vector3(), b.clone().sub(a), new THREE.Vector3(0, 0, 1)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)))
    g.translate(a.x, a.y, a.z)
    parts.push(g)
  }
  for (const z of [-3.4, 3.4]) {
    leg(-14, z * 2.2, 0, hub, z, 0.7)
    leg(14, z * 2.2, 0, hub, z, 0.7)
    // cross bracing up each A, and a diagonal X in each bay
    let prevW = 14
    let prevH = 0
    for (const h of [0.25, 0.5, 0.72]) {
      const w = 14 * (1 - h)
      parts.push(new THREE.BoxGeometry(w * 2, 0.35, 0.35).translate(0, hub * h, z * (2.2 - 1.2 * h)))
      for (const s of [-1, 1]) {
        const ax = s * prevW
        const ay = hub * prevH
        const bx = 0
        const by = hub * h
        const len = Math.hypot(bx - ax, by - ay)
        parts.push(new THREE.CylinderGeometry(0.12, 0.12, len, 4).rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2).translate((ax + bx) / 2, (ay + by) / 2, z * (2.2 - 1.2 * (h + prevH) / 2)))
      }
      prevW = w
      prevH = h
    }
  }
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => (p.deleteAttribute('uv'), p)))!
}

/**
 * Where you board: the loading deck, its steps and the ticket booth, at the foot of the legs.
 *
 * This was four boxes merged into the ironwork - a bare slab, one box standing in for a flight of steps, and
 * a sealed cube with a pyramid on top for the booth. From 150 m that was all anyone could resolve. Explore
 * mode walks you right up to it, so it is built now: a planked deck on a fascia, three real treads, a railing
 * round the sides you do not board from, and a booth with an actual serving window, a counter and a sign.
 *
 * Two groups, so the timber and the metal can be different materials: `deck` is painted boards, `iron` is the
 * railings and the tin roof. Both are merged, so the whole base is two draws.
 */
function platformGeometry() {
  const wood: THREE.BufferGeometry[] = []
  const iron: THREE.BufferGeometry[] = []
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z)
  /*
   * The deck. The skirt is the part you actually stand in front of, so it is boarded vertically round all
   * four sides rather than left as one flat plane - a bare 13 m face reads as a slab however it is lit. The
   * core behind the boards is inset so only the boards catch the light.
   */
  wood.push(box(12.76, 1.25, 9.76, 0, 0.625, 0))
  const skirt = (n: number, span: number, along: 'x' | 'z', at: number) => {
    const w = span / n
    for (let i = 0; i < n; i++) {
      const p = -span / 2 + w * (i + 0.5)
      // every third board sits a little proud, so the seams catch a shadow
      const t = 0.12 + (i % 3 === 0 ? 0.05 : 0)
      wood.push(along === 'x' ? box(w - 0.05, 1.25, t, p, 0.625, at) : box(t, 1.25, w - 0.05, at, 0.625, p))
    }
  }
  for (const s of [-1, 1]) skirt(13, 13, 'x', s * 4.94)
  for (const s of [-1, 1]) skirt(10, 10, 'z', s * 6.44)
  const PLANKS = 10
  for (let i = 0; i < PLANKS; i++) {
    const w = 13.4 / PLANKS
    wood.push(box(w - 0.06, 0.18, 10.4, -13.4 / 2 + w * (i + 0.5), 1.31, 0))
  }
  // three treads down to the ground, where there used to be one box
  for (let i = 0; i < 3; i++) {
    const y = 1.4 - (i + 1) * (1.4 / 3)
    wood.push(box(5, 1.4 / 3, 1.1, 0, y + 1.4 / 6, 5.6 + i * 1.1))
  }
  // a railing round the back and the two ends; the front and the steps stay open so you can board
  const post = (x: number, z: number) => iron.push(new THREE.CylinderGeometry(0.075, 0.075, 1.15, 6).translate(x, 1.98, z))
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0)
    for (const y of [2.0, 2.48]) {
      const g = new THREE.CylinderGeometry(0.055, 0.055, len, 5).rotateZ(Math.PI / 2).rotateY(-Math.atan2(z1 - z0, x1 - x0))
      iron.push(g.translate((x0 + x1) / 2, y, (z0 + z1) / 2))
    }
  }
  for (let i = 0; i <= 4; i++) post(-6.3 + (12.6 * i) / 4, -4.8)
  for (const sx of [-6.3, 6.3]) for (let i = 0; i <= 3; i++) post(sx, -4.8 + (9.6 * i) / 3)
  rail(-6.3, -4.8, 6.3, -4.8)
  for (const sx of [-6.3, 6.3]) rail(sx, -4.8, sx, 4.8)
  /*
   * The booth, beside the deck on the ground. Built as walls rather than a solid block so the window is a
   * real hole: a solid front below the counter, a lintel above it, and the gap between the two is the window.
   */
  const BX = 9
  const BZ = 4
  wood.push(box(0.25, 3.4, 3, BX + 1.875, 1.7, BZ))
  for (const s of [-1, 1]) wood.push(box(4, 3.4, 0.25, BX, 1.7, BZ + s * 1.375))
  wood.push(box(0.25, 2.0, 3, BX - 1.875, 1.0, BZ))
  wood.push(box(0.25, 0.8, 3, BX - 1.875, 3.0, BZ))
  // the counter you are served over, and the board above it
  wood.push(box(1.0, 0.14, 2.7, BX - 2.3, 2.07, BZ))
  wood.push(box(0.12, 0.8, 2.7, BX - 1.95, 3.9, BZ))
  // a tin roof with an eave over the counter
  iron.push(new THREE.ConeGeometry(3.3, 1.5, 4).rotateY(Math.PI / 4).translate(BX, 4.25, BZ))
  iron.push(new THREE.ConeGeometry(3.5, 0.26, 4).rotateY(Math.PI / 4).translate(BX, 3.5, BZ))
  const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => (p.deleteAttribute('uv'), p)))!
  return { deck: merge(wood), rail: merge(iron) }
}

function cabinGeometry() {
  const parts: THREE.BufferGeometry[] = [
    // hanger, a domed roof, the open car and its floor
    new THREE.CylinderGeometry(0.1, 0.1, 1.6, 4).translate(0, -0.8, 0),
    new THREE.SphereGeometry(1.8, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, -2.0, 0),
    new THREE.CylinderGeometry(1.5, 1.2, 1.6, 8, 1, true).translate(0, -3.9, 0),
    new THREE.CylinderGeometry(1.2, 1.2, 0.16, 8).translate(0, -4.7, 0),
  ]
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    parts.push(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 3).translate(Math.cos(a) * 1.55, -2.6, Math.sin(a) * 1.55))
  }
  return mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => (p.deleteAttribute('uv'), p)))!
}

/**
 * The wheel's lights, one draw: a tube of light up every spoke and round both rims. `aR` is the distance from
 * the hub (0..1), `aA` the angle round the wheel, `aS` the spoke's index (-1 on the rims).
 */
function neonGeometry() {
  const { r } = WHEEL
  const pos: number[] = []
  const ar: number[] = []
  const aa: number[] = []
  const as: number[] = []
  const across: number[] = []
  const quad = (p: THREE.Vector2[], z: number, rr: number[], ang: number[], s: number) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(p[k].x, p[k].y, z)
      ar.push(rr[k])
      aa.push(ang[k])
      as.push(s)
      across.push(k === 0 || k === 1 ? -1 : 1)
    }
  }
  const w = 0.55
  const n = WHEEL.spokes
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const d = new THREE.Vector2(Math.cos(a), Math.sin(a))
    const t = new THREE.Vector2(-d.y, d.x).multiplyScalar(w / 2)
    const r0 = 3.4
    const r1 = r - 0.8
    const steps = 10
    for (let k = 0; k < steps; k++) {
      const u0 = r0 + ((r1 - r0) * k) / steps
      const u1 = r0 + ((r1 - r0) * (k + 1)) / steps
      const p0 = d.clone().multiplyScalar(u0)
      const p1 = d.clone().multiplyScalar(u1)
      quad([p0.clone().sub(t), p1.clone().sub(t), p1.clone().add(t), p0.clone().add(t)], FACE + 0.55, [u0 / r, u1 / r, u1 / r, u0 / r], [a, a, a, a], i)
    }
  }
  // the rims: the outer one and the inner one
  for (const [rr, ww] of [
    [r, 0.75],
    [r * 0.86, 0.5],
  ] as const) {
    const seg = 160
    for (let k = 0; k < seg; k++) {
      const a0 = (k / seg) * Math.PI * 2
      const a1 = ((k + 1) / seg) * Math.PI * 2
      const at = (a: number, rad: number) => new THREE.Vector2(Math.cos(a) * rad, Math.sin(a) * rad)
      quad([at(a0, rr - ww / 2), at(a1, rr - ww / 2), at(a1, rr + ww / 2), at(a0, rr + ww / 2)], FACE + 0.6, [rr / r, rr / r, rr / r, rr / r], [a0, a1, a1, a0], -1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 1))
  g.setAttribute('aA', new THREE.Float32BufferAttribute(aa, 1))
  g.setAttribute('aS', new THREE.Float32BufferAttribute(as, 1))
  g.setAttribute('aX', new THREE.Float32BufferAttribute(across, 1))
  return g
}

const neonVert = /* glsl */ `
  attribute float aR; attribute float aA; attribute float aS; attribute float aX;
  varying float vR; varying float vA; varying float vS; varying float vX;
  void main() {
    vR = aR; vA = aA; vS = aS; vX = aX;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const neonFrag = /* glsl */ `
  uniform float uTime;
  uniform float uOn;
  uniform vec3 uWarm;
  uniform vec3 uRed;
  varying float vR; varying float vA; varying float vS; varying float vX;
  float h1(float n) { return fract(sin(n * 91.7) * 43758.5453); }
  void main() {
    // a soft tube: bright core, falling off to the edges
    float core = exp(-vX * vX * 3.0);
    float k;
    vec3 c;
    if (vS >= 0.0) {
      // spokes: a pulse of light climbs out from the hub every few seconds; some spokes are dead, one stutters.
      // The spoke's number arrives interpolated (3.0 here, 2.99999 there): round it before hashing it, or every
      // pixel draws its own random answer and the spoke glitters
      float id = floor(vS + 0.5);
      float dead = step(h1(id * 3.7 + 1.0), 0.22);
      float stutter = step(0.5, h1(id)) * step(0.82, h1(id + floor(uTime * 9.0)));
      float pulse = exp(-pow(vR - fract(uTime * 0.22 + step(0.5, mod(id, 2.0)) * 0.5), 2.0) * 70.0);
      k = (0.32 + 1.8 * pulse) * (1.0 - dead * 0.9) * (1.0 - stutter * 0.85);
      c = mod(id, 4.0) < 0.5 ? uRed : uWarm;
    } else {
      // rims: dashes chasing round, a long dead arc where the wiring burnt out
      float seg = vA * 72.0 / 6.2831853;
      // anti-aliased against the dash's own screen size: far off, hard steps sparkle along the rim
      float f = fract(seg - uTime * 1.2);
      float aw = max(fwidth(seg), 1e-4);
      float dash = clamp(min(f - 0.45, 1.0 - f) / aw + 0.5, 0.0, 1.0);
      dash = mix(dash, 0.55, smoothstep(0.25, 0.6, aw));
      float arc = smoothstep(0.0, 0.08, abs(fract(vA / 6.2831853 + 0.15) - 0.5) - 0.12);
      float flick = 0.85 + 0.15 * sin(uTime * 23.0 + vA * 9.0);
      k = (0.25 + 0.9 * dash) * arc * flick * (vR > 0.95 ? 1.0 : 0.55);
      c = vR > 0.95 ? uWarm : uRed;
    }
    gl_FragColor = vec4(c * k * core * uOn, 1.0);
  }
`

/** Huge against the moon on the right, turning very slowly; its lights half dead, three cabins lit, one swinging. */
export function FerrisWheel({ quality }: { quality: Quality }) {
  const res = useDisposable(() => {
    /*
     * This used to be unlit: it was only ever seen at 150 m, backlit by the moon, so a silhouette was both
     * honest and cheap. Explore mode put the player underneath it, where flat shading turned all the rim,
     * spoke and lattice detail into one papery cut-out. It is lit and weathered ironwork now - three draws,
     * so the light uploads are affordable - and stays a cheap silhouette on low.
     */
    const lit = quality !== 'low'
    const iron = lit
      ? weathered(new THREE.MeshStandardMaterial({ color: IRON, roughness: 0.66, metalness: 0.5 }), { scale: 0.45, mottle: 0.55, chips: 0.22, under: '#4a2a18' })
      : new THREE.MeshBasicMaterial({ color: shade(IRON, 0.6) })
    const wheel = wheelGeometry()
    const stand = standGeometry()
    const { deck, rail } = platformGeometry()
    /*
     * The deck and the booth are painted boards, scuffed where the crowd boards: coarser grain than the iron,
     * and bare timber showing through where the paint has gone. Painted from the tent's PALE stripe, not the
     * dark one the cabins use - canvasA at night put the whole base in shadow as one black slab, which is the
     * flatness this was meant to cure. Pale boards also set the ironwork against them instead of merging.
     */
    const timber = lit
      ? weathered(new THREE.MeshStandardMaterial({ color: shade(PAL.canvasB, 0.52), roughness: 0.88, metalness: 0.02 }), { scale: 1.1, mottle: 0.6, chips: 0.3, under: '#2e1d12' })
      : new THREE.MeshBasicMaterial({ color: shade(PAL.canvasB, 0.34) })
    const cabin = cabinGeometry()
    const cabinMat = lit
      ? weathered(new THREE.MeshStandardMaterial({ color: PAL.canvasA, roughness: 0.8, metalness: 0.06, side: THREE.DoubleSide }), { scale: 0.8, mottle: 0.5, chips: 0.16, under: '#3a2416' })
      : new THREE.MeshBasicMaterial({ color: shade(PAL.canvasA, 0.16), side: THREE.DoubleSide })
    // the lit cabins: a lamp inside the car, seen through the open sides
    const glowGeo = new THREE.SphereGeometry(1.15, 8, 6).scale(1, 0.7, 1).translate(0, -2.65, 0)
    // the visible bulb at each base lamp, so the light has a source you can see
    const bulbGeo = new THREE.SphereGeometry(0.17, 6, 5)
    const glowMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    const neon = neonGeometry()
    const neonMat = new THREE.ShaderMaterial({
      vertexShader: neonVert,
      fragmentShader: neonFrag,
      uniforms: { uTime: { value: 0 }, uOn: { value: 1 }, uWarm: { value: new THREE.Color() }, uRed: { value: new THREE.Color(PAL.signal) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    })
    // a faint halo of the wheel's own light in the haze round the hub
    const haloGeo = new THREE.PlaneGeometry(WHEEL.r * 2.9, WHEEL.r * 2.9)
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uC; varying vec2 vUv;
        void main(){
          float d = length(vUv - 0.5) * 2.9;
          float ring = exp(-pow(d - 1.0, 2.0) * 18.0) * 0.55 + exp(-d * d * 2.2) * 0.35;
          gl_FragColor = vec4(uC * ring * 0.16, 1.0);
        }`,
      uniforms: { uC: { value: new THREE.Color() } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    return { iron, wheel, stand, deck, rail, timber, cabin, cabinMat, glowGeo, bulbGeo, glowMat, neon, neonMat, haloGeo, haloMat }
  })
  const spin = useRef<THREE.Group>(null)
  const cabins = useRef<THREE.InstancedMesh>(null)
  const glows = useRef<THREE.InstancedMesh>(null)
  const boothLamp = useRef<THREE.PointLight>(null)
  const deckLamp = useRef<THREE.PointLight>(null)
  const LIT = useMemo(() => new Set([2, 7, 12]), [])
  const SWING = 9
  useLayoutEffect(() => {
    glows.current?.setColorAt(0, new THREE.Color(0, 0, 0))
  }, [res])
  const o = useMemo(() => new THREE.Object3D(), [])
  const col = useMemo(() => new THREE.Color(), [])
  const warm = useMemo(() => new THREE.Color(PAL.lightCore).lerp(new THREE.Color(PAL.lightHalo), 0.6), [])
  const red = useMemo(() => new THREE.Color(PAL.signal), [])
  const last = useRef(-1)
  useFrame(({ clock, camera }) => {
    if (!seesOutside(camera)) return
    const t = clock.elapsedTime
    if (t - last.current < 1 / 30) return
    last.current = t
    const ang = calm ? 0.4 : t * 0.018
    if (spin.current) spin.current.rotation.z = ang
    const on = 0.4 + 0.6 * stage.lights
    const nu = res.neonMat.uniforms
    nu.uTime.value = calm ? 3 : t
    // the lure reaches out here too: the whole wheel surges for a moment
    const lureAge = lureNow() - lure.t0
    const surge = lureAge > 0.6 && lureAge < 2.2 ? Math.sin(((lureAge - 0.6) / 1.6) * Math.PI) : 0
    nu.uOn.value = on * (1.6 + 1.4 * surge)
    nu.uWarm.value.copy(warm)
    res.haloMat.uniforms.uC.value.copy(warm).multiplyScalar(on * (1 + surge))
    /*
     * The base lamps. Everything down here used to be lit by the moon alone (0.16 of a directional, from
     * Outside), so the deck, the steps and the booth shaded almost identically whatever shape they were:
     * relief needs a light near it to cast anything. A ticket booth has a bulb over its counter, so these
     * are that - one at the window, one slung under the hub - and they ride the same dimmer as the neon.
     * They sit at z 20, well short of the z > TENT_R - 6 that useGroundLights collects, so the avenue's own
     * two point lights keep their slots in the lean ground shader.
     */
    const bl = boothLamp.current
    const dl = deckLamp.current
    if (bl) bl.intensity = 92 * on * (1 + surge * 0.7) * (0.94 + 0.06 * Math.sin(t * 11 + 1.3))
    if (dl) dl.intensity = 46 * on * (1 + surge * 0.7)
    const c = cabins.current
    const g = glows.current
    if (!c || !g) return
    let gi = 0
    for (let i = 0; i < WHEEL.cabins; i++) {
      const a = (i / WHEEL.cabins) * Math.PI * 2 + ang
      o.position.set(Math.cos(a) * WHEEL.r, Math.sin(a) * WHEEL.r, 0)
      // they hang plumb, but one has worked loose and swings
      const sw = i === SWING && !calm ? Math.sin(t * 1.3) * 0.32 + Math.sin(t * 0.37) * 0.1 : Math.sin(t * 0.6 + i) * 0.015
      o.rotation.set(0, 0, sw)
      o.updateMatrix()
      c.setMatrixAt(i, o.matrix)
      if (LIT.has(i)) {
        g.setMatrixAt(gi, o.matrix)
        const k = i === 7 ? (Math.sin(t * 17) > 0.3 || Math.sin(t * 0.9) > -0.2 ? 1 : 0.1) : 0.85 + 0.15 * Math.sin(t * 3 + i)
        g.setColorAt(gi, col.copy(i === 12 ? red : warm).multiplyScalar(k * on * 2.6))
        gi++
      }
    }
    c.instanceMatrix.needsUpdate = true
    g.instanceMatrix.needsUpdate = true
    if (g.instanceColor) g.instanceColor.needsUpdate = true
  })
  return (
    <group position={[WHEEL.x, GROUND_Y, WHEEL.z]} rotation={[0, WHEEL.yaw, 0]}>
      <mesh geometry={res.stand} material={res.iron} />
      <mesh geometry={res.deck} material={res.timber} />
      <mesh geometry={res.rail} material={res.iron} />
      {/*
        * Tiered, because a point light is not local: every lit material in the outside scene recompiles to
        * carry it, so each one is paid for by draws nowhere near the wheel. The booth lamp is the one that
        * does the work - it is what the deck, the steps and the counter are shaded by - so medium gets it
        * and low gets neither. The second is only a nicety, so it waits for high.
        */}
      {quality !== 'low' && (
        <>
          <pointLight ref={boothLamp} layers={OUTSIDE_LIGHT} position={[7.0, 2.85, 4]} color={PAL.lightHalo} distance={27} decay={2} />
          <mesh geometry={res.bulbGeo} material={res.glowMat} position={[7.0, 2.85, 4]} />
        </>
      )}
      {quality === 'high' && (
        <>
          <pointLight ref={deckLamp} layers={OUTSIDE_LIGHT} position={[0, 5.2, 0]} color={PAL.lightHalo} distance={21} decay={2} />
          <mesh geometry={res.bulbGeo} material={res.glowMat} position={[0, 5.2, 0]} />
        </>
      )}
      <group position={[0, WHEEL.hub, 0]}>
        {quality !== 'low' && <mesh geometry={res.haloGeo} material={res.haloMat} position={[0, 0, -FACE - 1]} renderOrder={-1} />}
        <group ref={spin}>
          <mesh geometry={res.wheel} material={res.iron} />
          <mesh geometry={res.neon} material={res.neonMat} frustumCulled={false} renderOrder={2} />
        </group>
        <instancedMesh ref={cabins} args={[res.cabin, res.cabinMat, WHEEL.cabins]} frustumCulled={false} />
        <instancedMesh ref={glows} args={[res.glowGeo, res.glowMat, LIT.size]} frustumCulled={false} />
      </group>
    </group>
  )
}

/* ────────────────────────────── the far skyline and the clouds ────────────────────────────── */

/*
 * The skyline is one painted panorama on a flat card far behind the tent, laid out by the angle it is seen at
 * from the landing camera, so each ride lands in the gaps the tent, the stage and the wheel leave in the sky.
 */
const SKY_Z = -330
const SKY_W = 1100
const SKY_H = 170
const SKY_BASE = GROUND_Y - 4
const CAM_Z = OUT_Z
const CAM_Y = GROUND_Y + 2.2
const CW = 4096
const CH = Math.round((CW * SKY_H) / SKY_W)
/** canvas x for a bearing (degrees, + is right) */
const cx = (deg: number) => ((Math.tan((deg * Math.PI) / 180) * (CAM_Z - SKY_Z) + SKY_W / 2) / SKY_W) * CW
/** canvas y for an elevation (degrees) */
const cy = (deg: number) => ((SKY_BASE + SKY_H - (CAM_Y + Math.tan((deg * Math.PI) / 180) * (CAM_Z - SKY_Z))) / SKY_H) * CH
/** canvas pixels per degree of elevation, near the horizon */
const PXD = cy(0) - cy(1)

function paintSkyline() {
  const c = document.createElement('canvas')
  c.width = CW
  c.height = CH
  const x = c.getContext('2d')!
  const rnd = mulberry(2027)
  const base = cy(-0.15)
  // the far fair's glow sitting on the horizon
  // strong enough that the rides stand out against it as silhouettes
  const glow = x.createLinearGradient(0, base - PXD * 16, 0, base)
  glow.addColorStop(0, rgba(PAL.lightHalo, 0))
  glow.addColorStop(0.6, rgba(mix(PAL.lightHalo, PAL.fill, 0.5), 0.1))
  glow.addColorStop(1, rgba(PAL.lightHalo, 0.3))
  x.fillStyle = glow
  x.fillRect(0, base - PXD * 16, CW, PXD * 16)
  const sil = mix(PAL.bg, '#000000', 0.35)
  const rim = rgba(mix(PAL.fill, '#ffffff', 0.25), 0.4)
  x.fillStyle = sil
  // tree line and low sheds along the whole horizon
  x.beginPath()
  x.moveTo(0, base)
  for (let px = 0; px <= CW; px += 8) x.lineTo(px, base - PXD * (0.5 + Math.abs(Math.sin(px * 0.011)) * 0.7 + rnd() * 0.3))
  x.lineTo(CW, CH)
  x.lineTo(0, CH)
  x.fill()
  // far tents
  for (const [deg, w] of [
    [-44, 1.4],
    [-30, 1.0],
    [27, 1.2],
    [44, 1.6],
  ]) {
    const X = cx(deg)
    const s = PXD * w
    x.beginPath()
    x.moveTo(X - s * 2, base - s * 0.5)
    x.lineTo(X - s * 1.4, base - s * 1.3)
    x.lineTo(X, base - s * 2.1)
    x.lineTo(X + s * 1.4, base - s * 1.3)
    x.lineTo(X + s * 2, base - s * 0.5)
    x.lineTo(X + s * 2, base)
    x.lineTo(X - s * 2, base)
    x.fill()
    x.fillRect(X - 1.5, base - s * 2.1 - s * 0.6, 3, s * 0.6)
  }
  // the helter-skelter, far left: a tapering tower, its slide spiralling down, a pointed cap, a torn pennant
  {
    // just clear of the tent's left shoulder
    const X = cx(-15.5)
    const top = cy(17)
    const h = base - top
    const w0 = h * 0.085
    const w1 = h * 0.05
    x.fillStyle = sil
    x.beginPath()
    x.moveTo(X - w0, base)
    x.lineTo(X - w1, top)
    x.lineTo(X + w1, top)
    x.lineTo(X + w0, base)
    x.fill()
    x.beginPath()
    x.moveTo(X - w1 * 1.5, top)
    x.lineTo(X, top - h * 0.16)
    x.lineTo(X + w1 * 1.5, top)
    x.fill()
    x.fillRect(X - 2, top - h * 0.26, 4, h * 0.11)
    x.beginPath()
    x.moveTo(X + 2, top - h * 0.255)
    x.lineTo(X + h * 0.08, top - h * 0.24)
    x.lineTo(X + h * 0.035, top - h * 0.225)
    x.lineTo(X + h * 0.07, top - h * 0.205)
    x.lineTo(X + 2, top - h * 0.21)
    x.fill()
    // the slide: bands wrapping the tower, wider than it
    x.strokeStyle = sil
    x.lineWidth = h * 0.028
    for (let k = 0; k < 6; k++) {
      const y0 = top + h * (0.06 + k * 0.155)
      const wl = w1 + (w0 - w1) * (k / 6)
      x.beginPath()
      x.moveTo(X - wl * 1.9, y0 + h * 0.07)
      x.quadraticCurveTo(X, y0 - h * 0.03, X + wl * 1.9, y0 + h * 0.02)
      x.stroke()
    }
    // the moon is to the right: a cold rim down the right edge
    x.strokeStyle = rim
    x.lineWidth = 3
    x.beginPath()
    x.moveTo(X + w1, top)
    x.lineTo(X + w0, base)
    x.stroke()
  }
  // the roller coaster, behind the stage and the tent's left shoulder: trestles under a track that climbs,
  // crests and dives, and breaks off in mid-air with a car stranded at the lip
  {
    const x0 = cx(-36)
    const x1 = cx(-20)
    const track = (px: number) => {
      const t = (px - x0) / (x1 - x0)
      return base - PXD * (2.5 + 2.2 * Math.sin(t * Math.PI * 2.4 + 0.3) + Math.max(0, 1 - Math.abs(t - 0.62) * 5) * 10.5)
    }
    const gap = [x0 + (x1 - x0) * 0.8, x0 + (x1 - x0) * 0.86]
    x.strokeStyle = sil
    x.lineWidth = 3
    for (let px = x0; px < x1; px += PXD * 0.55) {
      if (px > gap[0] && px < gap[1]) continue
      const ty = track(px)
      x.beginPath()
      x.moveTo(px, ty)
      x.lineTo(px - PXD * 0.25, base)
      x.moveTo(px, ty)
      x.lineTo(px + PXD * 0.25, base)
      for (let yy = ty + PXD * 0.5; yy < base; yy += PXD * 0.6) {
        x.moveTo(px - PXD * 0.2, yy)
        x.lineTo(px + PXD * 0.45, yy + PXD * 0.5)
      }
      x.stroke()
    }
    x.lineWidth = PXD * 0.18
    x.beginPath()
    let first = true
    for (let px = x0; px <= x1; px += 3) {
      if (px > gap[0] && px < gap[1]) {
        first = true
        continue
      }
      const hang = px >= gap[1] && px < gap[1] + PXD * 1.5 ? (gap[1] + PXD * 1.5 - px) * 0.9 : 0
      const ty = track(px) + hang
      if (first) {
        x.moveTo(px, ty)
        first = false
      } else x.lineTo(px, ty)
    }
    x.stroke()
    x.fillStyle = sil
    const ty = track(gap[0] - 4)
    x.save()
    x.translate(gap[0] - PXD * 0.5, ty - PXD * 0.3)
    x.rotate(-0.5)
    x.fillRect(-PXD * 0.6, -PXD * 0.35, PXD * 1.2, PXD * 0.55)
    x.restore()
    x.strokeStyle = rim
    x.lineWidth = 2
    x.beginPath()
    for (let px = x0; px <= gap[0]; px += 3) x.lineTo(px, track(px) - PXD * 0.1)
    x.stroke()
  }
  // a water tower to the right of the tent, and a radio mast with its warning light (it blinks: see below)
  x.fillStyle = sil
  const wt = cx(24)
  x.fillRect(wt - PXD * 0.7, base - PXD * 3.2, 5, PXD * 3.2)
  x.fillRect(wt + PXD * 0.7, base - PXD * 3.2, 5, PXD * 3.2)
  x.beginPath()
  x.ellipse(wt + 2, base - PXD * 3.6, PXD * 1.2, PXD * 0.7, 0, 0, Math.PI * 2)
  x.fill()
  x.fillRect(cx(46), base - PXD * 9, 4, PXD * 9)
  x.fillStyle = rgba(PAL.signal, 0.95)
  x.beginPath()
  x.arc(cx(46) + 2, base - PXD * 9, 5, 0, Math.PI * 2)
  x.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso(4)
  return t
}

/** Long low banks of cloud: R is density, G is a thin bright rim where they thin out. Wraps left to right. */
function paintClouds() {
  const W = 1024
  const H = 256
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d')!
  const rnd = mulberry(612)
  x.fillStyle = '#000'
  x.fillRect(0, 0, W, H)
  x.globalCompositeOperation = 'lighter'
  const puff = (cx: number, cy: number, rx: number, ry: number, a: number, col: string) => {
    for (const ox of [-W, 0, W]) {
      const g = x.createRadialGradient(cx + ox, cy, 0, cx + ox, cy, rx)
      g.addColorStop(0, col.replace('A', String(a)))
      g.addColorStop(1, col.replace('A', '0'))
      x.save()
      x.translate(cx + ox, cy)
      x.scale(1, ry / rx)
      x.translate(-(cx + ox), -cy)
      x.fillStyle = g
      x.fillRect(cx + ox - rx, cy - rx, rx * 2, rx * 2)
      x.restore()
    }
  }
  for (let band = 0; band < 3; band++) {
    const y0 = H * (0.3 + band * 0.22)
    for (let i = 0; i < 26; i++) {
      const cx = rnd() * W
      const cy = y0 + (rnd() - 0.5) * H * 0.12
      const rx = 40 + rnd() * 90
      puff(cx, cy, rx, rx * (0.18 + rnd() * 0.15), 0.22 + rnd() * 0.2, 'rgba(255,0,0,A)')
      // a rim along the top edge of each bank
      puff(cx, cy - rx * 0.12, rx * 0.9, rx * 0.06, 0.25, 'rgba(0,255,0,A)')
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** The skyline far off, a band of moonlit cloud above it drifting, and the mast's blinking red light. */
export function Skyline({ quality }: { quality: Quality }) {
  const res = useDisposable(() => {
    const geo = new THREE.PlaneGeometry(SKY_W, SKY_H)
    const mat = new THREE.MeshBasicMaterial({ map: paintSkyline(), transparent: true, depthWrite: false, fog: false })
    const cloudGeo = new THREE.PlaneGeometry(1900, 280)
    const moon = new THREE.Vector3(355, 184, -411).sub(new THREE.Vector3(0, CAM_Y, CAM_Z)).normalize()
    // the cloud is painted once (soft overlapping puffs, wrapping sideways) and slid along: one texture read a pixel
    const cloudMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform sampler2D uMap;
        varying vec3 vW; varying vec2 vUv;
        void main() {
          vec4 c = texture2D(uMap, vec2(vUv.x * 2.0 + uTime * 0.0012, vUv.y));
          float cloud = c.r * smoothstep(0.02, 0.2, vUv.y) * smoothstep(0.95, 0.5, vUv.y);
          vec3 d = normalize(vW - cameraPosition);
          float toward = pow(max(dot(d, vec3(${moon.x.toFixed(4)}, ${moon.y.toFixed(4)}, ${moon.z.toFixed(4)})), 0.0), 18.0);
          // the thin edges catch the most light
          float edge = c.g;
          vec3 col = ${v3(PAL.fill, 0.018)} + ${v3(mix(PAL.fill, '#ffffff', 0.4), 0.2)} * (toward * 0.9 + edge * (0.12 + toward * 1.6));
          gl_FragColor = vec4(col, cloud * ${quality === 'low' ? '0.55' : '0.85'});
          #include <colorspace_fragment>
        }`,
      uniforms: { uTime: { value: 0 }, uMap: { value: paintClouds() } },
      transparent: true,
      depthWrite: false,
      fog: false,
    })
    return { geo, mat, cloudGeo, cloudMat }
  })
  useFrame(({ clock, camera }) => {
    if (!seesOutside(camera)) return
    const t = clock.elapsedTime
    res.cloudMat.uniforms.uTime.value = calm ? 0 : t
  })
  return (
    <group>
      {quality !== 'low' && <mesh geometry={res.cloudGeo} material={res.cloudMat} position={[120, GROUND_Y + 110, SKY_Z - 120]} renderOrder={-4} frustumCulled={false} />}
      <mesh geometry={res.geo} material={res.mat} position={[0, SKY_BASE + SKY_H / 2, SKY_Z]} renderOrder={-3} frustumCulled={false} />
    </group>
  )
}
