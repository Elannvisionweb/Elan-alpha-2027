import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CARD_BACK, showCards } from '../../data/pages/show'
import { compactUrl, prefersReducedMotion } from '../../lib/device'
import { CATCH, CONJURE, clamp01, smoother } from '../../lib/showTimeline'
import { emit, stage } from '../../lib/store'
import { useDisposable } from '../useDisposable'
import { PAL, mix, shade } from '../../lib/palette'
import { cardShadow, CARD_PX, CARD_RADIUS, CTA_BOX, printedCard, smokePuff } from './cardArt'
import { show } from './state'

const H = 0.7
/** as wide as the printed cards' proportions make it */
const W = (H * CARD_PX.w) / CARD_PX.h
const THICK = 0.004
/** the paper's bow: how far the middle stands off the line between the long edges */
const BEND = 0.006
/** the card in the painted hand, as a share of the screen's height (at most) */
const HAND_SHARE = 0.075
/** whole turns in its own plane during the throw, bleeding off */
const TURNS = 2
const STREAK = 22
const SPARKS = 22
const PUFFS = 3

// the turn-over, in hold progress (the catch runs 0 → CATCH)
const FLIP_LEN = 0.4
const SHEEN_AT = 0.22
const SHEEN_LEN = 0.55
/** from here the live Register link sits on the printed button */
const CTA_AT = 0.42

const lerp = THREE.MathUtils.lerp

/** a palette colour in linear light, scaled so its brightest channel is k (the effects are over-bright) */
const lin = (hex: string, k = 1): [number, number, number] => {
  const c = new THREE.Color(hex)
  const m = Math.max(c.r, c.g, c.b, 1e-4)
  return [(c.r / m) * k, (c.g / m) * k, (c.b / m) * k]
}
const glsl = ([r, g, b]: [number, number, number]) => `vec3(${r.toFixed(3)}, ${g.toFixed(3)}, ${b.toFixed(3)})`
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** overshoots its mark and comes back: a snap with weight */
const outBack = (x: number, k = 1.3) => {
  const t = clamp01(x) - 1
  return 1 + (k + 1) * t * t * t + k * t * t
}
const outCubic = (x: number) => 1 - Math.pow(1 - clamp01(x), 3)
/** how far round the in-place flip is (0..1, with a small overshoot), from the swap beat */
const flipOf = (sw: number) => (sw <= 0 ? 0 : outBack(smoother(clamp01((sw - 0.08) / 0.8)), 0.5))

/** the paper's bow at a point across the card (x in metres from its centre) */
const bow = (x: number) => BEND * (1 - Math.pow((2 * x) / W, 2))

/** the corner radius in metres: the printed cards' own (cardArt: CARD_RADIUS) */
const RADIUS = (CARD_RADIUS / CARD_PX.w) * W
/** across and up: how finely the faces are divided, so they bow like paper */
const COLS = 20
const ROWS = 6
/** segments in each rounded corner: at the card's largest (~830 px tall) a chord sags under a tenth of a pixel */
const ARC = 12

/**
 * The card's outline, counter-clockwise from the bottom edge: straight edges divided like the faces (so the foil edge
 * can follow the bow) and circular corners. The faces, the sheen and the foil edge are all cut to it, so no part of
 * the card has square corners for anything to show through.
 */
function cardOutline() {
  const [w, h, r] = [W / 2, H / 2, RADIUS]
  const pts: THREE.Vector2[] = []
  const line = (x0: number, y0: number, x1: number, y1: number, n: number) => {
    for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(lerp(x0, x1, i / n), lerp(y0, y1, i / n)))
  }
  const arc = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i < ARC; i++) {
      const a = a0 + (i / ARC) * (Math.PI / 2)
      pts.push(new THREE.Vector2(cx + r * Math.cos(a), cy + r * Math.sin(a)))
    }
  }
  line(-w + r, -h, w - r, -h, COLS)
  arc(w - r, -h + r, -Math.PI / 2)
  line(w, -h + r, w, h - r, ROWS)
  arc(w - r, h - r, 0)
  line(w - r, h, -w + r, h, COLS)
  arc(-w + r, h - r, Math.PI / 2)
  line(-w, h - r, -w, -h + r, ROWS)
  arc(-w + r, -h + r, Math.PI)
  return pts
}

/** the outline as a Shape, for the extruded foil edge */
function cardShape() {
  return new THREE.Shape(cardOutline())
}

/**
 * One side of the card, bowed like paper (dir -1 for the back, which is turned round), cut to the card's outline in
 * the geometry itself: a grid for the body (as fine across as the old 20 x 6 plane, so it bows the same), a one-row
 * strip along the top and the bottom between the corners, and a fan in each corner. Every vertex is shared, so the
 * shading stays smooth, and the four outer corners are simply not there. UVs run 0..1 across the full card, as on a
 * plane, so the print lands exactly where it did.
 */
