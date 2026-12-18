import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react'
import { mix, PAL } from '../lib/palette'
import { CATEGORY_META } from './lib/campusSearch'

/**
 * The campus map flat, from above: for a device without a GPU behind WebGL (software rendering drew the 3D map at
 * about 2 frames a second, measured), or one whose 3D map failed. The same data as the 3D scene (model space: metres,
 * x east, z south), drawn on a 2D canvas: the ground, the campus wall, open areas, roads and paths, the buildings,
 * then the selection, the route, the pins and you. It answers the page the same way the 3D scene does (rigRef:
 * flyTo / reset / zoom / setView; the label buttons placed over it; onSelect / onHover / onUserInteract), so the
 * search, the details, the tour and walking directions work unchanged. It draws only when something changes.
 */

type XZ = { x: number; z: number }
type Place = { id: string; kind: string; name?: string | null; category?: string; model: XZ & { footprint?: XZ[] } }
type Road = { type: string; model: XZ[] }
type Label = { id: string; x: number; z: number; priority: number }
type Route = { model: XZ[]; access: { model: XZ[] }[]; destinationModel: XZ } | null
type User = (XZ & { accuracy?: number }) | null
type Rig = { flyTo: (p: XZ, distance?: number) => void; reset: () => void; zoom: (factor: number) => void; setView: (mode: string) => void }
type ModelData = { boundary: XZ[]; buildings: Place[]; areas: Place[]; roads: Road[] }

const VEHICLE = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'living_street'])
const COLOR = {
  sky: mix(PAL.surface, PAL.fill, 0.1),
  ground: mix(PAL.surface, PAL.metal, 0.35),
  wall: mix(PAL.metal, PAL.fill, 0.4),
  green: mix(PAL.poison, PAL.surface, 0.72),
  area: mix(PAL.surface, PAL.metal, 0.5),
  road: mix(PAL.metal, PAL.fill, 0.35),
  walk: mix(PAL.metal, PAL.surface, 0.35),
  building: mix(PAL.surface, PAL.fill, 0.32),
  edge: mix(PAL.fill, PAL.surface, 0.35),
  venue: mix(PAL.hot, PAL.surface, 0.45),
  hover: mix(PAL.interact, PAL.surface, 0.55),
  pick: PAL.interact,
}
// labels: always the selected one; venues and landmarks from mid zoom; every named place close in (pixels a metre)
const SHOW_AT = { 2: 0.3, 1: 0.85 } as Record<number, number>
const KEEP_OUT = '.cmap__head, .cmap__actions, .cmap__controls, .cmap__rail, .cmap__side.is-open, .cmap__details, .cmap__nav, .cmap__chip, .cmap__gps, .cmap__flatnote'
const hits = (a: Box, b: Box) => !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1)
type Box = { x0: number; x1: number; y0: number; y1: number }

function inside(p: XZ, poly: XZ[]) {
  let a = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const u = poly[i]
    const v = poly[j]
    if (u.z > p.z !== v.z > p.z && p.x < ((v.x - u.x) * (p.z - u.z)) / (v.z - u.z) + u.x) a = !a
  }
  return a
}
const ring = (pts: XZ[]) => {
  const p = new Path2D()
  pts.forEach((q, i) => (i ? p.lineTo(q.x, q.z) : p.moveTo(q.x, q.z)))
  p.closePath()
  return p
}
const line = (pts: XZ[]) => {
  const p = new Path2D()
  pts.forEach((q, i) => (i ? p.lineTo(q.x, q.z) : p.moveTo(q.x, q.z)))
  return p
}
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

