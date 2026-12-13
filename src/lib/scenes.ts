import { create } from 'zustand'
import { prefersReducedMotion } from './device'
import { gsap } from './motion'
import { actProgress, AISLE_END, approachProgress, catchProgress, holdProgress, RESTING_PROGRESS, throwProgress, windupProgress } from './showTimeline'
import { emit, stage } from './store'

/*
 * The landing is a short sequence of scenes, not a scrubbed scroll. One gesture (a wheel notch, a flick,
 * a swipe, a key) advances exactly one scene, and the move then plays by itself as a short film: a
 * time-tweened `stage.show` between anchors, which the director samples every frame exactly as it used to
 * sample scroll. `sampleShow()` stays a pure function of that value, so every scene is reversible.
 */

export interface Scene {
  id: string
  /** label on the scene dots */
  label: string
  /** URL hash, so a scene can be linked and deep-loaded */
  hash: string
  /** anchor on the show timeline */
  p: number
  /** act index, for the acts */
  act?: number
}

const ACTS = ['ringmaster', 'clown', 'jester', 'magician'] as const
const ROMAN = ['I', 'II', 'III', 'IV']
const NAMES = ['Ringmaster', 'Clown', 'Jester', 'Magician']

export const SCENES: Scene[] = [
  { id: 'gate', label: 'Outside', hash: '', p: 0 },
  { id: 'ring', label: 'Enter', hash: 'ring', p: RESTING_PROGRESS },
  ...ACTS.map((id, i) => ({ id, label: `${ROMAN[i]} ${NAMES[i]}`, hash: `act-${id}`, p: holdProgress(i), act: i })),
  { id: 'exit', label: 'Curtain', hash: 'exit', p: 1 },
]
export const LAST = SCENES.length - 1

/**
 * An act, in seconds from the gesture (see showTimeline.ts for what each beat means). From one act to the
 * next: the card is flicked off and the banner hauled up (LEAVE), a beat of black while the ring carries the
 * next performer round (TURN), the banner drops and unrolls (APPROACH), the card is conjured and the wrist
 * cocks (WINDUP), the throw (THROW), the catch, turn-over and settle (HOLD). Readable ≈ 2.95 s, settled 3.38 s.
 * From the ring into the first act there is nothing to clear and the turn is seen, so it is slower (FIRST_TURN).
 */
export const ACT_TIMING = { LEAVE: 0.45, TURN: 0.3, FIRST_TURN: 0.7, APPROACH: 0.85, WINDUP: 0.55, THROW: 0.58, HOLD: 0.65 }

/** the flight into the circus, in seconds per beat (about ten in all) */
export const FLIGHT_IN = { walk: 3.2, glide: 4.6, rise: 2.6 }

interface SceneState {
  scene: number
  /** a transition is playing */
  playing: boolean
  /** the hero has handed the page back to normal scrolling */
  released: boolean
}

export const useScenes = create<SceneState>(() => ({ scene: 0, playing: false, released: false }))

let tl: gsap.core.Timeline | null = null
let from = 0
let pending: 1 | -1 | null = null
const listeners = new Set<(i: number) => void>()
/** called when a scene settles (the hero uses it for the URL hash) */
export const onSettle = (f: (i: number) => void) => {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}

function settle(i: number) {
  // dev: when the move ended, for the timing scripts (scripts/show-test.mjs)
  if (import.meta.env.DEV) Object.assign(((window as unknown as { __elan: object }).__elan ??= {}), { settledAt: performance.now() })
  useScenes.setState({ scene: i, playing: false })
  tl = null
  listeners.forEach((f) => f(i))
  if (pending) {
    const d = pending
    pending = null
    step(d)
  }
}

/** Plays the move to scene `i` from wherever the show is now. */
export function goToScene(i: number, instant = false) {
  i = Math.max(0, Math.min(LAST, i))
  const target = SCENES[i]
  const cur = useScenes.getState().scene
  tl?.kill()
  if (instant || prefersReducedMotion()) {
    // reduced motion: the scene is simply there, card and all
    stage.show = target.p
    from = i
    settle(i)
    return
  }
  from = cur
  useScenes.setState({ scene: i, playing: true })
  // sound (silent unless the visitor turned it on): the flight in and the walk out whoosh; an act opens
  // on the buzz of the house dying, and its banner lands with a tick
  if (i === 1 || i === LAST) emit('curtain')
  else if (target.act !== undefined) {
    emit('blackout')
    const lands = target.act === 0 ? ACT_TIMING.FIRST_TURN : ACT_TIMING.LEAVE + ACT_TIMING.TURN
    window.setTimeout(() => emit('bulb'), (lands + ACT_TIMING.APPROACH * 0.65) * 1000)
  }
  const forward = target.p >= stage.show
  const dist = Math.abs(target.p - stage.show)
  tl = gsap.timeline({ onComplete: () => settle(i) })
  if (forward && target.act !== undefined && Math.abs(i - cur) === 1) {
    // an act, beat by beat. Every leg runs at an even pace: the banner, the camera and the card shape their
    // own easing from their beat (PaintedBanner, Direction, ThrownCard), so the legs join without a hitch
    const a = target.act
    const T = ACT_TIMING
    const legs: [number, number][] = [
      [actProgress(a), T.LEAVE],
      [approachProgress(a), a === 0 ? T.FIRST_TURN : T.TURN],
      [windupProgress(a), T.APPROACH],
      [throwProgress(a), T.WINDUP],
      [catchProgress(a), T.THROW],
      [target.p, T.HOLD],
    ]
    let prev = a > 0 ? holdProgress(a - 1) : RESTING_PROGRESS
    for (const [p, d] of legs) {
      // a leg already (partly) behind us plays only what is left of it
      if (p > stage.show + 1e-6) tl.to(stage, { show: p, duration: (d * (p - Math.max(prev, stage.show))) / Math.max(1e-6, p - prev), ease: 'none' })
      prev = p
    }
  } else if (forward && i === 1) {
    // into the circus, slowly, in three beats so the whole house is seen: the walk up to and through the door,
    // a glide down the aisle behind the crowd (the camera pans to the acts either side), then the rise to the ring.
    // A leg already behind us is skipped; each leg eases in and out, so each beat lands before the next begins
    const legs: [number, number, string][] = [
      [AISLE_END * 0.5, FLIGHT_IN.walk, 'power2.inOut'],
      [AISLE_END, FLIGHT_IN.glide, 'sine.inOut'],
      [target.p, FLIGHT_IN.rise, 'power2.inOut'],
    ]
    for (const [p, d, ease] of legs) if (p > stage.show + 1e-6) tl.to(stage, { show: p, duration: d, ease })
  } else {
    tl.to(stage, { show: target.p, duration: Math.min(3.2, 1.3 + dist * 9), ease: 'power3.inOut' })
  }
}

/** One gesture's worth: the next or previous scene. Reversing mid-move turns back from where it is. */
export function step(dir: 1 | -1) {
  const s = useScenes.getState()
  if (s.playing) {
    const going = SCENES[s.scene].p >= stage.show ? 1 : -1
    if (dir !== going) goToScene(from)
    // a second scroll during the flight in must not carry on straight into act I: the stage, with the
    // whole cast on it, is a stop of its own
    else if (SCENES[s.scene].id !== 'ring') pending = dir
    return
  }
  goToScene(s.scene + dir)
}

export const sceneIndexForHash = (hash: string) => SCENES.findIndex((s) => s.hash && `#${s.hash}` === hash)
