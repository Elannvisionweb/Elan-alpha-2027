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
  // AMD's laptop graphics (Ryzen "Radeon(TM) Graphics", Vega) are integrated too: matched by neither list they
  // went to the high tier, ~10 fps on a GPU of that class
  return /intel|uhd|iris|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|microsoft basic|radeon\(tm\) graphics|radeon vega|vega \d/i.test(gpuName)
}
/** The weakest: older Intel UHD/HD graphics, software renderers. These get the light tier. */
function isWeakGpu() {
  return /uhd|intel\(r\) hd|hd graphics|swiftshader|llvmpipe|microsoft basic|mali-[gt][0-9]{2}\b|adreno \(tm\) [1-5]|radeon\(tm\) vega|vega [3-8]\b|radeon r[2-7]/i.test(gpuName)
}

export function isCoarsePointer(): boolean {
  return window.matchMedia('(pointer: coarse)').matches
}

/**
 * A line too slow for the 3D stage (~12 MB of code, models and textures on a phone): Save-Data, a 2G estimate from
 * NetInfo, or this visit's own downloads so far arriving at under ~300 KB/s (Safari has no NetInfo, so the page
 * measures itself). Measured on a slow-4G phone, the stage took 46 s to show and then fell back to the flat one anyway;
 * the flat stage is ready in a few seconds. Cached files say nothing about the line and are left out. `?stage=3d|flat`
 * overrides.
 *
 * Only the time bytes are actually arriving counts (the union of each file's responseStart→responseEnd): on a phone
 * the gaps between waves of requests are the CPU parsing code, not the line, and counting them made fast 5G phones
 * look slow. NetInfo's "3g" is left to the measurement too: it is an RTT guess that a busy 5G cell can trip.
 */
let slow: boolean | null = null
export function slowLine(): boolean {
  if (slow !== null) return slow
  slow = measureSlow(300, 300 * 1024)
  if (slow) flatStage(`slow line at page start (${lastRate})`)
  return slow
}

/** the last measured rate, for the console note */
let lastRate = ''

/**
 * Every switch to the flat stage says why in the console, so a visitor's "the 3D did not load" can be traced
 * (DevTools > Console: "[ELAN] flat stage: ..."). It happens on some devices and some visits only, by design.
 */
export function flatStage(why: string) {
  console.info(`[ELAN] flat stage: ${why}`)
}

/** the GPU WebGL reports, for the console note */
export const gpuLabel = () => gpuName || 'unknown GPU'

/**
 * slowLine measured again, once the loader's own files are in (~2 MB with the 3D chunk): the first measure has only
 * the entry files (~200 KB) to go on. This one only gives up the 3D stage for a line that is hopeless for it: under
 * ~125 KB/s (~1 Mbps), where its ~8 MB would take over a minute. At the 300 KB/s first used here, ordinary mobile
 * data and busy Wi-Fi, which dip below that for a few seconds, got the flat stage on some visits and the 3D on others
 * (reported 2026-12-27), and the flat stage is a far plainer picture. Slower than the threshold but above this one,
 * the 3D stage takes longer to open, which the closed curtain covers.
 */
export function slowLineNow(): boolean {
  const s = measureSlow(125, 1024 * 1024)
  if (s) flatStage(`line too slow for the 3D stage's files (${lastRate})`)
  return s
}

