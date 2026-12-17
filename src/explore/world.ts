import * as THREE from 'three'
import { GROUND_Y, OUT_Z } from '../three/show/state'

/*
 * The explorable part of the carnival, as plain 2D data (x, z in world metres, y is up): where the visitor may
 * walk and what they cannot walk through. Collision is two small shapes (circle, oriented box) tested against a
 * circle for the visitor: it is exact, costs microseconds and needs no physics engine.
 *
 * Everything here is measured from the landing's own world: the big top sits at the origin with its door at
 * z = TENT_R, the midway runs out along +z, the Pronite stage is on the left (-x), the wheel on the right (+x).
 */

/** the character's size: the GLB is ~2.2 m with the hat; this scale makes him a figure the huge midway can hold */
export const PLAYER_SCALE = 1.3
/*
 * The clips are built around a real foot path rather than hand-keyed angles, so each one has a true stride and
 * a true ground speed. scripts/blender/joker_lite_anim.py prints these as GAME_CONSTANTS. The game drives the
 * clips from the stride - one shared phase, advanced at the cadence the current speed demands - instead of
 * scaling playback, which is what stops the feet skating at any speed between a stroll and a sprint.
 */
export const WALK_STRIDE = 1.3913 * PLAYER_SCALE
export const RUN_STRIDE = 3.1447 * PLAYER_SCALE
/** the speed each clip was authored at: holding near it keeps the cadence believable */
export const WALK_CLIP_SPEED = 1.6695 * PLAYER_SCALE
export const RUN_CLIP_SPEED = 4.9653 * PLAYER_SCALE
export const WALK_SPEED = 2.4
export const RUN_SPEED = 6.4
/** Shift: flat out. The run clip carries it with a longer stride (see Player), so the legs do not blur */
export const SPRINT_SPEED = 8.8
/** how hard he can push off, and how hard he can stop, in m/s² */
export const ACCEL = 13
export const BRAKE = 21
/** the fastest the body may swing round, rad/s - a cap is what makes a turn read as a body and not a cursor.
 *  Quick from a standstill, wider arcs at a sprint, as a running body cannot pivot on the spot. */
export const TURN_RATE = 9.0
export const TURN_RATE_RUN = 4.6
/** the jump, set by the height and the time to reach it (velocity 2h/t, gravity 2h/t²), and a heavier fall */
export const JUMP_H = 1.15
export const JUMP_T = 0.34
export const FALL_MUL = 1.7
/** a press this long before landing still jumps */
export const JUMP_BUFFER = 0.14
/** how much the walker can steer in the air, as a share of the ground's grip */
export const AIR_CONTROL = 0.3
/** body radius used against the obstacles */
export const PLAYER_R = 0.55

export const START = { x: 0, z: OUT_Z - 12, yaw: Math.PI } // facing -z, towards the tent
export const GROUND = GROUND_Y

/** the walkable rectangle: from the Pronite stage's side across to the wheel, from the tent's flank to the far end of the avenue */
export const BOUNDS = { x0: -68, x1: 104, z0: 6, z1: 196 }

export type Shape = { kind: 'c'; x: number; z: number; r: number; name: string } | { kind: 'b'; x: number; z: number; hx: number; hz: number; yaw: number; name: string }

const STAGE = { x: -37, z: 96, yaw: 0.5 } // three/show/Pronite.tsx STAGE_POS / STAGE_YAW
const WHEEL = { x: 86, z: 20 } // three/show/Fairground.tsx WHEEL
const RIDES = { carousel: [21.6, 149.4], swing: [-31, 148], teacups: [-20.7, 123.8] } as const // three/show/RoadProps.tsx RIDES

export const OBSTACLES: Shape[] = [
  // the big top: a solid wall all round (the door is not open to walkers yet)
  { kind: 'c', x: 0, z: 0, r: 83, name: 'big top' },
  // the Pronite stage: deck, wings, speaker towers and the barrier in front of it
  { kind: 'b', x: STAGE.x + Math.sin(STAGE.yaw) * 3, z: STAGE.z + Math.cos(STAGE.yaw) * 3, hx: 22, hz: 10, yaw: STAGE.yaw, name: 'pronite stage' },
  // the wheel's stand
  { kind: 'c', x: WHEEL.x, z: WHEEL.z, r: 11, name: 'wheel' },
  { kind: 'c', x: RIDES.carousel[0], z: RIDES.carousel[1], r: 9.5, name: 'carousel' },
  { kind: 'c', x: RIDES.swing[0], z: RIDES.swing[1], r: 10.5, name: 'swing ride' },
  { kind: 'c', x: RIDES.teacups[0], z: RIDES.teacups[1], r: 8.5, name: 'teacups' },
]

