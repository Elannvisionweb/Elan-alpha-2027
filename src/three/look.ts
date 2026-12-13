import * as THREE from 'three'
import { PAL, mix, rgbOf, shade, type Palette } from '../lib/palette'

/**
 * Look-dev presets for the big top. `?look=before|uv|sodium` picks one for comparison; the
 * default is "moon" (chosen at look-dev). "before" is the original gilt stage. Every value the restyle touches lives here, so a
 * variant is one object and the scene code only reads `LOOK`.
 */
export interface Look {
  id: 'before' | 'moon' | 'uv' | 'sodium' | 'palette'
  bg: string
  fog: string
  fogDensity: number
  /** hemisphere sky / ground; intensity multiplier */
  hemi: [string, string, number]
  house: [string, number]
  /** cold counter light from behind and above the ring (0 = none) */
  moon: [string, number]
  keyTint: string[]
  rim: string[]
  washR: string
  under: [string, number]
  /** the two practical point lights over the ring and the aisle */
  practical: [string, string, number]
  env: number
  beams: string[]
  /** canvas gores: two stripe colours and a brightness multiplier */
  stripes: [string, string, number]
  drape: [string, string]
  groundFog: [string, string]
  motes: [number, number, number]
  /** hero surfaces (tier walls, dome) are painted, not gilded */
  paint: string
  paintAlt: string
  /** small trim: tarnished brass */
  trim: [string, number, number]
  deck: [string, number]
  /** the mirror-deck: tint, reflection strength, mirror amount */
  reflector: [string, number, number, number]
  /** how much the coloured washes keep in the close-ups (the follow-spot does the work) */
  washClose: number
  /** a cold light from high behind the ring, so the sawdust outside the follow-spot goes blue */
  ringFill: [string, number]
  /**
   * Each act's colour world, blended in as the camera arrives at the ring: the sky of the ambient light,
   * the fog, the light from under the carousel. Ringmaster, Clown, Jester, Magician.
   */
  acts: { ambient: string; fog: string; under: string; key?: string; haze?: string }[]
  wood: string
  carpet: string
  titleFace: [string, string, number]
  bloom: [number, number]
  grade: { sat: number; contrast: number; brightness: number; vignette: number }
  exposure: number
  agx: boolean
}

const before: Look = {
  id: 'before',
  bg: '#020102',
  fog: '#080305',
  fogDensity: 0.0105,
  hemi: ['#b08a78', '#260a0c', 1],
  house: ['#ffb070', 1],
  moon: ['#000000', 0],
  keyTint: ['#ffcf98', '#ffc0a8', '#ffd8c0', '#ffdcb0'],
  rim: ['#ff7a30', '#ff2030', '#a040ff', '#20ffb0'],
  washR: '#c8782c',
  under: ['#ffb060', 1],
  practical: ['#ffc890', '#ffbf80', 1],
  env: 0.26,
  beams: ['#ffd9a6', '#ffc68a', '#c79bff', '#ffc68a', '#ff8a70'],
  stripes: ['#7a0f16', '#3a0a10', 1],
  drape: ['#b82a30', '#ff5a48'],
  groundFog: ['#3a3438', '#5a1c1a'],
  motes: [1, 0.82, 0.56],
  paint: '',
  paintAlt: '',
  trim: ['', 1, 0.3],
  deck: ['', 1],
  reflector: ['#d8d2d4', 2.2, 0.42, 0.34],
  washClose: 1,
  ringFill: ['#000000', 0],
  acts: [],
  wood: '',
  carpet: '#58090f',
  titleFace: ['#a98a74', '#8a5a40', 0.42],
  bloom: [0.92, 0.38],
  grade: { sat: 0.04, contrast: 0.08, brightness: 0.02, vignette: 0.66 },
  exposure: 0.9,
  agx: false,
}

