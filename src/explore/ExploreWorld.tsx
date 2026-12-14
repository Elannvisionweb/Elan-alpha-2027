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
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#0a070d'
  g.fillRect(0, 0, 512, 512)
  // running-bond pavers, each a slightly different dark
  const rows = 8
  const h = 512 / rows
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let r = 0; r < rows; r++) {
    const cols = 4
    const w = 512 / cols
    for (let i = 0; i <= cols; i++) {
      const x = i * w + (r % 2) * (w / 2) - w / 2
      const k = 20 + rnd() * 16
      g.fillStyle = `rgb(${k + 4},${k},${k + 10})`
      g.fillRect(x + 2, r * h + 2, w - 4, h - 4)
      g.fillStyle = `rgba(0,0,0,${0.1 + rnd() * 0.2})`
      g.fillRect(x + 2, r * h + 2, w - 4, 3)
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function ExploreWorld() {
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
    const hole = new THREE.Path()
    hole.absarc(0, 0, TENT_R + 2, 0, Math.PI * 2, true)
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
    return { yard, yardMat, tex, ironGeo, lampGeo, iron, lampMat }
  }, [])
  useEffect(
    () => () => {
      res.yard.dispose()
      res.yardMat.dispose()
      res.tex.dispose()
      res.ironGeo.dispose()
      res.lampGeo.dispose()
      res.iron.dispose()
      res.lampMat.dispose()
    },
    [res],
  )
  return (
    <group position={[0, GROUND, 0]} userData={{ noSolid: true }}>
      <mesh geometry={res.yard} material={res.yardMat} position={[0, -0.02, 0]} receiveShadow />
      <mesh geometry={res.ironGeo} material={res.iron} />
      <mesh geometry={res.lampGeo} material={res.lampMat} />
    </group>
  )
}