/** boards register their own footprint here so the walker cannot pass through a post */
export function addObstacle(s: Shape) {
  if (!OBSTACLES.some((o) => o.name === s.name)) OBSTACLES.push(s)
}

/*
 * The fairground's props (booths, trucks, poles, barricades, hay, the stage's stalls) come from several models,
 * so their collision is read from what is actually drawn: every upright, opaque face between knee and head
 * height in the live scene is sampled into a 0.5 m occupancy grid, and the walker is pushed out of occupied
 * cells. Built once, in a few milliseconds, a moment after the visitor first enters explore mode. Anything
 * marked `userData.noSolid` (the player, the kiosks' own ground) is left out.
 */
/*
 * One grid, two bits per cell, rasterised in a single pass.
 *   bit 1 - the walker's slab, waist height: what you bump into.
 *   bit 2 - the slab above it, head height to five metres.
 * Walking uses bit 1 alone, exactly as before. The camera - which used to test only the dozen hand-placed
 * OBSTACLES and so sailed straight through every tree, booth and fence - wants BOTH bits: something standing
 * on the ground that also reaches up to where the camera flies. That pair is the whole trick. The midway is
 * strung with festoon cable at head height, which marks bit 2 with nothing underneath, and a low fence marks
 * bit 1 with nothing above; neither should haul the camera in, and requiring both lets both through.
 */
export const SOLID = { cell: 0.5, x0: -74, z0: -2, nx: 360, nz: 408, data: null as Uint8Array | null }
const WALK_LO = GROUND + 0.3
const WALK_HI = GROUND + 1.9
/** the top of the camera's slab: above this the grid knows nothing, so the camera is on its own */
export const CAM_HI = GROUND + 5.0

export function buildSolid(root: THREE.Object3D) {
  const it = solidSteps(root)
  while (!it.next().done);
}

/** The same build, a few milliseconds a frame, so entering the carnival never freezes the page. */
export function buildSolidAsync(root: THREE.Object3D) {
  const it = solidSteps(root)
  const tick = () => {
    const t0 = performance.now()
    while (performance.now() - t0 < 4)
      if (it.next().done) {
        if (import.meta.env.DEV) console.info('[solid] built', SOLID.data?.reduce((n, v) => n + (v & 1), 0), 'blocking cells')
        return
      }
    window.setTimeout(tick, 0)
  }
  tick()
}

