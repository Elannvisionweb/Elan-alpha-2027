import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { TENT_R } from '../three/show/state'
import { BOUNDS, GROUND } from './world'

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

function yardTexture() {
  const S = 1024
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.fillStyle = '#0a070d'
  g.fillRect(0, 0, S, S)
  // running-bond pavers, each a slightly different dark, with a faint grain
  const rows = 8
  const h = S / rows
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let r = 0; r < rows; r++) {
    const cols = 4
    const w = S / cols
    for (let i = 0; i <= cols; i++) {
      const x = i * w + (r % 2) * (w / 2) - w / 2
      const k = 20 + rnd() * 16
      g.fillStyle = `rgb(${k + 4},${k},${k + 10})`
      g.fillRect(x + 4, r * h + 4, w - 8, h - 8)
      g.fillStyle = `rgba(0,0,0,${0.1 + rnd() * 0.2})`
      g.fillRect(x + 4, r * h + 4, w - 8, 6)
    }
  }
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.02 + rnd() * 0.04})`
    g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 3, 2 + rnd() * 3)
  }
  // soften the stair-stepped texel edges
  const soft = document.createElement('canvas')
  soft.width = soft.height = S
  const sg = soft.getContext('2d')!
  sg.filter = 'blur(1.4px)'
  sg.drawImage(c, 0, 0)
  const t = new THREE.CanvasTexture(soft)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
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
    const yardMat = new THREE.MeshStandardMaterial({ map: tex, color: '#6a6475', emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 1.7, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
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
  return <mesh geometry={res.yard} material={res.yardMat} position={[0, -0.02, 0]} receiveShadow />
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
    const posts: THREE.BufferGeometry[] = []
    const rails: THREE.BufferGeometry[] = []
    const lamps: THREE.BufferGeometry[] = []
    let n = 0
    for (const [ax, az, bx, bz] of runs) {
      const len = Math.hypot(bx - ax, bz - az)
      const count = Math.max(1, Math.round(len / POST_GAP))
      const dx = (bx - ax) / count
      const dz = (bz - az) / count
      const yaw = Math.atan2(dx, dz)
      for (let i = 0; i <= count; i++) {
        const x = ax + dx * i
        const z = az + dz * i
        posts.push(new THREE.CylinderGeometry(0.1, 0.13, 2.5, 7).translate(x, 1.25, z), new THREE.SphereGeometry(0.17, 8, 6).translate(x, 2.58, z))
        if (n++ % 2 === 0) lamps.push(new THREE.SphereGeometry(0.26, 10, 8).translate(x, 2.95, z))
        if (i < count) {
          for (const y of [0.75, 1.75]) {
            const r = new THREE.BoxGeometry(0.07, 0.1, Math.hypot(dx, dz))
            r.rotateY(yaw)
            r.translate(x + dx / 2, y, z + dz / 2)
            rails.push(r)
          }
          // pickets between the posts
          for (let p = 1; p < 4; p++) {
            const f = p / 4
            rails.push(new THREE.BoxGeometry(0.05, 1.7, 0.05).translate(x + dx * f, 0.95, z + dz * f))
          }
        }
      }
    }
    const ironGeo = mergeGeometries([...posts, ...rails])!
    const lampGeo = mergeGeometries(lamps)!
    const iron = new THREE.MeshStandardMaterial({ color: '#2b2233', roughness: 0.5, metalness: 0.6, emissive: '#5a4670', emissiveIntensity: 0.7 })
    const lampMat = new THREE.MeshBasicMaterial({ color: '#ffcf86', toneMapped: false })
    return { ironGeo, lampGeo, iron, lampMat }
  }, [])
  useEffect(
    () => () => {
      res.ironGeo.dispose()
      res.lampGeo.dispose()
      res.iron.dispose()
      res.lampMat.dispose()
    },
    [res],
  )
  return (
    <>
      <mesh geometry={res.ironGeo} material={res.iron} />
      <mesh geometry={res.lampGeo} material={res.lampMat} />
    </>
  )
}
