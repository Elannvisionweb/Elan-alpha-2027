import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { PerformerId } from '../../data/pages/show'
import { prefersReducedMotion, aniso } from '../../lib/device'
import { smoother } from '../../lib/showTimeline'
import { stage } from '../../lib/store'
import { PAL, mix } from '../../lib/palette'
import { actWorlds } from '../look'
import { useDisposable } from '../useDisposable'
import { paintRibbon } from './bannerArt'
import castLayers from './castLayers.json'
import { CUT, isCutout, makeShadow } from './castLook'
import { FX_SIZE, fxMaterial, type FxKind } from './castFx'
import { PERFORMER_R, show } from './state'
import { BitmapTextureLoader } from '../bitmapTexture'

/*
 * The performers are projections. A lamp up in the rigging over the house throws each one onto the haze above
 * its mark: the client's painting, cut into depth layers (scripts/build-layers.py: far, body, far arm, head, and
 * the throwing arm as upper arm, forearm and hand on their own pivots), shown as light. The paint keeps its own
 * colours; the projection adds what light on haze does: scanlines, a slow flicker, the odd tear band, a faint
 * chromatic fringe and a bright edge in the act's colour, the beam it rides in and a pool where it meets the deck.
 * The layers stand 3-25 cm apart so every real camera move gives real parallax, and they live: breathing, a head
 * that follows the cursor, slow sway, the odd blink. The card is flicked by the projected arm.
 *
 * On the wide shot of the ring all four stand on their marks. As an act begins the camera pushes into its
 * performer and the other three gutter down to faint flickers; between acts the current one flickers out and the
 * next flickers on.
 */

type V2 = [number, number]
type LayerMeta = { name: string; rect: [number, number, number, number]; z: number; sway?: { hinge: number; amp: number } }
type CastMeta = {
  aspect: number
  layers: LayerMeta[]
  pivots: Record<string, V2>
  eyes?: [number, number, number, number][]
  throwSide?: 'left' | 'right'
  fx?: FxKind
  /** how far the far arm drifts on its shoulder, radians (small when it holds a cane to the floor) */
  farSway?: number
}
const CAST = castLayers as unknown as Partial<Record<PerformerId, CastMeta>>

/** the painting's crop (the ghost image) is this tall, its feet on the tub */
export const ART_H = 3.4
/** the projected title floats above the head */
export const RW = 2.5
export const RH = 0.62
export const TITLE_Y = ART_H + 0.42
/** where the projector hangs, in the mark's frame (+z out towards the house): high in the rig, out over the front rows */
export const LAMP = new THREE.Vector3(0, 13, 9)
export const BEAM_AIM = new THREE.Vector3(0, ART_H * 0.5, 0)
export const BEAM_R = 1.75

/** for the director: the projected figure's height above the tub, and the title's top */
export const FIGURE = { height: ART_H, titleTop: TITLE_Y + RH / 2 }

const ORDER: Record<string, number> = { far: 10, body: 11, farArm: 12, head: 14, upper: 16, fore: 17, hand: 18 }

/** the projection's scanline pitch in render pixels: a fixed size on screen (SCAN_CSS css px), so it doesn't turn
 * into a moire when the frame governor drops the resolution. ScanPitch keeps it in step with the renderer. */
const SCAN_CSS = 2.25
export const SCAN = { value: 3 }
export function ScanPitch() {
  useFrame(({ gl }) => {
    SCAN.value = SCAN_CSS * gl.getPixelRatio()
  })
  return null
}
/** fine scanlines that fade out once they'd be under ~3 render pixels apart (they'd only alias) */
const SCAN_GLSL = /* glsl */ `
  uniform float uScan;
  float scanline() {
    float amp = 0.12 * smoothstep(2.3, 3.1, uScan);
    return 1.0 - amp + amp * sin(gl_FragCoord.y * 6.2832 / max(uScan, 1.0));
  }
`