/** A: cold moonlight everywhere, warmth only in bulbs, the spot and the candy stripes. */
const moon: Look = {
  ...before,
  id: 'moon',
  bg: '#040306',
  fog: '#080b14',
  fogDensity: 0.0065,
  hemi: ['#7890c0', '#0c0a14', 0.12],
  house: ['#5a72a8', 0.12],
  moon: ['#a8c4ff', 0.9],
  keyTint: ['#fff0dc', '#fff0e0', '#f4eaff', '#eafff0'],
  rim: ['#ff2a1a', '#ff2030', '#8a3cff', '#5cffb0'],
  washR: '#8aa8ff',
  under: ['#6f8cff', 0.25],
  practical: ['#ffb45a', '#9db8ff', 0.55],
  env: 0.018,
  beams: ['#e6eeff', '#a8c4ff', '#c8d4ff', '#a8c4ff', '#ffe2c0'],
  stripes: ['#a3121f', '#cfc4b0', 0.62],
  drape: ['#9a1420', '#9ab4ff'],
  groundFog: ['#141c2a', '#0e1220'],
  motes: [0.72, 0.8, 1],
  paint: '#7c0d18',
  paintAlt: '#d8cdb8',
  trim: ['#5a4c30', 0.5, 0.62],
  deck: ['#1a1a20', 0.1],
  reflector: ['#2a2a34', 0.9, 0.3, 0.82],
  washClose: 0.4,
  ringFill: ['#7f9cff', 260],
  acts: [
    // burgundy velvet, violet haze and antique gold
    { ambient: '#7a3a68', fog: '#170816', under: '#ff8a34' },
    // candy red, bone and sick green
    { ambient: '#7a9a78', fog: '#0c140c', under: '#8cff3f' },
    // ultraviolet and magenta
    { ambient: '#7a44d8', fog: '#140a26', under: '#c040ff' },
    // absinthe, emerald and smoke
    { ambient: '#3f9a80', fog: '#06140f', under: '#20ffb0' },
  ],
  wood: '#2a1c22',
  carpet: '#3a050c',
  titleFace: ['#ece4d4', '#fff0dc', 1.1],
  bloom: [1.0, 0.55],
  grade: { sat: 0, contrast: 0.14, brightness: -0.01, vignette: 0.78 },
  exposure: 0.95,
  agx: true,
}

/** B: blacklight carnival. Ultraviolet fill, magenta and teal washes, absinthe trim. */
const uv: Look = {
  ...moon,
  id: 'uv',
  fog: '#0e0618',
  hemi: ['#6a3ccc', '#120620', 0.9],
  house: ['#5a2cff', 0.8],
  moon: ['#7a5cff', 2.0],
  keyTint: ['#fff4ea', '#ffeef4', '#f6eaff', '#eefff4'],
  rim: ['#ff1a5a', '#ff2030', '#b040ff', '#30ffd0'],
  washR: '#20c8c0',
  under: ['#b040ff', 0.6],
  practical: ['#ffb45a', '#7a2cff', 0.6],
  beams: ['#efe6ff', '#b07aff', '#ff4ab0', '#3cf0e0', '#ffe2c0'],
  stripes: ['#8a0c3a', '#2a1440', 0.75],
  drape: ['#6a0c3a', '#c040ff'],
  groundFog: ['#3a1c5a', '#1a3a40'],
  motes: [0.8, 0.6, 1],
  paint: '#1a0d28',
  paintAlt: '#3a0c50',
  trim: ['#3e6b5e', 0.5, 0.5],
  deck: ['#160d1e', 0.2],
  wood: '#1a1022',
  carpet: '#2a0420',
  titleFace: ['#f2ecff', '#c8a8ff', 1.1],
}