export default function CampusFlat({
  modelData,
  venueIds,
  selectedId,
  hoveredId,
  onSelect,
  onHover,
  visibleFacilities,
  user,
  route,
  follow,
  rigRef,
  onUserInteract,
  labels,
  overlayRef,
}: {
  modelData: ModelData
  venueIds: Set<string>
  selectedId: string | null
  hoveredId: string | null
  onSelect: (id: string | null) => void
  onHover: (id: string | null) => void
  visibleFacilities: Place[]
  user: User
  route: Route
  follow: XZ | null
  rigRef: MutableRefObject<Rig | null>
  onUserInteract: () => void
  labels: Label[]
  overlayRef: RefObject<HTMLDivElement | null>
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  // everything the drawing reads, current without re-subscribing anything
  const live = useRef({ selectedId, hoveredId, visibleFacilities, user, route, labels, venueIds })
  live.current = { selectedId, hoveredId, visibleFacilities, user, route, labels, venueIds }
  const view = useRef({ cx: 0, cz: 0, s: 0.5, fit: 0.5, w: 1, h: 1, dpr: 1 })
  const anim = useRef<{ t0: number; ms: number; from: { cx: number; cz: number; s: number }; to: { cx: number; cz: number; s: number } } | null>(null)
  const frame = useRef(0)
  const fitted = useRef(false)
  const cache = useRef<{ canvas: HTMLCanvasElement; s: number; cx: number; cz: number; w: number; h: number; pad: number } | null>(null)
  const movedAt = useRef(0)
  const settleTimer = useRef(0)
  const labelState = useRef({ sizes: [] as [number, number][], keepAt: 0, keep: [] as Box[] })

  // the campus as paths in metres, built once
  const paths = useRef<ReturnType<typeof build> | null>(null)
  function build(d: ModelData) {
    const xs = d.boundary.map((p) => p.x)
    const zs = d.boundary.map((p) => p.z)
    const bounds = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
    const green = new Path2D()
    const area = new Path2D()
    for (const a of d.areas) if (a.model.footprint?.length) (a.category === 'green' || a.category === 'sports' ? green : area).addPath(ring(a.model.footprint))
    const road = new Path2D()
    const walk = new Path2D()
    for (const r of d.roads) (VEHICLE.has(r.type) ? road : walk).addPath(line(r.model))
    const buildings = new Path2D()
    const shapes = new Map<string, Path2D>()
    for (const b of d.buildings) {
      if (!b.model.footprint?.length) continue
      const p = ring(b.model.footprint)
      shapes.set(b.id, p)
      buildings.addPath(p)
    }
    for (const a of d.areas) if (a.model.footprint?.length) shapes.set(a.id, ring(a.model.footprint))
    return { bounds, wall: ring(d.boundary), green, area, road, walk, buildings, shapes }
  }

  const request = () => {
    if (!frame.current) frame.current = requestAnimationFrame(draw)
  }

  function draw(now: number) {
    frame.current = 0
    const el = canvas.current
    const P = paths.current
    if (!el || !P) return
    const v = view.current
    const a = anim.current
    if (a) {
      const t = Math.min(1, (now - a.t0) / a.ms)
      const k = ease(t)
      v.cx = a.from.cx + (a.to.cx - a.from.cx) * k
      v.cz = a.from.cz + (a.to.cz - a.from.cz) * k
      v.s = Math.exp(Math.log(a.from.s) + (Math.log(a.to.s) - Math.log(a.from.s)) * k)
      if (t < 1) request()
      else anim.current = null
    }
    const g = el.getContext('2d')
    if (!g) return
    const { w, h, dpr, s } = v
    const L = live.current
    // The campus itself from a picture of it drawn at rest (moving, zooming: only that picture moves, ~a tenth of the
    // work on a CPU-drawn canvas), drawn afresh, sharp, once the view settles. What changes on it is drawn live
    const c = cache.current
    const usable = c && v.s / c.s > 0.5 && v.s / c.s < 2
    const still = !anim.current && performance.now() - movedAt.current > 160
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (usable && !(still && (c.s !== v.s || c.cx !== v.cx || c.cz !== v.cz))) {
      g.fillStyle = COLOR.sky
      g.fillRect(0, 0, el.width, el.height)
      // the picture's world origin, then this view's
      const k = v.s / c.s
      const ox = dpr * (w / 2 - v.cx * v.s) - k * dpr * (c.w / 2 - c.cx * c.s)
      const oy = dpr * (h / 2 - v.cz * v.s) - k * dpr * (c.h / 2 - c.cz * c.s)
      g.drawImage(c.canvas, ox - k * c.pad, oy - k * c.pad, c.canvas.width * k, c.canvas.height * k)
      if (!still) settle()
    } else {
      bake(P, v)
      g.drawImage(cache.current!.canvas, -cache.current!.pad, -cache.current!.pad)
    }
    g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (w / 2 - v.cx * s), dpr * (h / 2 - v.cz * s))
    const px = 1 / s
    overlay(g, P, L, px)
    placeLabels(now)
  }

  /** the campus at this view, with a margin round it for panning, into the cached picture */
  function bake(P: NonNullable<typeof paths.current>, v: typeof view.current) {
    const pad = Math.round(Math.max(v.w, v.h) * 0.5 * v.dpr)
    const W = Math.round(v.w * v.dpr) + pad * 2
    const H = Math.round(v.h * v.dpr) + pad * 2
    let cv = cache.current?.canvas
    if (!cv) cv = document.createElement('canvas')
    if (cv.width !== W || cv.height !== H) {
      cv.width = W
      cv.height = H
    }
    const g = cv.getContext('2d')!
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = COLOR.sky
    g.fillRect(0, 0, W, H)
    const { dpr, s } = v
    g.setTransform(dpr * s, 0, 0, dpr * s, pad + dpr * (v.w / 2 - v.cx * s), pad + dpr * (v.h / 2 - v.cz * s))
    campus(g, P, 1 / s)
    cache.current = { canvas: cv, s: v.s, cx: v.cx, cz: v.cz, w: v.w, h: v.h, pad }
  }
  /** once the view has rested a moment, a sharp picture of it */
  function settle() {
    clearTimeout(settleTimer.current)
    settleTimer.current = window.setTimeout(request, 180)
  }

  /** the ground, the wall, areas, roads, buildings and venues: what does not change while the visitor looks */
  function campus(g: CanvasRenderingContext2D, P: NonNullable<typeof paths.current>, px: number) {
    const L = live.current
    g.fillStyle = COLOR.ground
    g.fill(P.wall)
    g.fillStyle = COLOR.green
    g.fill(P.green)
    g.fillStyle = COLOR.area
    g.fill(P.area)
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.strokeStyle = COLOR.walk
    g.lineWidth = Math.max(2.5, 1.5 * px)
    g.stroke(P.walk)
    g.strokeStyle = COLOR.road
    g.lineWidth = Math.max(6, 2.5 * px)
    g.stroke(P.road)
    g.fillStyle = COLOR.building
    g.fill(P.buildings)
    g.strokeStyle = COLOR.edge
    g.lineWidth = px
    g.stroke(P.buildings)
    for (const id of L.venueIds) {
      const p = P.shapes.get(id)
      if (!p) continue
      g.fillStyle = COLOR.venue
      g.fill(p)
    }
    g.strokeStyle = COLOR.wall
    g.lineWidth = 2 * px
    g.stroke(P.wall)
  }

  /** the hovered and the selected place, the route, the pins and you: drawn live over the campus */
  function overlay(g: CanvasRenderingContext2D, P: NonNullable<typeof paths.current>, L: typeof live.current, px: number) {
    if (L.hoveredId && L.hoveredId !== L.selectedId) {
      const p = P.shapes.get(L.hoveredId)
      if (p) {
        g.fillStyle = COLOR.hover
        g.fill(p)
      }
    }
    if (L.selectedId) {
      const p = P.shapes.get(L.selectedId)
      if (p) {
        g.fillStyle = mix(PAL.interact, PAL.surface, 0.35)
        g.fill(p)
        g.strokeStyle = COLOR.pick
        g.lineWidth = 2.5 * px
        g.stroke(p)
      }
    }
    // the walking route: the way on the network, and the dashed bits to and from it
    if (L.route) {
      g.strokeStyle = COLOR.pick
      g.lineWidth = 5 * px
      g.stroke(line(L.route.model))
      g.setLineDash([6 * px, 6 * px])
      g.lineWidth = 3 * px
      for (const x of L.route.access) g.stroke(line(x.model))
      g.setLineDash([])
      dot(g, L.route.destinationModel, 7 * px, PAL.hot, px)
    }
    for (const f of L.visibleFacilities) dot(g, f.model, (f.id === L.selectedId ? 7 : 4.5) * px, CATEGORY_META[f.category ?? 'other']?.color ?? PAL.metal, px)
    if (L.user) {
      if (L.user.accuracy) {
        g.globalAlpha = 0.3
        g.fillStyle = PAL.interact
        g.beginPath()
        g.arc(L.user.x, L.user.z, L.user.accuracy, 0, Math.PI * 2)
        g.fill()
        g.globalAlpha = 1
      }
      dot(g, L.user, 7 * px, PAL.interact, px * 2)
    }
  }

  function dot(g: CanvasRenderingContext2D, p: XZ, r: number, color: string, px: number) {
    g.beginPath()
    g.arc(p.x, p.z, r, 0, Math.PI * 2)
    g.fillStyle = color
    g.fill()
    g.strokeStyle = PAL.bg
    g.lineWidth = 1.5 * px
    g.stroke()
  }

  // the page's label buttons, placed over the map as the 3D scene places them (CampusScene: LabelProjector)
  function placeLabels(now: number) {
    const el = overlayRef.current
    if (!el) return
    const v = view.current
    const st = labelState.current
    const nodes = el.children as HTMLCollectionOf<HTMLElement>
    const labelsNow = live.current.labels
    if (st.sizes.length !== nodes.length) st.sizes = Array.from(nodes, (n) => [n.offsetWidth || 120, n.offsetHeight || 24] as [number, number])
    if (now - st.keepAt > 250) {
      st.keepAt = now
      const o = el.getBoundingClientRect()
      const root = el.closest('.cmap') ?? document
      st.keep = Array.from(root.querySelectorAll(KEEP_OUT), (n) => n.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map((r) => ({ x0: r.left - o.left - 4, x1: r.right - o.left + 4, y0: r.top - o.top - 4, y1: r.bottom - o.top + 4 }))
    }
    const placed: Box[] = []
    for (let i = 0; i < labelsNow.length && i < nodes.length; i++) {
      const l = labelsNow[i]
      const node = nodes[i]
      const sx = v.w / 2 + (l.x - v.cx) * v.s
      const sy = v.h / 2 + (l.z - v.cz) * v.s
      let show = (l.priority >= 3 || v.s >= (SHOW_AT[l.priority] ?? 1.2)) && sx > -50 && sx < v.w + 50 && sy > -20 && sy < v.h + 20
      if (show) {
        const [bw, bh] = st.sizes[i] ?? [120, 24]
        const box = { x0: sx - bw / 2 - 3, x1: sx + bw / 2 + 3, y0: sy - bh - 2, y1: sy + 2 }
        if (st.keep.some((b) => hits(box, b))) show = false
        else if (l.priority < 4 && placed.some((b) => hits(box, b))) show = false
        else placed.push(box)
      }
      node.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`
      node.style.opacity = show ? '1' : '0'
      node.style.pointerEvents = show ? 'auto' : 'none'
    }
  }

  const clampS = (s: number) => Math.min(8, Math.max(view.current.fit * 0.6, s))
  const go = (to: { cx: number; cz: number; s: number }, ms = 700) => {
    const v = view.current
    anim.current = { t0: performance.now(), ms, from: { cx: v.cx, cz: v.cz, s: v.s }, to: { ...to, s: clampS(to.s) } }
    request()
  }
  const fitView = () => {
    const P = paths.current
    const v = view.current
    if (!P) return { cx: 0, cz: 0, s: 0.5 }
    const { x0, x1, z0, z1 } = P.bounds
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, s: Math.min(v.w / (x1 - x0), v.h / (z1 - z0)) * 0.92 }
  }

  // build, size, and hand the page its controls
  useEffect(() => {
    paths.current = build(modelData)
    const el = canvas.current
    if (!el) return
    const size = () => {
      const v = view.current
      const r = el.getBoundingClientRect()
      v.w = Math.max(1, r.width)
      v.h = Math.max(1, r.height)
      v.dpr = Math.min(2, window.devicePixelRatio || 1)
      el.width = Math.round(v.w * v.dpr)
      el.height = Math.round(v.h * v.dpr)
      v.fit = fitView().s
      // the whole campus on first sight
      if (!fitted.current) {
        fitted.current = true
        Object.assign(v, fitView())
      }
      labelState.current.keepAt = 0
      cache.current = null
      request()
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(el)
    // "metres away" from the 3D camera, as the screen's shorter side
    const scaleFor = (distance: number) => Math.min(view.current.w, view.current.h) / (distance * 1.3)
    rigRef.current = {
      flyTo: (p, distance = 350) => go({ cx: p.x, cz: p.z, s: scaleFor(distance) }),
      reset: () => go(fitView()),
      zoom: (factor) => go({ cx: view.current.cx, cz: view.current.cz, s: view.current.s / factor }, 280),
      setView: (mode) => (mode === 'ground' ? go({ cx: view.current.cx, cz: view.current.cz, s: view.current.s * 2.5 }, 500) : go(fitView())),
    }
    return () => {
      ro.disconnect()
      cancelAnimationFrame(frame.current)
      clearTimeout(settleTimer.current)
      frame.current = 0
      cache.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelData])

  // the venues are part of the cached picture
  useEffect(() => {
    cache.current = null
    request()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venueIds])

  // anything shown changed: one redraw (labels get measured again when their set changes)
  useEffect(() => {
    labelState.current.sizes = []
    request()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, hoveredId, visibleFacilities, user, route, labels, venueIds])

  // following the visitor: keep them in the middle
  useEffect(() => {
    if (follow) go({ cx: follow.x, cz: follow.z, s: Math.max(view.current.s, 1.4) }, 400)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow?.x, follow?.z])

  // drag to pan, wheel or pinch to zoom, click or tap to pick, hover to light a building
  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const pts = new Map<number, { x: number; y: number }>()
    let moved = 0
    let pinch = 0
    const local = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top }
    }
    const toWorld = (p: { x: number; y: number }) => ({ x: view.current.cx + (p.x - view.current.w / 2) / view.current.s, z: view.current.cz + (p.y - view.current.h / 2) / view.current.s })
    const pick = (p: { x: number; y: number }) => {
      const wpt = toWorld(p)
      const r = 14 / view.current.s
      let best: string | null = null
      let bd = r * r
      for (const f of live.current.visibleFacilities) {
        const d = (f.model.x - wpt.x) ** 2 + (f.model.z - wpt.z) ** 2
        if (d < bd) {
          bd = d
          best = f.id
        }
      }
      if (best) return best
      for (const b of modelData.buildings) if (b.model.footprint && inside(wpt, b.model.footprint)) return b.id
      for (const a of modelData.areas) if (a.name && a.model.footprint && inside(wpt, a.model.footprint)) return a.id
      return null
    }
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId)
      pts.set(e.pointerId, local(e))
      moved = 0
      anim.current = null
      if (pts.size === 2) {
        const [a, b] = [...pts.values()]
        pinch = Math.hypot(a.x - b.x, a.y - b.y)
      }
    }
    const move = (e: PointerEvent) => {
      const p = local(e)
      const prev = pts.get(e.pointerId)
      if (!prev) {
        if (e.pointerType === 'mouse') {
          const id = pick(p)
          if (id !== live.current.hoveredId) onHover(id)
        }
        return
      }
      const v = view.current
      if (pts.size === 1) {
        v.cx -= (p.x - prev.x) / v.s
        v.cz -= (p.y - prev.y) / v.s
        moved += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y)
      } else if (pts.size === 2) {
        pts.set(e.pointerId, p)
        const [a, b] = [...pts.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch) {
          const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
          const before = toWorld(mid)
          v.s = clampS(v.s * (d / pinch))
          const after = toWorld(mid)
          v.cx += before.x - after.x
          v.cz += before.z - after.z
        }
        pinch = d
        moved += 10
      }
      pts.set(e.pointerId, p)
      if (moved > 6) onUserInteract()
      movedAt.current = performance.now()
      request()
    }
    const up = (e: PointerEvent) => {
      const p = local(e)
      if (pts.size === 1 && moved <= 6) onSelect(pick(p))
      pts.delete(e.pointerId)
      if (pts.size < 2) pinch = 0
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      onUserInteract()
      anim.current = null
      const v = view.current
      const p = local(e)
      const before = toWorld(p)
      v.s = clampS(v.s * Math.exp(-e.deltaY * 0.0015))
      const after = toWorld(p)
      v.cx += before.x - after.x
      v.cz += before.z - after.z
      movedAt.current = performance.now()
      request()
    }
    const leave = () => live.current.hoveredId && onHover(null)
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('wheel', wheel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelData, onSelect, onHover, onUserInteract])

  return <canvas ref={canvas} className="cmap__flat" role="img" aria-label="Campus map, seen from above" />
}
