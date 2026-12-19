import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { compactTextures, compactUrl, prefersReducedMotion, aniso } from '../../lib/device'
import { PAL, mix, rgba, shade } from '../../lib/palette'
import { stage } from '../../lib/store'
import { bulb } from '../dread'
import { useDisposable } from '../useDisposable'
import { weathered } from '../weathered'
import { mulberry } from './ringArt'
import { flapCanvas, valanceCanvas } from './tentArt'
import { GROUND_Y, OUT_Z, show, TENT_R } from './state'
import { lure, lureAt, lureNow, PUDDLE_GLSL } from './puddles'
import { windy } from './wind'
import { OUTSIDE_LIGHT, outsideFade, seesOutside } from './Zone'
import { walk } from '../../explore/store'
import { BitmapTextureLoader } from '../bitmapTexture'

const lerp = THREE.MathUtils.lerp

/*
 * Outside, at midnight. The tent is sunk into the ground (its seating rake is dug in), so the midway runs
 * level with the top of the seats and the flap opens onto the head of the aisle. A fogbound dirt avenue,
 * sagging festoons with dead bulbs, painted sideshow banners on poles, and ahead the big top, lit from
 * inside, with its performers rehearsing as giant shadows on the canvas.
 */

/** a palette role as a GLSL colour (linear), optionally normalised so its brightest channel is 1 */
function v3(hex: string, k = 1, norm = false) {
  const c = new THREE.Color(hex)
  if (norm) c.multiplyScalar(1 / Math.max(c.r, c.g, c.b, 1e-4))
  c.multiplyScalar(k)
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`
}

/** wood: poles, bars, posts */
export const WOOD = mix(PAL.surface, PAL.metal, 0.12)

export const DOOR_HALF = 0.05 // radians either side of +z: about 4 m of opening
export const DOOR_H = 6.2
const WALL_H = 26
const PEAK = 66
const GORES = 32
const AVENUE_END = 205

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`

const canvasVert = /* glsl */ `
  varying vec3 vW;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`

/** The big top's outer canvas: stripes glowing from the light inside, and the performers' shadows thrown on it. */
const canvasFrag = /* glsl */ `
  uniform float uTime;
  uniform float uLight;
  uniform float uGround;
  uniform sampler2D uS0;
  uniform sampler2D uS1;
  uniform sampler2D uS2;
  uniform sampler2D uS3;
  uniform vec4 uC;
  uniform vec4 uScale;
  uniform float uRoof;
  uniform float uSquash;
  uniform float uRim;
  varying vec3 vW;
  ${NOISE}
  float sil(sampler2D s, float a, float c, float h, float k, float y0) {
    // the silhouette, thrown huge on the wall: k metres tall, centred at angle c (h squashes it: a figure turning)
    vec2 uv = vec2((a - c) * ${TENT_R.toFixed(1)} / (k * 0.75 * max(h, 0.05)) + 0.5, (vW.y - y0) / k);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    // soft: the light is a big lamp, not a point
    return textureLod(s, uv, 2.5).a * smoothstep(0.0, 0.08, uv.y);
  }
  void main() {
    float a = atan(vW.x, vW.z);
    float g = fract(a / 6.28318 * ${GORES.toFixed(1)});
    float stripe = step(0.5, g);
    // seams, weave, water stains and grime: no flat fill anywhere
    float seam = smoothstep(0.012, 0.0, abs(g - 0.5)) + smoothstep(0.012, 0.0, min(g, 1.0 - g));
    float weave = 0.92 + 0.08 * vnoise(vec2(a * 900.0, vW.y * 12.0));
    float stain = smoothstep(0.35, 0.8, vnoise(vec2(a * 30.0, vW.y * 0.35)) * vnoise(vec2(a * 9.0 + 3.0, vW.y * 0.12)));
    vec3 red = ${v3(PAL.canvasA)};
    vec3 bone = ${v3(PAL.canvasB, 0.85)};
    vec3 cloth = mix(red, bone, stripe) * weave * (1.0 - 0.45 * stain) * (1.0 - 0.6 * seam);

    // light from inside: strongest low on the wall, round the door, fading up the roof
    float h = vW.y - uGround;
    float glow;
    if (uRoof > 0.5) {
      float t = clamp((vW.y - ${WALL_H.toFixed(1)}) / ${(PEAK - WALL_H).toFixed(1)}, 0.0, 1.0);
      // the roof holds the light of the whole house: a lantern, brightest low, a seam of light at each gore
      glow = 0.5 * pow(1.0 - t, 1.5) + 0.06;
    } else {
      // the lamp inside hangs low behind the door: a hot pool round it, falling off up the wall and round the tent
      glow = 1.0 * smoothstep(-1.0, 2.0, h) * (1.0 - 0.45 * smoothstep(2.0, 13.0, h));
    }
    // and falls away round the tent, but the whole big top glows like a lantern
    glow *= 0.14 + 0.86 * exp(-abs(a) * 1.7);
    // the inner light breathes, as a lamp on a rope swings
    glow *= 0.85 + 0.15 * sin(uTime * 0.7) * sin(uTime * 0.31 + 1.0);

    // the performers rehearsing, thrown huge on the canvas by a light inside
    float s = 0.0;
    if (uRoof < 0.5) {
      s = max(s, sil(uS0, a, uC.x, uSquash, uScale.x, uGround - 1.0));
      s = max(s, sil(uS1, a, uC.y, 1.0, uScale.y, uGround - 0.6));
      s = max(s, sil(uS2, a, uC.z, 1.0, uScale.z, uGround - 1.2));
      s = max(s, sil(uS3, a, uC.w, 1.0, uScale.w, uGround - 0.8));
    }
    vec3 lamp = ${v3(PAL.lightHalo, 1, true)};
    // thin bone canvas lets more of the lamp through than the dyed gores
    float thin = mix(1.0, 1.35, stripe);
    vec3 col = cloth * thin * (0.004 + glow * uLight * (1.0 - 0.95 * smoothstep(0.15, 0.7, s))) * 1.9 * mix(vec3(1.0), lamp, 0.55);
    // light leaking through the seams, brightest low on the wall
    col += lamp * seam * glow * uLight * 0.35 * (uRoof > 0.5 ? 0.5 : 1.0);
    // a whisper of moon on the outside of the roof, and a cold rim along its top that draws the silhouette
    col += ${v3(PAL.fill, 0.08, true)} * (uRoof > 0.5 ? 0.5 : 0.1) * (0.6 + 0.4 * stripe);
    if (uRoof > 0.5) {
      float t2 = clamp((vW.y - ${WALL_H.toFixed(1)}) / ${(PEAK - WALL_H).toFixed(1)}, 0.0, 1.0);
      col += ${v3(PAL.fill, 0.05, true)} * smoothstep(0.55, 1.0, t2) * (0.7 + 0.3 * weave);
    }
    // the moon behind the tent, off to the left, rims its outline: the edges that turn away from you go cold
    vec3 n = normalize(vec3(vW.x, uRoof > 0.5 ? ${(TENT_R * 0.75).toFixed(1)} : 0.0, vW.z));
    vec3 V = normalize(cameraPosition - vW);
    float rim = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 7.0);
    float moonSide = 0.35 + 0.65 * smoothstep(0.3, -0.6, n.x);
    col += ${v3(PAL.fill, 0.5, true)} * rim * moonSide * uRim * (0.75 + 0.25 * weave);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #ifdef USE_FOG
      // the fog lies low: it veils the wall, but the roof rises out of it, dark against the sky
      #ifdef FOG_EXP2
        float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        float fogF = smoothstep(fogNear, fogFar, vFogDepth);
      #endif
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogF * (uRoof > 0.5 ? 0.35 : 0.85));
    #endif
  }
`

/** half the door's width, at the wall */
const DOOR_W2 = Math.sin(DOOR_HALF) * (TENT_R + 0.35)
/** where the tie gathers each leaf, as a fraction of the door's height */
const TIE_V = 0.4

/**
 * One leaf of the door flap, drawn aside and tied back: across the full half-door at the lintel, its leading
 * edge sweeping down to the tie at the door's side, below it hanging gathered to the mud. Its cloth is bunched
 * into folds that deepen where it is gathered, and it bellies out a little from the wall. Built for the right
 * leaf (x from the door's edge in towards the middle is -x); the left one is mirrored.
 */
function flapGeometry() {
  const NU = 28
  const NV = 24
  const g = new THREE.PlaneGeometry(1, 1, NU, NV)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5 // 0 at the door's edge, 1 at the leading edge
    const v = pos.getY(i) + 0.5 // 0 at the hem, 1 at the lintel
    // how much of the half-door the leaf covers at this height
    const up = THREE.MathUtils.smoothstep(v, TIE_V, 1)
    const cover = v > TIE_V ? 0.13 + 0.62 * Math.pow(up, 0.75) : 0.13 + 0.09 * ((TIE_V - v) / TIE_V)
    const w = cover * DOOR_W2
    const x = DOOR_W2 + 0.05 - u * w
    // folds: more, and deeper, where the cloth is gathered tight
    const gather = 1 - cover
    const folds = Math.sin(u * (7 + gather * 10) * Math.PI) * (0.05 + 0.2 * gather) * (0.4 + 0.6 * u)
    // the leaf bellies forward off the wall, most at the tie, where it is pulled
    const belly = 0.12 + 0.35 * Math.exp(-Math.pow((v - TIE_V) / 0.22, 2)) * (0.5 + 0.5 * u)
    pos.setXYZ(i, x, v * DOOR_H, belly + folds)
  }
  g.computeVertexNormals()
  return g
}

/** A ring of wall from h0 to h1, open at the door. */
function wallBand(r: number, h0: number, h1: number, door: boolean) {
  const start = door ? DOOR_HALF : 0
  const g = new THREE.CylinderGeometry(r, r, h1 - h0, GORES * 6, 1, true, start, Math.PI * 2 - 2 * start)
  g.translate(0, (h0 + h1) / 2, 0)
  return g
}

function roofGeometry(r: number) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    pts.push(new THREE.Vector2(r * (1 - t) + 2.5 * t, WALL_H + (PEAK - WALL_H) * Math.pow(t, 1.7)))
  }
  const g = new THREE.LatheGeometry(pts, GORES * 6)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getX(i), pos.getZ(i))
    const y = pos.getY(i)
    const t = (y - WALL_H) / (PEAK - WALL_H)
    pos.setY(i, y - Math.abs(Math.sin(a * 8)) * 3.4 * Math.sin(Math.PI * Math.min(1, t * 1.02)))
  }
  g.computeVertexNormals()
  return g
}