/** C: sodium sickness. Gaslight green fill, nauseous yellow-green bounce, blood red only on cloth. */
const sodium: Look = {
  ...moon,
  id: 'sodium',
  fog: '#060d0a',
  hemi: ['#3f9a8a', '#0b120e', 0.9],
  house: ['#3c9a70', 0.8],
  moon: ['#8cffc8', 1.4],
  keyTint: ['#fff2d8', '#fff0d8', '#f2ffe8', '#eaffd8'],
  rim: ['#ff3a1a', '#ff2030', '#7a2cff', '#8cff3f'],
  washR: '#2fd8b0',
  under: ['#8cff3f', 0.35],
  practical: ['#ffb45a', '#5cffb0', 0.6],
  beams: ['#e6ffe8', '#9cffc8', '#c8ff9c', '#5cffb0', '#ffe2c0'],
  stripes: ['#a3121f', '#b8b89a', 0.55],
  drape: ['#8a1420', '#ff5a40'],
  groundFog: ['#1e3a2c', '#2a3a14'],
  motes: [0.75, 1, 0.75],
  paint: '#3a0a0e',
  paintAlt: '#c8c4a8',
  trim: ['#3e6b5e', 0.5, 0.6],
  deck: ['#1c2420', 0.15],
  wood: '#1c1a14',
  carpet: '#300508',
  titleFace: ['#ece8d0', '#e8ffc0', 1.1],
}

/**
 * The pass-4 look: the moon look's light design, every colour taken from the active palette's roles
 * (src/lib/palette.ts). No tungsten, no brass: bulbs are lightCore/lightHalo, trim is metal.
 */
/**
 * The four acts' colour worlds on screen. The palette's own pairs (§3.3) give acts II and IV the same key
 * (interact), and in the Midway palette III's poison sits next to it; so on stage III leans to the moon
 * (aqua) and IV is violet all through, mixed from the moon and the signal. Every colour is still a role or a mix of two.
 */
export function actWorlds(p: Palette) {
  return [
    { key: p.acts[0].key, haze: p.acts[0].second },
    { key: p.acts[1].key, haze: p.acts[1].second },
    { key: mix(p.poison, p.fill, 0.45), haze: p.acts[2].second },
    { key: mix(p.fill, p.signal, 0.5), haze: shade(mix(p.fill, p.signal, 0.3), 0.85) },
  ]
}

export function fromPalette(p: Palette): Look {
  const worlds = actWorlds(p)
  const halo = rgbOf(p.lightHalo)
  const top = Math.max(...halo)
  return {
    ...moon,
    id: 'palette',
    bg: p.bg,
    fog: mix(p.bg, p.surface, 0.45),
    hemi: [p.fill, p.bg, 0.14],
    house: [mix(p.fill, p.signal, 0.4), 0.14],
    moon: [p.fill, 0.95],
    keyTint: worlds.map((a) => mix(p.lightCore, a.key, 0.1)),
    rim: worlds.map((a) => a.key),
    washR: p.fill,
    under: [p.signal, 0.3],
    practical: [p.lightHalo, p.fill, 0.55],
    beams: [p.lightCore, p.lightHalo, p.fill, p.halos[1], mix(p.lightCore, p.signal2, 0.25)],
    stripes: [p.canvasA, p.canvasB, 0.62],
    drape: [p.curtain, p.fill],
    groundFog: [mix(p.surface, p.fill, 0.1), p.surface],
    motes: halo.map((v) => 0.55 + 0.45 * (v / top)) as [number, number, number],
    paint: shade(p.canvasA, 0.8),
    paintAlt: p.canvasB,
    trim: [p.metal, 0.55, 0.5],
    ringFill: [p.fill, 260],
    acts: worlds.map((a) => ({
      ambient: shade(mix(a.key, a.haze, 0.3), 0.72),
      fog: mix(p.bg, mix(a.key, a.haze, 0.25), 0.16),
      under: a.key,
      key: a.key,
      haze: a.haze,
    })),
    wood: shade(p.surface, 1.05),
    carpet: shade(p.curtain, 0.55),
    // backlit: the faces read as a lit marquee panel on every tier, not grey card where the glow pass is light
    titleFace: [mix(p.text, p.lightCore, 0.5), p.lightCore, 1.05],
  }
}

const LOOKS = { before, moon, uv, sodium }

function pick(): Look {
  if (typeof location === 'undefined') return fromPalette(PAL)
  const id = new URLSearchParams(location.search).get('look') as keyof typeof LOOKS | null
  return (id && LOOKS[id]) || fromPalette(PAL)
}

