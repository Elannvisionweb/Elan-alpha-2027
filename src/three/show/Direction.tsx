import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion } from '../../lib/device'
import { emit, lastInteraction, stage } from '../../lib/store'
import { noise } from '../dread'
import { clamp01, sampleShow, smoother } from '../../lib/showTimeline'
import { softDot } from '../textures'
import { SIGN_POS } from '../Signpost'
import { useDisposable } from '../useDisposable'
import { LOOK, restyled } from '../look'
import { PAL } from '../../lib/palette'
import { CONE_NOISE } from './Atmosphere'
import { LANDING_R } from './layout'
import { CAM_START_Z, DECK_Y, GROUND_Y, markPoint, OUT_Z, rakeY, show, TENT_R } from './state'

const { lerp, damp, smoothstep, degToRad } = THREE.MathUtils

/** The signpost and jack-in-the-box wait on the cross-aisle, either side of the first steps in. */
export const SIGN_OFFSET: [number, number, number] = restyled ? [-0.6, GROUND_Y - 1, OUT_Z - 21] : [0.5, rakeY(LANDING_R) - 1, LANDING_R - SIGN_POS.z]
export const CLOWN_OFFSET: [number, number, number] = restyled ? [-2.6, GROUND_Y - 1, OUT_Z - 23] : [-1.2, rakeY(LANDING_R) - 1, LANDING_R - 1.25]

/** Turns scroll into the frame's beat. Runs before everything that reads it. */
export function Director() {
  const smooth = useRef(-1)
  useFrame((_, dt) => {
    // the scene controller tweens stage.show; under reduced motion it jumps, and so does the stage
    const want = stage.show
    smooth.current = smooth.current < 0 || prefersReducedMotion() ? want : damp(smooth.current, want, 9, Math.min(dt, 1 / 20))
    if (Math.abs(smooth.current - want) < 1e-5) smooth.current = want
    sampleShow(smooth.current, show.beat)
  }, -3)
  return null
}

/** per-frame camera facts other parts of the show read (written by ShowCamera) */
export const flight = { flap: 0 }

const IDLE_RETURN_MS = 9000
/** where the walk in ends, over the front of the house, before the camera settles on the ring */
const FLIGHT_END_Z = 40
/**
 * where the walk out stops: far enough back down the midway that the whole big top stands against the sky,
 * its door small and low in the frame, the board in the foreground (a phone stands closer: its narrow frame
 * can't hold the tent's width, so it takes the door, the peak above it and the board)
 */
const OUTRO_END = new THREE.Vector3(3, GROUND_Y + 2.4, TENT_R + 56)
const OUTRO_AIM = new THREE.Vector3(-0.5, GROUND_Y + 11, TENT_R)
const OUTRO_END_PHONE = new THREE.Vector3(1.0, GROUND_Y + 3.4, TENT_R + 44)
const OUTRO_AIM_PHONE = new THREE.Vector3(-0.6, GROUND_Y + 11.5, TENT_R)
/**
 * The wide shot of the ring: yaw off the aisle, distance and height from the ring's centre, aim height, lens.
 * At scene 1 the yaw sits halfway between two performers' marks, so the four projections stand at four distinct
 * places across the frame (two near, either side; two far, either side of the carousel) and none hides another.
 */
const WIDE = { yaw: -0.305, r: 25, h: 6.2, aimY: 1.9, fov: 36 }
/** a phone: closer, on a wider lens, so the four still read across the narrow frame */
const WIDE_PHONE = { r: 21.5, h: 7.6, aimY: 1.6, fov: 68 }

/**
 * The camera is a physical thing in the room the whole way: down the aisle, up to the ring,
 * orbiting as the stage turns, then in close beside each performer. Dragging leans its view
 * within fixed limits and eases back, without ever taking the scroll's job.
 */
