import { create } from 'zustand'
import { prefersReducedMotion } from './device'
import { gsap } from './motion'
import { approachProgress, catchProgress, holdProgress, RESTING_PROGRESS, throwProgress, windupProgress } from './showTimeline'
import { emit, stage, useApp } from './store'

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
  // no stop on the empty ring: the first scroll flies in through the door and straight into act I's throw
  { id: 'gate', label: 'Outside', hash: '', p: 0 },
  ...ACTS.map((id, i) => ({ id, label: `${ROMAN[i]} ${NAMES[i]}`, hash: `act-${id}`, p: holdProgress(i), act: i })),
  { id: 'exit', label: 'Curtain', hash: 'exit', p: 1 },
]
export const LAST = SCENES.length - 1

/**
 * An act, in seconds from the gesture (see showTimeline.ts for what each beat means). Act I: the ring carries the
 * Ringmaster onto his mark (FIRST_TURN), the camera moves in as his banner drops (APPROACH), the card is conjured
 * and the wrist cocks (WINDUP), the throw (THROW), the catch, turn-over and settle (HOLD). Acts II–IV: the camera
 * and the card stay put; the ring turns the next performer onto the mark while the card flips over in place (SWAP),
 * then settles (SETTLE) — about 1.5 s a scroll instead of three.
 */
export const ACT_TIMING = { FIRST_TURN: 0.7, APPROACH: 0.85, WINDUP: 0.55, THROW: 0.58, HOLD: 0.65, SWAP: 1.15, SETTLE: 0.35 }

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
  const FLIGHT = 3.2
  const fromOutside = target.act === 0 && stage.show < RESTING_PROGRESS - 1e-6
  if (i === LAST || fromOutside) emit('curtain')
  if (target.act === 0 && cur < i) {
    const lead = fromOutside ? FLIGHT * 1000 : 0
    window.setTimeout(() => emit('blackout'), lead)
    window.setTimeout(() => emit('bulb'), lead + (ACT_TIMING.FIRST_TURN + ACT_TIMING.APPROACH * 0.65) * 1000)
  }
  const forward = target.p >= stage.show
  const dist = Math.abs(target.p - stage.show)
  tl = gsap.timeline({ onComplete: () => settle(i) })
  if (forward && target.act !== undefined && Math.abs(i - cur) === 1) {
    // an act, beat by beat. Every leg runs at an even pace: the banner, the camera and the card shape their
    // own easing from their beat (PaintedBanner, Direction, ThrownCard), so the legs join without a hitch.
    // The swap leg eases itself, so the ring starts heavy and lands on its mark
    const a = target.act
    const T = ACT_TIMING
    // from outside: the flight in through the door first (quick to leave, easing onto the ring), then the act
    if (fromOutside) tl.to(stage, { show: RESTING_PROGRESS, duration: FLIGHT * (1 - stage.show / RESTING_PROGRESS), ease: 'power2.inOut' })
    const legs: [number, number][] =
      a === 0
        ? [
            [approachProgress(0), T.FIRST_TURN],
            [windupProgress(0), T.APPROACH],
            [throwProgress(0), T.WINDUP],
            [catchProgress(0), T.THROW],
            [target.p, T.HOLD],
          ]
        : [
            [approachProgress(a), T.SWAP],
            [target.p, T.SETTLE],
          ]
    let prev = a > 0 ? holdProgress(a - 1) : RESTING_PROGRESS
    for (const [p, d] of legs) {
      // a leg already (partly) behind us plays only what is left of it
      if (p > stage.show + 1e-6) tl.to(stage, { show: p, duration: (d * (p - Math.max(prev, stage.show))) / Math.max(1e-6, p - prev), ease: 'none' })
      prev = p
    }
  } else {
    tl.to(stage, { show: target.p, duration: Math.min(3.2, 1.3 + dist * 9), ease: 'power3.inOut' })
  }
}

/** One gesture's worth: the next or previous scene. Reversing mid-move turns back from where it is. */
let awaitingSettle = false
export function step(dir: 1 | -1) {
  const s = useScenes.getState()
  // The curtain opens as soon as the midway is drawn; the inside's light set and the thrown card finish compiling
  // under the opening (StageScene: stageSettled), well before the show is handed over. Should a visitor still get
  // there first, the move into the tent waits for them rather than stalling through the door.
  if (dir > 0 && !s.playing && !useApp.getState().stageSettled && useApp.getState().sceneReady) {
    // one waiting move, however many presses
    if (awaitingSettle) return
    awaitingSettle = true
    const off = useApp.subscribe((a) => {
      if (!a.stageSettled) return
      off()
      awaitingSettle = false
      step(dir)
    })
    return
  }
  if (s.playing) {
    const going = SCENES[s.scene].p >= stage.show ? 1 : -1
    if (dir !== going) goToScene(from)
    // a second scroll during the flight in and the first throw must not carry on into act II: the
    // ringmaster's card is a stop of its own
    else if (SCENES[s.scene].act !== 0) pending = dir
    return
  }
  goToScene(s.scene + dir)
}

export const sceneIndexForHash = (hash: string) => SCENES.findIndex((s) => s.hash && `#${s.hash}` === hash)
