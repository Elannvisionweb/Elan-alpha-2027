import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { BOARDS, REACH } from './boards'
import { ExploreWorld } from './ExploreWorld'
import { Kiosk, KIOSK_HALF } from './Kiosk'
import { STICK, useExplore, walk } from './store'
import { useApp } from '../lib/store'
import { holdFrames } from '../three/frameHold'
import { LAYER } from '../three/show/Zone'

// dev only: lets a test script teleport the player (window.__walk.x = …)
if (import.meta.env.DEV) (window as unknown as { __walk: typeof walk }).__walk = walk
import { ACCEL, addObstacle, AIR_CONTROL, FALL_MUL, JUMP_BUFFER, JUMP_H, JUMP_T, TURN_RATE_RUN, BRAKE, buildSolidAsync, CAM_HI, GROUND, SOLID, OBSTACLES, PLAYER_R, PLAYER_SCALE, resolve, RUN_SPEED, RUN_STRIDE, SPRINT_SPEED, solidAt, solidNear, START, TURN_RATE, WALK_SPEED, WALK_STRIDE } from './world'
import { onEvictLanding } from '../lib/evict'
import { useScenes } from '../lib/scenes'
import { aniso } from '../lib/device'
import { compileQuiet } from '../three/compile'

/**
 * Explore mode inside the landing's own canvas: the same sky, fog, midway, wheel and stage, with the show camera
 * handing over to a third-person camera that follows the Joker. Mounted after <ShowCamera/>, so each frame it
 * starts from the landing pose and blends towards the follow camera (and back when the visitor leaves).
 */
const URL = '/assets/cast/joker-player.glb'
export const preloadPlayer = () => {
  useGLTF.preload(URL)
  useExplore.getState().prewarm()
}

const { damp, lerp, clamp } = THREE.MathUtils

const CAM_DIST = 7.4
const CAM_FOV = 52
const TARGET_H = 2.35
/** the follow camera's near plane (it never comes closer than 1.6 m to him, see the collision probe) */
const NEAR_FOLLOW = 0.9

export default function ExploreMode() {
  const mode = useExplore((s) => s.mode)
  const warm = useExplore((s) => s.warm)
  const live = mode !== 'off'
  useEffect(() => {
    // in before the warm-up finished: the first second builds, uploads and compiles, which is not the render rate
    if (mode === 'on' && !warmed) holdFrames(1500)
  }, [mode])
  return (
    <>
      <Rig />
      {live && (
        <Suspense fallback={<Loading />}>
          <Player />
        </Suspense>
      )}
      <Solids />
      {/* once warmed (ExploreWarm) the yard and the kiosks stay built, hidden, so entering only shows them */}
      {(live || warm) && <Props live={live} />}
      {mode !== 'off' && import.meta.env.DEV && new URLSearchParams(location.search).has('explore-debug') && <DebugShapes />}
    </>
  )
}

/** the props' collision, read from the live scene a moment after entry, once the models are in (see world.ts) */
function Solids() {
  const scene = useThree((s) => s.scene)
  const mode = useExplore((s) => s.mode)
  useEffect(() => {
    if (mode !== 'on' || SOLID.data) return
    const id = window.setTimeout(() => {
      buildSolidAsync(scene)
      if (import.meta.env.DEV) (window as unknown as { __solid: typeof SOLID }).__solid = SOLID
    }, 2500)
    return () => window.clearTimeout(id)
  }, [mode, scene])
  return null
}

function Loading() {
  useEffect(() => {
    useExplore.getState().setLoading(true)
    return () => useExplore.getState().setLoading(false)
  }, [])
  return null
}

/* ───────────────────────── input, movement, camera ───────────────────────── */