export function ShowCamera() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const v = useMemo(
    () => ({
      pos: new THREE.Vector3(),
      aim: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      mark: markPoint(),
      focusPos: new THREE.Vector3(SIGN_POS.x + SIGN_OFFSET[0] * 1 - 1.2, SIGN_POS.y + SIGN_OFFSET[1] + 3, SIGN_POS.z + SIGN_OFFSET[2] + 7.4),
      focusAim: new THREE.Vector3(SIGN_POS.x + SIGN_OFFSET[0], SIGN_POS.y + SIGN_OFFSET[1] + 2.4, SIGN_POS.z + SIGN_OFFSET[2]),
    }),
    [],
  )
  const yaw = useRef(0)
  const pitch = useRef(0)

  useFrame(({ clock }, dt) => {
    const d = Math.min(dt, 1 / 20)
    const b = show.beat
    const aspect = size.width / size.height
    const portrait = aspect < 1
    // keep the same width of the world in view as the screen narrows
    const widen = Math.max(1, 1.45 / aspect)
    const t = clock.elapsedTime

    const fly = clamp01(b.aisle * 0.5 + smoother(b.aisle) * 0.5)
    const intro = clamp01(stage.camIntro)
    let inside = 1
    if (restyled) {
      // out on the midway, down it under the gateway, through the flap, and out over the seats
      // the tween already eases in; here only an ease out, so the walk leaves at once and lands softly
      // the scene controller paces the walk in three beats (scenes.ts FLIGHT_IN): the first half of the aisle
      // takes you through the door, the second glides down the aisle behind the house
      const walk = clamp01(b.aisle / 0.5)
      const glide = clamp01((b.aisle - 0.5) / 0.5)
      const z = b.aisle < 0.5 ? lerp(OUT_Z, TENT_R - 8, walk) : lerp(TENT_R - 8, FLIGHT_END_Z, glide)
      inside = 1 - smoothstep(z, TENT_R - 12, TENT_R + 4)
      const duck = Math.exp(-Math.pow((z - TENT_R) / 3, 2)) * 0.5
      // once through the door the camera lifts off the aisle, out over the heads of the house
      const lift = smoothstep(z, FLIGHT_END_Z, TENT_R - 4)
      const climb = (1 - lift) * 1.6
      v.pos.set(Math.sin(fly * 4.2) * 0.4 * (1 - fly) + (1 - lift) * 2.4, Math.min(rakeY(z), GROUND_Y) + 2.2 - duck + climb + Math.sin(fly * 22) * 0.04, z + (1 - intro) * 3)
      v.a.set(0, GROUND_Y + 5.2 + (1 - intro) * 3, TENT_R - 14)
      v.aim.set(0, DECK_Y + 2.4, 0).lerp(v.a, 1 - inside)
      // on the glide the head turns: to the acts on the left, across the ring to the fire-eater on the right, back
      const pan = Math.sin(glide * Math.PI * 2) * 0.46 * (1 - smoothstep(glide, 0.82, 1))
      if (pan !== 0) {
        v.b.subVectors(v.aim, v.pos).applyAxisAngle(THREE.Object3D.DEFAULT_UP, pan)
        v.aim.copy(v.pos).add(v.b)
      }
    } else {
      const z = lerp(CAM_START_Z, 30, smoother(fly))
      v.pos.set(Math.sin(fly * 5.2) * 0.34 * (1 - fly), rakeY(z) + 2.3 + Math.sin(fly * 14) * 0.05, z + (1 - intro) * 2.6)
      v.aim.set(0, lerp(lerp(7.4, 12.4, 1 - intro), 3.6, fly), 0)
    }

    // Wide on the ring: the orbit runs with the stage, so the two turn against each other
    const orbit = (restyled ? WIDE.yaw : 0) + Math.sin((b.turn + 0.6) * Math.PI * 0.5) * 0.3 + (b.turn + 0.6) * 0.04
    if (restyled) {
      // a low three-quarter view over the front rows: the four performers on their marks fill the frame's width
      const k = portrait ? 1 : Math.min(widen, 1.3)
      const W = portrait ? WIDE_PHONE : WIDE
      v.a.set(Math.sin(orbit) * W.r * k, DECK_Y + W.h * k + Math.cos(b.turn * Math.PI) * 0.5, Math.cos(orbit) * W.r * k)
      v.b.set(0, DECK_Y + W.aimY, 0)
    } else {
      const wideR = 21.5 * Math.min(widen, 1.5)
      v.a.set(Math.sin(orbit) * wideR * 1.36, 6.2 + Math.cos(b.turn * Math.PI) * 0.8, Math.cos(orbit) * wideR * 1.36)
      v.b.set(0, DECK_Y + 0.2, 0)
    }
    const arrive = smoother(b.arrive)
    v.pos.lerp(v.a, arrive)
    v.aim.lerp(v.b, arrive)

    // Close: at the performer's shoulder, looking past them into the turning ring
    if (b.close > 0) {
      const m = v.mark
      if (portrait && restyled) {
        // a phone: the projection in the top of the frame (title and card hand clear), the card's rest below it
        v.a.set(m.x + 0.2, m.y + 2.7, m.z + 12.8)
        v.b.set(m.x + 0.2, m.y + 0.75, m.z - 1)
      } else if (portrait) {
        v.a.set(m.x + 0.5, m.y + 2.6, m.z + 8.2)
        v.b.set(m.x + 0.5, m.y + 0.4, m.z - 1)
      } else if (restyled) {
        // the projection about 70% of the frame's height, its title clear of the nav, the card to its right
        v.a.set(m.x - 0.95, m.y + 2.1, m.z + 10)
        v.b.set(m.x + 1.3, m.y + 2.15, m.z - 0.4)
      } else {
        v.a.set(m.x - 0.95, m.y + 1.25, m.z + 7.3)
        v.b.set(m.x + 1.42, m.y + 1.62, m.z - 0.4)
      }
      // a slow push through the throw, so the moment never sits dead still
      const push = (b.windup * 0.25 + b.throw * 0.5 + b.hold * 0.25) * 0.42
      v.a.z -= push
      // and a slow arc round the performer once the act has settled, so the painting's relief turns in the light
      if (restyled && !prefersReducedMotion()) {
        v.a.x += Math.sin(t * 0.22) * 0.6 * b.close
        v.a.y += Math.sin(t * 0.17 + 1) * 0.15 * b.close
      }
      const swing = Math.sin(b.close * Math.PI) * 1.4
      v.pos.lerp(v.a, b.close)
      v.pos.x -= swing * 0.6
      v.pos.y += swing * 0.25
      v.aim.lerp(v.b, b.close)
    }

    // Finale: up through the halos on a corkscrew, the ring dropping away underneath
    if (b.outro > 0 && restyled) {
      // backing out: up the aisle, through the flap, still facing the tent, until you are outside again
      const o = b.outro
      const p1 = v.a.set(0, rakeY(62) + 2.3, 62)
      const p2 = v.b.copy(portrait ? OUTRO_END_PHONE : OUTRO_END)
      const head = new THREE.Vector3()
      if (o < 0.5) head.lerpVectors(v.pos, p1, smoother(o * 2))
      else head.lerpVectors(p1, p2, smoother(o * 2 - 1))
      v.pos.copy(head)
      // always facing back into the tent: the ring first, then the door as you come out of it
      v.aim.lerp(v.a.set(0, GROUND_Y + 3.2, 24), smoother(Math.min(1, o * 1.6)))
      // and outside, tilting up as you back away until the whole big top stands over the door and the board
      v.aim.lerp(portrait ? OUTRO_AIM_PHONE : OUTRO_AIM, smoother((o - 0.55) / 0.4))
    } else if (b.outro > 0) {
      const o = smoother(b.outro)
      const spin = 0.6 + o * 1.3
      v.a.set(Math.sin(spin) * 9, 44, Math.cos(spin) * 9)
      v.b.set(0, DECK_Y, 0)
      v.pos.lerp(v.a, o)
      v.aim.lerp(v.b, o)
    }

    // idling, the view eases home
    if (stage.interactive && performance.now() - lastInteraction.t > IDLE_RETURN_MS) {
      stage.lookTarget = damp(stage.lookTarget, 0, 0.5, d)
      stage.pitchTarget = damp(stage.pitchTarget, 0, 0.5, d)
    }
    const live = stage.interactive ? 1 : 0
    yaw.current = damp(yaw.current, live * clamp(stage.lookTarget + stage.cursorX * 0.08), 3.6, d)
    pitch.current = damp(pitch.current, live * clamp(stage.pitchTarget + stage.cursorY * 0.08), 3.6, d)
    stage.look = yaw.current
    stage.pitch = pitch.current
    // the free look narrows as the shot tightens, so the card's composition survives
    const range = lerp(1, 0.32, b.close) * (1 - b.outro)
    const dist = v.pos.distanceTo(v.aim)
    if (restyled && !prefersReducedMotion()) {
      // a camera operator's hands: slow, uneven drift rather than a clean sine
      v.pos.x += (noise(t * 0.21) - 0.5) * 0.09 + Math.sin(t * 0.31) * 0.02
      v.pos.y += (noise(t * 0.17 + 7) - 0.5) * 0.06
    } else {
      v.pos.x += Math.sin(t * 0.31) * 0.03
      v.pos.y += Math.sin(t * 0.43) * 0.025
    }
    v.a.subVectors(v.aim, v.pos).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -yaw.current * degToRad(15) * range)
    v.aim.copy(v.pos).add(v.a)
    v.aim.y += pitch.current * Math.tan(degToRad(8)) * dist * -range
    // and the body moves a little too, which is what gives the drag its depth
    v.pos.x += yaw.current * 1.1 * range
    v.pos.y -= pitch.current * 0.5 * range

    if (stage.focus > 0) {
      v.pos.lerp(v.focusPos, stage.focus)
      v.aim.lerp(v.focusAim, stage.focus)
    }

    // a wide lens on the walk (about 24 mm), longer in the ring (35-50 mm)
    const walkFov = restyled ? lerp(50, 38, inside) : 38
    const wideFov = restyled ? (portrait ? WIDE_PHONE.fov : WIDE.fov * Math.min(widen, 1.35)) : 36 * Math.min(widen, 1.35)
    const fov = lerp(lerp(walkFov * Math.min(widen, 1.35), wideFov, arrive), portrait ? 40 : 30, b.close)
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    camera.position.copy(v.pos)
    camera.lookAt(v.aim)
    // passing through the canvas: a beat of dark either side of the flap, in and out
    flight.flap = restyled ? Math.exp(-Math.pow((v.pos.z - TENT_R + 2) / 10, 2)) : 0
    if (restyled) {
      // draw only the half of the world the camera can see: the midway, the tent's inside, or both at the door
      camera.layers.set(0)
      if (v.pos.z < TENT_R + 34) camera.layers.enable(1)
      if (v.pos.z > TENT_R - 12) camera.layers.enable(2)
    }
    // and the faintest roll, as if the floor were not quite level
    if (restyled && !prefersReducedMotion()) camera.rotateZ((noise(t * 0.11 + 3) - 0.5) * 0.012)
    camera.updateMatrixWorld()
  }, -2)

  return null
}
const clamp = (x: number) => Math.max(-1, Math.min(1, x))

