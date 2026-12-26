import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Path, Shape, Vector2 } from 'three'
import title from './art/title.json'

/**
 * The marquee's extruded lettering, shared by TitleSign and the worker that builds it off the main thread
 * (titleExtrude.worker.ts). Pure maths on the static outlines: the same code on either thread gives the same bytes.
 */
/** letter height; the width follows the lettering's own proportions */
export const SIZE = 1.62
export const DEPTH = 0.3
/** the ampersand hangs from one chain and swings */
export const BROKEN = 4
export const WIDTH = title.aspect * SIZE

export type Letter = (typeof title.letters)[number]

/** A letter of the fest's lettering, Honey Star (outlines from scripts/build-title-sign.py), in sign space. */
export function letterShape(l: Letter, ox = 0, oy = 0) {
  const pt = ([x, y]: number[]) => new Vector2(x * SIZE - WIDTH / 2 - ox, y * SIZE - oy)
  const s = new Shape(l.outer.map(pt))
  s.holes = l.holes.map((h) => new Path(h.map(pt)))
  return s
}

/** the letters that hang still, and the swinging one built round its own hanging point (so it pivots there) */
export function titleShapes() {
  const steady = title.letters.filter((_, i) => i !== BROKEN).map((l) => letterShape(l))
  const amp = title.letters[BROKEN]
  const ampX = (Math.min(...amp.outer.map((p) => p[0])) + Math.max(...amp.outer.map((p) => p[0]))) / 2
  const pivot = new Vector2(ampX * SIZE - WIDTH / 2, SIZE)
  const loose = letterShape(amp, pivot.x, pivot.y)
  return { steady, loose, amp, pivot }
}

/**
 * Extrusion leaves a few zero-length normals on collapsed bevel corners. In the
 * shader those normalise to NaN, and a single NaN pixel under a light is smeared
 * by the bloom pass into a white rectangle. Point them forward instead.
 */
function fixDegenerateNormals(g: BufferGeometry) {
  const n = g.attributes.normal as BufferAttribute
  for (let i = 0; i < n.count; i++) {
    const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i))
    if (!(l > 1e-4)) n.setXYZ(i, 0, 0, 1)
  }
  n.needsUpdate = true
}

export function extrude(shapes: Shape | Shape[]): BufferGeometry {
  const g = new ExtrudeGeometry(shapes, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.016, bevelSegments: 2 })
  fixDegenerateNormals(g)
  g.translate(0, 0, -DEPTH / 2)
  return g
}

/**
 * Letters extruded one at a time and joined end to end are the same bytes as one extrusion of them all: three adds
 * each shape's vertices in turn with a group per part, and every normal is a face normal (the geometry is not
 * indexed), so nothing depends on the neighbours. That lets the work be split into one letter per idle moment.
 */
export function join(parts: BufferGeometry[]): BufferGeometry {
  const g = new BufferGeometry()
  for (const name of Object.keys(parts[0].attributes)) {
    const size = parts[0].attributes[name].itemSize
    const all = new Float32Array(parts.reduce((n, p) => n + p.attributes[name].array.length, 0))
    let o = 0
    for (const p of parts) {
      all.set(p.attributes[name].array as Float32Array, o)
      o += p.attributes[name].array.length
    }
    g.setAttribute(name, new BufferAttribute(all, size))
  }
  let start = 0
  for (const p of parts) {
    for (const x of p.groups) g.addGroup(start + x.start, x.count, x.materialIndex)
    start += p.attributes.position.count
  }
  parts.forEach((p) => p.dispose())
  return g
}

/**
 * The marquee's letters extruded ahead, one per idle moment, from the moment the stage's code arrives (during the
 * loader): its mount at the gate is then only meshes. In one go the extrusion was one task of ~130 ms on an Intel
 * UHD and ~200-500 ms on a 4x-throttled phone (measured 2026-12-26). `takeTitle` finishes whatever is left and hands
 * the result over once; a later mount extrudes afresh.
 */
type Ahead = { shapes: ReturnType<typeof titleShapes>; steady: BufferGeometry[]; loose: BufferGeometry | null }
let ahead: Ahead | null = null
const idle = (fn: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 16))

export function extrudeAhead() {
  if (ahead || typeof window === 'undefined') return
  const a: Ahead = (ahead = { shapes: titleShapes(), steady: [], loose: null })
  const next = () => {
    if (ahead !== a) return
    if (a.steady.length < a.shapes.steady.length) a.steady.push(extrude(a.shapes.steady[a.steady.length]))
    else if (!a.loose) a.loose = extrude(a.shapes.loose)
    else return
    idle(next)
  }
  idle(next)
}

export function takeTitle() {
  const a = ahead ?? { shapes: titleShapes(), steady: [], loose: null }
  ahead = null
  while (a.steady.length < a.shapes.steady.length) a.steady.push(extrude(a.shapes.steady[a.steady.length]))
  return { ...a.shapes, steadyGeo: join(a.steady), looseGeo: a.loose ?? extrude(a.shapes.loose) }
}
