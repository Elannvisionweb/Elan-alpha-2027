/**
 * Decode images ahead of need, one at a time while the browser is idle, so a scroll
 * reveal never waits on a burst of image decodes. Returns a cancel function (call it
 * when the page unmounts). Skipped with Save-Data on, and trimmed on low-memory devices,
 * where holding many decoded bitmaps would cost more than it saves.
 */
type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
  cancelIdleCallback?: (id: number) => void
}

export function predecode(urls: string[], { delay = 600, limitLowMem = 6 }: { delay?: number; limitLowMem?: number } = {}) {
  if (typeof window === 'undefined' || !urls.length) return () => {}
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
  if (nav.connection?.saveData) return () => {}
  const list = [...new Set(urls)].slice(0, (nav.deviceMemory ?? 8) < 4 ? limitLowMem : undefined)
  const w = window as IdleWindow
  let stopped = false
  let idle = 0
  let timer = 0
  const keep: HTMLImageElement[] = []

  const next = (i: number) => {
    if (stopped || i >= list.length) return
    const run = () => {
      if (stopped) return
      const img = new Image()
      img.decoding = 'async'
      img.src = list[i]
      keep.push(img) // held until the page goes, so the decoded copy isn't dropped at once
      img
        .decode()
        .catch(() => {})
        .finally(() => next(i + 1))
    }
    if (w.requestIdleCallback) idle = w.requestIdleCallback(run, { timeout: 1500 })
    else timer = window.setTimeout(run, 60)
  }
  timer = window.setTimeout(() => next(0), delay)

  return () => {
    stopped = true
    window.clearTimeout(timer)
    if (idle && w.cancelIdleCallback) w.cancelIdleCallback(idle)
    keep.length = 0
  }
}
