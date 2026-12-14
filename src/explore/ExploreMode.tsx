import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { BOARDS, REACH } from './boards'
import { ExploreWorld } from './ExploreWorld'
import { Kiosk, KIOSK_HALF } from './Kiosk'
import { useExplore, walk } from './store'

// dev only: lets a test script teleport the player (window.__walk.x = …)
if (import.meta.env.DEV) (window as unknown as { __walk: typeof walk }).__walk = walk
import { ACCEL, addObstacle, BRAKE, buildSolidAsync, CAM_HI, GROUND, SOLID, OBSTACLES, PLAYER_R, PLAYER_SCALE, resolve, RUN_SPEED, RUN_STRIDE, solidAt, solidNear, START, TURN_RATE, WALK_SPEED, WALK_STRIDE } from './world'

/**
 * Explore mode inside the landing's own canvas: the same sky, fog, midway, wheel and stage, with the show camera
 * handing over to a third-person camera that follows the Joker. Mounted after <ShowCamera/>, so each frame it
 * starts from the landing pose and blends towards the follow camera (and back when the visitor leaves).
 */
const URL = '/assets/cast/joker-player.glb'
export const preloadPlayer = () => useGLTF.preload(URL)

const { damp, lerp, clamp } = THREE.MathUtils

const CAM_DIST = 7.4
const CAM_FOV = 52
const TARGET_H = 2.35

export default function ExploreMode() {
  const mode = useExplore((s) => s.mode)
  return (
    <>
      <Rig />
      {mode !== 'off' && (
        <Suspense fallback={<Loading />}>
          <Player />
        </Suspense>
      )}
      <Solids />
      {mode !== 'off' && <ExploreWorld />}
      {mode !== 'off' && BOARDS.map((b) => <Kiosk key={b.id} board={b} />)}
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
  const v = useMemo(() => ({ target: new THREE.Vector3(), want: new THREE.Vector3(), dir: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), look: new THREE.Vector3(), pos: { x: 0, z: 0 }, camDist: CAM_DIST, last: { x: 0, z: -1 } }), [])
  const placed = useRef(false)

  // keyboard + drag-to-look, only while exploring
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
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(k)) {
        e.preventDefault()
        walk.keys.add(k)
      }
    }
    const up = (e: KeyboardEvent) => walk.keys.delete(e.code)
    const blur = () => walk.keys.clear()
    let drag: { id: number; x: number; y: number } | null = null
    const pdown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 2) return
      if ((e.target as HTMLElement).closest('button, a, input, [data-no-drag], .explore-panel')) return
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
    const pmove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id || st().panel) return
      walk.yaw -= (e.clientX - drag.x) * 0.0062
      walk.pitch = clamp(walk.pitch + (e.clientY - drag.y) * 0.0048, 0.04, 1.2)
      drag.x = e.clientX
      drag.y = e.clientY
    }
    const pup = (e: PointerEvent) => {
      if (drag && e.pointerId === drag.id) drag = null
    }
    const wheel = (e: WheelEvent) => {
      if (!(e.target as HTMLElement).closest('.explore-panel')) e.preventDefault()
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
    }
  }, [mode, dom])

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
      v.camDist = CAM_DIST
    }
    const panel = useExplore.getState().panel
    const k = walk.keys
    const live = mode === 'on' && !panel

    // look keys
    if (live) {
      if (k.has('ArrowLeft')) walk.yaw += 1.9 * dt
      if (k.has('ArrowRight')) walk.yaw -= 1.9 * dt
    }

    // movement relative to the camera
    const ix = live ? (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) : 0
    const iy = live ? (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) : 0
    const fx = -Math.sin(walk.yaw)
    const fz = -Math.cos(walk.yaw)
    let mx = fx * iy + -fz * ix
    let mz = fz * iy + fx * ix
    const len = Math.hypot(mx, mz)
    const top = k.has('ShiftLeft') || k.has('ShiftRight') ? RUN_SPEED : WALK_SPEED
    const tx = len > 0 ? (mx / len) * top : 0
    const tz = len > 0 ? (mz / len) * top : 0
    // Accelerate the velocity VECTOR, not just its length. Turning then costs momentum the way it should,
    // instead of the body snapping to a new direction while the feet carry on in the old one.
    let dvx = tx - walk.vx
    let dvz = tz - walk.vz
    const dv = Math.hypot(dvx, dvz)
    const step = (len > 0 ? ACCEL : BRAKE) * dt
    if (dv > step && dv > 0) {
      dvx *= step / dv
      dvz *= step / dv
    }
    walk.ax = dvx / dt
    walk.az = dvz / dt
    walk.vx += dvx
    walk.vz += dvz
    walk.speed = Math.hypot(walk.vx, walk.vz)
    if (len === 0 && walk.speed < 0.04) {
      walk.vx = 0
      walk.vz = 0
      walk.speed = 0
    }
    if (walk.speed > 0) {
      // swing round towards where he is actually going: fast, but never instant, and never faster than a body can
      let d = Math.atan2(walk.vx, walk.vz) - walk.heading
      d = Math.atan2(Math.sin(d), Math.cos(d))
      const rate = clamp(d * 11, -TURN_RATE, TURN_RATE) * clamp(walk.speed / 0.7, 0, 1)
      walk.heading += rate * dt
      walk.turnRate = damp(walk.turnRate, rate, 16, dt)
      v.last.x = walk.vx / walk.speed
      v.last.z = walk.vz / walk.speed
      v.pos.x = walk.x + walk.vx * dt
      v.pos.z = walk.z + walk.vz * dt
      resolve(v.pos, PLAYER_R)
      // whatever a wall took, take off the velocity too, or he keeps sprinting on the spot against a fence
      walk.vx = (v.pos.x - walk.x) / dt
      walk.vz = (v.pos.z - walk.z) / dt
      walk.speed = Math.hypot(walk.vx, walk.vz)
      walk.x = v.pos.x
      walk.z = v.pos.z
    } else {
      walk.turnRate = damp(walk.turnRate, 0, 16, dt)
    }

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

    // glide from the landing view to the follow camera, and back
    walk.blend = damp(walk.blend, mode === 'on' ? 1 : 0, mode === 'on' ? 2.6 : 3.2, dt)
    if (mode === 'leaving' && walk.blend < 0.004) {
      walk.blend = 0
      useExplore.getState().finishExit()
      return
    }
    if (walk.blend < 0.0005) return
    const b = walk.blend * walk.blend * (3 - 2 * walk.blend)

    // the follow camera: behind and above, pulled in when something solid is in the way
    v.target.set(walk.x, GROUND + TARGET_H, walk.z)
    const cp = Math.cos(walk.pitch)
    v.dir.set(Math.sin(walk.yaw) * cp, Math.sin(walk.pitch), Math.cos(walk.yaw) * cp)
    let free = CAM_DIST
    for (let i = 1; i <= 24; i++) {
      const t = (i / 24) * CAM_DIST
      const px = v.target.x + v.dir.x * t
      const pz = v.target.z + v.dir.z * t
      const py = v.target.y + v.dir.y * t
      // obstacles are the dozen big landmarks; the grid is every prop in the scene, which is what the camera
      // used to sail straight through. Above the grid's slab there is nothing to ask, so only obstacles count.
      if (py < GROUND + 0.7 || solidAt(px, pz, 0.7) || (py < CAM_HI && solidNear(px, pz, 0.4))) {
        free = Math.max(1.6, t - (CAM_DIST / 24) * 1.6)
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
    const fov = lerp(camera.fov, CAM_FOV + clamp((walk.speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED), 0, 1) * 5.5, b)
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.layers.enable(2) // the midway's layer
  })
  return null
}