function* solidSteps(root: THREE.Object3D): Generator<void, void, void> {
  const { cell, x0, z0, nx, nz } = SOLID
  const data = new Uint8Array(nx * nz)
  const lo = WALK_LO
  const hi = CAM_HI       // cull against the TALL band, or anything above head height never gets rasterised
  root.updateMatrixWorld(true)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const ab = new THREE.Vector3()
  const ac = new THREE.Vector3()
  const mark = (x: number, y: number, z: number) => {
    if (y < lo || y > hi) return
    const i = Math.floor((x - x0) / cell)
    const j = Math.floor((z - z0) / cell)
    if (i < 0 || i >= nx || j < 0 || j >= nz) return
    const k = j * nx + i
    data[k] |= y <= WALK_HI ? 1 : 2
  }
  const skipped = (o: THREE.Object3D) => {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible || p.userData.noSolid) return true
    return false
  }
  const list: { m: THREE.Mesh; mw: THREE.Matrix4 }[] = []
  const im = new THREE.Matrix4()
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || skipped(m)) return
    const mat = m.material as THREE.Material | THREE.Material[]
    const one = Array.isArray(mat) ? mat[0] : mat
    // light pools, fog sheets, halos: drawn, but nothing to bump into
    if (!one || one.transparent || !one.depthWrite || one.blending === THREE.AdditiveBlending) return
    const geo = m.geometry
    const pos = geo.getAttribute('position')
    if (!pos) return
    if (!geo.boundingBox) geo.computeBoundingBox()
    const inst = m as THREE.InstancedMesh
    if (inst.isInstancedMesh) {
      // lamp posts, poles, trees: drawn instanced, which this grid used to skip, so the camera flew through
      // every post (a black slab across the screen) and the walker through some of them. One entry per copy.
      const tris = (geo.index ? geo.index.count : pos.count) / 3
      if (tris > 600) return
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, im)
        const mw = new THREE.Matrix4().multiplyMatrices(m.matrixWorld, im)
        const wb = geo.boundingBox!.clone().applyMatrix4(mw)
        if (wb.max.y < lo || wb.min.y > hi || wb.max.x < x0 || wb.min.x > x0 + nx * cell || wb.max.z < z0 || wb.min.z > z0 + nz * cell) continue
        if (wb.max.x - wb.min.x > 30 || wb.max.z - wb.min.z > 30) continue
        list.push({ m, mw })
      }
      return
    }
    const wb = geo.boundingBox!.clone().applyMatrix4(m.matrixWorld)
    if (wb.max.y < lo || wb.min.y > hi) return
    // the big top is a circle of its own, and nothing inside it is reachable
    if (Math.hypot((wb.min.x + wb.max.x) / 2, (wb.min.z + wb.max.z) / 2) < 84 && wb.max.x - wb.min.x < 170) return
    const idx = geo.index
    const tris = idx ? idx.count / 3 : pos.count / 3
    if (tris > 400000) return
    list.push({ m, mw: m.matrixWorld })
  })
  SOLID.data = data
  for (const { m, mw } of list) {
    const geo = m.geometry
    const pos = geo.getAttribute('position')
    const idx = geo.index
    const tris = idx ? idx.count / 3 : pos.count / 3
    for (let t = 0; t < tris; t++) {
      if (t % 4000 === 3999) yield
      a.fromBufferAttribute(pos, idx ? idx.getX(t * 3) : t * 3).applyMatrix4(mw)
      b.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 1) : t * 3 + 1).applyMatrix4(mw)
      c.fromBufferAttribute(pos, idx ? idx.getX(t * 3 + 2) : t * 3 + 2).applyMatrix4(mw)
      if (Math.max(a.y, b.y, c.y) < lo || Math.min(a.y, b.y, c.y) > hi) continue
      // upright faces only: floors, lids and ground sheets are not walls
      ab.subVectors(b, a)
      ac.subVectors(c, a)
      const ny = Math.abs(ab.z * ac.x - ab.x * ac.z)
      const len = ab.cross(ac).length()
      if (len > 1e-9 && ny / len > 0.75) continue
      const e = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))
      if (e > 40) continue // a sheet that long is a festoon or a banner, not a wall
      const n = Math.max(1, Math.ceil(e / (cell * 0.5)))
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const u = i / n
          const v = j / n
          mark(a.x + (b.x - a.x) * u + (c.x - a.x) * v, a.y + (b.y - a.y) * u + (c.y - a.y) * v, a.z + (b.z - a.z) * u + (c.z - a.z) * v)
        }
    }
    yield
  }
}

/** push the walker out of occupied grid cells (nearest point on each cell's square) */
function resolveSolid(p: { x: number; z: number }, r: number) {
  const g = SOLID.data
  if (!g) return
  const { cell, x0, z0, nx, nz } = SOLID
  const i0 = Math.max(0, Math.floor((p.x - r - x0) / cell))
  const i1 = Math.min(nx - 1, Math.floor((p.x + r - x0) / cell))
  const j0 = Math.max(0, Math.floor((p.z - r - z0) / cell))
  const j1 = Math.min(nz - 1, Math.floor((p.z + r - z0) / cell))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      if (!(g[j * nx + i] & 1)) continue
      const cx0 = x0 + i * cell
      const cz0 = z0 + j * cell
      const qx = Math.min(cx0 + cell, Math.max(cx0, p.x))
      const qz = Math.min(cz0 + cell, Math.max(cz0, p.z))
      const dx = p.x - qx
      const dz = p.z - qz
      const d = Math.hypot(dx, dz)
      if (d < r) {
        if (d > 1e-6) {
          p.x = qx + (dx / d) * r
          p.z = qz + (dz / d) * r
        } else {
          // centre inside the cell: leave by the nearest edge
          const l = p.x - cx0
          const rr = cx0 + cell - p.x
          const t = p.z - cz0
          const bt = cz0 + cell - p.z
          const m = Math.min(l, rr, t, bt)
          if (m === l) p.x = cx0 - r
          else if (m === rr) p.x = cx0 + cell + r
          else if (m === t) p.z = cz0 - r
          else p.z = cz0 + cell + r
        }
      }
    }
}

