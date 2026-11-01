import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { lastInteraction, stage } from '../lib/store'
import { SIGN_POS } from './Signpost'

/** Orbit limits (degrees). The stage house is closed on every side within these. */
export const YAW_MAX = 24
const PITCH_UP = 11 // camera rises and looks down onto the stage floor
const PITCH_DOWN = 6 // camera crouches between the seats and looks up at the sign
const IDLE_RETURN_MS = 12000

const deg = THREE.MathUtils.degToRad
const tmpA = new THREE.Vector3()
const SEAM_POS = new THREE.Vector3(0, 4.6, 4.2)
const SEAM_AIM = new THREE.Vector3(0, 4.6, 0)
const FOCUS_AIM = new THREE.Vector3(SIGN_POS.x, 3.4, SIGN_POS.z)
const FOCUS_POS = new THREE.Vector3(SIGN_POS.x * 0.72, 3.9, SIGN_POS.z + 7.4)
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b)

/**
 * Framing per aspect ratio. A closer camera with a wider lens than before gives
 * real perspective — foreground seats, stage, props and tent separate visibly
 * as soon as the camera moves.
 */
function framing(aspect: number) {
  const k = THREE.MathUtils.clamp((aspect - 0.45) / (1.3 - 0.45), 0, 1)
  const dist = THREE.MathUtils.lerp(16.5, 13.2, k)
  // wide enough on a phone for the whole marquee and the signpost
  const halfW = THREE.MathUtils.lerp(8.3, 9.8, k)
  const halfH = Math.max(5.6, halfW / aspect)
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(halfH / dist))
  // portrait: aim below the stage so it rides in the upper half, leaving the dark
  // seats below for the billing and buttons
  const aimY = THREE.MathUtils.lerp(1.4, 4.5, k)
  return { dist, fov, aimY }
}

/**
 * Audience-seat orbit. The camera travels on a limited sphere around a pivot
 * on the stage: drag left/right to walk along the front row, up/down to rise
 * over the seats or crouch between them. Input is damped (no snapping), never
 * wraps, and every limit keeps the camera inside the closed stage house so no
 * empty space is ever revealed.
 */
export function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const target = useMemo(() => new THREE.Vector3(), [])
  const pos = useMemo(() => new THREE.Vector3(), [])
  const yaw = useRef(0)
  const pitch = useRef(0)
  const cur = useRef({ x: 0, y: 0 })
  const frame = useMemo(() => framing(size.width / size.height), [size.width, size.height])

  useFrame(({ clock }, dt) => {
    const d = Math.min(dt, 1 / 20)
    const { dist, fov, aimY } = frame
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }

    // a long pause without input lets the camera settle back to the best seat
    if (stage.interactive && performance.now() - lastInteraction.t > IDLE_RETURN_MS) {
      stage.lookTarget = THREE.MathUtils.damp(stage.lookTarget, 0, 0.35, d)
      stage.pitchTarget = THREE.MathUtils.damp(stage.pitchTarget, 0, 0.35, d)
    }
    const live = stage.interactive ? 1 : 0
    cur.current.x = THREE.MathUtils.damp(cur.current.x, stage.cursorX * live, 2.2, d)
    cur.current.y = THREE.MathUtils.damp(cur.current.y, stage.cursorY * live, 2.2, d)
    const wantYaw = live * THREE.MathUtils.clamp(stage.lookTarget + cur.current.x * 0.12, -1, 1)
    const wantPitch = live * THREE.MathUtils.clamp(stage.pitchTarget + cur.current.y * 0.12, -1, 1)
    yaw.current = THREE.MathUtils.damp(yaw.current, wantYaw, 3.6, d)
    pitch.current = THREE.MathUtils.damp(pitch.current, wantPitch, 3.6, d)
    stage.look = yaw.current
    stage.pitch = pitch.current

    const t = clock.elapsedTime
    const p = pitch.current
    // pivot on the stage; it rises when we crouch (to look up at the sign) and drops when we rise
    const pivotY = aimY + (p < 0 ? -p * 1.6 : -p * 1.1)
    const pivotZ = -1.2
    const base = Math.atan2(2.9 - aimY, dist) // a slightly raised audience seat
    const elev = base + (p > 0 ? p * deg(PITCH_UP) : p * deg(PITCH_DOWN))
    const az = yaw.current * deg(YAW_MAX)
    const r = dist + Math.abs(yaw.current) * 0.8 // swing a touch wider at the extremes
    pos.set(Math.sin(az) * Math.cos(elev) * r, pivotY + Math.sin(elev) * r, pivotZ + Math.cos(az) * Math.cos(elev) * r)
    pos.y = Math.max(pos.y, 1.45) // never sink below the seat backs
    // a breathing, hand-held drift
    pos.x += Math.sin(t * 0.31) * 0.05
    pos.y += Math.sin(t * 0.43) * 0.04

    // intro: start close on the curtains, ease out to the seat
    const intro = THREE.MathUtils.clamp(stage.camIntro, 0, 1)
    pos.lerpVectors(tmpA.set(0, 4.5, dist * 0.62), pos, intro)
    target.set(0, THREE.MathUtils.lerp(4.9, pivotY, intro), THREE.MathUtils.lerp(0, pivotZ, intro))

    // exit: glide into the curtain seam as it closes
    const push = smooth(0.05, 1, stage.scroll)
    if (push > 0) {
      pos.lerp(SEAM_POS, push)
      target.lerp(SEAM_AIM, push)
    }
    // opening a sign: the seat leans in towards the post
    if (stage.focus > 0) {
      pos.lerp(FOCUS_POS, stage.focus)
      target.lerp(FOCUS_AIM, stage.focus)
    }
    camera.position.copy(pos)
    camera.lookAt(target)
  })

  return null
}
