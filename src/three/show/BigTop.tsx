import { useFrame, useLoader } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PAL, mix, shade } from '../../lib/palette'
import { stage } from '../../lib/store'
import { Instances, type Placement } from '../Instances'
import { useDisposable } from '../useDisposable'
import { LOOK, restyled } from '../look'
import { windy } from './wind'
import { DOOR_H, DOOR_HALF } from './Outside'
import { roofCanvas, signTexture, wallCanvas } from './tentArt'
import { LANDING_R } from './layout'
import { CAM_START_Z, rakeY, show, TENT_R } from './state'
import { BitmapTextureLoader } from '../bitmapTexture'
import { aniso } from '../../lib/device'

/** a role as a linear colour scaled so its brightest channel is k (bulbs are drawn hot, untonemapped) */
function hot(hex: string, k: number) {
  const c = new THREE.Color(hex)
  return c.multiplyScalar(k / Math.max(c.r, c.g, c.b, 1e-4))
}
const glsl = (c: THREE.Color) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`

/** restyled colours from the palette; the gilt 'before' look keeps its own */
const C = restyled
  ? {
      sheer: [glsl(hot(PAL.fill, 0.9)), glsl(hot(mix(PAL.fill, PAL.signal, 0.4), 0.95))],
      floor: mix(PAL.bg, PAL.surface, 0.7),
      swag: PAL.curtain,
      pole: mix(PAL.surface, PAL.metal, 0.15),
      rope: shade(PAL.metal, 0.4),
      burlap: shade(mix(PAL.metal, PAL.canvasB, 0.3), 0.4),
      gold: PAL.metal,
      iron: mix(PAL.bg, PAL.metal, 0.1),
      // a neutral dimmer over the client's banner paintings: no colour cast
      bannerTint: '#8a8a8a',
      bannerA: shade(PAL.canvasA, 0.35),
      bannerB: PAL.surface,
      strand: hot(mix(PAL.lightCore, PAL.halos[0], 0.55), 1.4),
      marquee: hot(mix(PAL.lightCore, PAL.lightHalo, 0.4), 1.7),
    }
  : {
      sheer: ['vec3(0.42, 0.52, 0.9)', 'vec3(0.62, 0.5, 0.95)'],
      floor: '#1c0c0e',
      swag: '#6a0c14',
      pole: '#31170f',
      rope: '#3a3026',
      burlap: '#4a3a28',
      gold: '#c79a52',
      iron: '#17110f',
      bannerTint: '#8d857a',
      bannerA: '#3a0508',
      bannerB: '#120a10',
      strand: new THREE.Color().setRGB(1.4, 0.85, 0.36),
      marquee: new THREE.Color().setRGB(1.7, 1.05, 0.45),
    }

/** shared by every rim-lit material in the tent: the moon's colour, its strength, and its direction in view space */
const RIM = { color: { value: new THREE.Color(PAL.fill) }, k: { value: 0 }, dir: { value: new THREE.Vector3(0, 1, 0) } }
const MOON_W = new THREE.Vector3(18, 60, -40).normalize()

/**
 * Moonlight catching the edges of the tent's structure (king poles, rigging, truss): a fresnel rim, stronger
 * on the side that faces the moon, added as emission. One line in the shader, no light, no shadow.
 */
function rimmed<T extends THREE.MeshStandardMaterial>(m: T, power = 2.6, gain = 1): T {
  if (!restyled) return m
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = RIM.color
    sh.uniforms.uRimK = RIM.k
    sh.uniforms.uRimDir = RIM.dir
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nuniform float uRimK;\nuniform vec3 uRimDir;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), ${power.toFixed(2)});
        totalEmissiveRadiance += uRim * uRimK * ${gain.toFixed(2)} * rimF * (0.3 + 0.7 * saturate(dot(normal, uRimDir) * 0.5 + 0.5));`,
      )
  }
  m.customProgramCacheKey = () => `rim${power}${gain}`
  return m
}

const WALL_H = 26
const PEAK = 66
const GORES = 32
const AISLE_HALF = 2.1
export { LANDING_R }

