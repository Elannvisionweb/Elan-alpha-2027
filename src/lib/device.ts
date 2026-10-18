export type Quality = 'high' | 'medium' | 'low'

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

let gpuName = ''

export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null
    if (!gl) return false
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    gpuName = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

/** Integrated / mobile GPUs: worth starting one tier lower. */
function isModestGpu() {
  return /intel|uhd|iris|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic/i.test(gpuName)
}

export function isCoarsePointer(): boolean {
  return window.matchMedia('(pointer: coarse)').matches
}

/** Pick an initial rendering tier; PerformanceMonitor can still lower it at runtime. */
export function detectQuality(): Quality {
  const forced = new URLSearchParams(location.search).get('quality')
  if (forced === 'high' || forced === 'medium' || forced === 'low') return forced
  const w = window.innerWidth
  const cores = navigator.hardwareConcurrency || 4
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  if (w < 768 || isCoarsePointer()) return 'low'
  if (w < 1200 || cores <= 4 || mem <= 4 || isModestGpu()) return 'medium'
  return 'high'
}

/**
 * Rendering tiers. Practical lights = candles, chandelier and lantern light sources.
 */
export const qualitySettings: Record<Quality, { dpr: [number, number]; dust: number; post: boolean; fog: boolean; shadows: boolean; practical: boolean }> = {
  // shadows: one 1024² shadow-casting key light; other tiers use painted contact shadows
  high: { dpr: [0.9, 1.5], dust: 600, post: true, fog: true, shadows: true, practical: true },
  medium: { dpr: [0.75, 1.1], dust: 340, post: true, fog: true, shadows: false, practical: false },
  low: { dpr: [0.65, 1], dust: 140, post: false, fog: false, shadows: false, practical: false },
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