export const LOOK = pick()
export const restyled = LOOK.id !== 'before'

/** Hue in degrees, saturation and value of a colour (sRGB). */
function hsv(c: THREE.Color) {
  const s = c.clone().convertLinearToSRGB()
  const max = Math.max(s.r, s.g, s.b)
  const min = Math.min(s.r, s.g, s.b)
  const d = max - min
  let h = 0
  if (d > 1e-5) {
    if (max === s.r) h = ((s.g - s.b) / d) % 6
    else if (max === s.g) h = (s.b - s.r) / d + 2
    else h = (s.r - s.g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h, s: max ? d / max : 0, v: max }
}

const done = new WeakSet<THREE.Material>()
const painted = new WeakSet<THREE.BufferGeometry>()

/** the roles a warm prop colour becomes: candy red to signal (velvet when dark), amber/yellow to interact (surface when dark), cream to text */
let ROLES: Record<'red' | 'redDark' | 'amber' | 'amberDark' | 'cream' | 'glow', THREE.Color> | null = null
function roles() {
  return (ROLES ??= {
    red: new THREE.Color(PAL.signal),
    redDark: new THREE.Color(PAL.curtain),
    amber: new THREE.Color(PAL.interact),
    amberDark: new THREE.Color(PAL.surface),
    cream: new THREE.Color(PAL.text),
    glow: new THREE.Color(PAL.lightHalo),
  })
}
const swap = new THREE.Color()

/**
 * If a colour is a warm design colour (red, amber, yellow, gold, cream), writes the palette role that
 * replaces it into `out`, at the original's brightness, and returns true. Greys, cold colours and
 * near-blacks are left alone.
 */
function warmToRole(c: THREE.Color, out: THREE.Color) {
  const { h, s, v } = hsv(c)
  if (v < 0.04) return false
  const red = h < 15 || h > 345
  const amber = h >= 15 && h <= 62
  if (!red && !amber) return false
  const r = roles()
  let role: THREE.Color
  if (red && s > 0.45) role = v > 0.35 ? r.red : r.redDark
  else if (amber && s > 0.4) role = v > 0.35 ? r.amber : r.amberDark
  else if (s > 0.12 && v > 0.55) role = r.cream
  else return false
  // keep the original's brightness (linear max channel)
  const k = Math.max(c.r, c.g, c.b) / Math.max(1e-4, role.r, role.g, role.b)
  out.copy(role).multiplyScalar(Math.min(k, 4))
  return true
}

/** warm vertex paint on props (carousel horses and the like) takes the palette's roles too */
function repaintVertexColors(geo: THREE.BufferGeometry) {
  if (painted.has(geo)) return
  painted.add(geo)
  const col = geo.getAttribute('color') as THREE.BufferAttribute | undefined
  if (!col || col.itemSize < 3) return
  const c = new THREE.Color()
  let changed = false
  for (let i = 0; i < col.count; i++) {
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i))
    if (!warmToRole(c, swap)) continue
    col.setXYZ(i, swap.r, swap.g, swap.b)
    changed = true
  }
  if (changed) col.needsUpdate = true
}
const box = new THREE.Box3()
const size = new THREE.Vector3()

/** a painted relief from the client's art: a colour map, alpha-tested, not a metal/gilt surface */
const isPainting = (m: THREE.Material) => {
  const s = m as THREE.MeshStandardMaterial
  return !!s.map && s.alphaTest > 0 && !s.metalnessMap
}
const clientArt = new WeakMap<THREE.Object3D, boolean>()
/**
 * Client art is never recoloured: anything under a `userData.lookSkip` ancestor, and every untextured
 * part that shares a parent with a painted relief (the jack-in-the-box's nose and eyes sit beside its
 * painted head; the tongue sits in its own group under it).
 */