function sheet(dir: 1 | -1) {
  const [w, h, r] = [W / 2, H / 2, RADIUS]
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const ids = new Map<string, number>()
  const v = (x: number, y: number) => {
    const key = `${x.toFixed(6)},${y.toFixed(6)}`
    let i = ids.get(key)
    if (i === undefined) {
      i = pos.length / 3
      ids.set(key, i)
      pos.push(x, y, dir * bow(x))
      uv.push(x / W + 0.5, y / H + 0.5)
    }
    return i
  }
  const quad = (x0: number, y0: number, x1: number, y1: number) => {
    const [a, b, c, d] = [v(x0, y0), v(x1, y0), v(x1, y1), v(x0, y1)]
    index.push(a, b, c, a, c, d)
  }
  const inner = Array.from({ length: COLS - 1 }, (_, i) => lerp(-w + r, w - r, i / (COLS - 2)))
  const xs = [-w, ...inner, w]
  const ys = Array.from({ length: ROWS + 1 }, (_, j) => lerp(-h + r, h - r, j / ROWS))
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) quad(xs[i], ys[j], xs[i + 1], ys[j + 1])
  for (let i = 0; i < inner.length - 1; i++) {
    quad(inner[i], -h, inner[i + 1], -h + r)
    quad(inner[i], h - r, inner[i + 1], h)
  }
  const fan = (cx: number, cy: number, a0: number) => {
    const c = v(cx, cy)
    for (let i = 0; i < ARC; i++) {
      const p = (k: number) => {
        const a = a0 + (k / ARC) * (Math.PI / 2)
        // the arc's ends are exactly the strips' and the body's corner vertices
        return k === 0 || k === ARC ? v(cx + r * Math.round(Math.cos(a)), cy + r * Math.round(Math.sin(a))) : v(cx + r * Math.cos(a), cy + r * Math.sin(a))
      }
      index.push(c, p(i), p(i + 1))
    }
  }
  fan(w - r, -h + r, -Math.PI / 2)
  fan(w - r, h - r, 0)
  fan(-w + r, h - r, Math.PI / 2)
  fan(-w + r, -h + r, Math.PI)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/**
 * Light that only adds: colour is summed, the overlay's alpha is left as it is. The card draws on its own
 * transparent canvas, and three's AdditiveBlending also writes alpha, so an additive plane turned its dark parts
 * into opaque black on that canvas (the sheen's square corners showed as black triangles in the turn-over). With
 * alpha untouched, a premultiplied canvas composites the colour as pure added light.
 */
const addLight = <M extends THREE.Material>(m: M): M => {
  m.blending = THREE.CustomBlending
  m.blendEquation = THREE.AddEquation
  m.blendSrc = THREE.SrcAlphaFactor
  m.blendDst = THREE.OneFactor
  m.blendSrcAlpha = THREE.ZeroFactor
  m.blendDstAlpha = THREE.OneFactor
  return m
}

/** a camera-space point from a spot on screen (NDC) and a distance in front of the lens */
const fromScreen = (x: number, y: number, dist: number, tan: number, aspect: number, out: THREE.Vector3) => out.set(x * tan * aspect * dist, y * tan * dist, -dist)

/**
 * Where the card comes to rest, on screen (NDC) and in depth. Desktop: the card is the point of the scene, so it
 * sits in the middle, 90% of the screen's height (it carries the event's text), with the performer off to its left. Phone: the lower half, as wide as it can be
 * inside the margins.
 */
function restSpot(tan: number, aspect: number) {
  const portrait = aspect < 0.9
  let d: number
  if (portrait) {
    // as big as fits: 52% of the height, and no wider than 84% of the width
    d = Math.max(H / (2 * tan * 0.52), W / (2 * tan * aspect * 0.84))
  } else {
    d = Math.max(H / (2 * tan * 0.9), W / (2 * tan * aspect * 0.62))
  }
  const hw = W / (2 * d * tan * aspect)
  const hh = H / (2 * d * tan)
  // portrait: left of the scene dots on the right edge, sitting on a bottom margin
  const x = portrait ? -0.06 : Math.min(0.1, 0.82 - hw)
  const y = portrait ? -1 + 0.07 + hh : -0.06
  return { x, y, d, hh }
}

const sheenVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const sheenFrag = /* glsl */ `
uniform float uPos;
uniform float uAmt;
varying vec2 vUv;
void main() {
  float x = (vUv.x + (1.0 - vUv.y) * 0.5) / 1.5;
  float band = exp(-pow((x - uPos) / 0.07, 2.0));
  gl_FragColor = vec4(${glsl(lin(mix(PAL.lightCore, PAL.fill, 0.25), 1))} * band * uAmt, 1.0);
}`
const sparkVert = /* glsl */ `
uniform float uScale;
attribute float aSize;
attribute vec3 aColor;
varying vec3 vColor;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize > 0.0 ? max(1.5, aSize * uScale / -mv.z) : 0.0;
}`
const sparkFrag = /* glsl */ `
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - d), 2.2);
  gl_FragColor = vec4(vColor, a);
}`

