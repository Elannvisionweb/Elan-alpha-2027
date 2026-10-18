/**
 * Hero preloader. Images are decoded here as plain HTMLImageElements so the
 * main bundle stays free of three.js — the 3D chunk turns them into textures.
 */
const IMAGES = {
  elephant: '/assets/elephant.webp',
  bannerLeft: '/assets/jester-dancer.webp',
  bannerRight: '/assets/pierrot.webp',
  jesterMask: '/assets/jester-mask.webp',
  porcelainMask: '/assets/porcelain-mask.webp',
  watcherFace: '/assets/watcher-face.webp',
} as const

export type ImageKey = keyof typeof IMAGES
export type SceneImages = Record<ImageKey, HTMLImageElement | null>

const FONTS = [
  '400 1em Rye',
  '400 1em "Pinyon Script"',
  '400 1em Creepster',
  'italic 500 1em "Cormorant Garamond"',
  '400 1em "DM Sans Variable"',
]

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => img.decode().catch(() => undefined).then(() => resolve(img))
    img.onerror = () => reject(new Error(url))
    img.src = url
  })
}

/**
 * Reports honest progress: one tick per finished file (image, font face or
 * extra task such as the 3D code chunk). Failures resolve to `null` and are
 * listed so the scene can substitute fallbacks instead of crashing.
 */
export async function preloadHero(
  onProgress: (p: number) => void,
  extra: { label: string; task: Promise<unknown> }[] = [],
): Promise<{ images: SceneImages; failures: string[] }> {
  const failures: string[] = []
  const entries = Object.entries(IMAGES) as [ImageKey, string][]
  const total = entries.length + FONTS.length + extra.length
  let done = 0
  const tick = () => onProgress(++done / total)

  const imagePromises = entries.map(([key, url]) =>
    loadImage(url)
      .then((img) => [key, img] as const)
      .catch(() => {
        failures.push(url)
        return [key, null] as const
      })
      .finally(tick),
  )
  const fontPromises = FONTS.map((f) =>
    (document.fonts?.load(f) ?? Promise.resolve())
      .catch(() => failures.push(f))
      .finally(tick),
  )
  const extraPromises = extra.map(({ label, task }) => task.catch(() => failures.push(label)).finally(tick))

  const [pairs] = await Promise.all([Promise.all(imagePromises), Promise.all(fontPromises), Promise.all(extraPromises)])
  return { images: Object.fromEntries(pairs) as SceneImages, failures }
}
