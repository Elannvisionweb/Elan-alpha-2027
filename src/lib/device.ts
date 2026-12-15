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
export function hasWebGL(): boolean {
  if (probed) return webglOk
  probed = true
  try {
    const canvas = document.createElement('canvas')
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null
    if (!gl) return false
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    gpuName = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    webglOk = true
    return true
  } catch {
    return false
  }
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

/**
 * Phones and tablets: their screens never show a 2048² ground map's detail, and their GPUs share a small memory
 * budget with the whole browser (iOS reloads a tab that takes too much), so they get the 1k cut of the big maps.
 */
export function compactTextures(): boolean {
  return window.innerWidth < 768 || isCoarsePointer()
}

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
 * `pixels` is the megapixel budget the stage starts at, chosen to hold about 30fps on that tier.
 * Every tier starts as close to the screen's native density as the budget allows, and the
 * runtime tuner climbs on towards native whenever the GPU has frame time to spare.
 */
export const qualitySettings: Record<Quality, { dpr: [number, number]; stageDpr: [number, number]; pixels: number; dust: number; post: boolean; fog: boolean; shadows: boolean; practical: boolean; reflect: boolean; seatStep: number; shafts: number }> = {
  // shadows: one 2048² shadow-casting key light; other tiers use painted contact shadows
  high: { dpr: [1, 1.75], stageDpr: [1, 2], pixels: 5, dust: 500, post: true, fog: true, shadows: true, practical: true, reflect: true, seatStep: 1, shafts: 5 },
  medium: { dpr: [0.85, 1.35], stageDpr: [1, 1.5], pixels: 2.2, dust: 300, post: true, fog: true, shadows: false, practical: false, reflect: false, seatStep: 1.2, shafts: 2 },
  low: { dpr: [0.8, 1.2], stageDpr: [0.85, 1.5], pixels: 1.7, dust: 140, post: true, fog: false, shadows: false, practical: false, reflect: false, seatStep: 1.7, shafts: 0 },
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
