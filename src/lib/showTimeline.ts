/**
 * The whole big-top sequence as one pure function of scroll progress. Nothing here
 * keeps state, so every moment can be reached from either direction and no two
 * timelines can overlap. Lengths are in viewport heights of scrolling.
 */
export const ACT_COUNT = 4

const AISLE = 170
const ARRIVE = 40
// act I: the ring turns the Ringmaster onto his mark, the camera moves in, he conjures and throws the card
const TURN = 50
const APPROACH = 40
const WINDUP = 30
const THROW = 45
const HOLD = 55
// acts II–IV: the camera stays where it is and the card stays where it rests. The ring turns the next performer
// onto the same mark while the card flips over in place to show their card (SWAP), and the act settles (SETTLE)
const SWAP = 60
const SETTLE = 25
const OUTRO = 70
const FIRST = TURN + APPROACH + WINDUP + THROW + HOLD
const NEXT = SWAP + SETTLE
const ACTS0 = AISLE + ARRIVE

export const SHOW_VH = ACTS0 + FIRST + NEXT * (ACT_COUNT - 1) + OUTRO

/** where act `i` begins, in viewport heights */
const actStart = (i: number) => ACTS0 + (i === 0 ? 0 : FIRST + (i - 1) * NEXT)

/** where a reduced-motion or no-scrub stage rests: the whole turntable in view */
export const RESTING_PROGRESS = ACTS0 / SHOW_VH
/** progress at which act `i` begins (the previous act is still at rest) */
export const actProgress = (i: number) => actStart(i) / SHOW_VH
/** act I: the Ringmaster on the mark, the camera starting in. Later acts: the turn and the card's flip are done */
export const approachProgress = (i: number) => (actStart(i) + (i === 0 ? TURN : SWAP)) / SHOW_VH
/** where act `i` rests: everything after it (breathing, the lean towards the pointer) runs on the clock */
export const holdProgress = (i: number) => (i === 0 ? actStart(0) + FIRST - HOLD * 0.004 : actStart(i) + NEXT - 0.1) / SHOW_VH
/** act I only: the card is conjured in the painted hand */
export const windupProgress = (i: number) => (actStart(i) + TURN + APPROACH) / SHOW_VH
/** act I only: the card leaves the hand */
export const throwProgress = (i: number) => (actStart(i) + TURN + APPROACH + WINDUP) / SHOW_VH
/** act I only: the card arrives at its rest spot and turns over */
export const catchProgress = (i: number) => (actStart(i) + TURN + APPROACH + WINDUP + THROW) / SHOW_VH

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
  /** acts II–IV: the ring turning the next performer in, and the card flipping over in place (0..1) */
  swap: number
  outro: number
  /** the camera's closeness to the selected performer */
  close: number
  /** the selected performer's clock: 0 wide · 1 flourish done · 2 wound up · 3 thrown · 4 presenting */
  tau: number
}

export const newBeat = (): Beat => ({ aisle: 0, arrive: 0, act: 0, turn: -0.6, approach: 0, windup: 0, throw: 0, hold: 0, leave: 0, swap: 0, outro: 0, close: 0, tau: 0 })

export function sampleShow(p: number, b: Beat) {
  const u = p * SHOW_VH
  b.aisle = clamp01(u / AISLE)
  b.arrive = clamp01((u - AISLE) / ARRIVE)
  const a = u - ACTS0
  const i = a < FIRST ? 0 : Math.min(ACT_COUNT - 1, 1 + Math.floor((a - FIRST) / NEXT))
  const l = u - actStart(i)
  b.act = i
  let cursor = 0
  const seg = (len: number) => {
    const v = clamp01((l - cursor) / len)
    cursor += len
    return v
  }
  b.outro = clamp01((u - (SHOW_VH - OUTRO)) / OUTRO)
  // the card is flicked away as the camera starts to pull back out of the ring
  b.leave = i === ACT_COUNT - 1 ? clamp01(b.outro / 0.3) : 0
  if (i === 0) {
    const turn = seg(TURN)
    b.approach = seg(APPROACH)
    b.windup = seg(WINDUP)
    b.throw = seg(THROW)
    b.hold = seg(HOLD)
    b.swap = 0
    b.turn = -0.6 + 0.6 * stageMove(turn)
    b.close = smoother(b.approach)
    b.tau = b.approach + b.windup + b.throw + b.hold
  } else {
    b.swap = seg(SWAP)
    const settle = seg(SETTLE)
    // the camera never leaves the mark: the ring brings the next one round to it
    b.turn = i - 1 + stageMove(b.swap)
    b.approach = b.swap
    b.windup = 1
    b.throw = 1
    b.hold = 1
    b.close = 1
    b.tau = 1 + 3 * smoother(b.swap * 0.8 + settle * 0.2)
  }
  b.turn += b.outro * b.outro * 1.5
  // and once the last act is done, out of the ring
  b.close *= 1 - smoother(b.outro / 0.45)
  b.tau *= 1 - smoother(b.leave)
}
