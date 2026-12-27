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
  signpost: '/assets/design/signpost.webp',
  clownHead: '/assets/design/clown-head.webp',
  clownTongue: '/assets/design/clown-tongue.webp',
} as const

export type ImageKey = keyof typeof IMAGES
export type SceneImages = Record<ImageKey, HTMLImageElement | null>

const FONTS = [
  '400 1em Rye',
  '400 1em "Pirata One"',
  '400 1em "Gothic Digits"',
  '400 1em Creepster',
  'italic 500 1em "Cormorant Garamond"',
  // the act cards' lettering (cardArt.ts): separate files from the italic 500 above. Missing here, they arrived at
  // the first card throw, mid-show, and their arrival made every autoSplit headline on the page re-split (~180 ms
  // of style recalc on a 4x-throttled phone) and the card faces repaint
  'italic 600 1em "Cormorant Garamond"',
  '500 1em "Cormorant Garamond"',
  '400 1em "DM Sans Variable"',
]
/**
 * Glyphs past basic Latin that the show prints (the act cards' prize money): fontsource splits DM Sans by unicode range,
 * and the latin-ext file only loads when such a glyph first appears. Mid-show, its arrival fired document.fonts'
 * loadingdone and every autoSplit headline below the stage re-split (~150 ms of style recalc on a 4x-throttled phone).
 */
const EXTRA_GLYPHS: [font: string, text: string][] = [['400 1em "DM Sans Variable"', '₹']]

/** Resolve or reject `p`, but never take longer than `ms` (then reject). */
function withTimeout<T>(p: Promise<T>, ms: number) {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error('timeout')), ms)
    p.then(
      (v) => {
        window.clearTimeout(id)
        resolve(v)
      },
      (e) => {
        window.clearTimeout(id)
        reject(e)
      },
    )
  })
}
const TASK_TIMEOUT = 15000
/**
 * How long a hero picture may take before the scene goes on without it (a blank stand-in for the whole visit: the
 * signpost's boards drawn black, reported 2026-12-27). 15 s was too short where the site is served from a far-off
 * Cloudflare location (Marseille for some Indian lines, ~350 KB/s and 1-3 s to first byte), so pictures get longer
 * than fonts: as long as the 3D code chunk already had, so the longest wait is unchanged.
 */
const IMAGE_TIMEOUT = TASK_TIMEOUT * 2

/** A picture, tried again after a network failure (a dropped request among the many the landing makes). */
function loadImage(url: string, tries = 3): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => img.decode().catch(() => undefined).then(() => resolve(img))
    img.onerror = () => {
      if (tries <= 1) return reject(new Error(url))
      window.setTimeout(() => loadImage(url, tries - 1).then(resolve, reject), tries === 3 ? 500 : 1500)
    }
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
  /** only these images (the flat stage needs only the signpost); the rest come back null */
  only?: ImageKey[],
): Promise<{ images: SceneImages; failures: string[] }> {
  const failures: string[] = []
  const entries = (Object.entries(IMAGES) as [ImageKey, string][]).filter(([key]) => !only || only.includes(key))
  const total = entries.length + FONTS.length + EXTRA_GLYPHS.length + extra.length
  let done = 0
  const tick = () => onProgress(++done / total)

  const imagePromises = entries.map(([key, url]) =>
    withTimeout(loadImage(url), IMAGE_TIMEOUT)
      .then((img) => [key, img] as const)
      .catch(() => {
        failures.push(url)
        return [key, null] as const
      })
      .finally(tick),
  )
  const fontPromises = [...FONTS.map((f) => [f, 'A0'] as const), ...EXTRA_GLYPHS].map(([f, text]) =>
    withTimeout(document.fonts?.load(f, text) ?? Promise.resolve(), TASK_TIMEOUT)
      .catch(() => failures.push(f))
      .finally(tick),
  )
  const extraPromises = extra.map(({ label, task }) => withTimeout(task, TASK_TIMEOUT * 2).catch(() => failures.push(label)).finally(tick))

  const [pairs] = await Promise.all([Promise.all(imagePromises), Promise.all(fontPromises), Promise.all(extraPromises)])
  const none = Object.fromEntries(Object.keys(IMAGES).map((k) => [k, null]))
  return { images: { ...none, ...Object.fromEntries(pairs) } as SceneImages, failures }
}