/** restyled, the arches stand back up the aisle, behind the wide shot's camera over the front rows */
const ARCHES = restyled ? [60, 48] : [46, 33]
/** what the aisle arches say, in the order the visitor walks under them */
const ARCH_SIGNS = ['THIS WAY', 'NO REFUNDS']
const KING_POLES: [number, number][] = [[-29, 31], [29, 31], [-29, -27], [29, -27]]
const POLE_TOP = 58

/** Ropes from each king pole's top out to the eaves and in to the lighting truss, sagging; and the sandbag lines. */
function riggingGeometry() {
  const parts: THREE.BufferGeometry[] = []
  const tube = (pts: THREE.Vector3[], r: number) => parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, r, 4, false))
  KING_POLES.forEach(([x, z], k) => {
    const top = new THREE.Vector3(x, POLE_TOP, z)
    const out = Math.atan2(x, z)
    for (let i = -2; i <= 2; i++) {
      const a = out + i * 0.32
      tube(catenary(top, new THREE.Vector3(Math.sin(a) * (TENT_R - 1), WALL_H, Math.cos(a) * (TENT_R - 1)), 2.5 + k * 0.4, 16), 0.06)
    }
    for (const d of [-0.5, 0.5]) {
      const a = out + Math.PI + d
      tube(catenary(top, new THREE.Vector3(Math.sin(a) * 15.5, 27.8, Math.cos(a) * 15.5), 3.4, 16), 0.05)
    }
  })
  for (const [x, , z, len] of SANDBAGS) tube([new THREE.Vector3(x, 44, z), new THREE.Vector3(x, 44 - len, z)], 0.035)
  const g = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  return g
}

/** counterweights hanging on lines from the roof: x, (unused), z, drop */
const SANDBAGS: [number, number, number, number][] = [[-22, 0, 14, 21], [-19, 0, 17, 24], [24, 0, -9, 19], [20, 0, 22, 26], [-25, 0, -16, 22]]

function sandbagGeometry() {
  const parts = SANDBAGS.flatMap(([x, , z, len]) =>
    [0, 1].map((k) => {
      const g = new THREE.SphereGeometry(0.42, 10, 8)
      g.scale(0.85, 1.25, 0.75)
      g.translate(x + k * 0.25, 44 - len - 0.5 - k * 0.7, z)
      return g
    }),
  )
  const g = mergeGeometries(parts)!
  parts.forEach((p) => p.dispose())
  return g
}

function roofGeometry() {
  const pts: THREE.Vector2[] = []
  // a canvas roof sags between its peak and the eaves
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const r = TENT_R * (1 - t) + 2.5 * t
    pts.push(new THREE.Vector2(r, WALL_H + (PEAK - WALL_H) * Math.pow(t, 1.7)))
  }
  const g = new THREE.LatheGeometry(pts, GORES * 6)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getX(i), pos.getZ(i))
    const y = pos.getY(i)
    const t = (y - WALL_H) / (PEAK - WALL_H)
    pos.setY(i, y - Math.abs(Math.sin(a * 8)) * 3.4 * Math.sin(Math.PI * Math.min(1, t * 1.02)))
  }
  g.computeVertexNormals()
  return g
}

