/**
 * Shared irregular timing for the haunted stage. Everything here is a pure
 * function of (seed, time) — no state, no allocation — so bulbs, lights and
 * props can call it every frame. Sine waves read as "animated"; hashed noise
 * with rare events reads as "something is wrong".
 */

const fract = (x: number) => x - Math.floor(x)
export const hash = (n: number) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453)
const smooth = (x: number) => x * x * (3 - 2 * x)

/** 1D value noise in [0, 1] */
export function noise(x: number) {
  const i = Math.floor(x)
  return hash(i) + (hash(i + 1) - hash(i)) * smooth(x - i)
}

/**
 * A failing filament: mostly steady with a slow uneven breath, and every so
 * often a brief stutter. Returns roughly 0.05 … 1.
 */
export function flicker(seed: number, t: number) {
  const breath = 0.8 + 0.2 * noise(t * 2.3 + seed * 17.1)
  const trouble = noise(t * 0.45 + seed * 31.7)
  if (trouble > 0.84) {
    // stutter: fast, hard on/off
    return hash(Math.floor(t * 22) + seed * 13) > 0.45 ? breath : 0.06
  }
  if (trouble > 0.78) return breath * (0.55 + 0.45 * noise(t * 9 + seed)) // sagging
  return breath
}

/**
 * One bulb in a dying string. Each bulb lives through slots of random length;
 * in each slot it is steady, dead, or stuttering. A few bulbs never work at all.
 * `deadShare` raises how many are out at any moment.
 */
export function bulb(i: number, t: number, deadShare = 0.22) {
  if (hash(i * 91.3) < 0.1) return 0 // burnt out for good
  const len = 5 + hash(i * 3.1) * 16
  const slot = Math.floor((t + hash(i * 7.7) * 40) / len)
  const r = hash(i * 13.7 + slot * 7.31)
  if (r < deadShare) return 0.02
  if (r < deadShare + 0.07) return hash(Math.floor(t * 19) + i * 5.3) > 0.4 ? 1.25 : 0.04 // stuttering
  return 0.62 + 0.38 * noise(t * 1.7 + i * 2.9)
}

/**
 * Rare events on a random schedule. `phase(t)` returns -1 when idle, or the
 * 0…1 progress through the current event. Use one per behaviour.
 */
export class Omen {
  private readonly minGap: number
  private readonly maxGap: number
  private readonly duration: number
  private next: number
  private start = -1
  constructor(
    minGap: number,
    maxGap: number,
    duration: number,
    firstDelay = minGap,
  ) {
    this.minGap = minGap
    this.maxGap = maxGap
    this.duration = duration
    this.next = firstDelay + Math.random() * (maxGap - minGap) * 0.5
  }
  phase(t: number, allowed = true) {
    if (this.start >= 0) {
      const p = (t - this.start) / this.duration
      if (p < 1) return p
      this.start = -1
      this.next = t + this.minGap + Math.random() * (this.maxGap - this.minGap)
    }
    if (allowed && t > this.next) {
      this.start = t
      return 0
    }
    return -1
  }
}