/** the performers' painted ghosts: their shadows on the tent and (old set) the sideshow banners */
const GHOSTS = ['/assets/cast/ringmaster-ghost.webp', '/assets/cast/clown-ghost.webp', '/assets/cast/jester-ghost.webp', '/assets/cast/magician-ghost.webp']
export const ghostTextures = () => GHOSTS.map(compactUrl)

/** The outside of the big top, its flap, and the performers' shadows on it. */
export function TentExterior() {
  const maps = useLoader(BitmapTextureLoader, ghostTextures())
  const res = useDisposable(() => {
    const uniforms = {
      uTime: { value: 0 },
      uLight: { value: 0 },
      uGround: { value: GROUND_Y },
      uS0: { value: maps[0] },
      uS1: { value: maps[1] },
      uS2: { value: maps[2] },
      uS3: { value: maps[3] },
      uC: { value: new THREE.Vector4(-0.34, -0.14, 0.14, 0.33) },
      uScale: { value: new THREE.Vector4(15, 13, 14, 16) },
      uRoof: { value: 0 },
      uSquash: { value: 1 },
      uRim: { value: 0.3 },
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    }
    const wallMat = new THREE.ShaderMaterial({ vertexShader: canvasVert.replace('void main() {', '#include <fog_pars_vertex>\nvoid main() {').replace('gl_Position = projectionMatrix * viewMatrix * w;', 'vec4 mvPosition = viewMatrix * w;\ngl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>'), fragmentShader: canvasFrag.replace('varying vec3 vW;', 'varying vec3 vW;\n#include <fog_pars_fragment>'), uniforms, fog: true, side: THREE.FrontSide })
    const roofMat = wallMat.clone()
    roofMat.uniforms = { ...uniforms, uRoof: { value: 1 } }
    const r = TENT_R + 0.35
    const lower = wallBand(r, GROUND_Y - 0.6, GROUND_Y + DOOR_H, true)
    const upper = wallBand(r, GROUND_Y + DOOR_H, WALL_H, false)
    const roof = roofGeometry(r)
    // the flap: two heavy canvas leaves drawn aside and tied back, the lamp inside glowing through them
    const leaf = flapGeometry()
    const flapMap = flapCanvas()
    const flapMat = windy(new THREE.MeshStandardMaterial({ map: flapMap, roughness: 0.95, emissive: PAL.lightHalo, emissiveMap: flapMap, emissiveIntensity: 0.05, side: THREE.DoubleSide }), 0.05, 0.9)
    // the rope ties, gathering each leaf at the door's side
    const tie = new THREE.TorusGeometry(0.2, 0.05, 6, 14)
    const tieMat = new THREE.MeshStandardMaterial({ color: shade(PAL.canvasB, 0.5), roughness: 0.9 })
    // the scalloped valance round the eaves
    const valMap = valanceCanvas()
    valMap.repeat.set(GORES / 2, 1)
    const valance = new THREE.CylinderGeometry(r + 0.5, r + 0.8, 2.4, GORES * 6, 1, true)
    valance.translate(0, WALL_H - 1.0, 0)
    const valMat = new THREE.MeshBasicMaterial({ map: valMap, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(PAL.lightHalo).multiplyScalar(0.9) })
    // the king pole's tip over the peak, and its flag
    const kingTip = new THREE.CylinderGeometry(0.3, 0.45, 12, 6)
    kingTip.translate(0, PEAK + 1, 0)
    const flag = new THREE.PlaneGeometry(4.6, 2.4, 10, 4)
    flag.translate(2.3, 0, 0)
    const flagMat = windy(new THREE.MeshBasicMaterial({ color: shade(PAL.canvasA, 0.5), side: THREE.DoubleSide }), 0.35, 0.9)
    const poleMat = new THREE.MeshBasicMaterial({ color: shade(PAL.metal, 0.45) })
    // warm light spilling out of the door and a long way down the wet midway, broken where the dirt is dry
    const spill = new THREE.PlaneGeometry(14, 52).rotateX(-Math.PI / 2)
    const spillMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec2 vXZ; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vXZ = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `uniform float uK; varying vec2 vUv; varying vec2 vXZ;
        ${NOISE}
        void main(){
          // a fan of light from the door, widening and fading away from it
          float d = 1.0 - vUv.y;
          float w = abs(vUv.x - 0.5) / (0.05 + d * 0.22);
          float fan = smoothstep(1.0, 0.0, w) * (exp(-d * 4.0) * 0.8 + exp(-d * 1.2) * 0.35);
          // wet patches carry it further and brighter; dry dirt only a dull warmth
          float wet = smoothstep(0.42, 0.75, vnoise(vXZ * 0.22) * 0.65 + vnoise(vXZ * 1.1 + 3.0) * 0.35);
          float a = fan * (0.3 + 1.2 * wet) * uK;
          gl_FragColor = vec4(${v3(PAL.lightHalo, 1, true)} * a, 1.0);
        }`,
      uniforms: { uK: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    // the opening itself: the warm haze of the inside
    const door = new THREE.PlaneGeometry(8.5, DOOR_H)
    door.translate(0, DOOR_H / 2, 0)
    const doorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.lightHalo).multiplyScalar(0.9), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })
    // the silhouette: the Ringmaster's figure, every pixel black
    const fig = new THREE.PlaneGeometry(1, 1)
    fig.translate(0, 0.5, 0)
    const figMat = new THREE.MeshBasicMaterial({ map: maps[0], color: '#000000', transparent: true, alphaTest: 0.35, opacity: 0, depthWrite: false, fog: false })
    return { uniforms, wallMat, roofMat, lower, upper, roof, leaf, flapMat, tie, tieMat, valance, valMat, kingTip, flag, flagMat, poleMat, spill, spillMat, door, doorMat, fig, figMat }
  })
  const calm = useMemo(() => prefersReducedMotion(), [])
  const flagRef = useRef<THREE.Mesh>(null)
  const figure = useRef<THREE.Mesh>(null)
  const doorLamp = useRef<THREE.PointLight>(null)
  const figAspect = (maps[0].image as HTMLImageElement | undefined) ? (maps[0].image as HTMLImageElement).width / (maps[0].image as HTMLImageElement).height : 0.5
  useFrame(({ clock, camera }) => {
    const t = calm ? 0 : clock.elapsedTime
    const u = res.uniforms
    if (doorLamp.current) doorLamp.current.intensity = 90 * outsideFade(camera)
    // the end: the house lights go down, so the canvas falls dark and cold while the door still burns
    const end = THREE.MathUtils.smoothstep(show.beat.outro, 0.6, 0.92)
    // the flag streams off the peak, turning a little with the gusts
    if (flagRef.current) flagRef.current.rotation.y = 0.5 + Math.sin(t * 0.23) * 0.25
    u.uTime.value = t
    const lamp = (0.2 + 0.8 * stage.lights) * (0.4 + 0.6 * stage.flicker)
    u.uLight.value = lamp * (1 - 0.72 * end)
    u.uRim.value = 0.3 + 0.5 * end
    res.roofMat.uniforms.uTime.value = t
    res.roofMat.uniforms.uLight.value = u.uLight.value
    // the shadows rehearse: drifting, growing as the lamp swings closer, one now and then crossing another
    const c = u.uC.value
    c.set(-0.34 + Math.sin(t * 0.11) * 0.05, -0.14 + Math.sin(t * 0.17 + 1) * 0.07, 0.14 + Math.sin(t * 0.13 + 2) * 0.06, 0.33 + Math.sin(t * 0.09 + 3) * 0.05)
    const sc = u.uScale.value
    sc.set(15 + Math.sin(t * 0.3) * 1.5, 13 + Math.sin(t * 0.41 + 1) * 2, 14 + Math.sin(t * 0.37 + 2) * 1.2, 16 + Math.sin(t * 0.23) * 1.8)
    // the outro: the others leave; one figure fills the door, huge, and turns to look at you
    const o = show.beat.outro
    if (o > 0.45) {
      const k = THREE.MathUtils.smoothstep(o, 0.45, 0.7)
      c.x = THREE.MathUtils.lerp(c.x, -0.075, k)
      sc.x = THREE.MathUtils.lerp(sc.x, 13, k)
      c.y = c.z = c.w = 9
      const turn = THREE.MathUtils.smoothstep(o, 0.78, 0.98)
      u.uSquash.value = Math.abs(Math.cos(turn * Math.PI))
    } else u.uSquash.value = 1
    res.roofMat.uniforms.uSquash.value = u.uSquash.value
    res.spillMat.uniforms.uK.value = (0.3 + 0.35 * end) * lamp
    res.doorMat.opacity = (0.35 + 0.4 * end) * lamp
    // the figure in the door: there when you look back, black against the last of the light
    const fig = figure.current
    if (fig) {
      const k = THREE.MathUtils.smoothstep(o, 0.66, 0.84)
      fig.visible = k > 0.002
      res.figMat.opacity = k
    }
  })
  const z = TENT_R + 0.35
  return (
    <group name="tent-exterior">
      <mesh geometry={res.lower} material={res.wallMat} />
      <mesh geometry={res.upper} material={res.wallMat} />
      <mesh geometry={res.roof} material={res.roofMat} />
      <mesh geometry={res.door} material={res.doorMat} position={[0, GROUND_Y, z - 0.6]} renderOrder={3} />
      {[-1, 1].map((s) => (
        <group key={s} scale={[s, 1, 1]} position={[0, GROUND_Y, z]}>
          <mesh geometry={res.leaf} material={res.flapMat} />
          <mesh geometry={res.tie} material={res.tieMat} position={[DOOR_W2 * 0.86, TIE_V * DOOR_H, 0.5]} rotation={[Math.PI / 2, 0, 0.3]} />
        </group>
      ))}
      <mesh geometry={res.valance} material={res.valMat} />
      <mesh geometry={res.kingTip} material={res.poleMat} />
      <mesh ref={flagRef} geometry={res.flag} material={res.flagMat} position={[0, PEAK + 5.8, 0]} />
      <mesh geometry={res.spill} material={res.spillMat} position={[0, GROUND_Y + 0.04, z + 26]} renderOrder={2} userData={NO_MIRROR} />
      <mesh ref={figure} geometry={res.fig} material={res.figMat} position={[0.25, GROUND_Y - 0.05, z - 0.25]} scale={[2.7 * figAspect, 2.7, 1]} renderOrder={4} visible={false} />
      {/* reaches a little way in through the door, so it fades as the camera goes through (Zone: outsideFade) */}
      <pointLight ref={doorLamp} layers={OUTSIDE_LIGHT} position={[0, GROUND_Y + 3.4, z - 1.5]} color={PAL.lightHalo} intensity={90} distance={22} decay={2} />
    </group>
  )
}

