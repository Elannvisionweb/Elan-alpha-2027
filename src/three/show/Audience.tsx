import { useFrame, useLoader, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { stage } from '../../lib/store'
import { useDisposable } from '../useDisposable'
import { restyled } from '../look'
import { PAL, mix } from '../../lib/palette'
import { LANDING_R } from './layout'
import { rakeY, show, TENT_R } from './state'
import { EYE_DIM, EYE_HOT, GHOST_A, GHOST_B } from './ghost'
import { aniso } from '../../lib/device'

const AISLE = 2.7
/** dev-only A/B for frame-time checks: `?house=old` draws the pass-3 painted rows */
const HOUSE_AB = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('house') : null
/** fest night: the painted rows are a crowd in colour under the bulbs; ?house=ghosts brings back the ghost rows */
const FEST = restyled && HOUSE_AB !== 'ghosts' && HOUSE_AB !== 'old'
const GHOSTLY = restyled && HOUSE_AB === 'ghosts'

/** a hex colour as a GLSL vec3 in linear light, normalised so its brightest channel is k */
const vec3Of = (hex: string, k = 1) => {
  const c = new THREE.Color(hex)
  const m = Math.max(c.r, c.g, c.b, 1e-4) / k
  return `vec3(${(c.r / m).toFixed(4)}, ${(c.g / m).toFixed(4)}, ${(c.b / m).toFixed(4)})`
}
/** the ring's glow on the faces: the palette's bulb light (tungsten in the gilt look) */
const WARM = restyled ? vec3Of(PAL.lightHalo) : 'vec3(1.0, 0.42, 0.16)'
const FACE = restyled ? vec3Of(mix(PAL.lightHalo, PAL.fill, 0.5), 0.07) : 'vec3(0.07, 0.035, 0.025)'
const STAIR = 0.82
const WRAP = 34

/** The house as bands of seated figures: each row a curved ribbon of different people, lit only by what the ring throws back. */
function rows(step: number) {
  const pos: number[] = []
  const uv: number[] = []
  const seed: number[] = []
  const idx: number[] = []
  let n = 0
  // furthest first, so the blending stacks correctly from the aisle
  for (let r = TENT_R - 5; r > 18; r -= step) {
    if (Math.abs(r - LANDING_R) < 3.2) continue
    const rise = rakeY(r)
    const h = 2.1
    const offset = (r * 7.31) % 1
    const gap = AISLE / r
    const stair = 0.9 / r
    const blocks: [number, number][] = [
      [gap, STAIR - stair],
      [STAIR + stair, 1.6],
      [-1.6, -STAIR - stair],
      [-STAIR + stair, -gap],
    ]
    for (const [a0, a1] of blocks) {
      const seg = Math.max(2, Math.ceil(((a1 - a0) * r) / 2.4))
      for (let i = 0; i <= seg; i++) {
        const a = a0 + ((a1 - a0) * i) / seg
        const sx = Math.sin(a) * r
        const cz = Math.cos(a) * r
        pos.push(sx, rise - 0.5, cz, sx, rise - 0.5 + h, cz)
        // alternate rows read the band mirrored, so no two neighbours repeat
        const u = ((a * r) / WRAP) * (Math.round(r) % 2 ? 1 : -1) + offset
        uv.push(u, 0, u, 1)
        seed.push(r, r)
        if (i < seg) idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
        n += 2
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aRow', new THREE.Float32BufferAttribute(seed, 1))
  g.setIndex(idx)
  return g
}

const vert = /* glsl */ `
  attribute float aRow;
  varying vec2 vUv;
  varying float vRow;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vRow = aRow;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uLight;
  uniform float uTime;
  uniform float uApplause;
  uniform vec3 uCam;
  varying vec2 vUv;
  varying float vRow;
  varying vec3 vWorld;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    // who is here: each figure carries its own value, so each one moves on its own clock
    float id = texture2D(uMap, vUv).r * 255.0 + vRow * 7.0;
    float t = uTime;
    float breathe = sin(t * (0.7 + hash(id) * 0.8) + id) * 0.006;
    // now and then someone shifts in their seat
    float shift = pow(max(0.0, sin(t * (0.09 + hash(id + 1.0) * 0.1) + id * 3.0)), 24.0) * 0.05;
    // the ones near the aisle turn to watch the visitor go past
    float watch = smoothstep(11.0, 3.0, distance(vWorld.xz, uCam.xz)) * sign(vWorld.x - uCam.x);
    float sway = sin(t * (0.18 + hash(id + 2.0) * 0.2) + id * 5.0) * 0.0012;
    // the house rises a little when the card lands
    float lift = uApplause * (0.02 + 0.03 * hash(id + 4.0)) * (0.6 + 0.4 * sin(t * 9.0 + id));
    vec2 uv = vUv;
    uv.y -= breathe + shift + lift;
    uv.x -= (sway - watch * 0.0016) * uv.y * 2.0;
    vec4 s = texture2D(uMap, uv);
    if (s.a < 0.12) discard;

    float r = length(vWorld.xz);
    float reach = pow(clamp(1.25 - r / 62.0, 0.04, 1.0), 2.0);
    float beam = 0.6 + 0.4 * sin(atan(vWorld.x, vWorld.z) * 3.0 + t * 0.2);
    vec3 warm = ${WARM};
    vec3 col = vec3(0.014, 0.008, 0.01) * (0.6 + 0.8 * hash(id + 3.0));
  #ifdef FEST
    // fest night: everyone in colour, lit warm by the bulbs overhead and brighter towards the ring
    float k = hash(id + 9.0);
    vec3 cloth = k < 0.2 ? vec3(0.06, 0.05, 0.06) : k < 0.32 ? vec3(0.12, 0.18, 0.34) : k < 0.44 ? vec3(0.6, 0.1, 0.12)
      : k < 0.55 ? vec3(0.7, 0.5, 0.12) : k < 0.66 ? vec3(0.66, 0.62, 0.56) : k < 0.76 ? vec3(0.1, 0.38, 0.34)
      : k < 0.88 ? vec3(0.58, 0.14, 0.42) : vec3(0.8, 0.36, 0.1);
    col = mix(cloth, vec3(0.62, 0.42, 0.33), s.b * s.b * 0.6) * (0.1 + 0.3 * s.g * s.g + 0.3 * reach * beam) * (0.6 + 0.4 * uLight);
    col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))), 0.2) * 0.92;
  #endif
    // faces catch a little of the ring's glow, so the dark reads as people rather than shapes
    col += ${FACE} * s.b * reach * uLight;
    col += warm * s.g * s.g * reach * beam * uLight * 0.32;
    // a camera flash, somewhere in the dark
    float flash = step(0.9993, hash(floor(t * 4.0) + id * 0.73)) * smoothstep(0.0, 0.05, fract(t * 4.0)) * (1.0 - fract(t * 4.0));
    col += vec3(1.4, 1.35, 1.25) * flash * (0.35 + s.b * 0.65) * uLight;
    // the nearest rows are backs of heads in shadow, not lit cut-outs
  #ifdef FEST
    col *= mix(0.5, 1.0, smoothstep(5.0, 18.0, distance(vWorld, uCam)));
  #else
    col *= mix(0.22, 1.0, smoothstep(5.0, 18.0, distance(vWorld, uCam)));
  #endif
    gl_FragColor = vec4(col, s.a);
    #include <colorspace_fragment>
  }
`

/**
 * The ghost house on the low tier. The crowd sheet's channels: r the heads, g a soft glow along each
 * figure's top edge, b a value per figure, a the silhouettes. Drawn additively: cold, thin, flickering.
 */
const ghostFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uEyes;
  uniform float uLight;
  uniform float uTime;
  uniform float uApplause;
  uniform float uCut;
  uniform float uDark;
  uniform vec3 uCam;
  varying vec2 vUv;
  varying float vRow;
  varying vec3 vWorld;
  void main() {
    // who is here. The sheet is filtered, so where two figures meet the value blends: everything that
    // varies per figure is a smooth function of it, so the blend reads as a soft seam rather than grain
    float id = texture2D(uMap, vUv).b * 255.0 + vRow * 7.0;
    float t = uTime;
    // they drift and sway rather than breathe
    float drift = sin(t * (0.75 + 0.25 * sin(id * 1.9)) + id) * 0.012;
    float sway = sin(t * (0.28 + 0.1 * sin(id * 2.3)) + id * 5.0) * 0.003;
    float lift = uApplause * (0.035 + 0.015 * sin(id * 2.9)) * (0.6 + 0.4 * sin(t * 9.0 + id));
    vec2 uv = vUv;
    uv.y -= drift + lift;
    uv.x -= sway * uv.y * 2.0;
    vec4 s = texture2D(uMap, uv);
    if (s.a < 0.12) discard;
    float pres = smoothstep(-0.62, 0.05, sin(t * (0.15 + 0.05 * sin(id * 1.3)) + id * 3.1) * 0.6 + sin(t * (0.37 + 0.1 * sin(id * 2.1)) + id * 1.7) * 0.4);
    vec3 tint = mix(${GHOST_A}, ${GHOST_B}, 0.4 + 0.4 * sin(id * 2.7));
    float strength = 0.65 + 0.35 * sin(id * 3.3);
    float r = length(vWorld.xz);
    float d = distance(vWorld, uCam);
    // the far rows dissolve into the haze; the nearest fade before they fill the frame
    float haze = smoothstep(48.0, 28.0, r);
    float near = smoothstep(2.0, 9.0, d);
    // the lap and the legs are not quite there
    float legs = smoothstep(0.05, 0.5, vUv.y);
    float body = (0.05 + 0.6 * s.g + 0.1 * s.r) * legs * strength;
    vec3 col = tint * body * pres * haze * near * (0.5 + 0.5 * uLight) * (1.0 - uCut) * s.a;
    // eyes: dim glints, a few burning pairs; in the cuts and the dark only the eyes are left
    float hot = smoothstep(0.8, 0.9, sin(id * 4.1 + 1.0));
    float blink = step(sin(t * (0.36 + 0.15 * sin(id * 1.1)) + id * 9.0), 0.985);
    float lit = pres * (0.05 + 1.6 * hot) * (1.0 - uCut) + uCut * (0.6 + 1.6 * hot) + uDark * (0.15 + 0.9 * hot);
    float eye = texture2D(uEyes, uv).r;
    col += mix(${EYE_DIM}, ${EYE_HOT}, hot) * eye * lit * blink * smoothstep(52.0, 30.0, r) * smoothstep(1.5, 4.0, d) * 3.0;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

/**
 * An eye sheet to match the crowd sheet: a soft pair of glints in every head, found by walking the
 * head channel once at load (at a quarter of the sheet's size, which is plenty to find the middles).
 */
function eyeSheet(img: HTMLImageElement | ImageBitmap) {
  const W = 1024
  const H = 128
  const src = document.createElement('canvas')
  src.width = W
  src.height = H
  const sc = src.getContext('2d', { willReadFrequently: true })!
  sc.drawImage(img as CanvasImageSource, 0, 0, W, H)
  const px = sc.getImageData(0, 0, W, H).data
  const seen = new Uint8Array(W * H)
  const out = document.createElement('canvas')
  out.width = W * 2
  out.height = H * 2
  const oc = out.getContext('2d')!
  oc.fillStyle = '#000'
  oc.fillRect(0, 0, out.width, out.height)
  const stack: number[] = []
  for (let i = 0; i < W * H; i++) {
    if (seen[i] || px[i * 4] < 128) continue
    // one head: flood it, keep its bounds
    let x0 = W
    let x1 = 0
    let y0 = H
    let y1 = 0
    let n = 0
    stack.push(i)
    seen[i] = 1
    while (stack.length) {
      const j = stack.pop()!
      const x = j % W
      const y = (j / W) | 0
      n++
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      for (const k of [j - 1, j + 1, j - W, j + W]) {
        if (k < 0 || k >= W * H || seen[k] || px[k * 4] < 128) continue
        if ((k === j - 1 && x === 0) || (k === j + 1 && x === W - 1)) continue
        seen[k] = 1
        stack.push(k)
      }
    }
    // hats and stray blobs are too small or too flat to be a face
    const w = x1 - x0 + 1
    const h = y1 - y0 + 1
    if (n < 30 || h < w * 0.8) continue
    const cx = (x0 + x1 + 1) // in the doubled sheet
    const cy = (y0 + h * 0.46) * 2
    const gap = w * 0.42
    for (const sx of [-1, 1]) {
      const g = oc.createRadialGradient(cx + sx * gap * 0.5, cy, 0, cx + sx * gap * 0.5, cy, 2.6)
      g.addColorStop(0, '#fff')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      oc.fillStyle = g
      oc.fillRect(cx + sx * gap * 0.5 - 3, cy - 3, 6, 6)
    }
  }
  const tex = new THREE.CanvasTexture(out)
  tex.wrapS = THREE.RepeatWrapping
  tex.colorSpace = THREE.NoColorSpace
  return tex
}

export function Audience({ step }: { step: number }) {
  const map = useLoader(THREE.TextureLoader, '/assets/stage/crowd.webp')
  const camera = useThree((s) => s.camera)
  const res = useDisposable(() => {
    map.wrapS = THREE.RepeatWrapping
    map.anisotropy = aniso(8)
    map.colorSpace = THREE.NoColorSpace
    const geo = rows(step)
    const eyes = GHOSTLY ? eyeSheet(map.image as HTMLImageElement) : null
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: GHOSTLY ? ghostFrag : frag,
      defines: FEST ? { FEST: '' } : {},
      transparent: true,
      side: THREE.DoubleSide,
      // the dark look: light added, never painted over. The rows still write depth (they are built
      // furthest first), so the haze and shafts drawn after them skip what they cover: cheaper on the low tier
      ...(GHOSTLY ? { blending: THREE.AdditiveBlending } : {}),
      uniforms: {
        uMap: { value: map },
        uEyes: { value: eyes },
        uLight: { value: 0 },
        uTime: { value: 0 },
        uApplause: { value: 0 },
        uCut: { value: 0 },
        uDark: { value: 0 },
        uCam: { value: new THREE.Vector3() },
      },
    })
    return { geo, mat, eyes }
  })
  useFrame(({ clock }) => {
    const b = show.beat
    const u = res.mat.uniforms
    u.uTime.value = clock.elapsedTime
    u.uLight.value = stage.lights * (0.4 + 0.6 * stage.flicker) * (1 - b.outro * 0.8)
    u.uApplause.value = Math.sin(Math.PI * Math.min(1, b.hold * 2.2)) * (b.leave < 1 ? 1 : 0)
    u.uCut.value = show.cut
    u.uDark.value = Math.max(1 - stage.flicker, b.outro * 0.8)
    ;(u.uCam.value as THREE.Vector3).copy(camera.position)
  })
  return <mesh geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={1} />
}
