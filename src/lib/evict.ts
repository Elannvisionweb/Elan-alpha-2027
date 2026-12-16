import { isCoarsePointer } from './device'

/**
 * The landing's 3D caches (its models, textures and environment in R3F / drei's loader cache, and Explore's
 * pre-built props) stay in memory after leaving Home, so coming back is instant: ~38 MB of JS heap measured, plus
 * the decoded images the models hold outside it. On a phone or a 4 GB machine that is worth giving back when an
 * unrelated memory-heavy 3D page opens (the campus map adds ~85 MB of its own). Each module that fills a cache
 * registers how to empty it; the page that needs the room calls evictLanding(). Coming back to Home afterwards loads
 * from the HTTP cache again (a short wait on the stage, never an error).
 */
const evictors = new Set<() => void>()

export function onEvictLanding(fn: () => void) {
  evictors.add(fn)
}

export function evictLanding() {
  for (const fn of evictors) {
    try {
      fn()
    } catch {
      /* a cache that was never filled */
    }
  }
}

/** phones, tablets and 4 GB-or-less machines (deviceMemory is Chromium-only; iOS is covered by the touch check) */
export function lowMemory(): boolean {
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  return mem <= 4 || isCoarsePointer()
}