/* ───────────────────────── the player ───────────────────────── */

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

  const head = useMemo(() => {
    let found: { bone: THREE.Bone; up: THREE.Vector3 } | null = null
    gltf.scene.traverse((o) => {
      const bone = o as THREE.Bone
      if (!bone.isBone || bone.name !== 'head' || !bone.parent || found) return
      bone.parent.updateWorldMatrix(true, false)
      bone.parent.getWorldQuaternion(q.inv).invert()
      found = { bone, up: new THREE.Vector3(0, 1, 0).applyQuaternion(q.inv).normalize() }
    })
    return found as { bone: THREE.Bone; up: THREE.Vector3 } | null
  }, [gltf, q])

  useEffect(() => {
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.frustumCulled = false // skinned bounds are the rest pose's; the hat and arms swing outside them
      const mat = m.material as THREE.MeshStandardMaterial
      mat.envMapIntensity = 1.35
      // the midway is dark: lift the painted colour a little so he reads against the night
      // sharper painting at the glancing angles a third-person camera sees
      for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap]) if (t) t.anisotropy = 16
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
    g.position.set(walk.x, GROUND, walk.z)
    g.rotation.set(lean.current.x, walk.heading, lean.current.z, 'YXZ')

    if (shadow.current) {
      // the shadow runs a touch ahead and tightens as he speeds up
      const t = clamp(sp / RUN_SPEED, 0, 1)
      shadow.current.position.set(walk.x + walk.vx * 0.05, GROUND + 0.04, walk.z + walk.vz * 0.05)
      shadow.current.scale.setScalar(1 - t * 0.16)
      ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.8 - t * 0.18
    }

    if (!idle || !wlk || !run) return
    const k = clamp((sp - WALK_SPEED * 1.05) / (RUN_SPEED * 0.9 - WALK_SPEED * 1.05), 0, 1)
    const rw = k * k * (3 - 2 * k)
    const moving = clamp(sp / 0.75, 0, 1)
    idleW.current = damp(idleW.current, 1 - moving, 14, dt)
    /*
     * One shared phase, advanced at the cadence this speed demands over the stride being blended towards, and
     * both clips read at that phase. Their contact frames then line up whatever the blend is, and no amount of
     * speed makes the feet slide - which is what the old "scale the walk clip's playback" could never manage.
     */
    const stride = lerp(WALK_STRIDE, RUN_STRIDE, rw)
    phase.current = (phase.current + (sp / stride) * dt) % 1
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
      if (Math.abs(look.current) > 1e-3) head.bone.quaternion.premultiply(q.a.setFromAxisAngle(head.up, look.current))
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
