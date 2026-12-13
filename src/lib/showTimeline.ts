/**
 * The whole big-top sequence as one pure function of scroll progress. Nothing here
 * keeps state, so every moment can be reached from either direction and no two
 * timelines can overlap. Lengths are in viewport heights of scrolling.
 */
export const ACT_COUNT = 4

const AISLE = 170
const ARRIVE = 40
const TURN = 50
const APPROACH = 40
const WINDUP = 30
const THROW = 45
const HOLD = 55
const LEAVE = 25
const OUTRO = 70
const ACT = TURN + APPROACH + WINDUP + THROW + HOLD + LEAVE

export const SHOW_VH = AISLE + ARRIVE + ACT * ACT_COUNT + OUTRO

/** progress at the end of the walk in: past the door, through the crowd, before the camera rises to the ring */
export const AISLE_END = AISLE / SHOW_VH
/** where a reduced-motion or no-scrub stage rests: the whole turntable in view */
export const RESTING_PROGRESS = (AISLE + ARRIVE) / SHOW_VH
/** progress at which act `i` begins (the previous act's card and banner have just left) */
export const actProgress = (i: number) => (AISLE + ARRIVE + i * ACT) / SHOW_VH
/** progress at which act `i`'s performer is on the mark and its banner starts to drop */
export const approachProgress = (i: number) => (AISLE + ARRIVE + i * ACT + TURN) / SHOW_VH
/**
 * Where act `i` rests: the card caught, turned over and settled (hold ≈ 1). Everything after the catch
 * (breathing, the lean towards the pointer) runs on the clock, not on progress, so the act can rest here.
 */
export const holdProgress = (i: number) => (AISLE + ARRIVE + i * ACT + (ACT - LEAVE - HOLD * 0.004)) / SHOW_VH
/** progress at which act `i`'s banner is down and the card is conjured in the painted hand */
export const windupProgress = (i: number) => (AISLE + ARRIVE + i * ACT + TURN + APPROACH) / SHOW_VH
/** scroll progress at which act `i`'s card leaves the hand */
export const throwProgress = (i: number) => (AISLE + ARRIVE + i * ACT + TURN + APPROACH + WINDUP) / SHOW_VH
/** scroll progress at which act `i`'s card arrives at its rest spot and turns over */
export const catchProgress = (i: number) => (AISLE + ARRIVE + i * ACT + TURN + APPROACH + WINDUP + THROW) / SHOW_VH

/**
 * Phases inside the beats (all 0..1 fractions of the beat), shared by the card, the painted arm and the camera.
 *   windup  0 → CONJURE: the card appears in the hand in a puff · CONJURE → 1: the wrist cocks back
 *   throw   0: the snap, the card leaves the fingertips · 1: it brakes at its rest spot, back towards us
 *   hold    0 → CATCH: it turns over (outBack) and the light sweeps it · CATCH → 1: it settles · 1: at rest
 *   leave   0 → ~0.75: the card is flicked off edge-first, the banner hauled up
 */
export const CONJURE = 0.58
export const CATCH = 0.54

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
export const smoother = (x: number) => {
  const t = clamp01(x)
  return t * t * t * (t * (t * 6 - 15) + 10)
}

/** the stage's move between marks: heavy to start, past the mark, hauled back onto it */
const stageMove = (x: number) => (x < 0.84 ? smoother(x / 0.84) * 1.028 : 1.028 - 0.028 * smoother((x - 0.84) / 0.16))

export interface Beat {
  aisle: number
  arrive: number
  /** which performer is (or was last) presented */
  act: number
  /** stage position in performers: 0 = first performer on the mark, 1 = second… */
  turn: number
  approach: number
  windup: number
  throw: number
  hold: number
  leave: number
  outro: number
  /** the camera's closeness to the selected performer */
  close: number
  /** the selected performer's clock: 0 wide · 1 flourish done · 2 wound up · 3 thrown · 4 presenting */
  tau: number
}

export const newBeat = (): Beat => ({ aisle: 0, arrive: 0, act: 0, turn: -0.6, approach: 0, windup: 0, throw: 0, hold: 0, leave: 0, outro: 0, close: 0, tau: 0 })

export function sampleShow(p: number, b: Beat) {
  const u = p * SHOW_VH
  b.aisle = clamp01(u / AISLE)
  b.arrive = clamp01((u - AISLE) / ARRIVE)
  const a = u - AISLE - ARRIVE
  const i = Math.min(ACT_COUNT - 1, Math.max(0, Math.floor(a / ACT)))
  const l = a - i * ACT
  b.act = i
  let cursor = 0
  const seg = (len: number) => {
    const v = clamp01((l - cursor) / len)
    cursor += len
    return v
  }
  const turn = seg(TURN)
  b.approach = seg(APPROACH)
  b.windup = seg(WINDUP)
  b.throw = seg(THROW)
  b.hold = seg(HOLD)
  b.leave = seg(LEAVE)
  b.outro = clamp01((u - (SHOW_VH - OUTRO)) / OUTRO)
  b.turn = i === 0 ? -0.6 + 0.6 * stageMove(turn) : i - 1 + stageMove(turn)
  b.turn += b.outro * b.outro * 1.5
  b.close = smoother(b.approach) * (1 - smoother(b.leave))
  b.tau = (b.approach + b.windup + b.throw + b.hold) * (1 - smoother(b.leave))
}
