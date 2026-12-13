// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
import { memo, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { fest as FEST } from '../../data/fest'
import { mix, PAL } from '../../lib/palette'

/**
 * Fest-night dressing over the real campus (illustrative, generated from the OSM road data):
 *  - welcome arches over the main road at the main gate, the north gate and the SNCC / OAT fest zone
 *  - cross-road bunting with string lights along the named main roads, feather banners
 *  - a glowing stall street around the OAT / SNCC
 *  - sweeping searchlights over the fest zone; the bulbs chase and twinkle (frames come from FestNight's clock)
 * Positions are in the model frame (x = east, z = -north). Everything is instanced: a handful of draw calls,
 * and no real lights: the bulbs are unlit emissive colour.
 */
// warm light only: everything that glows (bulbs, signs, canopies, bunting) uses the palette's light roles
const WARM = mix(PAL.lightHalo, PAL.lightCore, 0.4)
const PALETTE = [PAL.lightHalo, PAL.lightCore, mix(PAL.lightHalo, PAL.bg, 0.3), PAL.canvasB, WARM, mix(PAL.lightHalo, PAL.metal, 0.4)]
const MAIN_ROAD = /main road|hostel road|hospital road|road to rcc|tihan/i
// ENU (east, north) anchors from OSM: main gate entry arch, north gate, Open Amphitheatre (SNCC)
const ANCHORS = {
  mainGate: { e: -128, n: -1290 },
  northGate: { e: 452, n: 955 },
  festZone: { e: 283, n: 1055 },
}
const TITLE = FEST.name.toUpperCase().replace('NVISION', 'nVISION')

function rng(seed) {
  let s = seed >>> 0
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
}
function inPoly(x, z, poly) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) c = !c
  }
  return c
}
function makeBlocker(buildings, areas) {
  const polys = [...buildings.map((b) => b.model.footprint), ...areas.filter((a) => ['sports', 'venue', 'water'].includes(a.category)).map((a) => a.model.footprint)]
    .filter((p) => p?.length > 2)
    .map((p) => {
      const xs = p.map((q) => q.x)
      const zs = p.map((q) => q.z)
      return { p, x0: Math.min(...xs) - 2, x1: Math.max(...xs) + 2, z0: Math.min(...zs) - 2, z1: Math.max(...zs) + 2 }
    })
  return (x, z) => polys.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inPoly(x, z, b.p))
}
// stations every `step` metres along a polyline: { p, t (unit tangent), n (unit normal) }
function stations(pts, step, offset = 0) {
  const out = []
  let carry = offset
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const dx = b.x - a.x
    const dz = b.z - a.z
    const L = Math.hypot(dx, dz)
    if (L < 0.01) continue
    const t = { x: dx / L, z: dz / L }
    for (let s = carry; s < L; s += step) out.push({ p: { x: a.x + t.x * s, z: a.z + t.z * s }, t, n: { x: -t.z, z: t.x } })
    carry = (((carry - L) % step) + step) % step
  }
  return out
}
function nearestOnRoads(roads, x, z) {
  let best = null
  for (const r of roads)
    for (let i = 0; i < r.model.length - 1; i++) {
      const a = r.model[i]
      const b = r.model[i + 1]
      const dx = b.x - a.x
      const dz = b.z - a.z
      const L2 = dx * dx + dz * dz || 1e-9
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2))
      const px = a.x + dx * u
      const pz = a.z + dz * u
      const d = Math.hypot(px - x, pz - z)
      if (!best || d < best.d) {
        const L = Math.sqrt(L2)
        best = { d, p: { x: px, z: pz }, t: { x: dx / L, z: dz / L }, w: r.width || 7 }
      }
    }
  return best
}
const SIGN_BG = [PAL.bg, mix(PAL.lightHalo, PAL.bg, 0.55), PAL.bg]
function textTexture(lines, w = 1024, h = 256, bg = SIGN_BG) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  const grad = g.createLinearGradient(0, 0, w, 0)
  bg.forEach((col, i) => grad.addColorStop(i / (bg.length - 1), col))
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  g.fillStyle = 'rgba(255,255,255,0.1)'
  for (let x = -h; x < w; x += 46) g.fillRect(x, 0, 14, h)
  g.fillStyle = PAL.lightCore
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  lines.forEach(([txt, size, y]) => {
    g.font = `400 ${size}px "Pirata One", Georgia, serif`
    g.fillText(txt, w / 2, y)
  })
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function buildFest(roads, buildings, areas, transform) {
  const R = rng(2027)
  const blocked = makeBlocker(buildings, areas)
  const m = (e, n) => transform.mapToModel(e, n)
  const main = roads.filter((r) => r.name && MAIN_ROAD.test(r.name) && r.model.length > 1)
  const flags = []
  const bulbs = []
  const poles = []
  const banners = []
  const stalls = []
  const arches = []
  const poleH = 6.2

  // cross-road bunting every 30 m on the main roads, with string lights
  const placedPoles = []
  const far = (x, z, d) => placedPoles.every((q) => Math.hypot(q.x - x, q.z - z) > d)
  for (const r of main) {
    const half = (r.width || 7) / 2 + 1.0
    for (const s of stations(r.model, 30, 8)) {
      const A = { x: s.p.x + s.n.x * half, z: s.p.z + s.n.z * half }
      const B = { x: s.p.x - s.n.x * half, z: s.p.z - s.n.z * half }
      if (blocked(A.x, A.z) || blocked(B.x, B.z) || !far(A.x, A.z, 12)) continue
      placedPoles.push(A, B)
      poles.push(A, B)
      const span = Math.hypot(B.x - A.x, B.z - A.z)
      const yaw = Math.atan2(B.z - A.z, B.x - A.x)
      for (const sag of [0.7, 1.5]) {
        const top = poleH - (sag > 1 ? 0.9 : 0)
        const nFlags = Math.floor(span / 0.62)
        for (let k = 1; k < nFlags; k++) {
          const u = k / nFlags
          flags.push({ x: A.x + (B.x - A.x) * u, y: top - sag * 4 * u * (1 - u), z: A.z + (B.z - A.z) * u, yaw, c: PALETTE[(k + (sag > 1 ? 2 : 0)) % 5] })
        }
        const nB = Math.floor(span / 1.1)
        for (let k = 1; k < nB; k++) {
          const u = k / nB
          bulbs.push({ x: A.x + (B.x - A.x) * u, y: top - sag * 4 * u * (1 - u) + 0.05, z: A.z + (B.z - A.z) * u, c: k % 3 ? PAL.lightCore : PAL.lightHalo })
        }
      }
    }
    // feather banners, alternating sides, every 45 m
    let side = 1
    for (const s of stations(r.model, 45, 23)) {
      const off = half + 1.6
      const x = s.p.x + s.n.x * off * side
      const z = s.p.z + s.n.z * off * side
      side = -side
      if (blocked(x, z)) continue
      banners.push({ x, z, yaw: Math.atan2(s.t.z, s.t.x), c: PALETTE[banners.length % 4] })
    }
  }

  // welcome arches over the road at the gates and the fest zone
  for (const [key, a] of Object.entries(ANCHORS)) {
    const q = m(a.e, a.n)
    const hit = nearestOnRoads(main.length ? main : roads, q.x, q.z)
    if (!hit || hit.d > 120) continue
    arches.push({ key, x: hit.p.x, z: hit.p.z, yaw: Math.atan2(hit.t.z, hit.t.x), span: Math.max(14, hit.w + 9) })
  }

  // stall street around the OAT / SNCC fest zone
  const fz = m(ANCHORS.festZone.e, ANCHORS.festZone.n)
  for (const r of roads) {
    if (!['service', 'unclassified', 'tertiary', 'residential', 'pedestrian'].includes(r.type)) continue
    const half = (r.width || 6) / 2 + 3.4
    for (const s of stations(r.model, 6.5, 2)) {
      if (Math.hypot(s.p.x - fz.x, s.p.z - fz.z) > 260 || stalls.length > 90) continue
      for (const sd of [1, -1]) {
        const x = s.p.x + s.n.x * half * sd
        const z = s.p.z + s.n.z * half * sd
        if (blocked(x, z) || stalls.some((o) => Math.hypot(o.x - x, o.z - z) < 5.2)) continue
        stalls.push({ x, z, yaw: Math.atan2(s.t.z, s.t.x), c: PALETTE[Math.floor(R() * 5)] })
      }
    }
  }
  return { flags, bulbs, poles, banners, stalls, arches, fz }
}