/** under `rate` KB/s over at least `minBytes` of this visit's downloads (or Save-Data / 2G, or ?stage=flat) */
function measureSlow(rate: number, minBytes: number): boolean {
  let slow = false
  try {
    const forced = new URLSearchParams(location.search).get('stage')
    if (forced === '3d' || forced === 'flat') {
      lastRate = `?stage=${forced}`
      return (slow = forced === 'flat')
    }
    const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (c?.saveData || /^(slow-2g|2g)$/.test(c?.effectiveType ?? '')) {
      lastRate = c?.saveData ? 'Save-Data on' : `network type ${c?.effectiveType}`
      return (slow = true)
    }
    const net = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((e) => e.transferSize > 0 && e.responseEnd > 0)
    const bytes = net.reduce((a, e) => a + e.transferSize, 0)
    // too little to judge, or mostly served from the cache
    if (bytes < minBytes) return slow
    // time with at least one download in flight
    const spans = net.map((e) => [e.responseStart || e.startTime, e.responseEnd]).sort((x, y) => x[0] - y[0])
    let busy = 0
    let [from, to] = spans[0]
    for (const [s, e] of spans) {
      if (s > to) {
        busy += to - from
        from = s
        to = e
      } else to = Math.max(to, e)
    }
    busy += to - from
    // bytes per ms ≈ KB/s
    lastRate = `${Math.round(bytes / Math.max(busy, 1))} KB/s over ${Math.round(bytes / 1024)} KB`
    slow = busy > 0 && bytes / busy < rate
  } catch {
    // no measure: keep the stage
  }
  return slow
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

/**
 * The anisotropic filtering a texture gets on this device's tier: `want` on high, at most 8 on medium and 4 on low.
 * Each level is more texel reads per pixel on everything seen at an angle (ground, signs, canvas), and on an
 * integrated GPU or a phone that sampling is a large share of the frame; 4x keeps the floor's lines and the signs'
 * lettering readable at the angles the camera sees them (screenshots, 2026-12-20).
 */
let anisoCap = 0
export function aniso(want: number): number {
  anisoCap ||= { high: 16, medium: 8, low: 4 }[detectQuality()]
  return Math.min(want, anisoCap)
}

/** Pick an initial rendering tier; PerformanceMonitor can still lower it at runtime. */
export function detectQuality(): Quality {
  try {
    const forced = new URLSearchParams(location.search).get('quality')
    if (forced === 'high' || forced === 'medium' || forced === 'low') return forced
    const tier = pickQuality()
    // a device that could not hold its tier last time (StageScene: capTier) starts a tier lower
    const cap = tierCap()
    return cap && RANK[cap] < RANK[tier] ? cap : tier
  } catch {
    // a browser that throws while probing (a locked-down WebView): the light tier, never a crash at start-up
    return 'low'
  }
}

const RANK: Record<Quality, number> = { low: 0, medium: 1, high: 2 }
const CAP_KEY = 'elan-tier-cap-v1'
const CAP_DAYS = 7
function tierCap(): Quality | null {
  try {
    // "tier|when": a week, so one slow visit (a busy laptop, a background update) is not remembered for good
    const [v, at] = (localStorage.getItem(CAP_KEY) ?? '').split('|')
    if (Date.now() - Number(at) > CAP_DAYS * 864e5) return null
    return v === 'low' || v === 'medium' ? v : null
  } catch {
    return null
  }
}
/**
 * Remember that this device could not hold `from` (the stage was still dropping frames at its resolution floor on
 * the lean post chain), so the next visit starts at the tier below. The current visit keeps its tier: every
 * material and texture was built for it, and rebuilding them mid-show freezes the page for seconds.
 */
let capped = false
export function capTier(from: Quality, severe = false) {
  if (capped) return
  capped = true
  // severe: most frames still missing at the bottom of every step, so a tier down would not be enough either
  const to: Quality | null = from === 'low' ? null : severe || from === 'medium' ? 'low' : 'medium'
  if (!to) return
  try {
    localStorage.setItem(CAP_KEY, `${to}|${Date.now()}`)
  } catch {
    /* storage may be blocked: the next visit simply starts at the same tier */
  }
}

function pickQuality(): Quality {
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
 * lean shader and Sharpen + bloom run on every tier, so it stays crisp; every tier may dip to 0.85 because an Intel
 * UHD at 1707x950 costs ~15ms there against ~20ms at 1.0, and 60fps needs under 16.7ms (medium on a UHD 770 at
 * 1536x864 @1.25: 35-43 fps held at 1.0, 43-59 at 0.85; measured 2026-12-20). High supersamples
 * (up to 1.34x the screen's density, at most 2): thin wires, spokes and bulb strings stop shimmering.
 * `pixels` is the megapixel budget the stage starts at. Low starts at 1.1 MP (an integrated GPU at 1440x900 begins
 * at ~0.92x instead of 1.0x, so its first seconds are not spent dropping frames) and climbs when there is room.
 * Every tier starts as close to the screen's native density as the budget allows, and the
 * runtime tuner climbs on towards native whenever the GPU has frame time to spare.
 */
export const qualitySettings: Record<Quality, { dpr: [number, number]; stageDpr: [number, number]; pixels: number; dust: number; post: boolean; fog: boolean; shadows: boolean; practical: boolean; reflect: boolean; seatStep: number; shafts: number }> = {
  // shadows: one 2048² shadow-casting key light; other tiers use painted contact shadows
  high: { dpr: [1, 1.75], stageDpr: [0.85, 2], pixels: 5, dust: 500, post: true, fog: true, shadows: true, practical: true, reflect: true, seatStep: 1, shafts: 5 },
  medium: { dpr: [0.85, 1.35], stageDpr: [0.85, 1.5], pixels: 2.2, dust: 300, post: true, fog: true, shadows: false, practical: false, reflect: false, seatStep: 1.2, shafts: 2 },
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