/** the drapes that close off the back of the ring */
function drapeGeometry(radius: number, arc: number, height: number, folds: number) {
  const g = new THREE.PlaneGeometry(1, 1, folds * 14, 18)
  const pos = g.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5
    const v = pos.getY(i) + 0.5
    const a = Math.PI + (u - 0.5) * arc
    // pinched tight at the header, falling open and uneven towards the floor
    const wander = Math.sin(u * 31) * 0.5 + Math.sin(u * 87 + v * 2) * 0.3
    const phase = u * folds * Math.PI * 2 + wander * 1.4 + (1 - v) * Math.sin(u * 19) * 1.6
    const fold = Math.sin(phase)
    const sharp = Math.sign(fold) * Math.pow(Math.abs(fold), 0.7)
    const depth = (0.45 + 0.75 * (1 - v)) * (0.8 + 0.4 * Math.sin(u * 13 + 1))
    const r = radius + sharp * depth + 0.22 * Math.sin(phase * 2.3 + 1)
    pos.setXYZ(i, Math.sin(a) * r, v * height, Math.cos(a) * r)
    // the folds' valleys stay dark however they are lit
    const c = THREE.MathUtils.clamp(0.42 + 0.62 * (fold * 0.5 + 0.5), 0, 1)
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = c
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

function sheerMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uGain: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(uv.y * 6.0 + uTime * 0.5 + uv.x * 9.0) * 0.7 * (1.0 - uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uGain;
      varying vec2 vUv;
      void main() {
        float f = 0.5 + 0.5 * sin(vUv.x * 64.0 + sin(vUv.y * 5.0) * 2.4);
        f = pow(f, 3.0) + 0.3 * pow(0.5 + 0.5 * sin(vUv.x * 23.0 - vUv.y * 4.0), 2.0);
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x) * smoothstep(0.0, 0.08, vUv.y);
        vec3 c = mix(${C.sheer[0]}, ${C.sheer[1]}, vUv.y);
        gl_FragColor = vec4(c * f * edge * uGain, f * edge * uGain);
      }
    `,
  })
}

function catenary(a: THREE.Vector3, b: THREE.Vector3, sag: number, n: number) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const p = a.clone().lerp(b, t)
    p.y -= sag * 4 * t * (1 - t)
    return p
  })
}

const STRANDS: [THREE.Vector3, THREE.Vector3, number][] = Array.from({ length: 16 }, (_, i) => {
  const a = ((i + 0.5) / 16) * Math.PI * 2
  return [new THREE.Vector3(Math.sin(a) * 15.5, 25, Math.cos(a) * 15.5), new THREE.Vector3(Math.sin(a) * (TENT_R - 8), 27, Math.cos(a) * (TENT_R - 8)), 6] as [THREE.Vector3, THREE.Vector3, number]
})

export const VELVET_TEXTURES = ['/assets/stage/velvet-diffuse.webp', '/assets/stage/velvet-nor_gl.webp', '/assets/stage/velvet-rough.webp']

export function BigTop({ bannerLeft, bannerRight, rich = true, banners = true }: { bannerLeft: THREE.Texture | null; bannerRight: THREE.Texture | null; rich?: boolean; banners?: boolean }) {
  const velvet = useLoader(BitmapTextureLoader, VELVET_TEXTURES)
  const res = useDisposable(() => {
    // unlit and unfogged: the light, the stains and the moonlit tears are painted in (see tentArt.ts)
    const wallMap = wallCanvas(GORES)
    const roofMap = roofCanvas(GORES)
    const shell = new THREE.MeshBasicMaterial({ map: wallMap, side: THREE.BackSide, color: '#000000', fog: false })
    const roofMat = new THREE.MeshBasicMaterial({ map: roofMap, side: THREE.BackSide, color: '#000000', fog: false })
    // the wall, open at the door at the head of the aisle (the outside is in Outside.tsx)
    const doorTop = rakeY(TENT_R) + DOOR_H
    const lowerWall = new THREE.CylinderGeometry(TENT_R, TENT_R, doorTop, GORES * 4, 1, true, restyled ? DOOR_HALF : 0, Math.PI * 2 - (restyled ? 2 * DOOR_HALF : 0))
    lowerWall.translate(0, doorTop / 2 - WALL_H / 2, 0)
    const upperWall = new THREE.CylinderGeometry(TENT_R, TENT_R, WALL_H - doorTop, GORES * 4, 1, true)
    upperWall.translate(0, (WALL_H + doorTop) / 2 - WALL_H / 2, 0)
    const wall = mergeGeometries([lowerWall, upperWall])!
    const roof = roofGeometry()
    const floorPts: THREE.Vector2[] = [new THREE.Vector2(0, 0), new THREE.Vector2(16.4, 0)]
    for (let r = 16.4; r < TENT_R + 1; r += 2) {
      floorPts.push(new THREE.Vector2(r, rakeY(r + 2)))
      floorPts.push(new THREE.Vector2(r + 2, rakeY(r + 2)))
    }
    const floor = new THREE.LatheGeometry(floorPts, 96)
    const floorMat = new THREE.MeshLambertMaterial({ color: C.floor, side: THREE.DoubleSide })
    // only the ring curtain the performers enter through: the tent's own canvas is the backdrop now
    const drapes = drapeGeometry(34, Math.PI * 0.3, 17, 12)
    velvet[0].colorSpace = THREE.SRGBColorSpace
    for (const t of velvet) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(30, 8)
      t.anisotropy = aniso(8)
    }
    // the velvet's sheen (a physical material) is the costliest surface in the tent: only where the GPU has room
    const drapeMat = windy(
      rich
        ? new THREE.MeshPhysicalMaterial({ map: velvet[0], normalMap: velvet[1], roughnessMap: velvet[2], color: LOOK.drape[0], roughness: 1, sheen: 1, sheenColor: new THREE.Color(LOOK.drape[1]), sheenRoughness: 0.5, vertexColors: true, side: THREE.DoubleSide })
        : new THREE.MeshLambertMaterial({ map: velvet[0], color: new THREE.Color(LOOK.drape[0]).lerp(new THREE.Color(LOOK.drape[1]), 0.15), vertexColors: true, side: THREE.DoubleSide }),
      0.35,
      0.6,
    )
    const swag = new THREE.TorusGeometry(3.2, 0.55, 10, 36, Math.PI)
    const swagMat = new THREE.MeshStandardMaterial({ color: C.swag, roughness: 0.8 })
    const pole = new THREE.CylinderGeometry(0.75, 1.05, 60, 20)
    const poleMat = rimmed(new THREE.MeshStandardMaterial({ color: C.pole, roughness: 0.6 }), 2.2, 1.2)
    const band = new THREE.CylinderGeometry(1.14, 1.14, 0.5, 20)
    const rigging = riggingGeometry()
    const ropeMat = rimmed(new THREE.MeshStandardMaterial({ color: C.rope, roughness: 0.92 }), 1.4, 1.1)
    const sandbag = sandbagGeometry()
    const burlap = rimmed(new THREE.MeshStandardMaterial({ color: C.burlap, roughness: 1 }), 2.4, 0.8)
    const pulley = new THREE.TorusGeometry(0.5, 0.12, 8, 20)
    const signGeo = new THREE.PlaneGeometry(2.6, 0.65)
    const signs = ARCH_SIGNS.map((text) => {
      const map = signTexture(text)
      return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.12, roughness: 0.8, side: THREE.DoubleSide })
    })
    const gold = new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.34, metalness: 1 })
    const truss = new THREE.TorusGeometry(15.5, 0.22, 8, 96)
    const strut = new THREE.CylinderGeometry(0.07, 0.07, 3.2, 6)
    const iron = rimmed(new THREE.MeshStandardMaterial({ color: C.iron, roughness: 0.5, metalness: 0.8 }), 1.8, 1)
    const can = new THREE.CylinderGeometry(0.3, 0.42, 1, 12)
    const halo = new THREE.TorusGeometry(11.5, 0.16, 12, 160)
    const haloOuter = new THREE.TorusGeometry(13.6, 0.2, 12, 160)
    const haloMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.62, 0.38, 0.17), toneMapped: false })
    const wire = new THREE.CylinderGeometry(0.02, 0.02, 1, 5)
    const wires = mergeGeometries(STRANDS.map(([a, b, sag]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(catenary(a, b, sag, 18)), 28, 0.03, 4, false)))!
    const bulbGeo = new THREE.SphereGeometry(0.1, 8, 6)
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    const bannerGeo = new THREE.PlaneGeometry(9, 16)
    const bannerA = new THREE.MeshBasicMaterial({ map: bannerLeft, color: bannerLeft ? C.bannerTint : C.bannerA, side: THREE.DoubleSide })
    const bannerB = new THREE.MeshBasicMaterial({ map: bannerRight, color: bannerRight ? C.bannerTint : C.bannerB, side: THREE.DoubleSide })
    const sheerGeo = new THREE.PlaneGeometry(12, 38, 24, 16)
    const sheer = sheerMaterial()
    const carpetLen = Math.hypot(TENT_R - 16, rakeY(TENT_R))
    const carpet = new THREE.PlaneGeometry(AISLE_HALF * 2, carpetLen)
    const carpetMat = new THREE.MeshStandardMaterial({ color: LOOK.carpet, roughness: 0.9 })
    // the aisle arches: painted wood carrying bulbs, not gilt
    const archMat = restyled ? new THREE.MeshStandardMaterial({ color: mix(PAL.surface, PAL.metal, 0.12), roughness: 0.8 }) : gold
    const edge = new THREE.PlaneGeometry(0.14, carpetLen)
    const lampBulb = new THREE.SphereGeometry(0.05, 8, 6)
    const archCurve = new THREE.CatmullRomCurve3(Array.from({ length: 33 }, (_, i) => {
      const a = (i / 32) * Math.PI
      return new THREE.Vector3(Math.cos(a) * 3.9, Math.sin(a) * 6.3, 0)
    }))
    const archTube = new THREE.TubeGeometry(archCurve, 64, 0.09, 8, false)
    const ropeBar = new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8)
    const rope = new THREE.CylinderGeometry(0.03, 0.03, 26, 5)
    return { wallMap, roofMap, roofMat, rigging, ropeMat, sandbag, burlap, pulley, signGeo, signs, shell, wall, roof, floor, floorMat, drapes, drapeMat, swag, swagMat, pole, poleMat, band, gold, truss, strut, iron, can, halo, haloOuter, haloMat, wire, wires, bulbGeo, bulbMat, bannerGeo, bannerA, bannerB, sheerGeo, sheer, carpet, carpetMat, edge, lampBulb, archTube, ropeBar, rope, archCurve, archMat }
  })

  const cans = useMemo<Placement[]>(() => Array.from({ length: 20 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2
    return { p: [Math.sin(a) * 15.5, 24.4, Math.cos(a) * 15.5], r: [0.24 * Math.cos(a), 0, -0.24 * Math.sin(a)] }
  }), [])
  const struts = useMemo<Placement[]>(() => Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2
    return { p: [Math.sin(a) * 15.5, 26.4, Math.cos(a) * 15.5], r: [0, 0, i % 2 ? 0.35 : -0.35] }
  }), [])

  const bulbs = useMemo(() => {
    const strand = STRANDS.flatMap(([a, b, sag]) => catenary(a, b, sag, 44).slice(1, -1))
    // arches over the aisle, and lamps down both of its edges: these light up as the visitor passes
    const lit: { p: THREE.Vector3; z: number }[] = []
    for (const z of ARCHES) {
      const y = rakeY(z)
      for (let i = 1; i < 26; i++) {
        const q = res.archCurve.getPoint(i / 26)
        lit.push({ p: new THREE.Vector3(q.x, y + q.y + 0.28, z + 0.2), z })
      }
    }
    return { strand, lit }
  }, [res])

  const aisleLamps = useMemo(() => {
    const out: { p: THREE.Vector3; z: number }[] = []
    for (let z = 17; z < CAM_START_Z + 8; z += 2) for (const s of [-1, 1]) out.push({ p: new THREE.Vector3(s * (AISLE_HALF + 0.15), rakeY(z) + 0.14, z), z })
    return out
  }, [])
  const marquee = useMemo(() => [...bulbs.lit, ...aisleLamps], [bulbs, aisleLamps])

  const strandRef = useRef<THREE.InstancedMesh>(null)
  const marqueeRef = useRef<THREE.InstancedMesh>(null)
  const ringRef = useRef<THREE.Group>(null)
  const swing = useRef<THREE.Group>(null)
  const swingB = useRef<THREE.Group>(null)
  const last = useRef(-1)

  useLayoutEffect(() => {
    const o = new THREE.Object3D()
    const set = (m: THREE.InstancedMesh | null, pts: THREE.Vector3[]) => {
      if (!m) return
      pts.forEach((p, i) => {
        o.position.copy(p)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
        m.setColorAt(i, new THREE.Color(0, 0, 0))
      })
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
    set(strandRef.current, bulbs.strand)
    set(marqueeRef.current, marquee.map((m) => m.p))
  }, [bulbs, marquee])

  const tmp = useMemo(() => new THREE.Color(), [])

  useFrame(({ clock, camera }) => {
    const t = clock.elapsedTime
    const b = show.beat
    const L = stage.lights * (0.3 + 0.7 * stage.flicker) * (1 - b.outro * 0.85) * (1 - (restyled ? 0.85 : 0.55) * show.cut)
    // the moon through the canvas does not fail with the house lights; it dims a little in a cut
    RIM.k.value = 0.55 * (0.55 + 0.45 * stage.lights) * (1 - 0.75 * show.cut) * (1 - 0.5 * b.outro)
    RIM.dir.value.copy(MOON_W).transformDirection(camera.matrixWorldInverse)
    res.sheer.uniforms.uTime.value = t
    res.sheer.uniforms.uGain.value = 0.13 * L
    res.shell.color.setScalar((restyled ? 0.62 : 0.4) * L)
    res.roofMat.color.setScalar(0.3 + 0.45 * L)
    res.haloMat.color.setRGB(0.62 * L, 0.38 * L, 0.17 * L)
    if (ringRef.current) ringRef.current.rotation.y = show.angle * 0.35
    if (swing.current) swing.current.rotation.z = Math.sin(t * 0.7) * 0.1
    if (swingB.current) swingB.current.rotation.z = Math.sin(t * 0.62 + 1.4) * 0.12

    // bulbs run at 20fps: far away, and costly to push every frame
    if (t - last.current < 0.05) return
    last.current = t
    const s = strandRef.current
    if (s?.instanceColor) {
      for (let i = 0; i < bulbs.strand.length; i++) {
        let k = L * (0.75 + 0.25 * Math.sin(t * 1.1 + i * 2.4))
        if (i % 17 === 3 || i % 29 === 11) k = 0
        else if (i % 41 === 7) k *= Math.sin(t * 31 + i) * Math.sin(t * 4.3) > 0.3 ? 1 : 0.04
        s.setColorAt(i, tmp.copy(C.strand).multiplyScalar(k))
      }
      s.instanceColor.needsUpdate = true
    }
    const m = marqueeRef.current
    if (m?.instanceColor) {
      // the lights wake ahead of the visitor as they walk in
      const reach = CAM_START_Z + 10 - (b.aisle * 1.25 + 0.22) * (CAM_START_Z - 8)
      for (let i = 0; i < marquee.length; i++) {
        const on = THREE.MathUtils.smoothstep(marquee[i].z - reach, -3, 3)
        const chase = 0.62 + 0.38 * Math.sin(t * 3 + i * 0.7)
        let k = L * (0.3 + 0.7 * on) * chase
        if (i % 13 === 5) k = 0
        else if (i === 18) k *= Math.sin(t * 29) * Math.sin(t * 3.1) > 0.25 ? 1 : 0.05
        m.setColorAt(i, tmp.copy(C.marquee).multiplyScalar(k))
      }
      m.instanceColor.needsUpdate = true
    }
  })

  const carpetTilt = Math.atan(0.2)
  const carpetZ = (TENT_R + 16) / 2
  const carpetY = rakeY(TENT_R) / 2 + 0.08

  return (
    <group name="tent-interior">
      <mesh geometry={res.wall} material={res.shell} position={[0, WALL_H / 2, 0]} />
      <mesh geometry={res.roof} material={res.roofMat} />

      {/* the rigging: guys from the king poles to the eaves and the truss, pulleys, sandbags */}
      <mesh geometry={res.rigging} material={res.ropeMat} />
      <mesh geometry={res.sandbag} material={res.burlap} />
      {KING_POLES.map(([x, z]) => (
        <mesh key={`p${x}${z}`} geometry={res.pulley} material={res.iron} position={[x, 46, z]} rotation={[0, Math.atan2(x, z), 0]} />
      ))}
      <mesh geometry={res.floor} material={res.floorMat} receiveShadow />


      {/* the carpet climbing the rake */}
      <group position={[0, carpetY, carpetZ]} rotation={[-Math.PI / 2 - carpetTilt, 0, 0]}>
        <mesh geometry={res.carpet} material={res.carpetMat} receiveShadow />
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={res.edge} material={res.gold} position={[s * AISLE_HALF, 0, 0.01]} />
        ))}
      </group>

      {ARCHES.map((z, i) => (
        <group key={z} position={[0, rakeY(z) + 0.1, z]}>
          <mesh geometry={res.archTube} material={res.archMat} />
          {/* a painted board nailed crooked to one leg of the arch, at eye height: the crown stays clear for the title */}
          <group position={[i ? 3.05 : -3.05, 2.7, 0.12]} rotation={[0, i ? -0.25 : 0.25, i ? -0.09 : 0.07]} scale={0.8}>
            <mesh geometry={res.signGeo} material={res.signs[i]} />
          </group>
        </group>
      ))}

      <mesh geometry={res.drapes} material={res.drapeMat} />
      <mesh geometry={res.swag} material={res.swagMat} position={[0, 17.2, -33]} rotation={[0, 0, Math.PI]} />

      {/* sheer curtains framing the ring (fest night hangs printed curtains here instead: inside/PrintedCurtains.tsx) */}
      {banners && [-1, 1].flatMap((s) => [0, 1].map((k) => (
        <mesh key={`${s}${k}`} geometry={res.sheerGeo} material={res.sheer} position={[s * (22 + k * 5), 19, -5 - k * 7]} rotation={[0, s * (-0.75 + k * 0.2), 0]} renderOrder={3} />
      )))}

      {KING_POLES.map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh geometry={res.pole} material={res.poleMat} position={[0, 30, 0]} />
          {[10, 20, 30, 40, 50].map((y) => (
            <mesh key={y} geometry={res.band} material={res.iron} position={[0, y, 0]} />
          ))}
        </group>
      ))}

      {/* the lighting truss, and the two gilt halos that hang over the ring */}
      <mesh geometry={res.truss} material={res.iron} position={[0, 25, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={res.truss} material={res.iron} position={[0, 27.8, 0]} rotation={[Math.PI / 2, 0, 0]} />
      <Instances geometry={res.strut} material={res.iron} items={struts} />
      <Instances geometry={res.can} material={res.iron} items={cans} />
      <group ref={ringRef} visible={!restyled}>
        <mesh geometry={res.halo} material={res.haloMat} position={[0, 18.5, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={res.haloOuter} material={res.haloMat} position={[0, 21, 0]} rotation={[Math.PI / 2, 0, 0]} />
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2
          return <mesh key={i} geometry={res.wire} material={res.iron} position={[Math.sin(a) * 11.5, 22, Math.cos(a) * 11.5]} scale={[1, 7, 1]} />
        })}
      </group>

      <mesh geometry={res.wires} material={res.iron} />
      <instancedMesh ref={strandRef} args={[res.bulbGeo, res.bulbMat, bulbs.strand.length]} frustumCulled={false} />
      <instancedMesh ref={marqueeRef} args={[res.lampBulb, res.bulbMat, marquee.length]} frustumCulled={false} />

      {/* the flat banner paintings (fest night hangs printed curtains here instead: inside/PrintedCurtains.tsx) */}
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = (i / 8 - 0.5 + 0.0625) * 3.4 + 0.0
        if (!banners || Math.abs(a) < 0.3) return null
        return <mesh key={i} geometry={res.bannerGeo} material={i % 2 ? res.bannerA : res.bannerB} position={[Math.sin(a) * 58, 33, Math.cos(a) * 58]} rotation={[0, a + Math.PI, 0]} />
      })}

      {/* empty trapezes, still swinging */}
      {[[-13, 2], [14, -4]].map(([x, z], i) => (
        <group key={i} ref={i ? swingB : swing} position={[x, 44, z]}>
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={res.rope} material={res.iron} position={[s * 1.1, -13, 0]} />
          ))}
          <mesh geometry={res.ropeBar} material={res.gold} position={[0, -26, 0]} rotation={[0, 0, Math.PI / 2]} />
        </group>
      ))}
    </group>
  )
}