const _o = new THREE.Object3D()
const _c = new THREE.Color()
function instanced(geo, mat, list, place) {
  if (!list.length) return null
  const im = new THREE.InstancedMesh(geo, mat, list.length)
  list.forEach((it, i) => {
    place(_o, it)
    _o.updateMatrix()
    im.setMatrixAt(i, _o.matrix)
    if (it.c) im.setColorAt(i, _c.set(it.c))
  })
  im.instanceMatrix.needsUpdate = true
  if (im.instanceColor) im.instanceColor.needsUpdate = true
  im.raycast = () => {}
  return im
}

function Arch({ a, shadows }) {
  const tex = useMemo(
    () => ({
      front: textTexture([[`${TITLE} ${FEST.year}`, 120, 110], [`WELCOME TO ${FEST.institute.toUpperCase()}`, 46, 205]]),
      back: textTexture([[TITLE, 130, 128]]),
    }),
    [],
  )
  useEffect(() => () => Object.values(tex).forEach((t) => t.dispose()), [tex])
  const H = 11
  const beam = 3.2
  const W = a.span
  return (
    <group position={[a.x, 0, a.z]} rotation-y={-a.yaw + Math.PI / 2}>
      {[-1, 1].map((sd) => (
        <group key={sd} position={[(sd * (W + 2.6)) / 2, 0, 0]}>
          <mesh position={[0, H / 2, 0]} castShadow={shadows}>
            <boxGeometry args={[2.6, H, 2.6]} />
            <meshStandardMaterial color={PAL.surface} roughness={0.5} metalness={0.3} emissive={PAL.lightHalo} emissiveIntensity={0.3} />
          </mesh>
          <mesh position={[0, H + 1.2, 0]}>
            <octahedronGeometry args={[1.4, 0]} />
            <meshBasicMaterial color={PAL.lightHalo} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, H - beam / 2, 0]} castShadow={shadows}>
        <boxGeometry args={[W + 5.2, beam, 1.6]} />
        <meshStandardMaterial color={PAL.bg} roughness={0.6} />
      </mesh>
      <mesh position={[0, H - beam / 2, 0.81]}>
        <planeGeometry args={[W + 4.6, beam - 0.3]} />
        <meshBasicMaterial map={tex.front} toneMapped={false} />
      </mesh>
      <mesh position={[0, H - beam / 2, -0.81]} rotation-y={Math.PI}>
        <planeGeometry args={[W + 4.6, beam - 0.3]} />
        <meshBasicMaterial map={tex.back} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Searchlights({ fz }) {
  const group = useRef()
  const beams = useMemo(() => {
    const geo = new THREE.CylinderGeometry(9, 0.6, 260, 20, 1, true)
    geo.translate(0, 130, 0)
    const mat = new THREE.MeshBasicMaterial({ color: PAL.lightHalo, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
    return { geo, mat }
  }, [])
  useEffect(() => () => {
    beams.geo.dispose()
    beams.mat.dispose()
  }, [beams])
  const spots = useMemo(() => [-1, 1, -0.5, 0.5].map((k, i) => ({ dx: k * 70, dz: i < 2 ? 50 : -50, ph: i * 1.7 })), [])
  useFrame(({ clock }) => {
    if (!group.current) return
    const t = clock.elapsedTime
    group.current.children.forEach((b, i) => {
      b.rotation.z = Math.sin(t * 0.45 + spots[i].ph) * 0.55
      b.rotation.x = Math.cos(t * 0.33 + spots[i].ph) * 0.35
    })
    // frames come from the fest-night clock (FestNight.tsx), which keeps the on-demand canvas ticking
  })
  return (
    <group ref={group}>
      {spots.map((s, i) => (
        <mesh key={i} geometry={beams.geo} material={beams.mat} position={[fz.x + s.dx, 1, fz.z + s.dz]} />
      ))}
    </group>
  )
}

const FestDressing = memo(function FestDressing({ roads, buildings, areas, transform, shadows, searchlights }) {
  const fest = useMemo(() => (roads?.length && transform ? buildFest(roads, buildings ?? [], areas ?? [], transform) : null), [roads, buildings, areas, transform])
  const meshes = useMemo(() => {
    if (!fest) return null
    const flagGeo = new THREE.BufferGeometry()
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.26, 0, 0, 0.26, 0, 0, 0, -0.55, 0], 3))
    flagGeo.computeVertexNormals()
    const flagMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, emissive: WARM, emissiveIntensity: 0.25 })
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 6.4, 6).translate(0, 3.2, 0)
    const poleMat = new THREE.MeshStandardMaterial({ color: PAL.surface, roughness: 0.5, metalness: 0.4 })
    const bulbGeo = new THREE.OctahedronGeometry(0.13, 0)
    const bulbMat = new THREE.MeshBasicMaterial({ toneMapped: false })
    // festoon chase: a wave of light runs along each string, with a little twinkle per bulb
    bulbMat.userData.uTime = { value: 0 }
    bulbMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = bulbMat.userData.uTime
      sh.vertexShader = sh.vertexShader
        .replace('void main() {', 'varying float vPh;\nvoid main() {')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPh = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.55;')
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform float uTime;\nvarying float vPh;\nvoid main() {')
        .replace('#include <opaque_fragment>', 'outgoingLight *= 0.3 + 0.7 * smoothstep(-0.2, 0.6, sin(vPh - uTime * 3.0)) + 0.25 * sin(uTime * 7.0 + vPh * 13.0);\n  #include <opaque_fragment>')
    }
    const bannerTex = textTexture([['ELAN', 150, 300], ['&', 110, 470], ['nVISION', 104, 640]], 256, 1024, ['#ffffff', '#ffffff'])
    const bannerGeo = new THREE.PlaneGeometry(1.0, 3.6).translate(0.5, 3.0, 0)
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTex, side: THREE.DoubleSide, roughness: 0.8, emissive: WARM, emissiveMap: bannerTex, emissiveIntensity: 0.5 })
    const bpoleGeo = new THREE.CylinderGeometry(0.05, 0.06, 5.0, 5).translate(0, 2.5, 0)
    const stallBase = new THREE.BoxGeometry(3.4, 1.05, 2.6).translate(0, 0.52, 0)
    const stallBaseMat = new THREE.MeshStandardMaterial({ color: PAL.canvasB, roughness: 0.8 })
    const stallRoof = new THREE.ConeGeometry(2.55, 1.5, 4, 1).rotateY(Math.PI / 4).translate(0, 3.25, 0)
    const stallRoofMat = new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: WARM, emissiveIntensity: 0.4 })
    const list = [
      instanced(flagGeo, flagMat, fest.flags, (o, f) => {
        o.position.set(f.x, f.y, f.z)
        o.rotation.set(0, -f.yaw, 0)
      }),
      instanced(poleGeo, poleMat, fest.poles, (o, p) => {
        o.position.set(p.x, 0, p.z)
        o.rotation.set(0, 0, 0)
      }),
      instanced(bpoleGeo, poleMat, fest.banners, (o, b) => {
        o.position.set(b.x, 0, b.z)
        o.rotation.set(0, 0, 0)
      }),
      instanced(bannerGeo, bannerMat, fest.banners, (o, b) => {
        o.position.set(b.x, 0, b.z)
        o.rotation.set(0, -b.yaw, 0)
      }),
      instanced(stallBase, stallBaseMat, fest.stalls, (o, s) => {
        o.position.set(s.x, 0, s.z)
        o.rotation.set(0, -s.yaw, 0)
      }),
      instanced(stallRoof, stallRoofMat, fest.stalls, (o, s) => {
        o.position.set(s.x, 0, s.z)
        o.rotation.set(0, -s.yaw, 0)
      }),
      instanced(bulbGeo, bulbMat, fest.bulbs, (o, b) => {
        o.position.set(b.x, b.y, b.z)
        o.rotation.set(0, 0, 0)
      }),
    ]
    // stall counters and roofs stand on thin posts at the four corners
    const legGeo = new THREE.BoxGeometry(0.1, 2.6, 0.1)
    const legs = []
    for (const s of fest.stalls) {
      const c = Math.cos(-s.yaw)
      const sn = Math.sin(-s.yaw)
      for (const [lx, lz] of [
        [-1.6, -1.2],
        [1.6, -1.2],
        [-1.6, 1.2],
        [1.6, 1.2],
      ])
        legs.push({ x: s.x + lx * c + lz * sn, z: s.z - lx * sn + lz * c })
    }
    list.push(
      instanced(legGeo, poleMat, legs, (o, l) => {
        o.position.set(l.x, 1.3, l.z)
        o.rotation.set(0, 0, 0)
      }),
    )
    const meshList = list.filter(Boolean)
    for (const im of meshList) im.castShadow = shadows && im.material !== bulbMat
    return { list: meshList, bulbMat, dispose: [flagGeo, flagMat, poleGeo, poleMat, bulbGeo, bulbMat, bannerTex, bannerGeo, bannerMat, bpoleGeo, stallBase, stallBaseMat, stallRoof, stallRoofMat, legGeo] }
  }, [fest, shadows])
  useEffect(() => () => meshes?.dispose.forEach((d) => d.dispose()), [meshes])
  useFrame(({ clock }) => {
    if (meshes) meshes.bulbMat.userData.uTime.value = clock.elapsedTime
  })
  if (!fest || !meshes) return null
  return (
    <group>
      {meshes.list.map((im, i) => (
        <primitive key={i} object={im} />
      ))}
      {fest.arches.map((a) => (
        <Arch key={a.key} a={a} shadows={shadows} />
      ))}
      {searchlights && <Searchlights fz={fest.fz} />}
    </group>
  )
})

export default FestDressing
