import { preloadHero, type SceneImages } from '../lib/assets'
import { hasFastWebGL, slowLine } from '../lib/device'
import { curtainStillFor } from '../lib/curtainStill'
import { useApp } from '../lib/store'

/**
 * whether the home page gets the 3D stage (a GPU behind WebGL, on a line that can bring ~12 MB in reasonable time)
 * or the flat one (HeroFallback)
 */
export const webgl = typeof window !== 'undefined' && hasFastWebGL() && !slowLine()

/** the flat stage's own pictures (HeroFallback): all it needs before the gate */
const flatStill = () => (window.matchMedia('(orientation: portrait)').matches ? '/assets/stage/fallback-midway-portrait.webp' : '/assets/stage/fallback-midway.webp')

/**
 * The 3D chunk and the hero images, fetched once per visit. Started by main.tsx the moment a visit lands on the home
 * page (before React has rendered, let alone mounted the lazy Home page), and by Home itself otherwise; other pages
 * never pay for either. The hero's own images and fonts are asked for first: the stage chunk, when it arrives, asks
 * for ~10 MB of models and textures, and on a slow line those would otherwise queue ahead of what the loader shows.
 * The flat stage fetches only its still, and the signpost where it is shown (HeroFallback: wider than 760 px).
 */
let preload: Promise<SceneImages> | null = null
export function loadHero() {
  if (!preload) {
    const scene = webgl ? import('../three/StageScene') : null
    // the closed curtain Hero shows over the stage while it finishes compiling (HeroBridge): this screen's shape only
    const still = webgl ? decode(curtainStillFor(window.innerWidth / window.innerHeight).src) : decode(flatStill())
    const extra = scene ? [{ label: '3D scene', task: scene }, { label: 'closed curtain', task: still }] : [{ label: 'flat stage', task: still }]
    preload = preloadHero((p) => useApp.getState().setProgress(p), extra, webgl ? undefined : window.matchMedia('(min-width: 761px)').matches ? ['signpost'] : []).then(({ images, failures }) => {
      if (failures.length) console.warn('[ELAN] some hero assets failed to load and were replaced:', failures)
      performance.mark?.('assets:loaded')
      useApp.getState().setLoaded()
      return images
    })
  }
  return preload
}

/** a picture fetched and decoded before the gate */
function decode(src: string) {
  const img = new Image()
  img.src = src
  return img.decode()
}