/** Dirt, trodden and wet: a tiling base with puddles that catch the bulbs. */
function groundTextures() {
  const S = 1024
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')!
  const r = document.createElement('canvas')
  r.width = r.height = S
  const y = r.getContext('2d')!
  const rnd = mulberry(91)
  // soft round grains at three scales (clods, grit, pebbles), drawn wrapped so the tile repeats without a seam.
  // Hard 1-5px rectangles used to be magnified into visible blocks right in front of the lens.
  // each scale is drawn sharp onto its own layer, then laid on with one blur (a canvas filter on every single
  // grain re-blurs the whole layer per draw: thousands of full-canvas blurs). Laid nine times, offset by the
  // tile, so the blur wraps across the edges too.
  const layer = document.createElement('canvas')
  layer.width = layer.height = S
  const lx = layer.getContext('2d')!
  const grains = (ctx: CanvasRenderingContext2D, n: number, r0: number, r1: number, cols: string[], alpha: number, blur: number) => {
    lx.clearRect(0, 0, S, S)
    for (let i = 0; i < n; i++) {
      const px = rnd() * S
      const py = rnd() * S
      const rad = r0 + (r1 - r0) * rnd() * rnd()
      const sq = 0.55 + 0.45 * rnd()
      const rot = rnd() * Math.PI
      lx.fillStyle = cols[Math.floor(rnd() * cols.length)]
      lx.globalAlpha = alpha * (0.35 + 0.65 * rnd())
      for (const ox of [-S, 0, S])
        for (const oy of [-S, 0, S]) {
          const qx = px + ox
          const qy = py + oy
          if (qx < -r1 || qx > S + r1 || qy < -r1 || qy > S + r1) continue
          lx.beginPath()
          lx.ellipse(qx, qy, rad, rad * sq, rot, 0, Math.PI * 2)
          lx.fill()
        }
    }
    lx.globalAlpha = 1
    ctx.filter = blur ? `blur(${blur}px)` : 'none'
    for (const ox of blur ? [-S, 0, S] : [0]) for (const oy of blur ? [-S, 0, S] : [0]) ctx.drawImage(layer, ox, oy)
    ctx.filter = 'none'
  }
  x.fillStyle = mix(PAL.bg, PAL.surface, 0.6)
  x.fillRect(0, 0, S, S)
  const light = shade(PAL.surface, 1.25)
  const lighter = shade(PAL.surface, 1.5)
  const dark = PAL.bg
  grains(x, 220, 18, 60, [light, dark, dark], 0.28, 10)
  grains(x, 3200, 1.6, 6, [light, dark], 0.42, 1.2)
  grains(x, 1400, 0.7, 2.4, [lighter, dark, light], 0.6, 0)
  // ruts down the avenue, and footprints
  x.filter = 'blur(3px)'
  for (let i = 0; i < 6; i++) {
    x.strokeStyle = rgba(PAL.bg, 0.35)
    x.lineWidth = 6 + rnd() * 10
    x.beginPath()
    const x0 = rnd() * S
    x.moveTo(x0, 0)
    x.bezierCurveTo(x0 + (rnd() - 0.5) * 120, S * 0.3, x0 + (rnd() - 0.5) * 120, S * 0.7, x0 + (rnd() - 0.5) * 80, S)
    x.stroke()
  }
  x.filter = 'none'
  // roughness: dry, packed mud with smoother pebbles. The water itself is not painted here: it lies where the
  // shared puddle field says (puddles.ts), so the ground, the reflections and the glows on the mud all agree on it
  y.fillStyle = '#e0e0e0'
  y.fillRect(0, 0, S, S)
  grains(y, 200, 18, 60, ['#ffffff', '#a8a8a8'], 0.3, 10)
  grains(y, 3000, 1.6, 6, ['#ffffff', '#b4b4b4'], 0.45, 1.2)
  grains(y, 1200, 0.7, 2.4, ['#8c8c8c'], 0.6, 0)
  // the map's mean brightness (linear), so the shader can use it as a height field around 1
  const m = document.createElement('canvas')
  m.width = m.height = 16
  const mx = m.getContext('2d')!
  mx.drawImage(c, 0, 0, 16, 16)
  const px = mx.getImageData(0, 0, 16, 16).data
  let sum = 0
  const lin = (v: number) => Math.pow(v / 255, 2.2)
  for (let i = 0; i < px.length; i += 4) sum += (lin(px[i]) + lin(px[i + 1]) + lin(px[i + 2])) / 3
  const mean = Math.max(sum / (px.length / 4), 1e-4)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const rough = new THREE.CanvasTexture(r)
  for (const t of [map, rough]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(6, 10)
    t.anisotropy = aniso(8)
  }
  return { map, rough, mean }
}

/** A bulb's reflection in wet dirt: where its mirror image lands on the ground, stretched towards the camera. */
export const reflVert = /* glsl */ `
  uniform float uGround;
  varying vec3 vCol;
  varying vec2 vQ;
  varying vec2 vUv;
  varying float vDist;
  void main() {
    vec3 P = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 C = cameraPosition;
    float hc = max(C.y - uGround, 0.05);
    float hp = max(P.y - uGround, 0.05);
    vec3 Q = C + (vec3(P.x, uGround - hp, P.z) - C) * (hc / (hc + hp));
    vec2 dir = Q.xz - C.xz;
    float dist = length(dir);
    dir /= max(dist, 1e-3);
    vec2 side = vec2(-dir.y, dir.x);
    float w = 0.07 + dist * 0.006;
    float len = w * (12.0 + dist * 0.3);
    vec2 xz = Q.xz + side * position.x * w * 2.0 + dir * position.y * len * 2.0;
    vQ = xz;
    vUv = position.xy * 2.0;
    vDist = dist;
    #ifdef USE_INSTANCING_COLOR
      vCol = instanceColor;
    #else
      vCol = vec3(1.0);
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, uGround + 0.05, xz.y, 1.0);
  }
`
/**
 * Where the streaks fade in (distance from the camera, metres). Shared by every streak material and set each frame:
 * the show's camera rides high and far, where they read as reflections; the explore camera walks low among the
 * bulbs, where a near streak is a long glowing bar lying on the stone, so there only the far ones are kept.
 */
export const STREAK_FADE = { value: new THREE.Vector2(8, 22) }

export const reflFrag = /* glsl */ `
  uniform float uK;
  uniform float uWater;
  uniform vec2 uFade;
  varying vec3 vCol;
  varying vec2 vQ;
  varying vec2 vUv;
  varying float vDist;
  ${PUDDLE_GLSL}
  void main() {
    float r2 = dot(vUv, vUv);
    float a = exp(-r2 * 3.2) * (1.0 - smoothstep(0.7, 1.0, r2));
    // only the water holds it: bright and whole in a puddle, a smear on the damp rim, nothing on dry mud
    vec2 pz = puddle(vQ);
    a *= (0.02 + uWater * pz.x + 0.2 * pz.y) * (0.8 + 0.2 * sin(vUv.y * 9.0 + vQ.x * 3.0));
    a *= exp(-vDist * 0.012) * smoothstep(uFade.x, uFade.y, vDist);
    gl_FragColor = vec4(vCol * a * uK, 1.0);
  }
`

/** where the festoon poles stand, either side of the avenue */
const POLE_X = 7.2
const POLE_Z = Array.from({ length: 8 }, (_, i) => TENT_R + 9 + i * 13)
const POLE_H = 6.6

function sag(a: THREE.Vector3, b: THREE.Vector3, s: number, n: number) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const p = a.clone().lerp(b, t)
    p.y -= s * 4 * t * (1 - t)
    return p
  })
}

const MOON_POS: [number, number, number] = [355, 184, -411]

/**
 * Standing water on the mud: puddles that are near-mirrors (the point light and the env catch in them, and
 * they hold the night sky with a glint of the moon), darker damp around their rims. Chains onto `weathered`.
 */
function wetGround(m: THREE.MeshStandardMaterial) {
  const prev = m.onBeforeCompile
  const moon = new THREE.Vector3(...MOON_POS).sub(new THREE.Vector3(0, GROUND_Y + 2, OUT_Z)).normalize()
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r)
    s.fragmentShader = `${PUDDLE_GLSL}\nvec2 gPz;\n${s.fragmentShader}`
      .replace(
        '#include <alphamap_fragment>',
        `#include <alphamap_fragment>
        gPz = puddle(vWear.xz);
        diffuseColor.rgb *= mix(1.0, 0.5, gPz.y) * mix(1.0, 0.12, gPz.x);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.45, gPz.y);
        roughnessFactor = mix(roughnessFactor, 0.035, gPz.x);`,
      )
      .replace(
        '#include <lights_fragment_maps>',
        `#include <lights_fragment_maps>
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          // the studio HDRI has no business in a puddle at midnight: the water holds our own sky instead
          radiance *= 1.0 - 0.94 * gPz.x;
        #endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          // the sky in the water: the horizon's faint fair-glow at grazing angles, cold night overhead, the moon
          vec3 V = normalize(vWear - cameraPosition);
          vec3 R = vec3(V.x, -V.y, V.z);
          float graze = pow(1.0 - clamp(R.y, 0.0, 1.0), 5.0);
          vec3 sky = mix(${v3(PAL.bg, 1.6)}, ${v3(mix(PAL.fill, PAL.lightHalo, 0.35), 0.05, true)}, graze);
          float glint = pow(max(dot(R, vec3(${moon.x.toFixed(4)}, ${moon.y.toFixed(4)}, ${moon.z.toFixed(4)})), 0.0), 900.0);
          // ripples breaking the glint
          float rip = 0.7 + 0.3 * sin(vWear.x * 7.0 + vWear.z * 5.0);
          totalEmissiveRadiance += gPz.x * (sky + ${v3(mix(PAL.fill, PAL.lightCore, 0.5), 1.4, true)} * glint * rip);
        }`,
      )
  }
  const key = m.customProgramCacheKey?.bind(m)
  m.customProgramCacheKey = () => `${key ? key() : ''}|wet`
  return m
}

/** `?ground=std` puts the old lit ground back, for comparing the two */
/** the avenue as the user's Blender road: dry brown dirt with a few puddles left in the ruts (puddles.ts) */
export const DRY_ROAD = true
/**
 * the avenue as a Victorian circus plaza (asset-src/ground-plaza): aged charcoal paving, a darker walk to the
 * door, antique-brass medallions and inlays, rain in the hollows. Takes precedence over DRY_ROAD.
 */