/** is the square of half-size `h` around (x, z) free of occupied cells (used to place kiosks) */
export function freeAt(x: number, z: number, h: number): boolean {
  const g = SOLID.data
  if (!g) return true
  const { cell, x0, z0, nx, nz } = SOLID
  for (let j = Math.floor((z - h - z0) / cell); j <= Math.floor((z + h - z0) / cell); j++)
    for (let i = Math.floor((x - h - x0) / cell); i <= Math.floor((x + h - x0) / cell); i++) if (i >= 0 && i < nx && j >= 0 && j < nz && g[j * nx + i] & 1) return false
  return true
}

/** push a point of radius `r` out of every obstacle and back inside the walkable rectangle */
export function resolve(p: { x: number; z: number }, r: number) {
  p.x = Math.min(BOUNDS.x1 - r, Math.max(BOUNDS.x0 + r, p.x))
  p.z = Math.min(BOUNDS.z1 - r, Math.max(BOUNDS.z0 + r, p.z))
  for (let pass = 0; pass < 2; pass++) {
    for (const s of OBSTACLES) {
      if (s.kind === 'c') {
        const dx = p.x - s.x
        const dz = p.z - s.z
        const d = Math.hypot(dx, dz)
        const min = s.r + r
        if (d < min) {
          const k = d > 1e-6 ? min / d : 0
          p.x = d > 1e-6 ? s.x + dx * k : s.x + min
          p.z = d > 1e-6 ? s.z + dz * k : s.z
        }
      } else {
        const c = Math.cos(s.yaw)
        const sn = Math.sin(s.yaw)
        const dx = p.x - s.x
        const dz = p.z - s.z
        // into the box's own frame (the inverse of a rotation about y)
        const lx = dx * c - dz * sn
        const lz = dx * sn + dz * c
        const ex = s.hx + r
        const ez = s.hz + r
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          // leave by the nearest face
          const px = ex - Math.abs(lx)
          const pz = ez - Math.abs(lz)
          let nx = lx
          let nz = lz
          if (px < pz) nx = Math.sign(lx || 1) * ex
          else nz = Math.sign(lz || 1) * ez
          p.x = s.x + nx * c + nz * sn
          p.z = s.z - nx * sn + nz * c
        }
      }
    }
    resolveSolid(p, r)
  }
}

/**
 * Is anything within `margin` of (x, z) solid enough to pull the camera in: grounded AND reaching head
 * height. Reads the mesh grid, so it sees every prop `solidAt` has never known about. Only below CAM_HI.
 */
export function solidNear(x: number, z: number, margin: number): boolean {
  const g = SOLID.data
  if (!g) return false
  const { cell, x0, z0, nx, nz } = SOLID
  const i0 = Math.max(0, Math.floor((x - margin - x0) / cell))
  const i1 = Math.min(nx - 1, Math.floor((x + margin - x0) / cell))
  const j0 = Math.max(0, Math.floor((z - margin - z0) / cell))
  const j1 = Math.min(nz - 1, Math.floor((z + margin - z0) / cell))
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if ((g[j * nx + i] & 3) === 3) return true
  return false
}

/** is the point (with a margin) inside any obstacle: used to keep the camera out of solid things */
export function solidAt(x: number, z: number, margin: number): boolean {
  for (const s of OBSTACLES) {
    if (s.kind === 'c') {
      if (Math.hypot(x - s.x, z - s.z) < s.r + margin) return true
    } else {
      const c = Math.cos(s.yaw)
      const sn = Math.sin(s.yaw)
      const dx = x - s.x
      const dz = z - s.z
      if (Math.abs(dx * c - dz * sn) < s.hx + margin && Math.abs(dx * sn + dz * c) < s.hz + margin) return true
    }
  }
  return false
}
