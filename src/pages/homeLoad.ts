import { preloadHero, type SceneImages } from '../lib/assets'
import { hasFastWebGL } from '../lib/device'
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
    preload = preloadHero((p) => useApp.getState().setProgress(p), scene ? [{ label: '3D scene', task: scene }] : []).then(({ images, failures }) => {
      if (failures.length) console.warn('[ELAN] some hero assets failed to load and were replaced:', failures)
      performance.mark?.('assets:loaded')
      useApp.getState().setLoaded()
      return images
    })
  }
  return preload
}
