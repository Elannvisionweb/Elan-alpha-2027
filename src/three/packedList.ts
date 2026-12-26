/**
 * Models the build also writes gzipped, as `<file>.gz` beside each (vite.config: packModels), and the page fetches
 * that way (three/packed.ts). Cloudflare compresses text, not .glb, and meshopt-packed geometry is made to be
 * gzipped after: these 2.4 MB instead of 4.5 MB on the landing (pronite-stage 555 -> 128 KB, midway 2.9 -> 1.8 MB).
 * Plain data, no imports: vite.config reads it too.
 */
export const PACKED_MODELS = [
  '/models/midway.glb',
  '/models/pronite-stage.glb',
  '/models/carousel.glb',
  '/models/props.glb',
  '/models/plaza-inlays.glb',
  '/models/audience.glb',
  '/models/campus-fest.glb',
  '/models/ornate_mirror.glb',
  '/models/rockingchair.glb',
  '/assets/cast/joker-player.glb',
]