function Rig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const dom = useThree((s) => s.gl.domElement)
  const getThree = useThree((s) => s.get)
  if (import.meta.env.DEV) (window as unknown as { __three: unknown }).__three = getThree
  const v = useMemo(() => ({ target: new THREE.Vector3(), want: new THREE.Vector3(), dir: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), look: new THREE.Vector3(), pos: { x: 0, z: 0 }, camDist: CAM_DIST, fwd: 0, zoom: 0, cam: { x: 0, z: 0, vx: 0, vz: 0 } }), [])
  const placed = useRef(false)

  // keyboard + drag-to-look + wheel zoom, only while exploring
  const mode = useExplore((s) => s.mode)
  useEffect(() => {
    if (mode !== 'on') return
    const st = useExplore.getState
    const down = (e: KeyboardEvent) => {
      if (e.repeat && e.code !== 'ArrowLeft' && e.code !== 'ArrowRight') return
      const k = e.code
      if (k === 'Escape') {
        e.preventDefault()
        if (st().panel) st().closePanel()
        else st().exit()
        return
      }
      if (k === 'KeyE') {
        e.preventDefault()
        if (st().panel) st().closePanel()
        else if (st().near) {
          walk.keys.clear()
          st().openPanel(st().near!)
        }
        return
      }
      if (st().panel) return
      if (k === 'Space') {
        e.preventDefault()
        walk.keys.add(k)
        walk.jumpAsk = 0
        return
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(k)) {
        e.preventDefault()
        walk.keys.add(k)
      }
    }
    const up = (e: KeyboardEvent) => walk.keys.delete(e.code)
    const blur = () => {
      walk.keys.clear()
      walk.stick.x = walk.stick.y = 0
    }
    // one finger (or the mouse) turns the camera; a second finger on the view makes it a pinch, which zooms
    let drag: { id: number; x: number; y: number } | null = null
    const touches = new Map<number, { x: number; y: number }>()
    let pinchD = 0
    const spread = () => {
      const [a, b] = [...touches.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    const pdown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 2) return
      if ((e.target as HTMLElement).closest('button, a, input, [data-no-drag], .explore-panel')) return
      if (e.pointerType === 'touch') {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (touches.size === 2) {
          drag = null
          pinchD = spread()
          return
        }
        if (touches.size > 2) return
      }
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    const pmove = (e: PointerEvent) => {
      const t = touches.get(e.pointerId)
      if (t) {
        t.x = e.clientX
        t.y = e.clientY
        if (touches.size === 2 && !st().panel) {
          const d = spread()
          walk.pinch += (pinchD - d) / 38
          pinchD = d
          return
        }
      }
      if (!drag || e.pointerId !== drag.id || st().panel) return
      walk.yaw -= (e.clientX - drag.x) * 0.0062
      walk.pitch = clamp(walk.pitch + (e.clientY - drag.y) * 0.0048, 0.04, 1.2)
      drag.x = e.clientX
      drag.y = e.clientY
      walk.lookIdle = 0
    }
    const pup = (e: PointerEvent) => {
      touches.delete(e.pointerId)
      if (drag && e.pointerId === drag.id) drag = null
    }
    const wheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest('.explore-panel')) return
      e.preventDefault()
      // the wheel pulls the camera in or lets it out
      v.zoom = clamp(v.zoom + Math.sign(e.deltaY) * 0.8, -3.4, 5)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    window.addEventListener('pointerdown', pdown)
    window.addEventListener('pointermove', pmove)
    window.addEventListener('pointerup', pup)
    window.addEventListener('pointercancel', pup)
    window.addEventListener('wheel', wheel, { passive: false })
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      window.removeEventListener('pointerdown', pdown)
      window.removeEventListener('pointermove', pmove)
      window.removeEventListener('pointerup', pup)
      window.removeEventListener('pointercancel', pup)
      window.removeEventListener('wheel', wheel)
      walk.keys.clear()
      walk.stick.x = walk.stick.y = 0
    }
  }, [mode, dom, v])

  // boards stop the walker
  useEffect(() => {
    for (const b of BOARDS) addObstacle({ kind: 'b', x: b.x, z: b.z, hx: KIOSK_HALF.hx, hz: KIOSK_HALF.hz, yaw: b.yaw, name: `board:${b.id}` })
  }, [])

  useFrame((_, rawDt) => {
    const { mode } = useExplore.getState()
    if (mode === 'off') {
      placed.current = false
      return
    }
    const dt = Math.min(rawDt, 1 / 20)
    if (!placed.current) {
      placed.current = true
      walk.x = START.x
      walk.z = START.z
      walk.heading = START.yaw
      walk.yaw = START.yaw + Math.PI
      v.camDist = CAM_DIST
      v.fwd = 0
      v.zoom = 0
      v.cam.x = walk.x
      v.cam.z = walk.z
      v.cam.vx = v.cam.vz = 0
    }
    const panel = useExplore.getState().panel
    const k = walk.keys
    const live = mode === 'on' && !panel
    walk.lookIdle += dt

    // look keys: the camera turns by keyboard too, no mouse needed
    if (live) {
      if (k.has('ArrowLeft')) {
        walk.yaw += 2.1 * dt
        walk.lookIdle = 0
      }
      if (k.has('ArrowRight')) {
        walk.yaw -= 2.1 * dt
        walk.lookIdle = 0
      }
    }

    /*
     * Movement, GTA-style: the keys say where to go relative to the camera; the body turns towards that at a
     * capped rate (quick from a stand, a wider arc at a sprint), and speed is gained along the way the body
     * faces, scaled by how well it faces the goal - so a reversal slows, pivots and goes, instead of the old
     * backwards moonwalk through zero. Velocity then follows the body with a little slip, which is the drift
     * you feel when you cut a corner at a run.
     */
    const kx = live ? (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) : 0
    const ky = live ? (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) : 0
    // the touch thumbstick, when no key is held: analog, so a light push strolls and the rim runs
    const stick = live && !kx && !ky && (walk.stick.x !== 0 || walk.stick.y !== 0)
    const ix = stick ? walk.stick.x : kx
    const iy = stick ? walk.stick.y : ky
    const push = stick ? Math.min(1, Math.hypot(ix, iy)) : 1
    const fx = -Math.sin(walk.yaw)
    const fz = -Math.cos(walk.yaw)
    const mx = fx * iy + -fz * ix
    const mz = fz * iy + fx * ix
    const len = Math.hypot(mx, mz)
    // he runs by default (a stroll felt like wading); Shift, or the stick at its rim, is a flat-out sprint
    const sprinting = k.has('ShiftLeft') || k.has('ShiftRight') || (stick && push > STICK.run)
    const top = sprinting ? SPRINT_SPEED : RUN_SPEED * (stick ? lerp(0.35, 1, clamp(push / 0.7, 0, 1)) : 1)
    const grip = walk.grounded ? 1 : AIR_CONTROL
    const runK = clamp(v.fwd / SPRINT_SPEED, 0, 1)
    let target = 0
    let turn = 0
    if (len > 0) {
      let d = Math.atan2(mx, mz) - walk.heading
      d = Math.atan2(Math.sin(d), Math.cos(d))
      const cap = lerp(TURN_RATE, TURN_RATE_RUN, runK) * grip
      turn = clamp(d * 12, -cap, cap)
      const stepA = turn * dt
      walk.heading += Math.abs(stepA) > Math.abs(d) ? d : stepA
      // facing away from the goal sheds speed: past ~100 degrees he plants and turns before going again
      const face = clamp((Math.cos(d) + 0.2) / 1.2, 0, 1)
      target = top * face
    }
    walk.turnRate = damp(walk.turnRate, turn, 16, dt)
    const rate = (target > v.fwd ? ACCEL : BRAKE) * (walk.grounded ? 1 : 0.15)
    v.fwd += clamp(target - v.fwd, -rate * dt, rate * dt)
    if (len === 0 && v.fwd < 0.03) v.fwd = 0
    // velocity follows the body with a short slip on the ground, and keeps its momentum in the air
    const hx = Math.sin(walk.heading)
    const hz = Math.cos(walk.heading)
    const traction = walk.grounded ? 14 : 1.5
    const pvx = walk.vx
    const pvz = walk.vz
    walk.vx = damp(walk.vx, hx * v.fwd, traction, dt)
    walk.vz = damp(walk.vz, hz * v.fwd, traction, dt)
    walk.ax = (walk.vx - pvx) / dt
    walk.az = (walk.vz - pvz) / dt
    walk.speed = Math.hypot(walk.vx, walk.vz)
    if (walk.speed < 0.02 && v.fwd === 0) {
      walk.vx = walk.vz = walk.speed = 0
    }
    if (walk.speed > 0) {
      const before = walk.speed
      v.pos.x = walk.x + walk.vx * dt
      v.pos.z = walk.z + walk.vz * dt
      resolve(v.pos, PLAYER_R)
      // whatever a wall took, take off the velocity too, or he keeps sprinting on the spot against a fence;
      // he slides along it, at the speed the wall leaves him
      walk.vx = (v.pos.x - walk.x) / dt
      walk.vz = (v.pos.z - walk.z) / dt
      walk.speed = Math.hypot(walk.vx, walk.vz)
      // head-on into a wall he stops pushing; at a glancing angle he keeps his pace and slides
      if (walk.speed < before * 0.3) v.fwd = Math.min(v.fwd, walk.speed)
      walk.x = v.pos.x
      walk.z = v.pos.z
    }

    // the jump: buffered press, height-and-time gravity, heavier on the way down, cut short if Space is let go
    walk.jumpAsk += dt
    const g = (2 * JUMP_H) / (JUMP_T * JUMP_T)
    if (live && walk.grounded && walk.jumpAsk < JUMP_BUFFER) {
      walk.vy = (2 * JUMP_H) / JUMP_T
      walk.grounded = false
      walk.jumpAsk = 9
    }
    if (!walk.grounded) {
      const gm = walk.vy < 0 ? FALL_MUL : k.has('Space') ? 1 : 2.4
      walk.vy -= g * gm * dt
      walk.y += walk.vy * dt
      if (walk.y <= 0) {
        walk.land = clamp(-walk.vy / 9, 0.3, 1)
        walk.y = 0
        walk.vy = 0
        walk.grounded = true
      }
    }
    walk.land = damp(walk.land, 0, 7, dt)

    // the nearest board in reach
    let near: string | null = null
    let best = REACH
    for (const b of BOARDS) {
      const d = Math.hypot(b.x - walk.x, b.z - walk.z)
      if (d < best) {
        best = d
        near = b.id
      }
    }
    useExplore.getState().setNear(mode === 'on' ? near : null)

    /*
     * The follow camera swings in behind wherever he is heading (the Catlike-style "align after a pause"): it
     * waits a moment after you last turned it by hand, then turns at a capped speed that grows with his speed
     * and eases off near the end. Walking towards the camera does not whip it round; it turns only slowly.
     */
    if (live && walk.speed > 0.35 && walk.lookIdle > 0.6) {
      let d = Math.atan2(walk.vx, walk.vz) + Math.PI - walk.yaw
      d = Math.atan2(Math.sin(d), Math.cos(d))
      const ramp = clamp((walk.lookIdle - 0.6) / 0.5, 0, 1)
      let r = 1.6 * clamp(walk.speed / RUN_SPEED + 0.25, 0.4, 1) * ramp
      if (Math.abs(d) > 2.3) r *= 0.1
      const step = r * dt * clamp(Math.abs(d) / 0.45, 0.15, 1)
      walk.yaw += Math.sign(d) * Math.min(Math.abs(d), step)
    }
    // and drifts back to its usual height once you leave it alone
    if (live && walk.lookIdle > 1.6) walk.pitch = damp(walk.pitch, 0.3, 1.2, dt)

    // glide from the landing view to the follow camera, and back
    walk.blend = damp(walk.blend, mode === 'on' ? 1 : 0, mode === 'on' ? 2.6 : 3.2, dt)
    if (mode === 'leaving' && walk.blend < 0.004) {
      walk.blend = 0
      useExplore.getState().finishExit()
      return
    }
    if (walk.blend < 0.0005) return
    const b = walk.blend * walk.blend * (3 - 2 * walk.blend)

    // what the camera looks at: a critically damped spring after the player, led a little along his velocity,
    // so it trails a sprint and settles without overshoot at any frame rate
    spring(v.cam, 'x', 'vx', walk.x + walk.vx * 0.2, 0.16, dt)
    spring(v.cam, 'z', 'vz', walk.z + walk.vz * 0.2, 0.16, dt)
    v.target.set(v.cam.x, GROUND + TARGET_H + walk.y * 0.55 - walk.land * 0.22, v.cam.z)
    const cp = Math.cos(walk.pitch)
    v.dir.set(Math.sin(walk.yaw) * cp, Math.sin(walk.pitch), Math.cos(walk.yaw) * cp)
    // a pinch on a touch screen zooms like the wheel
    if (walk.pinch) {
      v.zoom = clamp(v.zoom + walk.pinch, -3.4, 5)
      walk.pinch = 0
    }
    // a phone held upright sees a narrow slice of the world: the camera stands further back with a taller lens,
    // so he isn't a giant filling the screen and the midway still shows either side of him
    const tall = clamp((1.15 - camera.aspect) / 0.65, 0, 1)
    // a little further back at a run, plus whatever the wheel asked for
    const reach = CAM_DIST * (1 + 0.28 * tall) + v.zoom + clamp((walk.speed - RUN_SPEED) / (SPRINT_SPEED - RUN_SPEED), 0, 1) * 1.1
    let free = reach
    for (let i = 1; i <= 24; i++) {
      const t = (i / 24) * reach
      const px = v.target.x + v.dir.x * t
      const pz = v.target.z + v.dir.z * t
      const py = v.target.y + v.dir.y * t
      // obstacles are the dozen big landmarks; the grid is every prop in the scene, which is what the camera
      // used to sail straight through. Above the grid's slab there is nothing to ask, so only obstacles count.
      if (py < GROUND + 0.7 || solidAt(px, pz, 0.7) || (py < CAM_HI && solidNear(px, pz, 0.4))) {
        free = Math.max(1.6, t - (reach / 24) * 1.6)
        break
      }
    }
    // in fast, out slow: no snapping through a post, no sudden swing back
    v.camDist = damp(v.camDist, free, free < v.camDist ? 18 : 2.4, dt)
    v.want.copy(v.target).addScaledVector(v.dir, v.camDist)
    v.want.y = Math.max(v.want.y, GROUND + 0.7)

    v.m.lookAt(v.want, v.look.copy(v.target), camera.up)
    v.q.setFromRotationMatrix(v.m)
    camera.position.lerp(v.want, b)
    camera.quaternion.slerp(v.q, b)
    // the view opens a little at a run: speed you feel rather than read off a number
    const fov = lerp(camera.fov, CAM_FOV + 18 * tall + clamp((walk.speed - WALK_SPEED) / (SPRINT_SPEED - WALK_SPEED), 0, 1) * 6.5, b)
    // the follow camera sits ~5 m behind him, among festoon bulbs, lamp posts and awnings: a lens that sees from
    // 0.15 m filled the frame with a giant white bulb or a black slab whenever one swung past. Push the near plane
    // out (the ground under the frame starts ~3.5 m away, so nothing wanted is lost), and depth gets sharper too
    const nearPlane = lerp(0.15, NEAR_FOLLOW, b)
    if (Math.abs(camera.fov - fov) > 0.01 || Math.abs(camera.near - nearPlane) > 0.002) {
      camera.fov = fov
      camera.near = nearPlane
      camera.updateProjectionMatrix()
    }
    camera.layers.enable(2) // the midway's layer
  })
  return null
}

