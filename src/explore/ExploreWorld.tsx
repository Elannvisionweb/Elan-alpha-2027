import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { BitmapTextureLoader } from '../three/bitmapTexture'
import { TENT_R } from '../three/show/state'
import { BOUNDS, GROUND } from './world'
import { aniso, detectQuality } from '../lib/device'

/*
 * What keeps the walkable carnival from looking like an island. The landing's avenue is a 110 m strip of dirt
 * under the lens; walking to the Pronite stage and the wheel goes well past its edge, where there was nothing.
 * This adds (1) a dark paved yard (just above the scene's black far-field ground, just under the avenue's dirt), running out into the fog, with a hole where the big top
 * stands, and (2) an iron fence along the walkable limit with a lamp on every other post, so the boundary
 * reads as the fairground's own edge rather than an invisible wall. Both are lit by the scene's own light.
 */

/** the fence stands this far outside BOUNDS so the walker's body never clips a post */
const FENCE_PAD = 1.6
const POST_GAP = 3.2
/** the tier with shadows and the GPU for physically based surfaces everywhere */
const rich = detectQuality() === 'high'

/**
 * The yard's pavers: running-bond slabs, each a slightly different dark, a faint grain, the texel edges softened. Baked
 * (public/assets/explore-yard.webp, 21 KB) from the seeded canvas painting that made them here until 2026-12-18 (it is
 * in git history): that painting, 9,000 small fills and a blur over 1024², took ~80 ms on a 4x-throttled
 * phone profile, in one frame of the walk's warm-up while the landing runs. Now it is decoded off the main thread.
 */
function yardTexture() {
  const t = new BitmapTextureLoader().load('/assets/explore-yard.webp')
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso(16)
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  return t
}

/**
 * The yard and the fence, under the ground line. `fence={false}` builds only the yard: built ahead of the walk
 * (ExploreMode's Props) the two come in separate frames, ~25 ms of geometry and canvas painting each.
 */
export function ExploreWorld({ fence = true }: { fence?: boolean }) {
  return (
    <group position={[0, GROUND, 0]} userData={{ noSolid: true }}>
      <Yard />
      {fence && <Fence />}
    </group>
  )
}

function Yard() {
  const res = useMemo(() => {
    // the yard: a huge square with the big top's footprint cut out of it
    const R = 700
    const shape = new THREE.Shape()
    // (rotateX(-90°) below maps shape-y to world -z, so the +z side the avenue runs out along is -shape-y)
    shape.moveTo(-R, -(R + 200))
    shape.lineTo(R, -(R + 200))
    shape.lineTo(R, R)
    shape.lineTo(-R, R)
    shape.closePath()
    // one hole: the big top's footprint joined to the avenue's own paved strip (x +-55, z 74..219), which has its own
    // ground. Overlapping it with the yard left a seam where the yard's depth offset started to win with distance.
    const hole = new THREE.Path()
    const HX = 55
    const HZ0 = 74
    const HZ1 = 219
    const rr = TENT_R + 2
    const a0 = Math.atan2(HZ0, Math.sqrt(rr * rr - HZ0 * HZ0))
    hole.moveTo(-HX, -HZ1)
    hole.lineTo(-HX, -HZ0)
    hole.lineTo(-Math.sqrt(rr * rr - HZ0 * HZ0), -HZ0)
    // round the back of the tent (x = r cos a, z = r sin a; shape-y is -z)
    const steps = 96
    const from = Math.PI - a0
    const to = a0 + Math.PI * 2
    for (let i = 1; i <= steps; i++) {
      const a = from + ((to - from) * i) / steps
      hole.lineTo(rr * Math.cos(a), -rr * Math.sin(a))
    }
    hole.lineTo(HX, -HZ0)
    hole.lineTo(HX, -HZ1)
    hole.closePath()
    shape.holes.push(hole)
    // the shape is in (x, y); lay it flat
    const yard = new THREE.ShapeGeometry(shape, 48)
    yard.rotateX(-Math.PI / 2)
    const uv = yard.getAttribute('uv') as THREE.BufferAttribute
    const pos = yard.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 3.6, pos.getZ(i) / 3.6)
    const tex = yardTexture()
    // far from the avenue's bulbs nothing lights the yard, so it carries a faint light of its own: dim pavers, never black
    // high: the physically based paving; the other tiers have no shadows to receive and the yard reads by its own
    // glow, so a Lambert surface (no specular per light) carries the same colour for far less per pixel on the
    // walk's widest surface
    const yardOpts = { map: tex, color: '#6a6475', emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 1.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
    const yardMat = rich ? new THREE.MeshStandardMaterial({ ...yardOpts, roughness: 0.92, metalness: 0 }) : new THREE.MeshLambertMaterial(yardOpts)
    return { yard, yardMat, tex }
  }, [])
  useEffect(
    () => () => {
      res.yard.dispose()
      res.yardMat.dispose()
      res.tex.dispose()
    },
    [res],
  )
  return <mesh geometry={res.yard} material={res.yardMat} position={[0, -0.02, 0]} receiveShadow={rich} />
}