/** sharper print at rest: sample the face a little further up the mip chain than the GPU would */
const crisp = (m: THREE.Material) => {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, -0.6 )').replace('texture2D( emissiveMap, vEmissiveMapUv )', 'texture2D( emissiveMap, vEmissiveMapUv, -0.6 )')
  }
  m.customProgramCacheKey = () => 'card-crisp'
}

/** a pose in camera space */
interface Pose {
  pos: THREE.Vector3
  /** turn about the vertical: 0 shows the face, π the back */
  yaw: number
  /** the top leaning away */
  tilt: number
  /** turn in the card's own plane */
  roll: number
  scale: number
}
const newPose = (): Pose => ({ pos: new THREE.Vector3(), yaw: Math.PI, tilt: 0, roll: 0, scale: 1 })
const euler = new THREE.Euler()
const qYaw = new THREE.Quaternion()
const yAxis = new THREE.Vector3(0, 1, 0)
/** yaw, then tilt, then roll: the card spins in its own plane however it is turned */
const toQuat = (p: Pose, out: THREE.Quaternion) => {
  qYaw.setFromAxisAngle(yAxis, p.yaw)
  euler.set(p.tilt, 0, p.roll, 'XYZ')
  return out.setFromEuler(euler).premultiply(qYaw)
}

/** dev: what the card is doing on screen, frame by frame, for scripts/show-test.mjs and show-checks.mjs */
interface ProbeFrame {
  t: number
  /** card height as a share of the viewport's */
  h: number
  /** how squarely the face looks at the lens: 1 face-on, -1 back-on */
  face: number
  /** screen-space box, css px */
  box: [number, number, number, number]
}
const probe = { rec: false, frames: [] as ProbeFrame[], now: { t: 0, h: 0, face: -1, box: [0, 0, 0, 0] } as ProbeFrame }

/**
 * One physical card for the whole show, choreographed as a magician's throw. It is conjured small in the painted
 * hand in a puff of the act's colour, the wrist cocks, and it is thrown: spinning flat in its own plane, back
 * towards us, on a slight arc, growing as it comes, braking at its rest spot. There it turns over with a spring,
 * a soft light runs across the print, and it hangs in the scene's light, breathing and leaning towards the pointer,
 * until the next gesture flicks it away edge-first. Every moment is a pure function of the show's progress, so it
 * plays the same backwards, and under reduced motion it is simply there.
 *
 * It is drawn after the grade (CardPass in StageScene.tsx), so the print stays razor sharp, but lit by its own
 * small rig: a cold key from the follow-spot's side, the act's colour as a rim on the edge, a low fill, and a soft
 * shadow on the dark behind it.
 */