/**
 * A critically damped spring, integrated exactly for this frame's dt (Ryan Juckett; "Spring-It-On", D. Holden):
 * moves o[key] towards `goal` with velocity o[vel], reaching it in about `half` seconds per halving, never
 * overshooting, and behaving the same at 30 fps as at 144.
 */
function spring<T extends Record<string, number>>(o: T, key: keyof T, vel: keyof T, goal: number, half: number, dt: number) {
  const y = (4 * 0.69314718056) / (half + 1e-5) / 2
  const j0 = o[key] - goal
  const j1 = o[vel] + j0 * y
  const e = Math.exp(-y * dt)
  ;(o as Record<string, number>)[key as string] = e * (j0 + j1 * dt) + goal
  ;(o as Record<string, number>)[vel as string] = e * (o[vel] - j1 * y * dt)
}

/* ───────────────────────── the player ───────────────────────── */

/**
 * A bone and its parent-space equivalent of the world's up, taken in the rest pose: what a turn of the head or
 * chest is made about, on top of whatever the clip is doing.
 */
function twistBone(scene: THREE.Object3D, name: string) {
  let found: { bone: THREE.Bone; up: THREE.Vector3 } | null = null
  const inv = new THREE.Quaternion()
  scene.traverse((o) => {
    const bone = o as THREE.Bone
    if (!bone.isBone || bone.name !== name || !bone.parent || found) return
    bone.parent.updateWorldMatrix(true, false)
    bone.parent.getWorldQuaternion(inv).invert()
    found = { bone, up: new THREE.Vector3(0, 1, 0).applyQuaternion(inv).normalize() }
  })
  return found as { bone: THREE.Bone; up: THREE.Vector3 } | null
}

