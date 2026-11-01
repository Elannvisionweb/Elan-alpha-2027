import { fest } from '../data/fest'

const DAY = 86_400_000

/** Whole days until the fest opens (rounded up, so the last day reads 1). */
export function daysToGo(now = Date.now()) {
  return Math.ceil((new Date(fest.startsAt).getTime() - now) / DAY)
}

/** What the marquee says: a number with a line under it, or one line once the show is on. */
export function countdown(now = Date.now()): { big: string; small: string | null } {
  const days = daysToGo(now)
  if (days <= 0) return { big: 'NOW SHOWING', small: null }
  return { big: String(days), small: days === 1 ? 'DAY TO GO' : 'DAYS TO GO' }
}