function isClientArt(o: THREE.Object3D) {
  const known = clientArt.get(o)
  if (known !== undefined) return known
  let skip = false
  for (let p: THREE.Object3D | null = o; p && !skip; p = p.parent) {
    if (p.userData.lookSkip) skip = true
    else if (p !== o && p.children.some((c) => (c as THREE.Mesh).isMesh && [(c as THREE.Mesh).material].flat().some(isPainting))) skip = true
  }
  if (!skip) skip = [(o as THREE.Mesh).material].flat().some((m) => m && isPainting(m))
  clientArt.set(o, skip)
  return skip
}

/**
 * Walks the scene and takes the gilt out of it: big gold surfaces become painted wood in the
 * look's colours, small gold becomes tarnished brass, the mirror-deck becomes dull boards.
 * Figures with their own art (the cast, the clown, the signpost faces) are left alone:
 * anything with a colour map and no metalness map is skipped.
 */
export function restyleScene(root: THREE.Object3D) {
  if (!restyled) return
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || !mesh.material || o.userData.lookSkip || isClientArt(o)) return
    const vertexPainted = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).some((m) => m.vertexColors)
    if (vertexPainted && mesh.geometry?.getAttribute('color')) repaintVertexColors(mesh.geometry)
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (done.has(m)) continue
      const std = m as THREE.MeshStandardMaterial
      if (!std.isMeshStandardMaterial) {
        done.add(m)
        continue
      }
      if (std.map && !std.metalnessMap) {
        // walnut lacquer on the tier walls: a tinted map, no metal
        if (std.color && hsv(std.color).h < 40 && (std as THREE.MeshPhysicalMaterial).clearcoat > 0 && LOOK.wood) {
          std.color.set(LOOK.wood)
          ;(std as THREE.MeshPhysicalMaterial).clearcoat = 0
          std.roughness = 0.85
        }
        done.add(m)
        continue
      }
      const c = hsv(std.color)
      const metal = std.metalness >= 0.5
      if (std.metalnessMap) {
        // gold-inlaid marble deck and the carved frieze
        std.color.set(LOOK.deck[0] || '#ffffff')
        std.metalness = LOOK.deck[1]
        std.roughness = Math.max(std.roughness, 0.6)
        std.envMapIntensity = 0.4
      } else if (metal && c.h >= 18 && c.h <= 62 && c.s > 0.3) {
        box.setFromObject(mesh)
        box.getSize(size)
        const big = Math.max(size.x, size.y, size.z) > 6 && mesh.geometry.attributes.position.count > 200
        if (big && LOOK.paint) {
          std.color.set(LOOK.paint)
          std.metalness = 0
          std.roughness = 0.72
        } else {
          std.color.set(LOOK.trim[0])
          std.metalness = LOOK.trim[1]
          std.roughness = Math.max(std.roughness, LOOK.trim[2])
        }
        if (std.emissive) std.emissiveIntensity *= 0.3
      } else if ((std as THREE.MeshPhysicalMaterial).clearcoat > 0 && c.h < 20 && LOOK.paint) {
        // the lacquered red dome
        std.color.set(LOOK.paint)
        ;(std as THREE.MeshPhysicalMaterial).clearcoat = 0.25
        std.roughness = 0.6
      } else if (std.metalness >= 0.95 && c.v > 0.7) {
        // carousel mirrors: tarnished, darker
        std.color.set(shade(PAL.metal, 0.5))
        std.roughness = 0.25
        if (std.emissive) std.emissive.set('#000000')
      } else if (!metal && !std.map && warmToRole(std.color, swap)) {
        // painted props in candy red, mustard, cream: the palette's signal, interact and text
        std.color.copy(swap)
      }
      // a warm glow (tungsten, ember) on any untextured material becomes the palette's bulb halo
      if (std.emissive && !std.emissiveMap && std.emissiveIntensity > 0) {
        const e = hsv(std.emissive)
        if (e.v > 0.04 && e.s > 0.35 && (e.h < 62 || e.h > 345)) {
          const k = Math.max(std.emissive.r, std.emissive.g, std.emissive.b)
          const g = roles().glow
          std.emissive.copy(g).multiplyScalar(k / Math.max(1e-4, g.r, g.g, g.b))
        }
      }
      std.needsUpdate = true
      done.add(m)
    }
  })
}