/** his materials as the walk shows them; once only (the warm-up may have dressed him already) */
function dressPlayer(scene: THREE.Object3D) {
  if (scene.userData.dressed) return
  scene.userData.dressed = true
  scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    m.frustumCulled = false // skinned bounds are the rest pose's; the hat and arms swing outside them
    const mat = m.material as THREE.MeshStandardMaterial
    mat.envMapIntensity = 1.35
    // the midway is dark: lift the painted colour a little so he reads against the night
    // sharper painting at the glancing angles a third-person camera sees
    for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap]) if (t) t.anisotropy = aniso(16)
    // the costume now carries its own roughness and occlusion, so silk, leather and braid no longer all
    // shade as one plastic: the flat emissive lift that used to stand in for that can come back down
    mat.aoMapIntensity = 0.85
    if (mat.map) {
      mat.emissiveMap = mat.map
      mat.emissive.set('#ffffff')
      mat.emissiveIntensity = 0.2
    }
    mat.needsUpdate = true
  })
}

/* ───────────────────────── warm-up: entering the walk costs no frames ───────────────────────── */

/**
 * The landing is still: no scene move playing, none for a beat, and the visitor not scrolling, swiping or pressing.
 * Each step of the warm-up (a prop built, textures uploaded, a few first draws) can take a frame of 30-160 ms on a
 * phone; landed in the flight through the door or a card throw, that is a visible stall. In a still moment the stage
 * is only idling, and the steps wait for one (measured: phone Scene 1 move 40 fps with the warm-up landing in it).
 */
