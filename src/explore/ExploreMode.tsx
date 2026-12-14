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
import { addObstacle, buildSolidAsync, GROUND, SOLID, OBSTACLES, PLAYER_R, PLAYER_SCALE, resolve, RUN_SPEED, solidAt, START, WALK_CLIP_SPEED, WALK_SPEED } from './world'

/**
 * Explore mode inside the landing's own canvas: the same sky, fog, midway, wheel and stage, with the show camera
 * handing over to a third-person camera that follows the Joker. Mounted after <ShowCamera/>, so each frame it
 * starts from the landing pose and blends towards the follow camera (and back when the visitor leaves).
 */
const URL = '/assets/cast/joker-player.glb'
export const preloadPlayer = () => useGLTF.preload(URL)

const { damp, lerp, clamp } = THREE.MathUtils
const dampAngle = (a: number, b: number, lambda: number, dt: number) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * (1 - Math.exp(-lambda * dt))
}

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
    const want = len > 0 ? (k.has('ShiftLeft') || k.has('ShiftRight') ? RUN_SPEED : WALK_SPEED) : 0
    if (len > 0) {
      mx /= len
      mz /= len
      v.last.x = mx
      v.last.z = mz
      walk.heading = dampAngle(walk.heading, Math.atan2(mx, mz), 11, dt)
    }
    // quick but not instant: a start and a stop with a little weight
    walk.speed = damp(walk.speed, want, want > walk.speed ? 9 : 12, dt)
    if (walk.speed < 0.02) walk.speed = 0
    if (walk.speed > 0) {
      v.pos.x = walk.x + v.last.x * walk.speed * dt
      v.pos.z = walk.z + v.last.z * walk.speed * dt
      resolve(v.pos, PLAYER_R)
      walk.x = v.pos.x
      walk.z = v.pos.z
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
      if (py < GROUND + 0.7 || solidAt(px, pz, 0.7)) {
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
    const fov = lerp(camera.fov, CAM_FOV, b)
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

  useEffect(() => {
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.frustumCulled = false // skinned bounds are the rest pose's; the hat and arms swing outside them
      const mat = m.material as THREE.MeshStandardMaterial
      mat.envMapIntensity = 1.35
      // the midway is dark: lift the painted colour a little so he reads against the night
      // sharper painting at the glancing angles a third-person camera sees
      for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) if (t) t.anisotropy = 16
      if (mat.map) {
        mat.emissiveMap = mat.map
        mat.emissive.set('#ffffff')
        mat.emissiveIntensity = 0.32
      }
      mat.needsUpdate = true
    })
    actions.Idle?.reset().play()
    actions.Walk?.reset().play()
    actions.Walk?.setEffectiveWeight(0)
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
    g.position.set(walk.x, GROUND, walk.z)
    g.rotation.y = walk.heading
    if (shadow.current) shadow.current.position.set(walk.x, GROUND + 0.04, walk.z)
    const idle = actions.Idle
    const wlk = actions.Walk
    if (!idle || !wlk) return
    // crossfade by speed, and match the walk clip's pace to the ground speed so the feet do not skate
    const moving = clamp(walk.speed / 1.2, 0, 1)
    idleW.current = damp(idleW.current, 1 - moving, 12, dt)
    idle.setEffectiveWeight(idleW.current)
    wlk.setEffectiveWeight(1 - idleW.current)
    wlk.setEffectiveTimeScale(clamp(walk.speed / WALK_CLIP_SPEED, 0.7, 2.5))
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