const beamVert = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying float vAlong;
  void main() {
    vAlong = uv.y;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vPosW = w.xyz;
    vNormalW = normalize(transpose(inverse(mat3(modelMatrix))) * normal); // the cones are scaled along their length: normals need the inverse transpose
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const beamFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying float vAlong;
  ${CONE_NOISE}
  void main() {
    vec3 v = normalize(cameraPosition - vPosW);
    float facing = abs(dot(normalize(vNormalW), v));
    float a = pow(facing, 2.6) * mix(0.1, 1.0, pow(vAlong, 1.2)) * uIntensity * dust(vPosW, uTime);
    // restyled, the light adds straight on (alpha 1): through SRC_ALPHA the old look squared it away
    gl_FragColor = ${restyled ? 'vec4(uColor * a, 1.0)' : 'vec4(uColor * a, a)'};
  }
`

const BEAMS = [0, 1.26, 2.51, 3.77, 5.03].map((a, i) => ({ a, color: LOOK.beams[i] })).slice(0, restyled ? 3 : 5)
const ORIGIN_R = 15.5
const ORIGIN_Y = 24.4

/** Visible shafts of light. They roam the house at first and gather on the ring as the visitor nears it. */
function Beams() {
  const res = useDisposable(() => {
    const geo = new THREE.CylinderGeometry(0.3, 2.6, 1, 48, 1, true)
    geo.translate(0, -0.5, 0)
    const mats = BEAMS.map(
      ({ color }) =>
        new THREE.ShaderMaterial({
          vertexShader: beamVert,
          fragmentShader: beamFrag,
          uniforms: { uColor: { value: new THREE.Color(color) }, uIntensity: { value: 0 }, uTime: { value: 0 } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
    )
    return { geo, mats }
  })
  const refs = useRef<(THREE.Mesh | null)[]>([])
  const tmp = useMemo(() => ({ from: new THREE.Vector3(), to: new THREE.Vector3(), roam: new THREE.Vector3(), dir: new THREE.Vector3(), down: new THREE.Vector3(0, -1, 0) }), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const b = show.beat
    const gather = smoothstep(b.aisle, 0.15, 0.9)
    BEAMS.forEach(({ a }, i) => {
      const m = refs.current[i]
      if (!m) return
      tmp.from.set(Math.sin(a) * ORIGIN_R, ORIGIN_Y, Math.cos(a) * ORIGIN_R)
      tmp.roam.set(Math.sin(a + t * 0.17 + i) * 30, 2 + rakeY(30), Math.cos(a * 1.3 + t * 0.13) * 30 + 8)
      const ringA = a + show.angle * 0.5
      tmp.to.set(Math.sin(ringA) * 6.4, DECK_Y, Math.cos(ringA) * 6.4).lerp(tmp.roam, 1 - gather)
      if (b.close > 0 && i < 2) tmp.to.lerp(markPoint(tmp.dir), b.close)
      tmp.dir.subVectors(tmp.to, tmp.from)
      const len = tmp.dir.length()
      m.position.copy(tmp.from)
      m.quaternion.setFromUnitVectors(tmp.down, tmp.dir.normalize())
      m.scale.set(1, len, 1)
      res.mats[i].uniforms.uTime.value = t
      res.mats[i].uniforms.uIntensity.value = (1 - 0.9 * show.cut) * (restyled ? 0.06 - 0.03 * b.close : 0.075) * stage.lights * (0.4 + 0.6 * stage.flicker) * (1 - b.outro * 0.7) * (b.close > 0 && i >= 2 ? 1 - 0.55 * b.close : 1)
    })
  })
  return (
    <>
      {BEAMS.map((_, i) => (
        <mesh key={i} ref={(el) => void (refs.current[i] = el)} geometry={res.geo} material={res.mats[i]} renderOrder={5} frustumCulled={false} />
      ))}
    </>
  )
}

/** The dip to black as the camera passes through the tent's canvas: a black card just in front of the lens. */
function FlapDip() {
  const res = useDisposable(() => ({
    geo: new THREE.PlaneGeometry(4, 4),
    mat: new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }),
  }))
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ camera }) => {
    const m = ref.current
    if (!m) return
    const k = Math.min(1, flight.flap * 1.25)
    m.visible = k > 0.01
    if (!m.visible) return
    res.mat.opacity = k
    m.position.copy(camera.position)
    m.quaternion.copy(camera.quaternion)
    m.translateZ(-0.4)
  }, -1)
  return <mesh ref={ref} geometry={res.geo} material={res.mat} renderOrder={999} frustumCulled={false} visible={false} />
}

/** One failing-filament stutter every so often; rarer than on the old set, the visitor is now travelling through it. */
function useStutter() {
  const st = useRef({ next: -1, start: -10 })
  const calm = useMemo(() => prefersReducedMotion(), [])
  return (t: number) => {
    const s = st.current
    if (!stage.interactive || calm || show.beat.throw > 0 || show.beat.hold > 0) return 1
    if (s.next < 0) s.next = t + 9 + Math.random() * 6
    if (t > s.next) {
      s.start = t
      s.next = t + 14 + Math.random() * 12
      emit('blackout')
    }
    const e = t - s.start
    if (e < 0.25) return 0.3
    if (e < 0.5) return 0.8
    if (e < 0.72) return 0.35
    return 1
  }
}

const ACT_TINT = LOOK.keyTint
/** the coloured light that comes from behind each performer */
const ACT_RIM = LOOK.rim

export function ShowLights({ shadows }: { shadows: boolean }) {
  const key = useRef<THREE.SpotLight>(null)
  const washL = useRef<THREE.SpotLight>(null)
  const washR = useRef<THREE.SpotLight>(null)
  const under = useRef<THREE.PointLight>(null)
  const house = useRef<THREE.PointLight>(null)
  const seam = useRef<THREE.SpotLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const moon = useRef<THREE.DirectionalLight>(null)
  const fill = useRef<THREE.SpotLight>(null)
  const cone = useRef<THREE.Mesh>(null)
  const coneRes = useDisposable(() => {
    // the follow-spot's own shaft, cut to the light's cone: a hard pool needs a visible beam to come from
    const geo = new THREE.CylinderGeometry(0.12, 1, 1, 40, 1, true)
    geo.translate(0, -0.5, 0)
    const mat = new THREE.ShaderMaterial({
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      uniforms: { uColor: { value: new THREE.Color(PAL.lightCore) }, uIntensity: { value: 0 }, uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    return { geo, mat, down: new THREE.Vector3(0, -1, 0), dir: new THREE.Vector3(), from: new THREE.Vector3() }
  })
  const smooth = useRef(1)
  const stutter = useStutter()
  const v = useMemo(
    () => ({
      key: new THREE.Object3D(),
      seam: new THREE.Object3D(),
      w0: new THREE.Object3D(),
      w1: new THREE.Object3D(),
      mark: markPoint(),
      rim: new THREE.Color(),
      tint: new THREE.Color(),
      want: new THREE.Color(),
    }),
    [],
  )

  useEffect(() => {
    v.key.position.set(0, DECK_Y, 0)
    v.seam.position.set(0, 12.4, CAM_START_Z - 7)
    v.w0.position.set(-5, DECK_Y, 2)
    v.w1.position.set(5, DECK_Y, 2)
    if (key.current) key.current.target = v.key
    if (seam.current) seam.current.target = v.seam
    if (washL.current) washL.current.target = v.w0
    if (washR.current) washR.current.target = v.w1
  }, [v])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    const b = show.beat
    const target = stutter(t)
    smooth.current = target < smooth.current ? target : damp(smooth.current, target, 12, dt)
    stage.flicker = smooth.current
    const F = smooth.current
    const fade = 1 - b.outro * 0.8
    // between acts the house goes dark while the ring carries the next performer round: the move happens
    // unseen, and the next one is simply there when the light comes back (a theatre's cut, not a music box)
    const mid = Math.abs(b.turn - Math.round(b.turn))
    const cutting = restyled && b.act >= 1 && b.outro === 0 ? smoothstep(mid, 0.03, 0.2) : 0
    show.cut = damp(show.cut, cutting, cutting > show.cut ? 12 : 5, dt)
    const L = stage.lights * F * fade * (1 - 0.86 * show.cut)
    // spots come up as the visitor nears the ring, so it is always the brightest thing in view
    const near = smoothstep(b.aisle, 0, 1)
    if (key.current) {
      key.current.intensity = (1500 + 2400 * b.close) * L
      v.key.position.lerpVectors(v.key.position.set(0, DECK_Y + 1, 0), v.mark, b.close)
      v.key.position.y += b.close * 1.2
      // a hard follow-spot: narrow, crisp-edged, white-tungsten
      key.current.angle = restyled ? lerp(0.22, 0.12, b.close) : lerp(0.46, 0.17, b.close)
      key.current.penumbra = restyled ? 0.16 : 0.65
      const c = cone.current
      if (c && restyled) {
        // from the lamp to the pool, as wide as the light's cone where it lands
        key.current.getWorldPosition(coneRes.from)
        coneRes.dir.subVectors(v.key.position, coneRes.from)
        const len = coneRes.dir.length()
        const r = Math.tan(key.current.angle) * len * 0.92
        c.position.copy(coneRes.from)
        c.quaternion.setFromUnitVectors(coneRes.down, coneRes.dir.normalize())
        c.scale.set(r, len, r)
        coneRes.mat.uniforms.uTime.value = t
        coneRes.mat.uniforms.uIntensity.value = 0.035 * L * (1 - 0.5 * b.close)
      }
      v.want.set(ACT_TINT[b.act])
      v.tint.lerp(v.want, 0.08)
      key.current.color.copy(v.tint)
    }
    if (washL.current) {
      v.rim.set(ACT_RIM[b.act])
      washL.current.color.lerp(v.rim, 0.06)
      washL.current.intensity = (1100 + 1800 * b.close) * L * (0.5 + 0.5 * near) * lerp(1, LOOK.washClose, b.close)
      v.w0.position.lerpVectors(v.w0.position.set(-5, DECK_Y, 2), v.mark, b.close)
    }
    if (washR.current) washR.current.intensity = (900 - 300 * b.close) * L * (0.5 + 0.5 * near) * lerp(1, LOOK.washClose, b.close)
    if (under.current) under.current.intensity = 14 * L * LOOK.under[1]
    if (house.current) house.current.intensity = 0.28 * L * LOOK.house[1]
    if (restyled) {
      // each act's colour world: the ambient sky and the light from under the carousel
      hemi.current?.color.copy(show.world.ambient)
      under.current?.color.copy(show.world.under)
    }
    if (under.current && restyled) under.current.intensity *= 1 + 3 * show.world.weight
    if (fill.current) fill.current.intensity = LOOK.ringFill[1] * (0.4 + 0.6 * stage.lights) * fade
    // fest night inside the big top: the bulbs strung under the canopy fill the house with warm light (only once
    // the camera is through the door, so the midway outside keeps its own night)
    const fest = restyled ? THREE.MathUtils.smoothstep(b.aisle, 0.3, 0.55) * (1 - 0.35 * b.close) : 0
    if (hemi.current) hemi.current.intensity = (0.05 + 0.2 * stage.lights) * (0.5 + 0.5 * F) * fade * LOOK.hemi[2] * (1 + 4 * fest)
    if (house.current) house.current.intensity *= 1 + 2.5 * fest
    // moonlight through the canvas does not care about the house lights failing
    if (moon.current) moon.current.intensity = LOOK.moon[1] * (0.35 + 0.65 * stage.lights) * fade
    if (seam.current) seam.current.intensity = 220 * stage.seamSpot
  })

  return (
    <>
      <primitive object={v.key} />
      <primitive object={v.seam} />
      <primitive object={v.w0} />
      <primitive object={v.w1} />
      <hemisphereLight ref={hemi} args={[LOOK.hemi[0], LOOK.hemi[1], 0.3]} />
      {LOOK.moon[1] > 0 && <directionalLight ref={moon} position={[18, 60, -40]} color={LOOK.moon[0]} />}
      {/* cold light from high behind the ring: the sawdust outside the follow-spot goes blue */}
      {LOOK.ringFill[1] > 0 && <spotLight ref={fill} position={[6, 34, -18]} angle={0.5} penumbra={0.9} decay={2} color={LOOK.ringFill[0]} />}
      {/* a sourceless glow over the seating: decay 0 lets one light cover the whole house. The midway look keeps it
          near zero, so it is left out there: every light is paid for on every pixel, and integrated GPUs fall off a
          cliff past 15 of them (StageScene: LIGHT_BUDGET) */}
      {LOOK.house[1] > 0.2 && <pointLight ref={house} position={[0, 36, 30]} color={LOOK.house[0]} decay={0} />}
      <spotLight ref={key} position={[-4, 24, 18]} angle={0.46} penumbra={0.65} decay={2} castShadow={shadows} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.05} shadow-camera-near={8} shadow-camera-far={46} />
      <spotLight ref={washL} position={[-14, 19, -12]} angle={0.42} penumbra={0.8} decay={2} color={restyled ? LOOK.rim[0] : '#ff7a30'} />
      <spotLight ref={washR} position={[16, 21, 2]} angle={0.5} penumbra={0.8} decay={2} color={LOOK.washR} />
      <pointLight ref={under} position={[0, DECK_Y + 3.6, 0]} color={LOOK.under[0]} distance={22} decay={2} />
      <spotLight ref={seam} position={[0, 20, CAM_START_Z - 1]} angle={0.3} penumbra={0.5} decay={2} color={restyled ? PAL.lightCore : '#f2e8d8'} />
      <Beams />
      {restyled && <mesh ref={cone} geometry={coneRes.geo} material={coneRes.mat} renderOrder={5} frustumCulled={false} />}
      {restyled && <FlapDip />}
    </>
  )
}

const moteVert = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uScale;
  void main() {
    vec3 p = position;
    p.y += mod(uTime * (0.08 + aSeed * 0.2) + aSeed * 30.0, 30.0) - 15.0;
    p.x += sin(uTime * 0.2 + aSeed * 31.0) * 1.1;
    p.z += cos(uTime * 0.17 + aSeed * 17.0) * 1.1;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (0.04 + aSeed * 0.07) * uScale / max(-mv.z, 0.5);
  }
`
const moteFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform vec3 uTint;
  void main() {
    float a = texture2D(uMap, gl_PointCoord).a * uOpacity;
    gl_FragColor = vec4(uTint * a, a);
  }
`

/** Dust hanging in the house air, around the ring and along the aisle. */
export function Motes({ count }: { count: number }) {
  const dpr = useThree((s) => s.viewport.dpr)
  const height = useThree((s) => s.size.height)
  const res = useDisposable(() => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const aisle = i % 3 === 0
      const a = Math.random() * Math.PI * 2
      const r = Math.sqrt(Math.random()) * 26
      pos[i * 3] = aisle ? (Math.random() - 0.5) * 16 : Math.sin(a) * r
      pos[i * 3 + 1] = 12 + Math.random() * 10
      pos[i * 3 + 2] = aisle ? 18 + Math.random() * 46 : Math.cos(a) * r
      seed[i] = Math.random()
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    const map = softDot()
    const mat = new THREE.ShaderMaterial({
      vertexShader: moteVert,
      fragmentShader: moteFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uMap: { value: map }, uOpacity: { value: 0 }, uTint: { value: new THREE.Vector3(...LOOK.motes) } },
    })
    return { geo, mat, map }
  })
  useFrame(({ clock }) => {
    res.mat.uniforms.uTime.value = clock.elapsedTime
    res.mat.uniforms.uScale.value = dpr * height
    res.mat.uniforms.uOpacity.value = stage.dust * 0.5
  })
  return <points geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={6} />
}
