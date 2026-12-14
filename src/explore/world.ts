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
/** the Walk clip was authored for 1.328 m/s at the GLB's own size (see memory: player-joker) */
export const WALK_CLIP_SPEED = 1.328 * PLAYER_SCALE
export const WALK_SPEED = 3.4
export const RUN_SPEED = 7.2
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
  }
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