const STILL_MS = 1500
let movedAt = 0
let inputAt = 0
useScenes.subscribe((s, p) => {
  if (s.playing !== p.playing || s.scene !== p.scene) movedAt = performance.now()
})
if (typeof window !== 'undefined')
  for (const type of ['wheel', 'touchstart', 'touchmove', 'keydown', 'pointerdown'])
    window.addEventListener(type, () => (inputAt = performance.now()), { passive: true, capture: true })
const showStill = () => {
  const now = performance.now()
  return !useScenes.getState().playing && now - movedAt > STILL_MS && now - inputAt > STILL_MS
}

/** the hidden yard and kiosks (ExploreMode mounts them once warmed), and whether all of them are built yet */
let heldProps: THREE.Group | null = null
let propsBuilt = false
/** set once the warm-up has finished: entering then has nothing left to prepare */
let warmed = false
// a page that needs the memory (evict.ts) takes the player model back; the next visit warms the walk again
onEvictLanding(() => {
  useGLTF.clear(URL)
  warmed = false
})

/**
 * The walk's yard and kiosks. Entering cold builds them all at once, as it always did; built ahead of the walk they
 * come one a frame (each is a few ms of geometry and canvas painting), so the idle landing never drops a frame for it.
 */
function Props({ live }: { live: boolean }) {
  // 1 the yard, 2 the fence, then a kiosk a frame; ahead of the walk, from nothing (the first piece waits for a still
  // moment too)
  const all = BOARDS.length + 2
  const [n, setN] = useState(() => (live ? all : 0))
  const asked = useRef(n)
  useFrame(() => {
    const want = live ? all : Math.min(all, asked.current + 1)
    if (want === asked.current) return
    // ahead of the walk, a piece only in a still moment (the walk itself builds whatever is left at once)
    if (!live && !showStill()) return
    asked.current = want
    holdFrames(250)
    setN(want)
  })
  useEffect(() => {
    propsBuilt = n >= all
  }, [n, all])
  useEffect(
    () => () => {
      propsBuilt = false
    },
    [],
  )
  return (
    <group
      ref={(g) => {
        heldProps = g
      }}
      visible={live}
    >
      {n >= 1 && <ExploreWorld fence={n >= 2} />}
      {/* (max: a slice to a negative end counts from the back, which mounted all but two kiosks at the first step and
          took them down again at the second) */}
      {BOARDS.slice(0, Math.max(0, n - 2)).map((b) => (
        <Kiosk key={b.id} board={b} />
      ))}
    </group>
  )
}
/** a layer nothing else uses (the landing's own warm-up has 31) */
const WARM = 30
const WARM_MS = 4
const tinyView = new THREE.Vector4(0, 0, 1, 1)
const keepView = new THREE.Vector4()
const keepScissor = new THREE.Vector4()

/**
 * Readies the walk while the landing idles: the player is fetched, his textures and the props' are uploaded a few
 * at a time, every shader is compiled off the main thread, then each object is drawn once into a one-pixel target
 * (ANGLE/Direct3D only finishes a shader on its first real draw). Before this, the first second of the walk froze
 * three times, 200-300 ms each, just as the camera swung in behind him. Asked for when the landing has been idle a
 * few seconds (or the pointer reaches the button); skipped on Save-Data. Mounted next to the stage's Warmup.
 */
export function ExploreWarm({ offscreen }: { offscreen: boolean }) {
  const warm = useExplore((s) => s.warm)
  const phase = useApp((s) => s.phase)
  const getThree = useThree((s) => s.get)
  useEffect(() => {
    // only where the landing offers the walk (not on the still fallback stage)
    if (warm || phase !== 'ready' || !document.querySelector('.explore-btn')) return
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (conn?.saveData || /2g$/.test(conn?.effectiveType ?? '')) return
    let idle = 0
    let t = 0
    const ask = () => {
      // only while the stage is on screen: scrolled down to the page, a build would land in the middle of a scroll
      if (getThree().frameloop !== 'always' || !showStill()) t = window.setTimeout(later, 2000)
      else useExplore.getState().prewarm()
    }
    const later = () => {
      // Safari has no requestIdleCallback: a plain timeout there
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(ask, { timeout: 4000 })
      else idle = -window.setTimeout(ask, 1)
    }
    t = window.setTimeout(later, 3500)
    return () => {
      window.clearTimeout(t)
      if (idle > 0) window.cancelIdleCallback(idle)
      else if (idle < 0) window.clearTimeout(-idle)
    }
  }, [warm, phase, getThree])
  return warm ? (
    <Suspense fallback={null}>
      <WarmRun offscreen={offscreen} />
    </Suspense>
  ) : null
}

