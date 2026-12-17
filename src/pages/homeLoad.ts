import { preloadHero, type SceneImages } from '../lib/assets'
import { hasFastWebGL } from '../lib/device'
import { curtainStillFor } from '../lib/curtainStill'
import { useApp } from '../lib/store'

/** whether the home page gets the 3D stage (a GPU behind WebGL) or the static one */
export const webgl = typeof window !== 'undefined' && hasFastWebGL()

/**
 * The 3D chunk and the hero images, fetched once per visit. Started by main.tsx the moment a visit lands on the home
 * page (before React has rendered, let alone mounted the lazy Home page), and by Home itself otherwise; other pages
 * never pay for either. The hero's own images and fonts are asked for first: the stage chunk, when it arrives, asks
 * for ~10 MB of models and textures, and on a slow line those would otherwise queue ahead of what the loader shows.
 */
let preload: Promise<SceneImages> | null = null
export function loadHero() {
  if (!preload) {
    const scene = webgl ? import('../three/StageScene') : null
    // the closed curtain Hero shows over the stage while it finishes compiling (HeroBridge): this screen's shape only
    const still = webgl ? curtainStill() : null
    const extra = scene && still ? [{ label: '3D scene', task: scene }, { label: 'closed curtain', task: still }] : []
    preload = preloadHero((p) => useApp.getState().setProgress(p), extra).then(({ images, failures }) => {
      if (failures.length) console.warn('[ELAN] some hero assets failed to load and were replaced:', failures)
      performance.mark?.('assets:loaded')
      useApp.getState().setLoaded()
      return images
    })
  }
  return preload
}

/** the still HeroBridge will show on this screen, fetched and decoded before the gate */
function curtainStill() {
  const img = new Image()
  img.src = curtainStillFor(window.innerWidth / window.innerHeight).src
  return img.decode()
}