function Fence() {
  const res = useMemo(() => {
    // the fence: x = left / right of the walkable area, z = the far end; the left side stops where the big top's wall meets it
    const x0 = BOUNDS.x0 - FENCE_PAD
    const x1 = BOUNDS.x1 + FENCE_PAD
    const z1 = BOUNDS.z1 + FENCE_PAD
    const leftStart = Math.sqrt(Math.max(0, (TENT_R + 3) ** 2 - x0 * x0))
    const runs: [number, number, number, number][] = [
      [x0, leftStart, x0, z1],
      [x0, z1, x1, z1],
      [x1, z1, x1, BOUNDS.z0 - 2],
    ]
    // Each part is one shape, placed many times: drawn instanced (5 draws) rather than hundreds of small geometries
    // generated and merged, which took 40 ms on a desktop and 160 ms on a phone to build (the walk's warm-up does it
    // while the landing runs). The same parts, sizes and material as the merged fence.
    const posts: THREE.Matrix4[] = []
    const caps: THREE.Matrix4[] = []
    const lamps: THREE.Matrix4[] = []
    const rails: THREE.Matrix4[] = []
    const pickets: THREE.Matrix4[] = []
    const q = new THREE.Quaternion()
    const one = new THREE.Vector3(1, 1, 1)
    const at = (x: number, y: number, z: number, rot = q.identity(), scale = one) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), rot, scale)
    let n = 0
    for (const [ax, az, bx, bz] of runs) {
      const len = Math.hypot(bx - ax, bz - az)
      const count = Math.max(1, Math.round(len / POST_GAP))
      const dx = (bx - ax) / count
      const dz = (bz - az) / count
      const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(dx, dz))
      const span = new THREE.Vector3(1, 1, Math.hypot(dx, dz))
      for (let i = 0; i <= count; i++) {
        const x = ax + dx * i
        const z = az + dz * i
        posts.push(at(x, 1.25, z))
        caps.push(at(x, 2.58, z))
        if (n++ % 2 === 0) lamps.push(at(x, 2.95, z))
        if (i < count) {
          for (const y of [0.75, 1.75]) rails.push(at(x + dx / 2, y, z + dz / 2, yaw, span))
          // pickets between the posts
          for (let p = 1; p < 4; p++) pickets.push(at(x + dx * (p / 4), 0.95, z + dz * (p / 4)))
        }
      }
    }
    const iron = rich
      ? new THREE.MeshStandardMaterial({ color: '#2b2233', roughness: 0.5, metalness: 0.6, emissive: '#5a4670', emissiveIntensity: 0.7 })
      : new THREE.MeshLambertMaterial({ color: '#1d1724', emissive: '#5a4670', emissiveIntensity: 0.7 })
    const lampMat = new THREE.MeshBasicMaterial({ color: '#ffcf86', toneMapped: false })
    const parts: [THREE.BufferGeometry, THREE.Material, THREE.Matrix4[]][] = [
      [new THREE.CylinderGeometry(0.1, 0.13, 2.5, 7), iron, posts],
      [new THREE.SphereGeometry(0.17, 8, 6), iron, caps],
      [new THREE.BoxGeometry(0.07, 0.1, 1), iron, rails],
      [new THREE.BoxGeometry(0.05, 1.7, 0.05), iron, pickets],
      [new THREE.SphereGeometry(0.26, 10, 8), lampMat, lamps],
    ]
    const meshes = parts.map(([geo, mat, ms]) => {
      const m = new THREE.InstancedMesh(geo, mat, ms.length)
      ms.forEach((mx, i) => m.setMatrixAt(i, mx))
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
      return m
    })
    return { meshes, iron, lampMat }
  }, [])
  useEffect(
    () => () => {
      for (const m of res.meshes) {
        m.geometry.dispose()
        m.dispose()
      }
      res.iron.dispose()
      res.lampMat.dispose()
    },
    [res],
  )
  return (
    <>
      {res.meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </>
  )
}
