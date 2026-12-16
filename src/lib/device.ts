export type Quality = 'high' | 'medium' | 'low'

let reducedQuery: MediaQueryList | null = null
/** Cached: several components ask every frame, and matchMedia is not free */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  reducedQuery ??= window.matchMedia('(prefers-reduced-motion: reduce)')
  return reducedQuery.matches
}

let gpuName = ''
let probed = false
let webglOk = false

/**
 * Whether WebGL works here (and the GPU's name, for the tiers). Probed once per visit: each probe creates a
 * throwaway context, ~200 ms of main thread on a desktop and more on a phone, and both the tier and the home page ask.
 */
let software = false
/**
 * Any WebGL at all (the campus map needs nothing more: slow beats "map unavailable"). The probe also notes a
 * software renderer (SwiftShader, llvmpipe, Microsoft Basic Render: no GPU, or a blocklisted one): the browser says
 * so through failIfMajorPerformanceCaveat, and the renderer's name says it where that flag is not honoured.
 */
export function hasWebGL(): boolean {
  if (probed) return webglOk
  probed = true
  try {
    const get = (attrs?: WebGLContextAttributes) => {
      const c = document.createElement('canvas')
      return (c.getContext('webgl2', attrs) || c.getContext('webgl', attrs)) as WebGLRenderingContext | null
    }
    let gl = get({ failIfMajorPerformanceCaveat: true })
    if (!gl) {
      gl = get()
      if (!gl) return false
      software = true
    }
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    gpuName = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    if (/swiftshader|llvmpipe|softpipe|microsoft basic render|software/i.test(gpuName)) software = true
    webglOk = true
    return true
  } catch {
    return false
  }
}

/**
 * WebGL with a GPU behind it, enough for the landing's stage. A software renderer draws that stage at 1-2 fps
 * after a ~20 s warm-up (measured with SwiftShader), so it gets the static stage instead, and never downloads the
 * 3D chunk or its models.
 */
export function hasFastWebGL(): boolean {
  return hasWebGL() && !software
}

/** Integrated / mobile GPUs: worth starting one tier lower. */
function isModestGpu() {
  return /intel|uhd|iris|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic/i.test(gpuName)
}
/** The weakest: older Intel UHD/HD graphics, software renderers. These get the light tier. */
function isWeakGpu() {
  return /uhd|intel\(r\) hd|hd graphics|swiftshader|llvmpipe|microsoft basic|mali-[gt][0-9]{2}\b|adreno \(tm\) [1-5]/i.test(gpuName)
}

export function isCoarsePointer(): boolean {
  return window.matchMedia('(pointer: coarse)').matches
}

let compact: boolean | null = null
/**
 * Phones and tablets, and the low tier (integrated laptop GPUs, 4-core or 4 GB machines): their screens never show a
 * 2048² ground map's detail at the resolution they render, and their GPUs share a small memory budget with the whole
 * browser (iOS reloads a tab that takes too much), so they get the 1k / half-size cuts of the big maps
 * (scripts/ground-1k.mjs, scripts/compact-textures.mjs): ~560 -> ~330 MB of textures on the landing.
 * Decided once per page load: the answer is part of useLoader's cache keys, and a resize changing it mid-show would
 * suspend the stage and load everything again.
 */
export function compactTextures(): boolean {
  compact ??= window.innerWidth < 768 || isCoarsePointer() || detectQuality() === 'low'
  return compact
}
/** a file texture's compact cut where this device takes them (see compactTextures) */
export const compactUrl = (url: string) => (compactTextures() ? url.replace(/\.webp$/, '-half.webp') : url)

/** Pick an initial rendering tier; PerformanceMonitor can still lower it at runtime. */
export function detectQuality(): Quality {
  const forced = new URLSearchParams(location.search).get('quality')
  if (forced === 'high' || forced === 'medium' || forced === 'low') return forced
  // the GPU's name comes from a throwaway context: read it once, whoever asks first
  if (!probed) hasWebGL()
  const w = window.innerWidth
  const cores = navigator.hardwareConcurrency || 4
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  if (w < 768 || isCoarsePointer()) return 'low'
  if (isWeakGpu() || cores <= 4 || mem <= 4) return 'low'
  if (w < 1200 || isModestGpu()) return 'medium'
  return 'high'
}

/**
 * Rendering tiers. Practical lights = candles, chandelier and lantern light sources.
 * `dpr` is [lowest the runtime tuner may go, highest it may reach]. The floor stays at or above 1,
 * because going below the layout's own resolution is what makes a canvas look pixelated.
 * `stageDpr` is the same for the landing's stage (other canvases, the campus map, keep `dpr`). Its ground runs a
 * lean shader and Sharpen + bloom run on every tier, so it stays crisp; low may dip to 0.85 because an Intel
 * UHD at 1707x950 costs ~15ms there against ~20ms at 1.0, and 60fps needs under 16.7ms. High supersamples
 * (up to 1.34x the screen's density, at most 2): thin wires, spokes and bulb strings stop shimmering.
 * `pixels` is the megapixel budget the stage starts at. Low starts at 1.1 MP (an integrated GPU at 1440x900 begins
 * at ~0.92x instead of 1.0x, so its first seconds are not spent dropping frames) and climbs when there is room.
 * Every tier starts as close to the screen's native density as the budget allows, and the
 * runtime tuner climbs on towards native whenever the GPU has frame time to spare.
 */
export const qualitySettings: Record<Quality, { dpr: [number, number]; stageDpr: [number, number]; pixels: number; dust: number; post: boolean; fog: boolean; shadows: boolean; practical: boolean; reflect: boolean; seatStep: number; shafts: number }> = {
  // shadows: one 2048² shadow-casting key light; other tiers use painted contact shadows
  high: { dpr: [1, 1.75], stageDpr: [1, 2], pixels: 5, dust: 500, post: true, fog: true, shadows: true, practical: true, reflect: true, seatStep: 1, shafts: 5 },
  medium: { dpr: [0.85, 1.35], stageDpr: [1, 1.5], pixels: 2.2, dust: 300, post: true, fog: true, shadows: false, practical: false, reflect: false, seatStep: 1.2, shafts: 2 },
  low: { dpr: [0.8, 1.2], stageDpr: [0.85, 1.5], pixels: 1.1, dust: 140, post: true, fog: false, shadows: false, practical: false, reflect: false, seatStep: 1.7, shafts: 0 },
}

const INTRO_KEY = 'elan-intro-seen-v1'
export function introSeen(): boolean {
  try {
    return localStorage.getItem(INTRO_KEY) === '1'
  } catch {
    return false
  }
}
export function markIntroSeen() {
  try {
    localStorage.setItem(INTRO_KEY, '1')
  } catch {
    /* storage may be blocked — harmless */
  }
}