export function ThrownCard({ fine }: { fine: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  const calm = useMemo(() => prefersReducedMotion(), [])
  const res = useDisposable(() => {
    const front = sheet(1)
    const backGeo = sheet(-1)
    const edge = new THREE.ExtrudeGeometry(cardShape(), { depth: THICK, bevelEnabled: false, curveSegments: 6 })
    edge.translate(0, 0, -THICK / 2)
    {
      const p = edge.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + bow(p.getX(i)))
    }
    // phones and the low tier take the half-size prints (~1 MB less): the card never fills more than ~700 px of them
    const fronts = showCards.map((c) => printedCard(compactUrl(c.face), '#e9d8ae'))
    const backMap = printedCard(compactUrl(CARD_BACK), '#5a0b0b')
    const shadowMap = cardShadow()
    // paper: lit, matte, with only a breath of its own light so the print never sinks in a dark frame
    const face = new THREE.MeshStandardMaterial({ map: fronts[0], emissiveMap: fronts[0], emissive: PAL.lightCore, emissiveIntensity: 0.11, roughness: 0.85, metalness: 0, fog: false, toneMapped: false })
    const back = new THREE.MeshStandardMaterial({ map: backMap, emissiveMap: backMap, emissive: PAL.lightCore, emissiveIntensity: 0.1, roughness: 0.5, metalness: 0, fog: false, toneMapped: false })
    crisp(face)
    crisp(back)
    // the foil edge: only its sides are drawn (the caps would show through the bow)
    const hidden = new THREE.MeshBasicMaterial({ visible: false })
    const rim = new THREE.MeshStandardMaterial({ color: PAL.metal, emissive: shade(PAL.metal, 0.5), emissiveIntensity: 0.35, roughness: 0.32, metalness: 0, fog: false, toneMapped: false })
    const shadow = new THREE.MeshBasicMaterial({ map: shadowMap, color: shade(PAL.bg, 0.5), transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false })
    const shadowGeo = new THREE.PlaneGeometry(W * 1.5, H * 1.4)
    const hot = addLight(new THREE.MeshBasicMaterial({ color: mix(PAL.hot, PAL.lightCore, 0.3), transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false }))
    const hotGeo = new THREE.PlaneGeometry((CTA_BOX.w / CARD_PX.w) * W, (CTA_BOX.h / CARD_PX.h) * H)
    const sheen = addLight(new THREE.ShaderMaterial({ uniforms: { uPos: { value: -1 }, uAmt: { value: 0 } }, vertexShader: sheenVert, fragmentShader: sheenFrag, transparent: true, depthWrite: false }))

    // the one motion streak: a thin ribbon along the last stretch of the path, in the act's colour
    const streakGeo = new THREE.BufferGeometry()
    streakGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((STREAK + 1) * 6), 3))
    streakGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array((STREAK + 1) * 6), 3))
    const index: number[] = []
    for (let i = 0; i < STREAK; i++) {
      const n = i * 2
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
    streakGeo.setIndex(index)
    const streakMat = addLight(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }))

    const sparkGeo = new THREE.BufferGeometry()
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3))
    sparkGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3))
    sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(SPARKS), 1))
    const sparkMat = addLight(new THREE.ShaderMaterial({ uniforms: { uScale: { value: 1 } }, vertexShader: sparkVert, fragmentShader: sparkFrag, transparent: true, depthWrite: false }))
    const puffGeo = new THREE.PlaneGeometry(1, 1)
    const puffMats = Array.from({ length: PUFFS }, (_, i) => new THREE.MeshBasicMaterial({ map: smokePuff(i + 3), transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false }))
    return { front, backGeo, edge, fronts, backMap, shadowMap, face, back, hidden, rim, shadow, shadowGeo, hot, hotGeo, sheen, streakGeo, streakMat, sparkGeo, sparkMat, puffGeo, puffMats }
  })

  const card = useRef<THREE.Group>(null)
  const shadowMesh = useRef<THREE.Mesh>(null)
  const sheenMesh = useRef<THREE.Mesh>(null)
  const streak = useRef<THREE.Mesh>(null)
  const sparks = useRef<THREE.Points>(null)
  const puffs = useRef<(THREE.Mesh | null)[]>([])
  const key = useRef<THREE.PointLight>(null)
  const rimLight = useRef<THREE.PointLight>(null)
  const fill = useRef<THREE.HemisphereLight>(null)
  // (the rig's lights are never switched off: the light count is part of every lit shader's key, and the
  // card's materials are compiled ahead with them on, so showing the card never costs a compile)
  const last = useRef({ act: -1, throw: 0, hold: 0, swap: 0 })

  useEffect(() => {
    // Pre-upload all 4 act card textures during boot so switching acts mid-show never stalls on texture upload
    for (const t of res.fronts) gl.initTexture(t)
  }, [gl, res])

  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(((window as unknown as { __elan: object }).__elan ??= {}), { card: probe, show })
  }, [])

  const k = useMemo(
    () => ({
      pose: newPose(),
      tmp: newPose(),
      q: new THREE.Quaternion(),
      qr: new THREE.Quaternion(),
      camQ: new THREE.Quaternion(),
      cocked: new THREE.Vector3(),
      rest: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
      corner: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      path: Array.from({ length: STREAK + 1 }, () => new THREE.Vector3()),
      // the flight on screen: from the cocked hand to the rest spot
      from: { x: 0, y: 0, d: 1 },
      to: { x: 0, y: 0, d: 1 },
      hand: 1,
      tan: 1,
      aspect: 1,
      act: new THREE.Color(),
    }),
    [],
  )

  /** the card in the hand during the wind-up (w: 0..1): conjured in a puff, then the wrist cocks */
  const inHand = (w: number, t: number, out: Pose) => {
    const appear = clamp01(w / CONJURE)
    const cock = smoother((w - CONJURE) / (1 - CONJURE))
    out.pos.copy(k.cocked)
    out.scale = k.hand * outBack(appear, 1.8)
    out.yaw = Math.PI + 0.3 * cock
    out.tilt = 0.1 + 0.32 * cock
    // it blooms out of the puff with a quarter-whirl, then tips back with the wrist
    out.roll = (1 - outCubic(appear)) * 1.6 + 0.35 * cock + (calm ? 0 : Math.sin(t * 1.3) * 0.03 * (1 - cock))
  }

  /** the card in flight (u: 0..1), from the cocked hand to its rest spot, braking as it arrives */
  const inFlight = (u: number, out: Pose) => {
    const { from, to, tan, aspect } = k
    // the travel: quick off the fingers, braking into the rest spot
    const s = 1 - Math.pow(1 - u, 2.6)
    // inverse depth runs with s, so it grows evenly on screen
    const dist = 1 / lerp(1 / from.d, 1 / to.d, s)
    // a slight arc: up a little, and in from the hand's side
    const arc = Math.sin(Math.PI * s)
    const x = lerp(from.x, to.x, s)
    const y = lerp(from.y, to.y, s) + 0.07 * arc
    fromScreen(x, y, dist, tan, aspect, out.pos)
    const release = smoother(u / 0.15)
    // flat in its own plane, the spin bleeding off into whole turns
    const spin = 1 - Math.pow(1 - u, 3.2)
    out.yaw = Math.PI + 0.3 * (1 - release) + 0.06 * Math.sin(u * 9) * (1 - u)
    out.tilt = lerp(0.42, 0.3 * Math.pow(1 - s, 1.4), release)
    out.roll = 0.35 * (1 - spin) - TURNS * Math.PI * 2 * spin
    out.scale = lerp(k.hand, 1, smoother(u / 0.5))
  }

  useFrame(({ clock }) => {
    const b = show.beat
    const group = card.current!
    const t = clock.elapsedTime
    const { pose, q, camQ, rest, a, tmp } = k
    const lastBeat = last.current

    // after act I the card stays where it rests and flips over in place: past its edge-on moment it shows the
    // next performer's face
    const relay = b.act > 0
    const flip = relay ? flipOf(b.swap) : 1
    const faceIdx = relay && flip < 0.5 ? b.act - 1 : b.act
    if (faceIdx !== lastBeat.act) {
      lastBeat.act = faceIdx
      res.face.map = res.fronts[faceIdx]
      res.face.emissiveMap = res.fronts[faceIdx]
    }

    const shown = (b.windup > 0 || b.throw > 0 || b.hold > 0) && b.leave < 1
    group.visible = shown
    if (streak.current) streak.current.visible = false
    if (sparks.current) sparks.current.visible = false
    if (shadowMesh.current) shadowMesh.current.visible = shown
    puffs.current.forEach((m) => m && (m.visible = false))
    if (stage.cta) stage.cta.style.visibility = 'hidden'
    if (!shown) {
      lastBeat.throw = 0
      lastBeat.hold = 0
      probe.now = { t: performance.now(), h: 0, face: -1, box: [0, 0, 0, 0] }
      if (probe.rec) probe.frames.push(probe.now)
      return
    }

    // sound: the whoosh as it leaves the hand, the tick as it turns over (both silent unless sound is on)
    if (lastBeat.throw < 0.02 && b.throw >= 0.02) emit('curtain')
    if (lastBeat.hold < 0.06 && b.hold >= 0.06 && !relay) emit('bulb')
    if (relay && flipOf(lastBeat.swap) < 0.5 && flip >= 0.5) emit('bulb')
    lastBeat.throw = b.throw
    lastBeat.hold = b.hold
    lastBeat.swap = b.swap

    camera.updateMatrixWorld()
    camQ.copy(camera.quaternion)
    k.tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    k.aspect = size.width / size.height
    const { tan, aspect } = k
    const spot = restSpot(tan, aspect)
    fromScreen(spot.x, spot.y, spot.d, tan, aspect, rest)
    // the hand: the painted arm's fingertips (PaintedBanner writes show.grip), in camera space
    k.cocked.copy(show.grip).applyMatrix4(camera.matrixWorldInverse)
    // never behind the lens, whatever the arm is doing
    k.cocked.z = Math.min(k.cocked.z, -spot.d * 1.2)
    k.from.d = -k.cocked.z
    k.from.x = k.cocked.x / (tan * aspect * k.from.d)
    k.from.y = k.cocked.y / (tan * k.from.d)
    k.to.x = spot.x
    k.to.y = spot.y
    k.to.d = spot.d
    // small in the hand: never more than HAND_SHARE of the screen's height
    k.hand = Math.min(0.8, (HAND_SHARE * 2 * tan * k.from.d) / H)

    const u = b.throw
    const h = b.hold
    let speed = 0
    if (relay) {
      // the flip: one full turn about its vertical, lifting a little and swelling as it goes, landing with a
      // small overshoot. It keeps its place on screen, so the ring can turn behind it.
      const sw = b.swap
      pose.pos.copy(rest)
      const lift = Math.sin(Math.PI * clamp01(sw / 0.9))
      pose.pos.y += lift * spot.hh * 0.06 * spot.d * tan
      pose.yaw = Math.PI * 2 * flip
      pose.tilt = 0.06 * lift
      pose.roll = -0.05 * lift
      pose.scale = 1 + 0.05 * lift
    } else if (u <= 0) inHand(b.windup, t, pose)
    else if (h <= 0) {
      inFlight(u, pose)
      speed = smoother(u / 0.06) * (1 - smoother((u - 0.55) / 0.35))
    } else {
      // the catch: it has braked at the rest spot; it swells a touch with what is left of its momentum and
      // turns over with a spring, a whisper of tilt settling out
      pose.pos.copy(rest)
      const f = clamp01(h / FLIP_LEN)
      const c = clamp01(h / CATCH)
      pose.yaw = Math.PI * (1 - outBack(f, 1.15))
      pose.tilt = 0.05 * Math.sin(Math.PI * c) * (1 - c * 0.5)
      pose.roll = 0.03 * Math.sin(Math.PI * 2 * c) * (1 - c)
      pose.scale = 1 + 0.035 * Math.sin(Math.PI * clamp01(h / (CATCH * 0.9))) * (1 - 0.4 * c)
    }

    // at rest it hangs in the air, breathing, and leans a little towards the pointer
    const settled = smoother((h - CATCH * 0.7) / (1 - CATCH * 0.7)) * (calm ? 0 : 1) * (relay ? 1 - Math.sin(Math.PI * clamp01(b.swap / 0.9)) : 1)
    const lean = (calm ? 1 : settled) * (b.leave > 0 ? 1 - smoother(b.leave / 0.3) : 1)
    if (h > 0) {
      pose.pos.x += Math.sin(t * 0.7) * 0.002 * settled
      pose.pos.y += Math.sin(t * 0.9 + 1) * 0.003 * settled
      pose.yaw += (-0.08 + (calm ? 0 : stage.cursorX * 0.08 + Math.sin(t * 0.5) * 0.012)) * lean
      pose.tilt += (0.015 - (calm ? 0 : stage.cursorY * 0.06 - Math.sin(t * 0.6) * 0.008)) * lean
      pose.roll += (0.025 + (calm ? 0 : Math.sin(t * 0.4) * 0.005)) * lean
    }
    // leaving: flicked off edge-first, out to the right and a little up, gathering speed
    let gone = 0
    if (b.leave > 0) {
      const l = clamp01(b.leave / 0.75)
      gone = l
      pose.yaw += smoother(l / 0.45) * Math.PI * 0.5
      pose.roll -= l * l * 0.7
      pose.pos.x += l * l * spot.d * 1.6
      pose.pos.y += l * l * spot.d * 0.18
    }

    group.position.copy(pose.pos).applyMatrix4(camera.matrixWorld)
    group.quaternion.copy(camQ).multiply(toQuat(pose, q))
    group.scale.setScalar(pose.scale)
    group.updateWorldMatrix(false, false)

    // the light rig, placed round the card in camera space so it reads the same wherever the camera is:
    // the cold key up on the follow-spot's side, the rim behind and to the right, a low fill
    const sc = pose.scale
    k.act.set(PAL.acts[b.act]?.key ?? PAL.signal)
    if (key.current) {
      a.set(-0.95, 1.05, 1.35).multiplyScalar(sc).add(pose.pos).applyMatrix4(camera.matrixWorld)
      key.current.position.copy(a)
      key.current.intensity = 12.5 * sc * sc
    }
    if (rimLight.current) {
      a.set(0.5, 0.3, -0.95).multiplyScalar(sc).add(pose.pos).applyMatrix4(camera.matrixWorld)
      rimLight.current.position.copy(a)
      rimLight.current.color.copy(k.act)
      rimLight.current.intensity = 1.3
    }
    if (fill.current) fill.current.intensity = 0.5

    // the soft shadow on the dark behind it: pushed back along the view ray, a touch low and right,
    // narrowing as the card turns edge-on
    const sh = shadowMesh.current
    if (sh) {
      const dist = pose.pos.length()
      const push = (dist + 0.09 * sc) / dist
      a.copy(pose.pos).multiplyScalar(push)
      a.x += 0.018 * sc * push
      a.y -= 0.03 * sc * push
      sh.position.copy(a).applyMatrix4(camera.matrixWorld)
      sh.quaternion.copy(camQ).multiply(k.qr.setFromEuler(euler.set(0, 0, pose.roll, 'XYZ')))
      const narrow = Math.max(0.12, Math.abs(Math.cos(pose.yaw)))
      sh.scale.set(sc * push * narrow, sc * push, 1)
      res.shadow.opacity = (u > 0 ? lerp(0.2, 0.55, smoother(u)) : 0.12 * clamp01(b.windup / CONJURE)) * (1 - gone)
    }

    // a single soft sweep of light across the print as it lands
    // (and again each time it flips to the next face)
    const sw = relay ? clamp01((b.swap - 0.62) / 0.36) : clamp01((h - SHEEN_AT) / SHEEN_LEN)
    res.sheen.uniforms.uPos.value = lerp(-0.2, 1.2, sw)
    res.sheen.uniforms.uAmt.value = sw > 0 && sw < 1 ? 0.28 * Math.sin(Math.PI * sw) : 0
    if (sheenMesh.current) sheenMesh.current.visible = res.sheen.uniforms.uAmt.value > 0.001
    res.hot.opacity = THREE.MathUtils.damp(res.hot.opacity, stage.ctaHot ? 0.22 : 0, 10, 1 / 60)

    const toWorld = (p: THREE.Vector3) => p.applyMatrix4(camera.matrixWorld)
    if (fine) {
      // the conjuring: a small puff in the act's colour and a few sparks of bulb light from the fingers
      const w = b.windup
      const puffAge = u > 0 ? 1 : clamp01(w / (CONJURE * 1.25))
      const handH = H * k.hand
      puffs.current.forEach((m, i) => {
        if (!m || puffAge <= 0 || puffAge >= 1) return
        m.visible = true
        a.copy(k.cocked)
        a.x += (hash(i + 7) - 0.5) * handH * 0.5
        a.y += (hash(i + 8) - 0.3) * handH * 0.4 + puffAge * handH * 0.25
        m.position.copy(toWorld(a))
        m.quaternion.copy(camQ)
        m.rotateZ(i * 2.1 + puffAge * 0.6)
        m.scale.setScalar(handH * (0.7 + 1.1 * outCubic(puffAge)) * (0.8 + 0.3 * hash(i + 9)))
        res.puffMats[i].color.copy(k.act)
        res.puffMats[i].opacity = 0.75 * Math.sin(Math.PI * Math.pow(puffAge, 0.6))
      })
      const pos = res.sparkGeo.attributes.position as THREE.BufferAttribute
      const col = res.sparkGeo.attributes.aColor as THREE.BufferAttribute
      const sz = res.sparkGeo.attributes.aSize as THREE.BufferAttribute
      const sc0 = lin(PAL.lightHalo, 1.4)
      let any = false
      for (let i = 0; i < SPARKS; i++) {
        const age = (w - hash(i) * 0.08) / 0.5
        if (age <= 0 || age >= 1 || u > 0) {
          sz.setX(i, 0)
          continue
        }
        const th = hash(i + 1) * Math.PI * 2
        const r = handH * (0.35 + 0.6 * hash(i + 3)) * outCubic(age)
        a.copy(k.cocked)
        a.x += Math.cos(th) * r
        a.y += Math.sin(th) * r * 0.8 - handH * 0.4 * age * age
        a.z += (hash(i + 2) - 0.5) * r * 0.5
        toWorld(a)
        pos.setXYZ(i, a.x, a.y, a.z)
        const fade = Math.pow(1 - age, 1.5)
        sz.setX(i, handH * 0.07 * fade + 0.004)
        col.setXYZ(i, sc0[0] * fade, sc0[1] * fade, sc0[2] * fade)
        any = true
      }
      pos.needsUpdate = true
      col.needsUpdate = true
      sz.needsUpdate = true
      res.sparkMat.uniforms.uScale.value = (size.height * gl.getPixelRatio()) / (2 * tan)
      if (sparks.current) sparks.current.visible = any

      // the streak: a thin line along the last stretch of the path, in the act's colour, gone before it brakes
      const tr = streak.current
      if (tr && speed > 0.02) {
        const { path } = k
        for (let i = 0; i <= STREAK; i++) {
          inFlight(Math.max(0, u - (i / STREAK) * 0.16), tmp)
          path[i].copy(tmp.pos)
        }
        const posAttr = res.streakGeo.attributes.position as THREE.BufferAttribute
        const colAttr = res.streakGeo.attributes.color as THREE.BufferAttribute
        const ac = lin(PAL.acts[b.act]?.key ?? PAL.signal, 1)
        const v = k.b
        for (let i = 0; i <= STREAK; i++) {
          const f = i / STREAK
          const p = path[i]
          const n = path[Math.min(STREAK, i + 1)]
          const m = path[Math.max(0, i - 1)]
          let dx = m.x / -m.z - n.x / -n.z
          let dy = m.y / -m.z - n.y / -n.z
          const len = Math.hypot(dx, dy) || 1
          dx /= len
          dy /= len
          const width = 0.0022 * (1 - f) * -p.z
          v.set(p.x - dy * width, p.y + dx * width, p.z)
          toWorld(v)
          posAttr.setXYZ(i * 2, v.x, v.y, v.z)
          v.set(p.x + dy * width, p.y - dx * width, p.z)
          toWorld(v)
          posAttr.setXYZ(i * 2 + 1, v.x, v.y, v.z)
          const g = Math.pow(1 - f, 1.4) * speed * 0.9
          colAttr.setXYZ(i * 2, ac[0] * g, ac[1] * g, ac[2] * g)
          colAttr.setXYZ(i * 2 + 1, ac[0] * g, ac[1] * g, ac[2] * g)
        }
        posAttr.needsUpdate = true
        colAttr.needsUpdate = true
        tr.visible = true
      }
    }

    // where the card is on screen (the link, and the dev probe)
    const px = (ux: number, uy: number, out: [number, number]) => {
      const lx = (ux / CARD_PX.w - 0.5) * W
      k.corner.set(lx, (0.5 - uy / CARD_PX.h) * H, THICK / 2 + bow(lx)).applyMatrix4(group.matrixWorld).project(camera)
      out[0] = ((k.corner.x + 1) / 2) * size.width
      out[1] = ((1 - k.corner.y) / 2) * size.height
      return out
    }
    const p0: [number, number] = [0, 0]
    const p1: [number, number] = [0, 0]
    if (import.meta.env.DEV) {
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      for (const [cx, cy] of [
        [0, 0],
        [CARD_PX.w, 0],
        [0, CARD_PX.h],
        [CARD_PX.w, CARD_PX.h],
      ]) {
        px(cx, cy, p0)
        x0 = Math.min(x0, p0[0])
        y0 = Math.min(y0, p0[1])
        x1 = Math.max(x1, p0[0])
        y1 = Math.max(y1, p0[1])
      }
      k.normal.set(0, 0, 1).applyQuaternion(group.quaternion)
      a.copy(camera.position).sub(group.position).normalize()
      // the card's own height on screen (top edge's middle to bottom edge's middle), not its spinning box
      px(CARD_PX.w / 2, 0, p0)
      px(CARD_PX.w / 2, CARD_PX.h, p1)
      const tall = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / size.height
      probe.now = { t: performance.now(), h: tall, face: k.normal.dot(a), box: [x0, y0, x1, y1] }
      if (probe.rec) probe.frames.push(probe.now)
    }

    // the real link sits exactly over the printed button
    const link = stage.cta
    if (link && showCards[b.act].cta && h > CTA_AT && b.leave < 0.2 && (!relay || b.swap > 0.85)) {
      px(CTA_BOX.x, CTA_BOX.y, p0)
      px(CTA_BOX.x + CTA_BOX.w, CTA_BOX.y + CTA_BOX.h, p1)
      // never smaller than a 44 px target: a small printed button gets an invisible margin round it
      const lw = Math.max(44, Math.abs(p1[0] - p0[0]))
      const lh = Math.max(44, Math.abs(p1[1] - p0[1]))
      const lx = (p0[0] + p1[0]) / 2 - lw / 2
      const ly = (p0[1] + p1[1]) / 2 - lh / 2
      link.style.visibility = 'visible'
      link.style.transform = `translate(${lx.toFixed(1)}px,${ly.toFixed(1)}px)`
      link.style.width = `${lw.toFixed(1)}px`
      link.style.height = `${lh.toFixed(1)}px`
      const cta = showCards[b.act].cta!
      if (link.getAttribute('href') !== cta.href) {
        link.setAttribute('href', cta.href)
        link.setAttribute('aria-label', cta.label)
      }
    }
  })

  const cx = ((CTA_BOX.x + CTA_BOX.w / 2) / CARD_PX.w - 0.5) * W
  const cy = (0.5 - (CTA_BOX.y + CTA_BOX.h / 2) / CARD_PX.h) * H

  return (
    <>
      <hemisphereLight ref={fill} args={[mix(PAL.fill, PAL.lightCore, 0.6), PAL.surface, 0.5]} />
      <pointLight ref={key} color={mix(PAL.lightCore, PAL.fill, 0.35)} decay={2} distance={0} />
      <pointLight ref={rimLight} decay={0} distance={0} />
      <mesh ref={shadowMesh} geometry={res.shadowGeo} material={res.shadow} visible={false} renderOrder={-1} />
      <group ref={card} visible={false}>
        <mesh geometry={res.front} material={res.face} position={[0, 0, THICK / 2 + 0.0004]} />
        <mesh geometry={res.backGeo} material={res.back} position={[0, 0, -THICK / 2 - 0.0004]} rotation={[0, Math.PI, 0]} />
        <mesh geometry={res.edge} material={[res.hidden, res.rim]} />
        <mesh ref={sheenMesh} geometry={res.front} material={res.sheen} position={[0, 0, THICK / 2 + 0.0009]} renderOrder={2} visible={false} />
        <mesh geometry={res.hotGeo} material={res.hot} position={[cx, cy, THICK / 2 + bow(0) + 0.0012]} renderOrder={3} />
      </group>
      {Array.from({ length: PUFFS }, (_, i) => (
        <mesh key={i} ref={(el) => void (puffs.current[i] = el)} geometry={res.puffGeo} material={res.puffMats[i]} visible={false} renderOrder={1} />
      ))}
      <mesh ref={streak} geometry={res.streakGeo} material={res.streakMat} frustumCulled={false} visible={false} renderOrder={1} />
      <points ref={sparks} geometry={res.sparkGeo} material={res.sparkMat} frustumCulled={false} visible={false} renderOrder={4} />
    </>
  )
}
