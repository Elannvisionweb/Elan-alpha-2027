// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mix, PAL } from '../../lib/palette'

/**
 * The campus compound wall (2.4 m with coping and piers) along the OSM boundary, with gaps where campus
 * roads cross it (the gates). Vertex-coloured and merged into one draw call. Map frame: x = east, z = -north.
 */
const WALL = mix(PAL.canvasB, PAL.surface, 0.45)
const COPING = mix(PAL.metal, PAL.bg, 0.3)
const PIER = mix(PAL.canvasB, PAL.surface, 0.3)

const col = new THREE.Color()
function paint(geo, hex) {
  col.set(hex)
  const n = geo.attributes.position.count
  const c = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3)
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return geo
}

// vertical wall strip along a polyline from y0 to y1, thickness t (box per segment)
function wallStrip(pts, y0, y1, t) {
  const parts = []
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    const L = Math.hypot(b.x - a.x, b.z - a.z)
    if (L < 0.5) continue
    const g = new THREE.BoxGeometry(L + t, y1 - y0, t)
    g.rotateY(-Math.atan2(b.z - a.z, b.x - a.x))
    g.translate((a.x + b.x) / 2, (y0 + y1) / 2, (a.z + b.z) / 2)
    parts.push(g.toNonIndexed())
    g.dispose()
  }
  return parts
}

function segCross(p1, p2, p3, p4) {
  const d = (p2.x - p1.x) * (p4.z - p3.z) - (p2.z - p1.z) * (p4.x - p3.x)
  if (Math.abs(d) < 1e-9) return null
  const t = ((p3.x - p1.x) * (p4.z - p3.z) - (p3.z - p1.z) * (p4.x - p3.x)) / d
  const u = ((p3.x - p1.x) * (p2.z - p1.z) - (p3.z - p1.z) * (p2.x - p1.x)) / d
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: p1.x + t * (p2.x - p1.x), z: p1.z + t * (p2.z - p1.z) } : null
}

// split the closed boundary into wall runs, leaving `gap` m openings where campus roads cross
const GATE_ROADS = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service'])
function wallRuns(boundary, roads, gap = 9) {
  const ring = [...boundary, boundary[0]]
  const cuts = []
  for (const r of roads) {
    if (!GATE_ROADS.has(r.type)) continue
    const p = r.model
    for (let k = 0; k < p.length - 1; k++)
      for (let i = 0; i < ring.length - 1; i++) {
        const x = segCross(ring[i], ring[i + 1], p[k], p[k + 1])
        if (x) cuts.push(x)
      }
  }
  const runs = []
  let cur = []
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i]
    const b = ring[i + 1]
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2))
    for (let s = 0; s <= n; s++) {
      const q = { x: a.x + ((b.x - a.x) * s) / n, z: a.z + ((b.z - a.z) * s) / n }
      if (cuts.some((c) => Math.hypot(c.x - q.x, c.z - q.z) < gap)) {
        if (cur.length > 1) runs.push(cur)
        cur = []
      } else cur.push(q)
    }
  }
  if (cur.length > 1) runs.push(cur)
  return runs
}

function buildWall(boundary, roads) {
  const solid = []
  for (const run of wallRuns(boundary, roads)) {
    for (const g of wallStrip(run, -0.2, 2.4, 0.3)) solid.push(paint(g, WALL))
    for (const g of wallStrip(run, 2.4, 2.6, 0.45)) solid.push(paint(g, COPING))
    for (let i = 0; i < run.length; i += 3) {
      const box = new THREE.BoxGeometry(0.55, 3.0, 0.55)
      const g = box.toNonIndexed()
      box.dispose()
      g.translate(run[i].x, 1.3, run[i].z)
      solid.push(paint(g, PIER))
    }
  }
  for (const g of solid) for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k)
  const merged = solid.length ? mergeGeometries(solid, false) : null
  solid.forEach((g) => g.dispose())
  return merged
}

const BoundaryWall = memo(function BoundaryWall({ boundary, roads, shadows }) {
  const geo = useMemo(() => (boundary?.length ? buildWall(boundary, roads ?? []) : null), [boundary, roads])
  useEffect(() => () => geo?.dispose(), [geo])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), [])
  useEffect(() => () => mat.dispose(), [mat])
  if (!geo) return null
  return <mesh geometry={geo} material={mat} castShadow={shadows} receiveShadow={shadows} />
})

export default BoundaryWall