/** a projected layer: premultiplied sRGB in the file, decoded here, shown as light on haze */
export const layerVert = /* glsl */ `
  uniform float uTime;
  uniform float uSwayAmp;
  uniform float uSwayHinge;
  uniform float uSeed;
  varying vec2 vUv;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec3 p = position;
    // cloth below the hinge swings on its own slow clock (coat-tails, a trouser flare)
    float w = clamp((uSwayHinge - uv.y) / max(uSwayHinge, 0.001), 0.0, 1.0);
    p.x += uSwayAmp * w * w * (sin(uTime * 0.7 + uSeed + uv.y * 2.0) + 0.4 * sin(uTime * 1.3 + uSeed * 2.0));
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`
export const layerFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uSil;
  uniform vec4 uRect;
  uniform vec2 uTexel;
  uniform vec3 uRim;
  uniform float uRimK;
  uniform float uOpacity;
  uniform float uGain;
  uniform vec4 uEye0;
  uniform vec4 uEye1;
  uniform float uBlink;
  uniform float uLayerW;
  uniform vec3 uBand; // world y of the tear band's centre, its half height, its sideways shift (m)
  uniform float uCut; // 0 projection, 1 cut-out (castLook.ts)
  varying vec2 vUv;
  varying vec3 vWorld;
  ${SCAN_GLSL}
  vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
  vec2 lid(vec2 uv, vec4 e) {
    if (e.z <= 0.0) return uv;
    vec2 q = (uv - e.xy) / e.zw;
    float w = smoothstep(1.0, 0.45, length(q)) * uBlink;
    uv.y = e.y + (uv.y - e.y) / (1.0 - 0.8 * w);
    return uv;
  }
  void main() {
    vec2 uv = vUv;
    // the tear: a band of the picture slips sideways for a few frames
    float band = step(abs(vWorld.y - uBand.x), uBand.y) * step(0.0001, abs(uBand.z)) * (1.0 - uCut);
    uv.x -= band * uBand.z / uLayerW;
    if (uBlink > 0.001) uv = lid(lid(uv, uEye0), uEye1);
    vec4 t = texture2D(uMap, uv);
    if (t.a < 0.01) discard;
    vec3 col = toLinear(clamp(t.rgb / t.a, 0.0, 1.0));
    // the figure's own outline (not the cuts between layers): soft silhouette in the ghost's space
    vec2 g = vec2(mix(uRect.x, uRect.z, vUv.x), 1.0 - mix(uRect.w, uRect.y, vUv.y));
    float sil = texture2D(uSil, g).r;
    float outer = 1.0 - smoothstep(0.7, 0.97, sil);
    float o = 6.0;
    float aL = texture2D(uMap, uv - vec2(uTexel.x * o, 0.0)).a;
    float aR = texture2D(uMap, uv + vec2(uTexel.x * o, 0.0)).a;
    float aU = texture2D(uMap, uv + vec2(0.0, uTexel.y * o)).a;
    float edge = clamp(1.0 - min(min(aL, aR), aU), 0.0, 1.0) * outer;
    // projected light: the paint's own colours, a little over unity, in fine scanlines
    float scan = mix(scanline(), 1.0, uCut);
    vec3 c = col * mix(uGain, 1.0, uCut) * scan;
    // a faint chromatic fringe where the picture ends, and the act's colour bright along the edge
    c += outer * (vec3(0.55, 0.04, 0.0) * (1.0 - aL) + vec3(0.0, 0.12, 0.6) * (1.0 - aR)) * 0.45 * uGain * (1.0 - uCut);
    c += uRim * edge * edge * uRimK * mix(1.0, 0.4, uCut);
    c += band * uRim * 0.35;
    // solid in the middle so faces read, thinning to haze towards the outline
    float solid = mix(mix(0.42, 0.95, smoothstep(0.5, 0.95, sil)), 1.0, uCut);
    float a = t.a * uOpacity;
    // the cut-out: the paint itself, lit from above by the follow-spot (a soft fall-off down the figure); out of
    // the light it stays solid but goes dark instead of fading like a projection does
    c *= mix(1.0, mix(0.7, 1.03, smoothstep(0.0, 0.9, g.y)) * (0.32 + 0.68 * uOpacity), uCut);
    a = mix(a, t.a * min(1.0, uOpacity * 4.0), uCut);
    gl_FragColor = vec4(c * a, a * solid);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** the projector's beam: an open cone of light through the haze, brightest where it lands, with drifting dust */
export const beamVert = /* glsl */ `
  varying float vAlong;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vLocal;
  void main() {
    vAlong = 1.0 - uv.y;
    vLocal = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`
export const beamFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLevel;
  uniform float uTime;
  varying float vAlong;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vLocal;
  float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  void main() {
    // the cone's walls fade where they turn edge-on: what's left reads as a soft shaft
    float face = abs(dot(normalize(vN), normalize(vV)));
    float soft = pow(face, 2.2);
    float along = smoothstep(0.0, 0.25, vAlong) * mix(0.35, 1.0, vAlong) * smoothstep(1.0, 0.9, vAlong);
    #ifdef DUST
    float dust = 0.65 + 0.7 * noise(vLocal * vec3(9.0, 3.0, 9.0) + vec3(0.0, -uTime * 0.25, uTime * 0.1));
    #else
    float dust = 1.0;
    #endif
    float k = soft * along * dust * uLevel * 0.13;
    // additive blending in three scales the colour by alpha
    gl_FragColor = vec4(uColor, k);
    #include <colorspace_fragment>
  }
`

/** where the beam meets the deck: a soft oval of light */
export const poolFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLevel;
  varying vec2 vUv;
  void main() {
    vec2 d = (vUv - 0.5) * 2.0;
    float r = length(d);
    float k = exp(-r * r * 3.2) * smoothstep(1.0, 0.7, r) * uLevel * 0.6;
    gl_FragColor = vec4(uColor, k);
    #include <colorspace_fragment>
  }
`
export const uvVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

/** the title, projected: the ribbon's own paint as light, in the same scanlines */
export const titleFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  varying vec2 vUv;
  ${SCAN_GLSL}
  void main() {
    vec4 t = texture2D(uMap, vUv);
    if (t.a < 0.01) discard;
    float scan = scanline();
    float a = t.a * uOpacity;
    gl_FragColor = vec4(t.rgb * 1.1 * scan * a, a * 0.88);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

const { damp, clamp, lerp } = THREE.MathUtils
const clamp01 = (x: number) => clamp(x, 0, 1)
export const bump = (x: number) => (x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x))
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

/**
 * The throwing arm's pose on the performer's clock (c = windup + throw, 0..2): still while the card is conjured,
 * a coil (shoulder and elbow fold, wrist cocks), a snap out in a handful of frames with the card leaving mid-snap
 * (throw = 0), the wrist flicking past, then an open-hand present pose; home again as the act leaves.
 * Angles in radians, counter-clockwise on screen, for an arm on the viewer's right (mirrored for the left).
 */
const COIL = [-0.24, -0.95, -0.6]
const EXT = [0.55, 0.3, 0.42]
const PRESENT = [0.38, 0.12, 0.1]
function armPose(c: number, leave: number, out: number[]) {
  const k1 = smoother((c - 0.5) / 0.38)
  const k2 = smoother((c - 0.9) / 0.13)
  const st = smoother((c - 1.04) / 0.42)
  const flick = bump((c - 0.97) / 0.3)
  const home = 1 - smoother(leave * 1.4)
  for (let i = 0; i < 3; i++) out[i] = (COIL[i] * k1 * (1 - k2) + lerp(EXT[i], PRESENT[i], st) * k2) * home
  out[2] += flick * 0.45 * home
  return out
}

/** How lit this performer's projection should be, from the beat alone (so any moment can be reached either way). */
export function projectionLevel(index: number) {
  const b = show.beat
  // it comes on as the camera reaches the ring, and goes as the visitor backs out of the tent
  const present = smoother(b.aisle * 3 - 2) * (1 - smoother(b.outro * 1.6))
  // the others gutter to a faint flicker, and go out altogether once the camera is in close (off screen: no draws)
  const others = 0.1 * (1 - smoother((b.close - 0.7) / 0.3))
  let level: number
  if (b.act === index) {
    // the act's own performer: on, out as its act leaves; after the first act it flickers on during the turn
    const on = b.act === 0 ? 1 : smoother(clamp01((b.turn - (b.act - 1)) * 1.6))
    level = on * (1 - smoother(clamp01(b.leave * 1.7)))
  } else if (b.act >= 1 && index === b.act - 1) {
    // the act before: it turns away off the mark, still lit, and goes out as the next one arrives
    level = 1 - smoother(clamp01((b.turn - (b.act - 1)) * 1.6 - 0.25))
  } else if (b.act === 0) {
    // before the first act, all four stand on their marks; the others gutter down as the camera pushes in
    level = lerp(1, others, smoother(b.approach))
  } else level = others
  return { level: level * present, focus: b.act === index ? b.close : 0 }
}

type Slot = { g: THREE.Group; base: THREE.Vector3; z: number }

type Props = { id: PerformerId; index: number; angle: number; fine?: boolean; hiRes?: boolean }

/** One performer's projection. Rides the ring with its mark and faces the camera. */
export function PaintedBanner(props: Props) {
  // a performer whose layers have not been cut yet simply has no projection
  const meta = CAST[props.id]
  return meta ? <Projection {...props} meta={meta} /> : null
}

/** a projected performer's silhouette and cut layers, in the order Projection reads them (the stage preloads the same list) */
export const bannerTextures = (id: PerformerId, hiRes: boolean) => {
  const meta = CAST[id]
  return meta ? [`/assets/cast/layers/${id}/silhouette.webp`, ...meta.layers.map((l) => `/assets/cast/layers/${id}/${l.name}-${hiRes ? 2048 : 1024}.webp`)] : []
}

function Projection({ id, index, angle, fine = true, hiRes = true, meta }: Props & { meta: CastMeta }) {
  const size = hiRes ? 2048 : 1024
  const [sil, ...maps] = useLoader(BitmapTextureLoader, bannerTextures(id, hiRes))
  const camera = useThree((s) => s.camera)
  const calm = useMemo(() => prefersReducedMotion(), [])
  const side = meta.throwSide === 'left' ? -1 : 1

  const res = useDisposable(() => {
    const world = actWorlds(PAL)[index] ?? actWorlds(PAL)[0]
    const artW = ART_H * meta.aspect
    const cx = meta.pivots.hips[0]
    /** ghost uv (x right, y down) to the performer's space: feet on the tub at y = 0 */
    const at = (u: number, v: number) => new THREE.Vector2((u - cx) * artW, (1 - v) * ART_H)
    const piv = (k: string) => at(meta.pivots[k][0], meta.pivots[k][1])

    const time = { value: 0 }
    const opacity = { value: 0 }
    const gain = { value: 1.05 }
    const rimK = { value: 0.55 }
    const rim = { value: new THREE.Color(world.key) }
    const blink = { value: 0 }
    const band = { value: new THREE.Vector3(0, 0, 0) }
    const noEye = new THREE.Vector4(0, 0, 0, 0)
    sil.colorSpace = THREE.NoColorSpace

    const layer = new Map<string, { meta: LayerMeta; geo: THREE.PlaneGeometry; mat: THREE.ShaderMaterial; centre: THREE.Vector2 }>()
    // the layers write depth (drawn back to front, so they never hide each other) so the depth of field keeps them
    // sharp; the smear copies don't
    const layerMaterial = (uniforms: Record<string, THREE.IUniform>, depthWrite = true) =>
      new THREE.ShaderMaterial({ vertexShader: layerVert, fragmentShader: layerFrag, uniforms, transparent: true, premultipliedAlpha: true, depthWrite })
    meta.layers.forEach((l, i) => {
      const map = maps[i]
      map.colorSpace = THREE.NoColorSpace
      map.anisotropy = aniso(8)
      const [r0, r1, r2, r3] = l.rect
      const w = (r2 - r0) * artW
      const h = (r3 - r1) * ART_H
      const geo = new THREE.PlaneGeometry(w, h, 1, l.sway ? 16 : 1)
      const eyes = l.name === 'head' && meta.eyes ? meta.eyes : []
      const eye = (k: number) => {
        const e = eyes[k]
        if (!e) return noEye
        return new THREE.Vector4((e[0] - r0) / (r2 - r0), 1 - (e[1] - r1) / (r3 - r1), e[2] / (r2 - r0), e[3] / (r3 - r1))
      }
      const mat = layerMaterial({
        uMap: { value: map },
        uSil: { value: sil },
        uRect: { value: new THREE.Vector4(r0, r1, r2, r3) },
        uTexel: { value: new THREE.Vector2(1 / ((r2 - r0) * size * meta.aspect), 1 / ((r3 - r1) * size)) },
        uTime: time,
        uSwayAmp: { value: l.sway ? l.sway.amp * ART_H : 0 },
        uSwayHinge: { value: l.sway ? clamp01((r3 - l.sway.hinge) / (r3 - r1)) : 0 },
        uSeed: { value: index * 2.3 + i },
        uRim: rim,
        uRimK: rimK,
        uOpacity: opacity,
        uGain: gain,
        uEye0: { value: eye(0) },
        uEye1: { value: eye(1) },
        uBlink: l.name === 'head' ? blink : { value: 0 },
        uLayerW: { value: w },
        uBand: band,
        uCut: CUT,
        uScan: SCAN,
      })
      layer.set(l.name, { meta: l, geo, mat, centre: at((r0 + r2) / 2, (r1 + r3) / 2) })
    })

    const mesh = (name: string, origin: THREE.Vector2, mat?: THREE.ShaderMaterial) => {
      const L = layer.get(name)
      if (!L) return null
      const m = new THREE.Mesh(L.geo, mat ?? L.mat)
      m.position.set(L.centre.x - origin.x, L.centre.y - origin.y, 0)
      m.renderOrder = ORDER[name] ?? 12
      m.frustumCulled = false
      return m
    }
    const zOf = (name: string) => layer.get(name)?.meta.z ?? 0.24

    // the figure turns on its hips; every part hangs in a slot at its own pivot and depth
    const hips = piv('hips')
    const figure = new THREE.Group()
    figure.position.set(hips.x, hips.y, 0)
    const slots: Record<string, Slot> = {}
    const slot = (name: string, pivot: THREE.Vector2, z: number) => {
      const g = new THREE.Group()
      const base = new THREE.Vector3(pivot.x - hips.x, pivot.y - hips.y, z)
      g.position.copy(base)
      figure.add(g)
      slots[name] = { g, base, z }
      return g
    }
    for (const n of ['far', 'body']) {
      if (!layer.has(n)) continue
      slot(n, hips, zOf(n)).add(mesh(n, hips)!)
    }
    if (layer.has('farArm')) {
      const p = meta.pivots.farShoulder ? piv('farShoulder') : hips
      slot('farArm', p, zOf('farArm')).add(mesh('farArm', p)!)
    }
    const neck = piv('neck')
    const headG = slot('head', neck, zOf('head'))
    const headMesh = mesh('head', neck)
    if (headMesh) headG.add(headMesh)

    // the throwing arm: shoulder → elbow → wrist, each a group on its pivot, each segment its own layer.
    // Built three times: the arm itself and two fainter, lagging copies for the smear during the snap.
    const sh = piv('shoulder')
    const el = piv('elbow')
    const wr = piv('wrist')
    const tip = piv('tip')
    const zU = zOf('upper')
    const zF = zOf('fore')
    const zH = zOf('hand')
    const chain = (ghost: number) => {
      // the copies share the arm's textures and uniforms, with their own opacity and no rim
      const mats = ghost ? (['upper', 'fore', 'hand'] as const).map((n) => layerMaterial({ ...layer.get(n)!.mat.uniforms, uOpacity: { value: 0 }, uRimK: { value: 0 } }, false)) : []
      const s = new THREE.Group()
      s.position.set(sh.x - hips.x, sh.y - hips.y, zU - ghost * 0.004)
      const e = new THREE.Group()
      e.position.set(el.x - sh.x, el.y - sh.y, zF - zU)
      const w = new THREE.Group()
      w.position.set(wr.x - el.x, wr.y - el.y, zH - zF)
      const mu = mesh('upper', sh, mats[0])
      const mf = mesh('fore', el, mats[1])
      const mh = mesh('hand', wr, mats[2])
      for (const [m, o] of [[mu, 0], [mf, 1], [mh, 2]] as const) if (m) m.renderOrder = ghost ? 15 : ORDER.upper + o
      if (mu) s.add(mu)
      if (mf) e.add(mf)
      if (mh) w.add(mh)
      s.add(e)
      e.add(w)
      figure.add(s)
      return { s, e, w, mats }
    }
    const arm = chain(0)
    slots.arm = { g: arm.s, base: arm.s.position.clone(), z: zU }
    const smears = [chain(1), chain(2)]
    for (const sm of smears) sm.s.visible = false
    const grip = new THREE.Object3D()
    grip.position.set(tip.x - wr.x, tip.y - wr.y, 0.03)
    arm.w.add(grip)

    // the act's motif
    const kind = meta.fx
    let fx: THREE.Mesh | null = null
    let fxMat: THREE.ShaderMaterial | null = null
    if (kind) {
      const fs = FX_SIZE[kind]
      const geo = new THREE.PlaneGeometry(fs.w, fs.h)
      geo.translate(fs.w * (0.5 - fs.anchor[0]), fs.h * (0.5 - fs.anchor[1]), 0)
      fxMat = fxMaterial(kind, index, time)
      fx = new THREE.Mesh(geo, fxMat)
      fx.renderOrder = 19
      fx.frustumCulled = false
      if (kind === 'balloon' && meta.pivots.farHand && slots.farArm) {
        // tied to the far hand, floating up beside the head
        const fh = piv('farHand')
        const fs0 = meta.pivots.farShoulder ? piv('farShoulder') : hips
        fx.position.set(fh.x - fs0.x, fh.y - fs0.y, -0.05)
        fx.rotation.z = 0.3
        fx.renderOrder = 13
        slots.farArm.g.add(fx)
      } else if (kind === 'diamonds') {
        fx.position.set(0, 0.28, -0.04)
        fx.renderOrder = 13
        headG.add(fx)
      } else {
        // smoke and sparkle rise from the fingertips: placed at the grip every frame, but always upright
        figure.add(fx)
        fx.userData.followGrip = true
      }
    }

    // the projector: its beam from the rigging, the pool where it lands, the title it throws above the head
    const beamGeo = new THREE.CylinderGeometry(0.06, 1, 1, 28, 1, true)
    beamGeo.translate(0, -0.5, 0)
    const beamLevel = { value: 0 }
    const light = mix(PAL.lightCore, world.key, 0.3)
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      uniforms: { uColor: { value: new THREE.Color(light) }, uLevel: beamLevel, uTime: time },
      defines: fine ? { DUST: 1 } : {},
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    const beam = new THREE.Mesh(beamGeo, beamMat)
    const dir = BEAM_AIM.clone().sub(LAMP)
    beam.position.copy(LAMP)
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize())
    beam.scale.set(BEAM_R, dir.length(), BEAM_R)
    beam.renderOrder = 8
    beam.frustumCulled = false
    const poolGeo = new THREE.PlaneGeometry(4.2, 2.6).rotateX(-Math.PI / 2)
    const poolMat = new THREE.ShaderMaterial({
      vertexShader: uvVert,
      fragmentShader: poolFrag,
      uniforms: { uColor: { value: new THREE.Color(light) }, uLevel: beamLevel },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const poolMesh = new THREE.Mesh(poolGeo, poolMat)
    poolMesh.position.set(0, 0.02, 0.2)
    poolMesh.scale.set(0.8, 1, 1)
    poolMesh.renderOrder = 8
    const titleGeo = new THREE.PlaneGeometry(RW, RH)
    const titleOpacity = { value: 0 }
    const titleMat = new THREE.ShaderMaterial({
      vertexShader: uvVert,
      fragmentShader: titleFrag,
      uniforms: { uMap: { value: paintRibbon(id, RW, RH) }, uOpacity: titleOpacity, uScan: SCAN },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    })
    const title = new THREE.Mesh(titleGeo, titleMat)
    title.position.set(0, TITLE_Y, 0.3)
    title.renderOrder = 19

    return {
      // the scene graph is not disposed through here (only the GPU resources below are)
      scene: { figure, slots, arm, smears, grip, fx, headG, beam, poolMesh, title, figY0: hips.y, dispose: () => {} },
      fxMat,
      fxGeo: fx?.geometry,
      beamGeo,
      beamMat,
      beamLevel,
      poolGeo,
      poolMat,
      titleGeo,
      titleMat,
      titleOpacity,
      time,
      opacity,
      gain,
      rimK,
      blink,
      band,
      layerGeos: [...layer.values()].map((l) => l.geo),
      layerMats: [...layer.values()].map((l) => l.mat),
      smearMats: smears.flatMap((s) => s.mats),
    }
  })

  /** the cut-out look's shadow on the tub (castLook.ts) */
  const shadow = useDisposable(() => makeShadow(1.7, 1.0))
  const root = useRef<THREE.Group>(null)
  const turn = useRef<THREE.Group>(null)
  const st = useRef({ yaw: 0, init: false, shown: 0, look: new THREE.Vector2(), nextBlink: 3 + index, blinkT: -10, nextTear: 2 + index * 1.7, tearT: -10, tearY: 1, tearShift: 0 })
  const world = useMemo(() => new THREE.Vector3(), [])
  const pose = useMemo(() => [0, 0, 0], [])
  const lagPose = useMemo(() => [0, 0, 0], [])

  useFrame(({ clock }, dt) => {
    const r = root.current
    const tn = turn.current
    if (!r || !tn) return
    const t = clock.elapsedTime
    const d = Math.min(dt, 1 / 20)
    const b = show.beat
    const s = st.current
    const sc = res.scene
    const me = b.act === index && b.arrive > 0.99 && b.outro < 1

    const { level, focus } = projectionLevel(index)
    s.shown = calm ? level : damp(s.shown, level, 14, d)
    // a projector coming on or going out stutters; a running one breathes very slightly
    let lit = s.shown
    if (!calm && !isCutout() && lit > 0.01 && lit < 0.97) lit *= hash(Math.floor(t * 22) + index * 13.1) < lit * 1.1 ? 1 : 0.25
    if (!calm && !isCutout()) lit *= 0.95 + 0.05 * Math.sin(t * 7.3 + index * 2) * Math.sin(t * 2.1 + index)
    lit *= 1 - 0.85 * show.cut
    r.visible = lit > 0.004
    if (!r.visible) return

    // face the camera, with weight
    const yawWorld = angle + show.angle
    world.set(Math.sin(yawWorld) * PERFORMER_R, 0, Math.cos(yawWorld) * PERFORMER_R)
    const want = Math.atan2(camera.position.x - world.x, camera.position.z - world.z) - yawWorld
    const diff = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw))
    if (!s.init || calm) {
      s.yaw = want
      s.init = true
    } else s.yaw += diff * (1 - Math.exp(-d * 3))
    tn.rotation.y = s.yaw

    res.time.value = calm ? 0 : t
    res.opacity.value = lit
    // in close the camera stands in the beam's path: it thins to a trace so it doesn't wash the frame
    res.beamLevel.value = lit * (1 - 0.85 * focus)
    // the cut-out look: no beam (the pool stays as the follow-spot), a shadow under the figure instead
    res.scene.beam.visible = !isCutout()
    shadow.opacity.value = isCutout() ? 0.55 * lit : 0
    res.titleOpacity.value = lit * smoother((focus - 0.35) / 0.5)
    res.rimK.value = 0.5 + 0.25 * focus
    const live = calm ? 0 : clamp01(s.shown * 1.2)

    // the occasional tear: a band of the picture slips sideways for a few frames (more often while it stutters)
    if (!calm && t > s.nextTear) {
      s.tearT = t
      s.tearY = 0.4 + Math.random() * (ART_H - 0.6)
      s.tearShift = (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.06)
      s.nextTear = t + (s.shown < 0.97 ? 0.25 : 3 + Math.random() * 5)
    }
    const tearOn = t - s.tearT < 0.11
    tn.updateWorldMatrix(true, false)
    const baseY = tn.matrixWorld.elements[13]
    res.band.value.set(baseY + s.tearY, 0.05 + 0.04 * hash(s.tearT), tearOn ? s.tearShift : 0)

    s.look.set(damp(s.look.x, stage.cursorX, 2, d), damp(s.look.y, -stage.cursorY, 2, d))
    const lx = s.look.x * live * focus
    const ly = s.look.y * live * focus

    // the throw, from the beat (none of it under reduced motion)
    // (after act I the card is already out: the arriving performer makes the gesture as the ring brings them round)
    const c = me && !calm ? (b.act > 0 ? 2 * smoother(clamp01(b.swap * 1.25 - 0.1)) : b.windup + b.throw) : 0
    const leave = me ? b.leave : 1
    armPose(c, leave, pose)
    const snap = bump((c - 0.86) / 0.36)
    const k2 = smoother((c - 0.9) / 0.13) * (1 - smoother(leave * 1.4))

    // every slot: its rest place, a cursor offset that grows with depth (the front moves more), and its life
    for (const [name, sl] of Object.entries(sc.slots)) {
      sl.g.position.set(sl.base.x + lx * sl.z * 0.14, sl.base.y + ly * sl.z * 0.07, sl.base.z)
      if (name === 'body') {
        sl.g.position.y += Math.sin(t * 1.25 + index) * 0.004 * live
        sl.g.scale.y = 1 + Math.sin(t * 1.25 + index) * 0.003 * live
      }
    }
    sc.figure.position.y = sc.figY0
    sc.figure.rotation.y = side * 0.07 * k2 * live
    // the head: breathes out of phase, tilts slowly, turns towards the cursor, lifts with the snap
    const hg = sc.headG
    hg.position.y += Math.sin(t * 1.25 + index - 0.9) * 0.006 * live + snap * 0.025
    hg.rotation.z = 0.03 * Math.sin(t * 0.5 + index) * live - lx * 0.07 + side * 0.05 * snap
    hg.rotation.y = lx * 0.16
    hg.rotation.x = -ly * 0.06
    const fa = sc.slots.farArm
    if (fa) fa.g.rotation.z = (meta.farSway ?? 0.025) * Math.sin(t * 0.8 + 1 + index) * live
    sc.arm.s.rotation.z = side * pose[0] + 0.012 * Math.sin(t * 0.9 + index) * live
    sc.arm.e.rotation.z = side * pose[1]
    sc.arm.w.rotation.z = side * pose[2]
    // the smear: two fainter copies a moment behind, only through the snap (projection only: on a solid cut-out
    // they read as see-through ghost arms)
    const sm = isCutout() ? 0 : clamp01(bump((c - 0.88) / 0.24) * 1.4) * live
    sc.smears.forEach((g, i) => {
      g.s.visible = sm > 0.02
      if (!g.s.visible) return
      armPose(c - 0.035 * (i + 1), leave, lagPose)
      g.s.position.copy(sc.arm.s.position)
      g.s.position.z -= 0.004 * (i + 1)
      g.s.rotation.z = side * lagPose[0]
      g.e.rotation.z = side * lagPose[1]
      g.w.rotation.z = side * lagPose[2]
      g.s.scale.setScalar(1 + 0.03 * (i + 1))
      for (const m of g.mats) m.uniforms.uOpacity.value = sm * (i ? 0.16 : 0.3) * lit
    })

    // an occasional blink
    if (!calm && t > s.nextBlink) {
      s.blinkT = t
      s.nextBlink = t + 2.8 + Math.random() * 4.2
    }
    res.blink.value = bump((t - s.blinkT) / 0.17) * live

    if (res.fxMat) {
      res.fxMat.uniforms.uOpacity.value = lit
      res.fxMat.uniforms.uBurst.value = snap
    }

    sc.grip.updateWorldMatrix(true, false)
    if (sc.fx?.userData.followGrip) {
      sc.figure.updateWorldMatrix(true, false)
      sc.grip.getWorldPosition(world)
      sc.fx.position.copy(sc.figure.worldToLocal(world))
      sc.fx.position.z += 0.04
    }
    if (me) show.grip.setFromMatrixPosition(sc.grip.matrixWorld)
  })

  return (
    <group rotation={[0, angle, 0]} position={[Math.sin(angle) * PERFORMER_R, 0, Math.cos(angle) * PERFORMER_R]}>
      <group ref={root} visible={false}>
        {/* the lamp is rigged in the house, out past the curb: its beam and pool keep to the performer's mark */}
        <primitive object={res.scene.beam} />
        <primitive object={res.scene.poolMesh} />
        <group ref={turn}>
          <primitive object={shadow.held.mesh} />
          <primitive object={res.scene.figure} />
          <primitive object={res.scene.title} />
        </group>
      </group>
    </group>
  )
}
