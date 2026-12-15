/**
 * Known one-off work (a warm-up step, a texture upload, a first draw) asks the frame governor (StageScene) to look
 * away for a moment. A hitch the site caused on purpose, once, is not the GPU being too slow, and the governor's caps
 * are for good: without this, readying the walk in the background could cost the landing its resolution for the
 * rest of the visit. Times are on the page's clock (performance.now and document.timeline share it).
 */
let until = 0

export function holdFrames(ms: number) {
  until = Math.max(until, performance.now() + ms)
}

export const framesHeld = (now: number) => now < until