function WarmRun({ offscreen }: { offscreen: boolean }) {
  const gltf = useGLTF(URL)
  const st = useRef({ step: 'start' as 'start' | 'textures' | 'compiling' | 'drawing' | 'done', textures: [] as THREE.Texture[], objects: [] as THREE.Object3D[], rt: null as THREE.WebGLRenderTarget | null })
  useEffect(
    () => () => {
      st.current.rt?.dispose()
      st.current.rt = null
    },
    [],
  )
  useFrame(({ gl, scene, camera }) => {
    const s = st.current
    if (s.step === 'done' || s.step === 'compiling') return
    // the visitor got there first: what is ready is ready, the rest happens as it used to
    if (useExplore.getState().mode !== 'off') {
      s.step = 'done'
      s.rt?.dispose()
      s.rt = null
      return
    }
    const props = heldProps
    if (!props || !propsBuilt || !scene.visible || !showStill()) return
    const t0 = performance.now()
    // every step below can stall a frame once (an upload, a first draw): not a reason to drop the resolution
    holdFrames(300)
    if (s.step === 'start') {
      dressPlayer(gltf.scene)
      const tex = new Set<THREE.Texture>()
      for (const root of [props, gltf.scene])
        root.traverse((o) => {
          const mats = (o as THREE.Mesh).material
          if (mats) for (const m of Array.isArray(mats) ? mats : [mats]) for (const v of Object.values(m)) if (v instanceof THREE.Texture) tex.add(v)
        })
      s.textures = [...tex]
      s.step = 'textures'
    }
    if (s.step === 'textures') {
      while (s.textures.length && performance.now() - t0 < WARM_MS) gl.initTexture(s.textures.pop()!)
      if (s.textures.length) return
      // the walk camera's layers (Rig adds the midway's) pick the light set every lit shader is built for; with
      // post-processing the scene is drawn off screen, which three.js builds its own variants for
      const cam = camera.clone()
      cam.layers.enable(LAYER.outside)
      s.rt = offscreen ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null
      const prev = gl.getRenderTarget()
      gl.setRenderTarget(s.rt)
      // compileQuiet: three's compileAsync, without its polls that each waited behind the GPU process's queue
      const pending = Promise.all([compileQuiet(gl, props, cam, scene), compileQuiet(gl, gltf.scene, cam, scene)])
      gl.setRenderTarget(prev)
      s.step = 'compiling'
      void pending
        .catch(() => {})
        .finally(() => {
          const objs: THREE.Object3D[] = []
          for (const root of [props, gltf.scene]) root.traverse((o) => (o as THREE.Mesh).material && objs.push(o))
          s.objects = objs
          s.step = 'drawing'
        })
      return
    }
    // one first draw per object, two at a time and within a few ms a frame, the landing still running
    while (s.objects.length && performance.now() - t0 < WARM_MS) drawFirst(gl, scene, camera, s.objects.splice(0, 2), gltf.scene, s.rt)
    if (s.objects.length) return
    s.rt?.dispose()
    s.rt = null
    s.step = 'done'
    warmed = true
  })
  return null
}

/**
 * Draws only `objects` into a one-pixel target, in the live scene and its light set as the walk camera sees it:
 * everything else is skipped through the camera's layers, and the objects (and whatever hides them) are shown and
 * unculled for this one draw. The player, not in the scene yet, is put in for the draw and taken out again.
 */
function drawFirst(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, objects: THREE.Object3D[], player: THREE.Object3D, rt: THREE.WebGLRenderTarget | null) {
  const walkMask = camera.layers.mask | (1 << LAYER.outside)
  const lights: THREE.Object3D[] = []
  scene.traverseVisible((o) => {
    if ((o as THREE.Light).isLight && (o.layers.mask & walkMask) !== 0) lights.push(o)
  })
  const staged = !player.parent
  if (staged) scene.add(player)
  const shown: THREE.Object3D[] = []
  const unculled: THREE.Object3D[] = []
  const show = (o: THREE.Object3D) => {
    if (!o.visible) {
      o.visible = true
      shown.push(o)
    }
  }
  const masks = objects.map((o) => o.layers.mask)
  for (const o of objects) {
    show(o)
    o.traverseAncestors(show)
    if (o.frustumCulled) {
      o.frustumCulled = false
      unculled.push(o)
    }
    o.layers.enable(WARM)
  }
  lights.forEach((l) => l.layers.enable(WARM))
  const camMask = camera.layers.mask
  camera.layers.set(WARM)
  const prev = gl.getRenderTarget()
  try {
    if (rt) {
      gl.setRenderTarget(rt)
      gl.render(scene, camera)
    } else {
      gl.setRenderTarget(null)
      gl.getViewport(keepView)
      gl.getScissor(keepScissor)
      const scissorOn = gl.getScissorTest()
      gl.setViewport(tinyView)
      gl.setScissor(tinyView)
      gl.setScissorTest(true)
      gl.render(scene, camera)
      gl.setViewport(keepView)
      gl.setScissor(keepScissor)
      gl.setScissorTest(scissorOn)
    }
  } finally {
    gl.setRenderTarget(prev)
    camera.layers.mask = camMask
    lights.forEach((l) => l.layers.disable(WARM))
    objects.forEach((o, i) => (o.layers.mask = masks[i]))
    shown.forEach((o) => (o.visible = false))
    unculled.forEach((o) => (o.frustumCulled = true))
    if (staged) scene.remove(player)
  }
}