export const PLAZA_GROUND = true
const STD_GROUND = typeof location !== 'undefined' && new URLSearchParams(location.search).get('ground') === 'std'

/*
 * The ground's own shader. The midway's dirt is a third of the frame, and as a MeshStandardMaterial it paid for
 * all thirteen of the scene's lights per pixel (most of them are the ring's spots, inside the tent) plus image-
 * based lighting: the single most expensive thing on the landing. Only four lights reach it out here (the cold
 * key, the moon, the door's glow and the avenue lamp), so it lights itself with exactly those, read from the
 * real lights every frame, and the ambient the env map used to give is a constant. Same dirt, same mottling,
 * same puddles and the same sky and moon in the water, for a fraction of the cost: spent on resolution instead.
 */
const groundVert = /* glsl */ `
  varying vec3 vWear;
  varying vec2 vUv;
  varying vec3 vLocal;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv * vec2(6.0, 10.0);
    vLocal = position;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWear = w.xyz;
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`
function groundFrag() {
  const moon = new THREE.Vector3(...MOON_POS).sub(new THREE.Vector3(0, GROUND_Y + 2, OUT_Z)).normalize()
  return /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uRough;
  uniform vec3 uBase;
  uniform vec3 uDirt;
  #ifdef PLAZA
    uniform sampler2D uPzA;
    uniform sampler2D uPzN;
    uniform sampler2D uPzO;
    uniform sampler2D uPaA;
    uniform sampler2D uPaN;
    uniform sampler2D uPaO;
    uniform sampler2D uMdA;
    uniform sampler2D uMdN;
    uniform sampler2D uMdO;
    uniform vec4 uMed[2];
    uniform float uGain;
  #endif
  uniform vec3 uAmb;
  uniform vec3 uDirC[2];
  uniform vec3 uDirD[2];
  uniform vec3 uPtP[2];
  uniform vec3 uPtC[2];
  uniform float uPtR[2];
  uniform float uInvMean;
  varying vec3 vWear;
  varying vec2 vUv;
  varying vec3 vLocal;
  #ifdef MIRROR
    uniform sampler2D uRefl;
    uniform mat4 uReflM;
  #endif
  #include <common>
  #include <fog_pars_fragment>
  float wHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float wNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  ${PUDDLE_GLSL}
  // GGX highlight: D * V, Schlick F with water's F0
  vec3 ggx(vec3 N, vec3 L, vec3 V, float rough) {
    vec3 H = normalize(L + V);
    float nh = max(dot(N, H), 0.0);
    float nl = max(dot(N, L), 0.0);
    float nv = max(dot(N, V), 1e-3);
    float a2 = pow4(max(rough, 0.03));
    float d = a2 / (PI * pow2(nh * nh * (a2 - 1.0) + 1.0));
    float k = a2 * 0.5;
    float vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
    float f = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    return vec3(d * vis * f * nl);
  }
  #ifdef PLAZA
    #define FEST_SPEC(N, L, V, r) ggx(N, L, V, r)
    ${FESTOON_GLSL}
  #endif
  void main() {
    vec3 q = vWear / 1.6;
    float n = 0.5 * wNoise(q) + 0.3 * wNoise(q * 2.13 + 1.7) + 0.2 * wNoise(q * 4.41 + 3.1);
    float fine = wNoise(q * 9.0);
    float ao = 1.0;
    float metal = 0.0;
    vec3 Np = vec3(0.0, 1.0, 0.0);
    vec3 tex = texture2D(uMap, vUv).rgb;
    float h = dot(tex, vec3(0.3333)) * uInvMean;
    float roughT = texture2D(uRough, vUv).g;
    vec3 V = normalize(cameraPosition - vWear);
    float camD = length(cameraPosition - vWear);
    #ifdef DETAIL
      // a second, finer pass of the same dirt: grit in front of the lens instead of a magnified texture
      vec2 dUv = vUv * 3.71 + vec2(0.31, 0.67);
      vec3 det = texture2D(uMap, dUv).rgb;
      float hd = dot(det, vec3(0.3333)) * uInvMean;
      float near = smoothstep(70.0, 12.0, camD);
      tex *= mix(1.0, clamp(hd, 0.4, 1.8), 0.5 * near);
      h = mix(h, h * 0.5 + hd * 0.5, near);
      roughT = mix(roughT, roughT * 0.6 + texture2D(uRough, dUv).g * 0.4, near);
    #endif
    #if defined(PLAZA)
      // the Victorian plaza (asset-src/ground-plaza, made in Blender): charcoal slabs, the walk's darker
      // courses laid across it, and the brass-inlaid medallions, each with its own texture set, picked by
      // where the pixel lies. Sampled with explicit gradients so the mip levels hold across the seams.
      vec2 xz = vWear.xz;
      vec2 gxz = dFdx(xz);
      vec2 gyz = dFdy(xz);
      float sc = 6.0;
      vec2 puv = vec2(xz.x, -xz.y) / 6.0;
      int tset = 0;
      if (abs(xz.x) < 6.0) {
        tset = 1;
        sc = 4.0;
        puv = vec2(xz.x + 6.0, -xz.y) / 4.0;
      }
      for (int i = 0; i < 2; i++) {
        vec2 o = xz - uMed[i].xy;
        if (length(o) < uMed[i].z) {
          tset = 2;
          sc = uMed[i].w;
          puv = vec2(o.x, -o.y) / sc + 0.5;
        }
      }
      vec2 gx = vec2(gxz.x, -gxz.y) / sc;
      vec2 gy = vec2(gyz.x, -gyz.y) / sc;
      vec3 tA, tN, tO;
      if (tset == 0) {
        tA = textureGrad(uPzA, puv, gx, gy).rgb;
        tN = textureGrad(uPzN, puv, gx, gy).rgb;
        tO = textureGrad(uPzO, puv, gx, gy).rgb;
      } else if (tset == 1) {
        tA = textureGrad(uPaA, puv, gx, gy).rgb;
        tN = textureGrad(uPaN, puv, gx, gy).rgb;
        tO = textureGrad(uPaO, puv, gx, gy).rgb;
      } else {
        tA = textureGrad(uMdA, puv, gx, gy).rgb;
        tN = textureGrad(uMdN, puv, gx, gy).rgb;
        tO = textureGrad(uMdO, puv, gx, gy).rgb;
      }
      // a slow mottle over the tiles so the repeat does not show down the long walk
      vec3 alb = tA * uGain * mix(0.86, 1.14, n);
      roughT = tO.g;
      ao = tO.r;
      metal = tO.b;
      vec3 tn = tN * 2.0 - 1.0;
      // tangent along +x, bitangent along -z (the maps' v runs from the gate to the tent)
      Np = normalize(vec3(tn.x, tn.z, -tn.y));
    #elif defined(DIRT)
      // the road from the Blender layout: dry, sandy, packed brown dirt. The grain map is used as relief only
      // (its own colour is the old near-black mud); paler on the crown of the road, darker trodden earth
      // towards the verges and under the stalls
      vec3 alb = uDirt * clamp(h, 0.45, 1.7) * mix(0.55, 1.2, n) * (0.9 + 0.2 * fine);
      alb *= mix(1.0, 0.5, smoothstep(24.0, 52.0, abs(vWear.x)));
    #else
      vec3 alb = tex * uBase * mix(0.4, 1.24, n) * (0.94 + 0.12 * fine);
    #endif
    vec2 pz = puddle(vWear.xz);
    #if defined(PLAZA)
      // rain on stone: darker where it is damp, darker still under standing water
      alb *= mix(1.0, 0.68, pz.y) * mix(1.0, 0.42, pz.x);
    #elif defined(DIRT)
      // on dry dirt the water is muddy: dark wet earth that holds the lights, not black holes in the road
      alb *= mix(1.0, 0.6, pz.y) * mix(1.0, 0.38, pz.x);
    #else
      alb *= mix(1.0, 0.5, pz.y) * mix(1.0, 0.12, pz.x);
    #endif
    float rough = clamp(roughT + (fine - 0.5) * 0.2, 0.06, 1.0);
    rough = mix(rough, 0.45, pz.y);
    rough = mix(rough, 0.035, pz.x);
    vec3 N = vec3(0.0, 1.0, 0.0);
    #ifdef DETAIL
      // the mud's relief from its own height (screen-space derivatives, as three's bump map does): lamp
      // highlights break up over clods and grit instead of lying on the dirt as one flat sheet. Water stays flat.
      {
        vec3 dpx = dFdx(vWear);
        vec3 dpy = dFdy(vWear);
        float bump = 0.011 * (1.0 - pz.x) * smoothstep(55.0, 14.0, camD);
        vec2 dh = vec2(dFdx(h), dFdy(h)) * bump;
        vec3 r1 = cross(dpy, N);
        vec3 r2 = cross(N, dpx);
        float fdet = dot(dpx, r1);
        vec3 grad = sign(fdet) * (dh.x * r1 + dh.y * r2);
        N = normalize(abs(fdet) * N - grad);
      }
    #endif
    #ifdef PLAZA
      N = normalize(mix(Np, vec3(0.0, 1.0, 0.0), pz.x));
      // damp stone is a little glossier everywhere it is not standing water
      rough = mix(rough, rough * 0.55, pz.y);
    #endif
    vec3 E = uAmb * (1.0 - 0.6 * pz.x);
    vec3 S = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      vec3 L = uDirD[i];
      E += uDirC[i] * max(dot(N, L), 0.0);
      S += uDirC[i] * ggx(N, L, V, rough);
    }
    for (int i = 0; i < 2; i++) {
      vec3 L = uPtP[i] - vWear;
      float d = length(L);
      L /= d;
      vec3 c = uPtC[i] * (1.0 / max(d * d, 0.01)) * pow2(saturate(1.0 - pow4(d / uPtR[i])));
      E += c * max(dot(N, L), 0.0);
      S += c * ggx(N, L, V, rough);
    }
    #ifdef PLAZA
      // the festoons overhead: a warm wash on the stone, glints along the wet, and the brass lit up by them
      {
        vec3 fE = vec3(0.0);
        vec3 fS = vec3(0.0);
        festoon(vWear, N, V, rough, fE, fS);
        E += fE * mix(0.3, 1.0, metal);
        S += fS * mix(0.16 * smoothstep(8.0, 24.0, camD), 1.0, metal);
      }
      // the brass is metal: no diffuse, its highlights tinted by itself
      S *= mix(vec3(1.0), alb * 7.0, metal);
      // aged brass keeps a dull, diffuse sheen of patina: it should read as metal in the stone, not vanish
      vec3 col = E * alb * (1.0 - 0.45 * metal) * ao * RECIPROCAL_PI + S;
    #else
      vec3 col = E * alb * RECIPROCAL_PI + S;
    #endif
    // the sky in the water: the horizon's faint fair-glow at grazing angles, cold night overhead, the moon
    vec3 R = vec3(-V.x, V.y, -V.z);
    float graze = pow(1.0 - clamp(R.y, 0.0, 1.0), 5.0);
    vec3 sky = mix(${v3(PAL.bg, 1.6)}, ${v3(mix(PAL.fill, PAL.lightHalo, 0.35), 0.05, true)}, graze);
    float glint = pow(max(dot(R, vec3(${moon.x.toFixed(4)}, ${moon.y.toFixed(4)}, ${moon.z.toFixed(4)})), 0.0), 900.0);
    float rip = 0.7 + 0.3 * sin(vWear.x * 7.0 + vWear.z * 5.0);
    #ifdef MIRROR
      // the real scene in the water (high tier): the tent, the sign, the bulbs and the wheel, mirrored, with a
      // faint ripple; Fresnel makes it stronger towards the horizon. The damp rim holds a dim, broken trace of it.
      vec4 rc = uReflM * vec4(vLocal, 1.0);
      vec2 ripUv = vec2(wNoise(vec3(vWear.xz * 2.3, 0.0)), wNoise(vec3(vWear.xz * 2.3, 5.0))) - 0.5;
      vec3 refl = texture2D(uRefl, rc.xy / rc.w + ripUv * 0.009).rgb;
      float F = 0.02 + 0.98 * pow(1.0 - max(V.y, 0.0), 5.0);
      // the pools at the camera's feet are seen steeply, and real water shows almost nothing that way: no upside-down
      // banner at the bottom of the frame. The far pools, seen at a glance, hold the whole midway.
      refl *= mix(0.09, 1.0, smoothstep(13.0, 34.0, camD));
      // dark water: the lit things (bulbs, neon, the sign) carry, the dim canvas and wood sink into it
      col += pz.x * (refl * (0.06 + 0.7 * F) * ${v3(mix(PAL.fill, PAL.lightCore, 0.2), 1.0, true)} + sky * 0.4);
      col += pz.y * refl * 0.06 * (0.5 + fine);
      #ifdef PLAZA
        col += metal * refl * alb * 0.5;
      #endif
    #else
      col += pz.x * (sky + ${v3(mix(PAL.fill, PAL.lightCore, 0.5), 1.4, true)} * glint * rip);
    #endif
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`
}

/**
 * Festoon bulbs as glass, not flat discs: the filament's glow fills the middle and falls off to the rim, the
 * glass catches a thin edge and a small highlight, so a lit bulb reads as a lamp and a dead one as dark glass.
 * One instanced draw, unlit, the colour per bulb as before.
 */
export function glassBulbMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vC;
      #include <fog_pars_vertex>
      void main() {
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        #ifdef USE_INSTANCING_COLOR
          vC = instanceColor;
        #else
          vC = vec3(1.0);
        #endif
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vC;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec3 n = normalize(vN);
        float facing = clamp(n.z, 0.0, 1.0);
        float lum = max(vC.r, max(vC.g, vC.b));
        // the filament's glow, hottest in the middle; the glass round it tinted by the light it carries
        vec3 col = vC * (0.28 + 0.95 * pow(facing, 2.2));
        col += vC * pow(facing, 14.0) * 0.9;
        // the glass itself: a thin bright edge, and the highlight of the lamps across the way
        float rim = pow(1.0 - facing, 3.0);
        float spec = smoothstep(0.9, 0.97, dot(n, normalize(vec3(-0.45, 0.55, 0.7))));
        vec3 glass = vec3(0.55, 0.5, 0.46) * (rim * 0.35 + spec * 0.55) * (0.35 + 0.65 * clamp(1.0 - lum, 0.0, 1.0));
        gl_FragColor = vec4(col + glass + vec3(0.012, 0.01, 0.009), 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    fog: true,
    toneMapped: false,
  })
}

/** the plaza's three texture sets: uniform prefix, file stem, whether the set tiles */
const PLAZA_SETS = [['uPz', 'plaza', true], ['uPa', 'path', true], ['uMd', 'medallion', false]] as const
const PLAZA_KINDS = [['A', 'albedo'], ['N', 'normal'], ['O', 'orm']] as const
/** whether the ground is the plaza (it is, unless `?ground=std`): then the procedural dirt maps go unread */
const PLAZA_LAID = PLAZA_GROUND && !STD_GROUND

/**
 * The plaza's maps (scripts/blender/ground/pack_web.py): albedo, normal, ORM (ao, roughness, metallic) per set, in
 * PLAZA_SETS x PLAZA_KINDS order. Loaded through useLoader, so the stage's warm-up waits for them and uploads them
 * under the loader instead of mid-intro; the stage preloads the same list. Phones and tablets get the 1k cut
 * (scripts/ground-1k.mjs): 9 maps at 2048² are ~190 MB of GPU memory, at 1024² ~48 MB, and a third of the download.
 */
export const plazaTextures = () => {
  const cut = compactTextures() ? '_1k' : ''
  return PLAZA_SETS.flatMap(([, set]) => PLAZA_KINDS.map(([, kind]) => `/assets/ground/${set}_${kind}${cut}.webp`))
}

function plazaMaps(maps: THREE.Texture[]) {
  const out: Record<string, THREE.Texture> = {}
  PLAZA_SETS.forEach(([u, , wrap], i) =>
    PLAZA_KINDS.forEach(([k, kind], j) => {
      const t = maps[i * PLAZA_KINDS.length + j]
      t.colorSpace = kind === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace
      t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
      t.anisotropy = aniso(8)
      // cached across visits to the page: a new renderer uploads it with these settings either way
      t.needsUpdate = true
      out[`${u}${k}`] = t
    }),
  )
  return out
}

/** the inlaid medallions on the walk (site x, z, radius, the width of the inlay's square in metres) */
export const MEDALLIONS = [new THREE.Vector4(0, 140, 5.9, 12), new THREE.Vector4(0, 101, 3.25, (12 * 3.25) / 5.9)]

/**
 * The festoons' warm light on the plaza's brass: the bulb lines down both sides of the walk as two line lights.
 * The diffuse part comes from the nearest point of each line; the glint comes from the point of the line the
 * view reflects to, so the brass flashes in a streak towards the camera as a wet street does under lamps.
 * A line light is a fake of a row of bulbs, though, and seen from a walker's height the streak tightens into one
 * unbroken glowing bar laid on the stone: from a low eye the glint is roughened and dimmed, so it stays a sheen.
 * Needs FEST_SPEC(N, L, V, roughness) defined before it, and uFestC / uFestH (colour x strength, bulb height).
 */
export const FESTOON_GLSL = /* glsl */ `
  uniform vec3 uFestC;
  uniform float uFestH;
  void festoon(vec3 P, vec3 N, vec3 V, float r, inout vec3 E, inout vec3 S) {
    float hc = max(cameraPosition.y - P.y, 0.3);
    float hl = uFestH - P.y;
    float low = 1.0 - smoothstep(3.5, 9.0, hc);
    float rs = mix(r, max(r, 0.62), low);
    float ks = 3.0 * (1.0 - 0.7 * low);
    for (int k = 0; k < 2; k++) {
      float lx = k == 0 ? -${POLE_X.toFixed(1)} : ${POLE_X.toFixed(1)};
      vec3 Ld = vec3(lx - P.x, hl, 0.0);
      float dd = length(Ld);
      E += uFestC * max(dot(N, Ld / dd), 0.0) / max(dd, 1.0);
      float zl = clamp(P.z + (P.z - cameraPosition.z) * hl / hc, ${(POLE_Z[0] - 4).toFixed(1)}, ${(POLE_Z[POLE_Z.length - 1] + 4).toFixed(1)});
      vec3 Ls = vec3(lx, uFestH, zl) - P;
      float ds = length(Ls);
      S += uFestC * FEST_SPEC(N, Ls / ds, V, rs) * ks / max(ds, 1.0);
    }
  }
`
export const FESTOON_C = new THREE.Color(1.0, 0.66, 0.36).multiplyScalar(2.4)

/** the avenue ground's material, for things laid in it (the brass inlays) to share its lights */
export const groundShared: { mat: THREE.ShaderMaterial | null } = { mat: null }

/** The lean ground material, lit each frame from the real lights that reach the avenue (see above). */
function leanGround(tex: { map: THREE.Texture | null; rough: THREE.Texture | null; mean: number }, opts: { detail: boolean; mirror: boolean }, plaza?: Record<string, THREE.Texture>) {
  const defines: Record<string, string> = {}
  if (opts.detail && !PLAZA_GROUND) defines.DETAIL = ''
  if (opts.mirror) defines.MIRROR = ''
  if (PLAZA_GROUND) defines.PLAZA = ''
  else if (DRY_ROAD) defines.DIRT = ''
  const m = new THREE.ShaderMaterial({
    vertexShader: groundVert,
    fragmentShader: groundFrag(),
    defines,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uMap: { value: null },
        uRough: { value: null },
        uRefl: { value: null },
        uReflM: { value: new THREE.Matrix4() },
        uInvMean: { value: 1 / tex.mean },
        uBase: { value: new THREE.Color(shade(PAL.metal, 0.5)) },
        uDirt: { value: new THREE.Color('#8a6440') },
        uAmb: { value: new THREE.Color(0.17, 0.15, 0.25) },
        uDirC: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
        uDirD: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] },
        uPtP: { value: [new THREE.Vector3(), new THREE.Vector3()] },
        uPtC: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
        uPtR: { value: [1, 1] },
      },
    ]),
    fog: true,
  })
  // merge() clones its values, so the textures go in after
  m.uniforms.uMap.value = tex.map
  m.uniforms.uRough.value = tex.rough
  if (PLAZA_GROUND) {
    for (const [k, t] of Object.entries(plaza ?? {})) m.uniforms[k] = { value: t }
    m.uniforms.uMed = { value: MEDALLIONS }
    // the stone is dark charcoal; the midway's night light is dim: lift it to read as aged grey
    m.uniforms.uGain = { value: 2.2 }
    m.uniforms.uFestC = { value: FESTOON_C }
    m.uniforms.uFestH = { value: GROUND_Y + POLE_H - 0.8 }
  }
  groundShared.mat = m
  return m
}

/** Copies the lights that reach the avenue into the lean ground's uniforms (found once, then read each frame). */
function useGroundLights(mat: THREE.ShaderMaterial | null) {
  const found = useRef<{ dirs: THREE.DirectionalLight[]; pts: THREE.PointLight[] } | null>(null)
  const a = useMemo(() => new THREE.Vector3(), [])
  const b = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ scene, camera }) => {
    if (!mat || !seesOutside(camera)) return
    if (!found.current) {
      const dirs: THREE.DirectionalLight[] = []
      const pts: THREE.PointLight[] = []
      scene.updateMatrixWorld()
      scene.traverse((o) => {
        if ((o as THREE.DirectionalLight).isDirectionalLight) dirs.push(o as THREE.DirectionalLight)
        // the point lights out on the midway: the tent door and the avenue lamp (the others are inside)
        if ((o as THREE.PointLight).isPointLight && o.getWorldPosition(a).z > TENT_R - 6) pts.push(o as THREE.PointLight)
      })
      if (!dirs.length && !pts.length) return
      found.current = { dirs: dirs.slice(0, 2), pts: pts.slice(0, 2) }
    }
    const u = mat.uniforms
    const { dirs, pts } = found.current
    for (let i = 0; i < 2; i++) {
      const d = dirs[i]
      if (d && d.visible) {
        u.uDirC.value[i].copy(d.color).multiplyScalar(d.intensity)
        u.uDirD.value[i].copy(d.getWorldPosition(a)).sub(d.target.getWorldPosition(b)).normalize()
      } else u.uDirC.value[i].setRGB(0, 0, 0)
      const p = pts[i]
      if (p && p.visible) {
        u.uPtC.value[i].copy(p.color).multiplyScalar(p.intensity)
        u.uPtP.value[i].copy(p.getWorldPosition(a))
        u.uPtR.value[i] = p.distance || 1e4
      } else u.uPtC.value[i].setRGB(0, 0, 0)
    }
  })
}

/** Tag for glows and streaks painted onto the mud: the puddles' mirror leaves them out. */
export const NO_MIRROR = { noMirror: true }

/**
 * Keeps the puddles' mirror right: half the drawing buffer's resolution, the same camera layers as the view (the
 * zones switch them), and anything tagged `userData.noMirror` hidden while it renders (the bulbs' fake streaks on
 * the mud are placed for the real camera, and would land in the wrong places seen from under the ground).
 */
function useMirror(reflector: Reflector | null) {
  useLayoutEffect(() => {
    if (!reflector) return
    const draw = reflector.onBeforeRender
    const size = new THREE.Vector2()
    let hide: THREE.Object3D[] | null = null
    reflector.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
      renderer.getDrawingBufferSize(size)
      const w = Math.max(256, Math.round(size.x * 0.5))
      const h = Math.max(144, Math.round(size.y * 0.5))
      const rt = reflector.getRenderTarget()
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h)
      reflector.getReflectionCamera(camera).layers.mask = camera.layers.mask
      if (!hide) {
        const found: THREE.Object3D[] = []
        scene.traverse((o) => {
          if (o.userData.noMirror) found.push(o)
        })
        hide = found
      }
      const was = hide.map((o) => o.visible)
      for (const o of hide) o.visible = false
      draw.call(this, renderer, scene, camera, geometry, material, group)
      hide.forEach((o, i) => (o.visible = was[i]))
    }
    return () => {
      reflector.onBeforeRender = draw
    }
  }, [reflector])
}

/** The midway: the ground, the festoons, their poles and the few real lights among the bulbs. */
export function MidwayAvenue({ detail = true, mirror = false }: { detail?: boolean; mirror?: boolean }) {
  const plaza = useLoader(BitmapTextureLoader, PLAZA_LAID ? plazaTextures() : [])
  const res = useDisposable(() => {
    // with the plaza laid, the shader's PLAZA path replaces every value the dirt maps give (colour, roughness,
    // relief), so they are not painted at all: about a second of canvas work under the loader, and two uploads
    const tex = PLAZA_LAID ? { map: null, rough: null, mean: 1 } : groundTextures()
    const ground = new THREE.PlaneGeometry(110, AVENUE_END - TENT_R + 20)
    const groundMat = STD_GROUND ? wetGround(weathered(new THREE.MeshStandardMaterial({ map: tex.map, roughnessMap: tex.rough, roughness: 1, metalness: 0, color: shade(PAL.metal, 0.5), envMapIntensity: 0.25 }), { scale: 1.6, mottle: 0.6, rough: 0.1 })) : leanGround(tex, { detail, mirror }, PLAZA_LAID ? plazaMaps(plaza) : undefined)
    // the puddles' mirror (high tier only): the ground itself is three's Reflector, so it hides itself while the
    // mirrored scene is drawn, then draws with the lean ground shader, which reads the reflection only in water
    let reflector: Reflector | null = null
    if (mirror && groundMat instanceof THREE.ShaderMaterial) {
      reflector = new Reflector(ground, { textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.002 })
      const own = reflector.material as THREE.ShaderMaterial
      groundMat.uniforms.uReflM.value = own.uniforms.textureMatrix.value
      groundMat.uniforms.uRefl.value = reflector.getRenderTarget().texture
      own.dispose()
      reflector.material = groundMat
    }
    // festoons: crossing the avenue in Xs between the poles, and running along each side
    const strings: THREE.Vector3[][] = []
    for (let i = 0; i < POLE_Z.length - 1; i++) {
      const z0 = POLE_Z[i]
      const z1 = POLE_Z[i + 1]
      const top = GROUND_Y + POLE_H - 0.2
      strings.push(sag(new THREE.Vector3(-POLE_X, top, z0), new THREE.Vector3(POLE_X, top, z1), 1.3, 30))
      strings.push(sag(new THREE.Vector3(POLE_X, top - 0.3, z0), new THREE.Vector3(-POLE_X, top - 0.3, z1), 1.6, 30))
      for (const s of [-1, 1]) strings.push(sag(new THREE.Vector3(s * POLE_X, top, z0), new THREE.Vector3(s * POLE_X, top, z1), 0.9, 22))
    }
    // one string crosses just in front of the lens, out of focus: the frame's foreground
    const near = sag(new THREE.Vector3(-5.5, GROUND_Y + 6.6, OUT_Z - 4.2), new THREE.Vector3(6.5, GROUND_Y + 4.3, OUT_Z - 7.2), 1.0, 16)
    // it is in focus: real globe bulbs, sharp, a little bigger than the rest (the camera is a few metres off)
    const nearIdx = strings.length
    strings.push(near)
    const wire = mergeGeometries(strings.map((pts) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.018, 4, false)))!
    // the bulbs again, in the wet dirt: streaks where the puddles are
    const reflGeo = new THREE.PlaneGeometry(1, 1)
    const reflMat = new THREE.ShaderMaterial({
      vertexShader: reflVert,
      fragmentShader: reflFrag,
      uniforms: { uGround: { value: GROUND_Y }, uK: { value: 0.017 }, uWater: { value: mirror ? 0.25 : 0.8 }, uFade: STREAK_FADE },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    const bulbs = strings.flatMap((pts, si) => pts.slice(1, -1).map((p, i) => ({ p, s: si, i })))
    const poleGeo = mergeGeometries(
      POLE_Z.flatMap((z) =>
        [-1, 1].map((s) => {
          const g = new THREE.CylinderGeometry(0.11, 0.15, POLE_H + 0.6, 8)
          g.translate(s * POLE_X, GROUND_Y + POLE_H / 2 - 0.3, z)
          return g
        }),
      ),
    )!
    const bulbGeo = new THREE.SphereGeometry(0.055, 12, 9)
    const bulbMat = glassBulbMaterial()
    const wireMat = new THREE.MeshStandardMaterial({ color: PAL.bg, roughness: 0.7 })
    const poleMat = weathered(new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.85 }), { scale: 0.6, mottle: 0.4, chips: 0.1, under: shade(PAL.metal, 0.6) })
    return { tex, ground, groundMat, reflector, wire, wireMat, bulbs, nearIdx, poleGeo, poleMat, bulbGeo, bulbMat, reflGeo, reflMat }
  })
  const ref = useRef<THREE.InstancedMesh>(null)
  const refl = useRef<THREE.InstancedMesh>(null)
  useGroundLights(res.groundMat instanceof THREE.ShaderMaterial ? res.groundMat : null)
  useMirror(res.reflector)
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const o = new THREE.Object3D()
    res.bulbs.forEach((b, i) => {
      o.position.copy(b.p)
      o.position.y -= 0.07
      o.scale.setScalar(b.s === res.nearIdx ? 1.25 : 1)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, new THREE.Color(0, 0, 0))
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
    // the reflections share the bulbs' positions and their colours, so they flicker and die together
    const r = refl.current
    if (r) {
      r.instanceMatrix = m.instanceMatrix
      r.instanceColor = m.instanceColor
    }
  }, [res])
  const col = useMemo(() => new THREE.Color(), [])
  const core = useMemo(() => new THREE.Color(PAL.lightCore), [])
  // each string's bulbs lean towards its halo colour (one colour for most palettes, a gem per string in Jewel Box)
  const tints = useMemo(() => PAL.halos.map((h) => new THREE.Color(PAL.lightCore).lerp(new THREE.Color(h), 0.45)), [])
  const last = useRef(-1)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    // the explore camera keeps only the far streaks (STREAK_FADE)
    STREAK_FADE.value.set(lerp(8, 26, walk.blend), lerp(22, 50, walk.blend))
    if (t - last.current < 1 / 30) return
    last.current = t
    const m = ref.current
    if (!m?.instanceColor) return
    const o = show.beat.outro
    const L = (0.15 + 0.85 * stage.lights) * (0.35 + 0.65 * stage.flicker) * (1 - o * 0.3)
    const now = lureNow()
    const luring = now - lure.t0 < 2.6
    res.bulbs.forEach((b, i) => {
      let k = bulb(i * 7 + b.s * 131, t, 0.16)
      // the lure: a wave of light running down the strings to the door, waking even the dead bulbs as it passes
      if (luring) k = Math.max(k, 0) + 4.5 * lureAt(b.p.z, now, OUT_Z + 2, TENT_R)
      // one string has something running along it
      if (b.s === 5) k = 0.25 + 3.5 * Math.pow(Math.max(0, Math.sin(b.i * 0.45 - t * 6)), 18)
      // the outro: string by string they sputter and go out as you come out past them, nearest the tent
      // first; a few strings hang on to the end, low and warm
      if (o > 0.45) {
        const h = ((b.s * 7919) % 13) / 13
        if (h < 0.22) k *= 0.55 + 0.1 * Math.sin(t * 3 + b.s)
        else {
          const dieAt = 0.5 + ((b.p.z - TENT_R) / (AVENUE_END - TENT_R)) * 0.25 + h * 0.15 + ((i * 37) % 11) * 0.002
          if (o > dieAt) k = 0
          else if (o > dieAt - 0.07) k *= Math.sin(t * 41 + i) > 0.2 ? 1.4 : 0.05
        }
      }
      // a dead bulb is still glass: it holds a dull glint of the moon and the door, never pure black
      // the string just past the lens stays crisp: bright enough to read as lit glass, not to bloom into discs
      k = Math.max(k * L * (b.s === res.nearIdx ? 1.05 : 4.2), 0.02)
      // a hot core blooms near-white; the warmth is in the halo
      m.setColorAt(i, col.copy(tints[b.s % tints.length] ?? core).multiplyScalar(k))
    })
    m.instanceColor.needsUpdate = true
  })
  const avenueZ = (TENT_R + AVENUE_END) / 2 + 4
  return (
    <group>
      {res.reflector ? (
        <primitive object={res.reflector} position={[0, GROUND_Y, avenueZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />
      ) : (
        <mesh geometry={res.ground} material={res.groundMat} position={[0, GROUND_Y, avenueZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />
      )}
      <mesh geometry={res.wire} material={res.wireMat} />
      <mesh geometry={res.poleGeo} material={res.poleMat} />
      <instancedMesh ref={ref} args={[res.bulbGeo, res.bulbMat, res.bulbs.length]} frustumCulled={false} />
      <instancedMesh ref={refl} args={[res.reflGeo, res.reflMat, res.bulbs.length]} frustumCulled={false} renderOrder={1} userData={NO_MIRROR} />
      {/* one real light stands for all the bulbs (the GPU budget is a hard light count): high over the middle of
          the avenue, where it pools on the dirt and catches the banners and the props either side */}
      <pointLight layers={OUTSIDE_LIGHT} position={[0, GROUND_Y + POLE_H + 3, POLE_Z[4]]} color={PAL.lightHalo} intensity={260} distance={44} decay={2} />
    </group>
  )
}

/**
 * Two pairs of performers and a pair of word banners, set back between the poles and angled to the
 * camera: from the start of the walk they frame the avenue in depth, whole, never cut by the screen edge.
 */
const BANNERS: { art?: number; title: string; sub: string; side: -1 | 1; z: number; x: number }[] = [
  { art: 0, title: 'THE RINGMASTER', sub: 'he never left', side: -1, z: (POLE_Z[4] + POLE_Z[5]) / 2, x: 9.6 },
  { art: 1, title: 'THE MAN WHO', sub: 'laughed too long', side: 1, z: (POLE_Z[4] + POLE_Z[5]) / 2, x: 9.6 },
  { art: 2, title: 'THE TWO-FACED', sub: 'both of them smile', side: -1, z: (POLE_Z[3] + POLE_Z[4]) / 2, x: 10.6 },
  { art: 3, title: 'THE VANISHING MAN', sub: 'see him go', side: 1, z: (POLE_Z[3] + POLE_Z[4]) / 2, x: 10.6 },
  { title: 'NO ONE', sub: 'leaves early', side: -1, z: (POLE_Z[1] + POLE_Z[2]) / 2, x: 10.6 },
  { title: 'SEE IT', sub: 'to believe it', side: 1, z: (POLE_Z[1] + POLE_Z[2]) / 2, x: 10.6 },
]

/** A sideshow banner painted on canvas: a dark ground, the performer, a worn frame and hand lettering. */
function paintBanner(art: HTMLImageElement | null, title: string, sub: string) {
  const W = 768
  const H = 1100
  // painted at 1.5x (laid out in the 768-wide units below): the art behind it is 2048 tall, and the camera passes
  // close enough on its way to the door to show the difference
  const K = 1.5
  const c = document.createElement('canvas')
  c.width = W * K
  c.height = H * K
  const x = c.getContext('2d')!
  x.imageSmoothingQuality = 'high'
  const draw = () => {
    x.setTransform(K, 0, 0, K, 0, 0)
    const rnd = mulberry(title.length * 31 + sub.length)
    const g = x.createRadialGradient(W / 2, H * 0.45, 40, W / 2, H * 0.5, H * 0.65)
    g.addColorStop(0, shade(PAL.canvasA, 0.85))
    g.addColorStop(0.55, shade(PAL.canvasA, 0.35))
    g.addColorStop(1, PAL.bg)
    x.fillStyle = g
    x.fillRect(0, 0, W, H)
    // painted rays behind the figure, as on old sideshow banners
    x.save()
    x.translate(W / 2, H * 0.48)
    for (let i = 0; i < 18; i++) {
      x.rotate((Math.PI * 2) / 18)
      x.fillStyle = rgba(PAL.text, 0.05)
      x.beginPath()
      x.moveTo(0, 0)
      x.lineTo(-40, -H)
      x.lineTo(40, -H)
      x.fill()
    }
    x.restore()
    if (art) {
      const h = H * 0.68
      const w = (art.width / art.height) * h
      x.drawImage(art, (W - w) / 2, H * 0.15, w, h)
    } else {
      // an eye that watches: the text banners' only picture
      x.fillStyle = PAL.text
      x.beginPath()
      x.ellipse(W / 2, H * 0.48, 220, 110, 0, 0, Math.PI * 2)
      x.fill()
      x.fillStyle = PAL.signal
      x.beginPath()
      x.arc(W / 2, H * 0.48, 80, 0, Math.PI * 2)
      x.fill()
      x.fillStyle = PAL.bg
      x.beginPath()
      x.arc(W / 2, H * 0.48, 34, 0, Math.PI * 2)
      x.fill()
    }
    // the frame: bone, with a rule of worn metal leaf
    x.strokeStyle = mix(PAL.text, PAL.metal, 0.3)
    x.lineWidth = 34
    x.strokeRect(17, 17, W - 34, H - 34)
    x.strokeStyle = PAL.metal
    x.lineWidth = 5
    x.strokeRect(44, 44, W - 88, H - 88)
    // lettering, painted by hand
    x.textAlign = 'center'
    x.fillStyle = PAL.text
    x.font = '92px "Pirata One", Georgia, serif'
    x.fillText(title, W / 2, 150)
    x.fillStyle = PAL.hot
    x.font = '64px "DM Sans Variable", system-ui, sans-serif'
    x.fillText(sub, W / 2, H - 90)
    // age: cracks, water marks, a torn corner
    for (let i = 0; i < 60; i++) {
      x.strokeStyle = rgba(PAL.bg, 0.3)
      x.lineWidth = 1 + rnd() * 2
      x.beginPath()
      const sx = rnd() * W
      const sy = rnd() * H
      x.moveTo(sx, sy)
      x.lineTo(sx + (rnd() - 0.5) * 120, sy + (rnd() - 0.5) * 120)
      x.stroke()
    }
    for (let i = 0; i < 8; i++) {
      const cx = rnd() * W
      const cy = rnd() * H
      const rr = 50 + rnd() * 150
      const s = x.createRadialGradient(cx, cy, rr * 0.6, cx, cy, rr)
      s.addColorStop(0, rgba(PAL.surface, 0.12))
      s.addColorStop(0.9, rgba(shade(PAL.surface, 1.2), 0.32))
      s.addColorStop(1, rgba(shade(PAL.surface, 1.2), 0))
      x.fillStyle = s
      x.beginPath()
      x.arc(cx, cy, rr, 0, Math.PI * 2)
      x.fill()
    }
    x.globalCompositeOperation = 'destination-out'
    x.beginPath()
    x.moveTo(W, H)
    x.lineTo(W - 90 - rnd() * 60, H)
    x.lineTo(W - 40, H - 40)
    x.lineTo(W, H - 120 - rnd() * 60)
    x.fill()
    x.globalCompositeOperation = 'source-over'
  }
  draw()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = aniso(8)
  // the lettering needs its fonts: paint again once they are in
  document.fonts?.ready.then(() => {
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.clearRect(0, 0, c.width, c.height)
    draw()
    t.needsUpdate = true
  })
  return t
}

/** Painted sideshow banners on their poles down both sides of the midway, moving in the wind. */
export function SideshowBanners() {
  const arts = useLoader(THREE.TextureLoader, ghostTextures())
  const res = useDisposable(() => {
    const geo = new THREE.PlaneGeometry(3.2, 4.6, 8, 12)
    const mats = BANNERS.map((b) => {
      const map = paintBanner(b.art !== undefined ? (arts[b.art].image as HTMLImageElement) : null, b.title, b.sub)
      return windy(new THREE.MeshStandardMaterial({ map, roughness: 0.92, alphaTest: 0.5, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.2 }), 0.12, 0.7)
    })
    const bar = new THREE.CylinderGeometry(0.05, 0.05, 3.6, 6).rotateZ(Math.PI / 2)
    const barMat = new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.8 })
    return { geo, mats, bar, barMat }
  })
  return (
    <group>
      {BANNERS.map((b, i) => (
        <group key={i} position={[b.side * b.x, GROUND_Y + 3.4, b.z]} rotation={[0, -b.side * 0.42, 0]}>
          <mesh geometry={res.geo} material={res.mats[i]} />
          <mesh geometry={res.bar} material={res.barMat} position={[0, 2.35, 0]} />
        </group>
      ))}
    </group>
  )
}

const moonFrag = /* glsl */ `
  varying vec2 vUv;
  ${NOISE}
  void main() {
    vec2 p = vUv - 0.5;
    float d = length(p);
    // a low moon behind thin cloud: a hot disc, its mottling, and a wide cold halo
    float disc = smoothstep(0.095, 0.085, d);
    float mott = 0.85 + 0.15 * vnoise(p * 40.0);
    float halo = exp(-d * 9.0) * 0.35 + exp(-d * 22.0) * 0.4;
    vec3 col = ${v3(mix(PAL.fill, PAL.lightCore, 0.5), 1, true)} * disc * mott * 1.25 + ${v3(PAL.fill, 0.55, true)} * halo;
    float a = clamp(disc + halo, 0.0, 1.0);
    gl_FragColor = vec4(col, a);
  }
`

const skyFrag = /* glsl */ `
  varying vec3 vW;
  ${NOISE}
  void main() {
    vec3 d = normalize(vW - cameraPosition);
    // the fairground's own glow low on the horizon, cold night above, and thin cloud catching the moon
    float h = d.y;
    vec3 col = mix(${v3(mix(PAL.fill, PAL.lightHalo, 0.35), 0.03, true)}, ${v3(PAL.bg, 1)}, smoothstep(-0.02, 0.45, h));
    float cloud = smoothstep(0.45, 0.8, vnoise(vec2(atan(d.x, d.z) * 6.0, h * 14.0)) * 0.7 + vnoise(vec2(atan(d.x, d.z) * 17.0, h * 40.0)) * 0.3);
    col += ${v3(PAL.fill, 0.012, true)} * cloud * smoothstep(0.02, 0.2, h) * smoothstep(0.7, 0.2, h);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** The sky: a low moon behind the tent and a handful of cold stars over a faint horizon glow. */
export function NightSky() {
  const sky = useRef<THREE.Mesh>(null)
  const moonLight = useRef<THREE.DirectionalLight>(null)
  useFrame(({ camera }) => {
    sky.current?.position.copy(camera.position)
    if (moonLight.current) moonLight.current.intensity = 0.16 * outsideFade(camera)
  })
  const res = useDisposable(() => {
    const skyGeo = new THREE.SphereGeometry(560, 32, 16)
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    })
    const moon = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: moonFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    const plane = new THREE.PlaneGeometry(220, 220)
    const rnd = mulberry(7)
    const pts = new Float32Array(600 * 3)
    for (let i = 0; i < 600; i++) {
      const a = rnd() * Math.PI * 2
      const e = 0.15 + rnd() * 1.2
      pts.set([Math.sin(a) * Math.cos(e) * 600, Math.sin(e) * 600, Math.cos(a) * Math.cos(e) * 600], i * 3)
    }
    const stars = new THREE.BufferGeometry()
    stars.setAttribute('position', new THREE.BufferAttribute(pts, 3))
    const starMat = new THREE.PointsMaterial({ color: PAL.fill, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.55, fog: false })
    return { moon, plane, stars, starMat, skyGeo, skyMat }
  })
  return (
    <group>
      <mesh ref={sky} geometry={res.skyGeo} material={res.skyMat} renderOrder={-10} frustumCulled={false} />
      <mesh geometry={res.plane} material={res.moon} position={MOON_POS} rotation={[0, -0.55, 0]} scale={0.85} renderOrder={-1} />
      <points geometry={res.stars} material={res.starMat} />
      {/* the moon's light on the outside of the tent and the midway: the only fill */}
      <directionalLight ref={moonLight} layers={OUTSIDE_LIGHT} position={MOON_POS} color={PAL.fill} intensity={0.16} />
    </group>
  )
}