function Player() {
  const group = useRef<THREE.Group>(null)
  const gltf = useGLTF(URL)
  const { actions } = useAnimations(gltf.animations, group)
  const shadow = useRef<THREE.Mesh>(null)
  const idleW = useRef(1)
  const phase = useRef(0)
  const lean = useRef({ x: 0, z: 0 })
  const spring = useRef({ x: 0, z: 0, vx: 0, vz: 0 })
  const look = useRef(0)
  const lead = useRef(0)
  const gait = useRef({ moving: false, foot: 0 })
  const q = useMemo(() => ({ a: new THREE.Quaternion(), b: new THREE.Quaternion(), inv: new THREE.Quaternion() }), [])

  /*
   * The nine hat bones are deliberately left unkeyed by the Blender build, so they can be sprung here from
   * what the body is actually doing. A baked waggle cannot know the player just stopped dead or cut a corner.
   * The swing axes are taken once, in the rest pose, as the parent-space equivalents of the world axes.
   */
  const hats = useMemo(() => {
    const out: { bone: THREE.Bone; rest: THREE.Quaternion; ax: THREE.Vector3; az: THREE.Vector3; gain: number }[] = []
    gltf.scene.traverse((o) => {
      const bone = o as THREE.Bone
      const m = /^hat_(?:front|side\.[LR])\.00(\d)$/.exec(bone.name)
      if (!bone.isBone || !m || !bone.parent) return
      bone.parent.updateWorldMatrix(true, false)
      bone.parent.getWorldQuaternion(q.inv).invert()
      out.push({
        bone,
        rest: bone.quaternion.clone(),
        ax: new THREE.Vector3(1, 0, 0).applyQuaternion(q.inv).normalize(),
        az: new THREE.Vector3(0, 0, 1).applyQuaternion(q.inv).normalize(),
        gain: 0.45 + 0.4 * (Number(m[1]) - 1), // the tip swings furthest
      })
    })
    return out
  }, [gltf, q])

  const head = useMemo(() => twistBone(gltf.scene, 'head'), [gltf])
  const chest = useMemo(() => twistBone(gltf.scene, 'chest'), [gltf])

  useEffect(() => {
    dressPlayer(gltf.scene)
    for (const name of ['Idle', 'Walk', 'Run'] as const) actions[name]?.reset().play()
    actions.Walk?.setEffectiveWeight(0)
    actions.Run?.setEffectiveWeight(0)
  }, [gltf, actions])

  const shadowTex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')!
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 62)
    r.addColorStop(0, 'rgba(0,0,0,0.75)')
    r.addColorStop(0.55, 'rgba(0,0,0,0.35)')
    r.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 128, 128)
    const t = new THREE.CanvasTexture(c)
    return t
  }, [])
  useEffect(() => () => shadowTex.dispose(), [shadowTex])

  useFrame((_, rawDt) => {
    const g = group.current
    if (!g) return
    const dt = Math.min(rawDt, 1 / 20)
    const sp = walk.speed
    const idle = actions.Idle
    const wlk = actions.Walk
    const run = actions.Run

    // the acceleration, split into the body's own forward and left: everything below is driven off these two
    const ch = Math.cos(walk.heading)
    const sh = Math.sin(walk.heading)
    const fwdA = walk.ax * sh + walk.az * ch
    const sideA = walk.ax * ch - walk.az * sh

    // lean into the push and bank into the turn - the bank falls out of the centripetal part of `sideA`
    lean.current.x = damp(lean.current.x, clamp(-fwdA * 0.017, -0.18, 0.18), 7, dt)
    lean.current.z = damp(lean.current.z, clamp(-sideA * 0.016, -0.22, 0.22), 7, dt)
    g.position.set(walk.x, GROUND + walk.y, walk.z)
    g.rotation.set(lean.current.x, walk.heading, lean.current.z, 'YXZ')
    // squash on landing, a stretch on the way up, volume kept roughly constant
    const up = walk.grounded ? 0 : clamp(walk.vy * 0.012, -0.05, 0.07)
    const sy = 1 - walk.land * 0.13 + up
    const sxz = 1 / Math.sqrt(sy)
    g.scale.set(PLAYER_SCALE * sxz, PLAYER_SCALE * sy, PLAYER_SCALE * sxz)

    if (shadow.current) {
      // the shadow runs a touch ahead and tightens as he speeds up, and shrinks and fades as he leaves the ground
      const t = clamp(sp / RUN_SPEED, 0, 1)
      const air = clamp(walk.y / 2, 0, 1)
      shadow.current.position.set(walk.x + walk.vx * 0.05, GROUND + 0.04, walk.z + walk.vz * 0.05)
      shadow.current.scale.setScalar((1 - t * 0.16) * (1 - air * 0.4))
      ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = (0.8 - t * 0.18) * (1 - air * 0.55)
    }

    if (!idle || !wlk || !run) return
    const k = clamp((sp - WALK_SPEED * 1.05) / (RUN_SPEED * 0.9 - WALK_SPEED * 1.05), 0, 1)
    const rw = k * k * (3 - 2 * k)
    const moving = clamp(sp / 0.75, 0, 1)
    // turning on the spot (a reversal plants him and pivots) takes a few shuffled steps, not a turntable spin
    const spin = walk.grounded ? clamp((Math.abs(walk.turnRate) - 1.5) / 5, 0, 1) * (1 - moving) : 0
    const gt = gait.current
    const going = sp > 0.05
    // a start from a stand begins at the passing pose (feet under him, one about to swing), so the first stride
    // opens out of the idle stance instead of snapping to a heel strike; the leading foot alternates
    if (going && !gt.moving && idleW.current > 0.7) {
      gt.foot ^= 1
      phase.current = 0.18 + 0.5 * gt.foot
    }
    gt.moving = going
    // quick into a walk, slower back to the idle: the stop below needs that time to finish its step
    const settle = 1 - Math.max(moving, spin * 0.5)
    idleW.current = damp(idleW.current, settle, settle > idleW.current ? 6 : 12, dt)
    /*
     * One shared phase, advanced at the cadence this speed demands over the stride being blended towards, and
     * both clips read at that phase. Their contact frames then line up whatever the blend is, and no amount of
     * speed makes the feet slide - which is what the old "scale the walk clip's playback" could never manage.
     */
    const stride = lerp(WALK_STRIDE, RUN_STRIDE, rw) * (1 + 0.22 * clamp((sp - RUN_SPEED) / (SPRINT_SPEED - RUN_SPEED), 0, 1))
    // in the air the legs hold their stride (a leap), instead of running on nothing
    let cadence = Math.max((sp / stride) * (walk.grounded ? 1 : 0.12), spin * 1.25)
    let step = cadence * dt
    // A stop finishes its step: rather than freezing mid-stride (legs apart) and being dragged into the idle, the
    // legs walk on to the next passing pose (0.25 / 0.75, the feet together) as the idle fades in, then hold.
    if (!going && spin < 0.01 && idleW.current < 0.97) {
      const ahead = (0.25 - (phase.current % 0.5) + 0.5) % 0.5
      cadence = Math.max(cadence, 1.25)
      step = ahead > 0.004 ? Math.min(ahead, cadence * dt) : 0
    }
    phase.current = (phase.current + step) % 1
    idle.setEffectiveWeight(idleW.current)
    wlk.setEffectiveWeight((1 - idleW.current) * (1 - rw))
    run.setEffectiveWeight((1 - idleW.current) * rw)
    wlk.paused = true
    run.paused = true
    wlk.time = phase.current * wlk.getClip().duration
    run.time = phase.current * run.getClip().duration

    // glance at whatever he is walking up to, on top of whatever the clip is doing with his head
    let want = 0
    if (head) {
      let best = 14 * 14
      for (const b of BOARDS) {
        const dx = b.x - walk.x
        const dz = b.z - walk.z
        const d2 = dx * dx + dz * dz
        if (d2 > best) continue
        const f = dx * sh + dz * ch
        if (f <= 0.5) continue
        best = d2
        want = clamp(Math.atan2(dx * ch - dz * sh, f), -0.7, 0.7)
      }
      look.current = damp(look.current, want, 4.5, dt)
    }
    // the head and chest lead a turn: they look round into it a moment before the hips follow
    lead.current = damp(lead.current, clamp(walk.turnRate * 0.055, -0.32, 0.32), 9, dt)
    if (chest && Math.abs(lead.current) > 1e-3) chest.bone.quaternion.premultiply(q.a.setFromAxisAngle(chest.up, lead.current * 0.45))
    if (head) {
      const turn = look.current + lead.current * 0.6
      if (Math.abs(turn) > 1e-3) head.bone.quaternion.premultiply(q.a.setFromAxisAngle(head.up, turn))
    }

    // the hat answers to what the body just did: it lags the acceleration and swings wide out of a turn
    const sg = spring.current
    sg.vx += (clamp(fwdA * 0.03, -0.6, 0.6) - sg.x) * 48 * dt - sg.vx * 7.5 * dt
    sg.vz += (clamp(-sideA * 0.03, -0.6, 0.6) - sg.z) * 48 * dt - sg.vz * 7.5 * dt
    sg.x += sg.vx * dt
    sg.z += sg.vz * dt
    // plus a nod on every footfall, so the bells stay alive at a steady pace too
    const bob = Math.sin(phase.current * Math.PI * 4) * 0.045 * moving * (0.6 + 0.8 * rw)
    for (const h of hats) {
      q.a.setFromAxisAngle(h.ax, (sg.x + bob) * h.gain)
      q.b.setFromAxisAngle(h.az, sg.z * h.gain)
      h.bone.quaternion.copy(h.rest).premultiply(q.b).premultiply(q.a)
    }
  })

  return (
    <>
      <group ref={group} scale={PLAYER_SCALE} userData={{ noSolid: true }}>
        <primitive object={gltf.scene} />
      </group>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[3.4, 3.4]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} opacity={0.8} />
      </mesh>
    </>
  )
}

/* ───────────────────────── dev: draw the collision shapes (?explore-debug) ───────────────────────── */

function DebugShapes() {
  const g = useMemo(() => {
    const grp = new THREE.Group()
    const mat = new THREE.LineBasicMaterial({ color: '#00ffd0', toneMapped: false, depthTest: false })
    for (const s of OBSTACLES) {
      const pts: THREE.Vector3[] = []
      if (s.kind === 'c') {
        for (let i = 0; i <= 64; i++) pts.push(new THREE.Vector3(s.x + Math.cos((i / 64) * Math.PI * 2) * s.r, GROUND + 0.3, s.z + Math.sin((i / 64) * Math.PI * 2) * s.r))
      } else {
        const c = Math.cos(s.yaw)
        const sn = Math.sin(s.yaw)
        for (const [lx, lz] of [[-s.hx, -s.hz], [s.hx, -s.hz], [s.hx, s.hz], [-s.hx, s.hz], [-s.hx, -s.hz]]) pts.push(new THREE.Vector3(s.x + lx * c + lz * sn, GROUND + 0.3, s.z - lx * sn + lz * c))
      }
      grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat))
    }
    return grp
  }, [])
  return <primitive object={g} />
}