const fogFrag = /* glsl */ `
  uniform float uTime;
  uniform float uK;
  varying vec2 vUv;
  varying vec3 vW;
  ${NOISE}
  void main() {
    vec2 p = vW.xz * 0.06 + vec2(uTime * 0.03, -uTime * 0.02);
    float n = vnoise(p) * 0.6 + vnoise(p * 2.3 + 4.0) * 0.4;
    float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
    float a = smoothstep(0.35, 0.85, n) * edge * uK;
    gl_FragColor = vec4(${v3(PAL.fill, 0.62, true)} * a, a);
  }
`

/** Ground fog lying along the midway, thick enough to swallow the bottoms of things. */
export function MidwayFog({ layers }: { layers: number }) {
  const res = useDisposable(() => {
    const geo = new THREE.PlaneGeometry(70, 130).rotateX(-Math.PI / 2)
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: fogFrag,
      uniforms: { uTime: { value: 0 }, uK: { value: 0.1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    return { geo, mat }
  })
  useFrame(({ clock }) => {
    res.mat.uniforms.uTime.value = clock.elapsedTime
    res.mat.uniforms.uK.value = 0.09 * (0.4 + 0.6 * stage.lights) * (1 + 1.3 * show.beat.outro)
  })
  return (
    <group position={[0, GROUND_Y, (TENT_R + AVENUE_END) / 2 + 6]}>
      {Array.from({ length: layers }, (_, i) => (
        <mesh key={i} geometry={res.geo} material={res.mat} position={[0, 0.35 + i * 0.55, 0]} renderOrder={6} />
      ))}
    </group>
  )
}

/** "COME BACK": a painted board by the path, only there when the night is over. */
export function ComeBackBoard() {
  const res = useDisposable(() => {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 640
    const x = c.getContext('2d')!
    const draw = () => {
      const rnd = mulberry(1927)
      // painted on a length of the curtain's velvet: its folds, a darker hem, a worn metal frame
      x.fillStyle = PAL.curtain
      x.fillRect(0, 0, 1024, 640)
      for (let i = 0; i < 26; i++) {
        const fx = i * 40 + rnd() * 20
        const g = x.createLinearGradient(fx, 0, fx + 40, 0)
        g.addColorStop(0, rgba(PAL.bg, 0))
        g.addColorStop(0.5, rgba(PAL.bg, 0.22 + rnd() * 0.18))
        g.addColorStop(1, rgba(PAL.bg, 0))
        x.fillStyle = g
        x.fillRect(fx, 0, 40, 640)
      }
      const vg = x.createRadialGradient(512, 320, 120, 512, 320, 620)
      vg.addColorStop(0, rgba(PAL.bg, 0))
      vg.addColorStop(1, rgba(PAL.bg, 0.6))
      x.fillStyle = vg
      x.fillRect(0, 0, 1024, 640)
      x.strokeStyle = PAL.metal
      x.lineWidth = 16
      x.strokeRect(20, 20, 984, 600)
      x.strokeStyle = rgba(PAL.text, 0.55)
      x.lineWidth = 3
      x.strokeRect(44, 44, 936, 552)
      x.textAlign = 'center'
      x.fillStyle = PAL.text
      x.font = '120px "Pirata One", Georgia, serif'
      x.fillText('JANUARY 8 · 9 · 10', 512, 250)
      // COME BACK in the loud accent, outlined in the lettering colour so it holds on the velvet
      x.font = '188px "Pirata One", Georgia, serif'
      x.lineJoin = 'round'
      x.strokeStyle = PAL.text
      x.lineWidth = 10
      x.strokeText('COME BACK.', 512, 480)
      x.fillStyle = PAL.hot
      x.fillText('COME BACK.', 512, 480)
      for (let i = 0; i < 140; i++) {
        x.fillStyle = rgba(PAL.bg, 0.6)
        x.fillRect(rnd() * 1024, rnd() * 640, 2 + rnd() * 10, 1 + rnd() * 5)
      }
    }
    draw()
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    document.fonts?.ready.then(() => {
      draw()
      map.needsUpdate = true
    })
    const mat = weathered(new THREE.MeshStandardMaterial({ map, roughness: 0.85, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.1, transparent: true, opacity: 0 }), { scale: 0.4, mottle: 0.3 })
    const geo = new THREE.PlaneGeometry(4.4, 2.75)
    // the board has a body: a wooden backing a hand's depth thick, posts, a crossbar, a lamp on a gooseneck
    const back = new THREE.BoxGeometry(4.62, 2.97, 0.14)
    const post = new THREE.CylinderGeometry(0.08, 0.1, 3.4, 8)
    const postMat = weathered(new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.85, transparent: true, opacity: 0 }), { scale: 0.5, mottle: 0.4 })
    const arm = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, -0.05), new THREE.Vector3(0, 0.55, 0.05), new THREE.Vector3(0, 0.75, 0.5), new THREE.Vector3(0, 0.6, 0.85)]), 12, 0.03, 5, false)
    const hood = new THREE.ConeGeometry(0.22, 0.26, 12, 1, true)
    const metalMat = new THREE.MeshStandardMaterial({ color: PAL.metal, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0 })
    const bulbGeo = new THREE.SphereGeometry(0.07, 8, 6)
    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PAL.lightCore).multiplyScalar(3), toneMapped: false, transparent: true, opacity: 0 })
    // the lamp's throw on the board's face: a soft warm fan from the top edge (additive, no extra light)
    const throwGeo = new THREE.PlaneGeometry(4.4, 2.75)
    const throwMat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float uK; varying vec2 vUv;
        void main(){
          vec2 p = vec2((vUv.x - 0.5) * 1.6, 1.05 - vUv.y);
          float a = exp(-dot(p, p) * 2.2) * uK;
          gl_FragColor = vec4(${v3(PAL.lightHalo, 1, true)} * a, 1.0);
        }`,
      uniforms: { uK: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    return { mat, geo, back, post, postMat, arm, hood, metalMat, bulbGeo, bulbMat, throwGeo, throwMat }
  })
  const g = useRef<THREE.Group>(null)
  const portrait = useThree((s) => s.size.width < s.size.height)
  useFrame(({ clock }) => {
    const k = THREE.MathUtils.smoothstep(show.beat.outro, 0.7, 0.92)
    res.mat.opacity = k
    for (const m of [res.postMat, res.metalMat, res.bulbMat]) m.opacity = k
    if (g.current) g.current.visible = k > 0.001
    // the lamp's old filament: steady, with now and then a dip
    const buzz = Math.sin(clock.elapsedTime * 37) > 0.97 ? 0.6 : 1
    res.throwMat.uniforms.uK.value = 0.18 * k * buzz
    // (no real light: a light switched on mid-show would change every lit material's light count)
    res.mat.emissiveIntensity = (0.06 + 0.1 * buzz) * k
  })
  // in the foreground, left of the path, turned to face you; a phone has it nearer the middle and smaller
  const pos: [number, number, number] = portrait ? [-0.6, GROUND_Y, TENT_R + 34] : [-4.6, GROUND_Y, TENT_R + 35]
  const rot = portrait ? 0.15 : 0.38
  const sc = portrait ? 0.62 : 1
  return (
    <>
      <group ref={g} position={pos} rotation={[0, rot, 0]} scale={sc} visible={false}>
        <group position={[0, 2.75, 0]} rotation={[0, 0, -0.035]}>
          <mesh geometry={res.back} material={res.postMat} position={[0, 0, -0.08]} />
          <mesh geometry={res.geo} material={res.mat} />
          <mesh geometry={res.throwGeo} material={res.throwMat} position={[0, 0, 0.01]} renderOrder={3} />
          <group position={[0, 1.48, 0]}>
            <mesh geometry={res.arm} material={res.metalMat} />
            <mesh geometry={res.hood} material={res.metalMat} position={[0, 0.62, 0.85]} rotation={[-0.5, 0, 0]} />
            <mesh geometry={res.bulbGeo} material={res.bulbMat} position={[0, 0.54, 0.86]} />
          </group>
        </group>
        {[-1.8, 1.8].map((x) => (
          <mesh key={x} geometry={res.post} material={res.postMat} position={[x, 1.7, -0.16]} />
        ))}
      </group>
    </>
  )
}
