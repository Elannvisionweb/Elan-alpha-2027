import { create } from 'zustand'

import type { TicketId } from '../data/pages/home'

export type Phase = 'loading' | 'intro' | 'ready'

interface AppState {
  /** 0..1, real preload progress (textures + fonts) */
  progress: number
  loaded: boolean
  /** the WebGL scene has rendered its first frame (or fallback is mounted) */
  sceneReady: boolean
  /** past sceneReady: the shaders the reveal needs next (the inside's, the thrown card's) are compiled too, so the
   * curtain can open without a hitch (see Hero: the intro holds at the closed curtain until this) */
  stageSettled: boolean
  /** the thrown card's overlay canvas is up and past its first frames (its mount and first frames are the two
   * longest stalls after sceneReady: the closed curtain stays over them; StageScene: CardRoot) */
  cardReady: boolean
  /** the loader keeps the 3D stage from mounting until its gate is on screen: mounting and compiling the stage hold
   * the main thread for seconds at a time, and the gate could not appear under them (downloads are not held) */
  stageHeld: boolean
  /** every file the 3D stage asked for has arrived (three/loads.ts): it may mount behind the gate without React
   * rendering it again for each file that lands (Loader) */
  stageFilesIn: boolean
  /** the line, measured again once the loader's own files are in, is too slow for the 3D stage's ~10 MB: the flat
   * stage instead (pages/homeLoad.ts, lib/device: slowLineNow) */
  lineSlow: boolean
  phase: Phase
  /** set by the hero when the visitor asks to skip the intro */
  skipRequested: boolean
  /** the ticket overlay opened from a sign on the stage */
  ticket: TicketId | null
  setProgress: (p: number) => void
  setLoaded: () => void
  setSceneReady: () => void
  setStageSettled: () => void
  setCardReady: () => void
  holdStage: (held: boolean) => void
  setStageFilesIn: () => void
  setLineSlow: () => void
  setPhase: (p: Phase) => void
  requestSkip: () => void
  openTicket: (t: TicketId) => void
  closeTicket: () => void
  /** coming back to the home page: the stage starts dark and closed again and replays its short intro */
  rearm: () => void
  /** the home page was opened again from the menu: replay the whole curtain opening, not the short one */
  replay: boolean
}

export const useApp = create<AppState>((set) => ({
  progress: 0,
  loaded: false,
  sceneReady: false,
  stageSettled: false,
  cardReady: false,
  stageHeld: false,
  stageFilesIn: false,
  lineSlow: false,
  phase: 'loading',
  replay: false,
  skipRequested: false,
  ticket: null,
  setProgress: (progress) => set({ progress }),
  setLoaded: () => set({ loaded: true, progress: 1 }),
  setSceneReady: () => set({ sceneReady: true }),
  setStageSettled: () => set({ stageSettled: true }),
  setCardReady: () => set({ cardReady: true }),
  holdStage: (stageHeld) => set({ stageHeld }),
  setStageFilesIn: () => set({ stageFilesIn: true }),
  setLineSlow: () => set({ lineSlow: true }),
  setPhase: (phase) => set({ phase }),
  requestSkip: () => set({ skipRequested: true }),
  openTicket: (ticket) => set({ ticket }),
  closeTicket: () => set({ ticket: null }),
  rearm: () => {
    Object.assign(stage, STAGE_START)
    set({ sceneReady: false, stageSettled: false, cardReady: false, phase: 'loading', skipRequested: false, ticket: null, replay: true })
  },
}))

/**
 * Mutable, render-loop-facing values. GSAP tweens these directly and the
 * Three.js scene reads them inside useFrame, so the animation never causes
 * React re-renders.
 */
export const stage = {
  /** 0 closed → 1 fully open */
  curtain: 0,
  /** overall stage lighting 0..1 */
  lights: 0,
  /** 0..1..0: something presses against the closed curtain from behind (the midway curtain's bulge) */
  curtainPress: 0,
  /** narrow spotlight on the closed curtain seam */
  seamSpot: 0,
  /** camera intro dolly 0 (close on curtains) → 1 (audience seat) */
  camIntro: 0,
  /** atmosphere / dust opacity */
  dust: 0,
  /** hero scroll-out progress 0..1 */
  scroll: 0,
  /** the big-top sequence, 0 last row of the house → 1 the end of the finale */
  show: 0,
  /** visitor may drag the camera */
  interactive: false,
  /** camera yaw input in [-1, 1] (left ↔ right), written by drag / touch / keys */
  lookTarget: 0,
  /** camera pitch input in [-1, 1] (-1 crouch and look up · +1 rise and look down) */
  pitchTarget: 0,
  /** smoothed pitch, written by the camera rig */
  pitch: 0,
  /** the marquee title sign lowered from the fly: 0 hidden above → 1 in place */
  signDrop: 0,
  /** stage candles lit 0..1 */
  candles: 0,
  /** cursor parallax in [-1, 1] */
  cursorX: 0,
  cursorY: 0,
  /** 1 = lights steady; dips toward 0 during a blackout flicker (written by the lighting rig) */
  flicker: 1,
  /** 0 audience seat → 1 leaning in towards the signpost while a ticket opens */
  focus: 0,
  /** smoothed look value, written by the camera rig — used by the HTML title for parallax */
  look: 0,
  /** the Register link is hovered or focused */
  ctaHot: false,
  /** live anchor overlay projected over the thrown card's printed button */
  cta: null as HTMLAnchorElement | null,
}

const STAGE_START = { ...stage }

/** One-shot stage cues ('spot', 'curtain', 'blackout', and the loader's 'bulb' / 'surge') — the sound design listens to these. */
export type StageCue = 'spot' | 'curtain' | 'blackout' | 'bulb' | 'surge'
export const stageEvents = new EventTarget()
export const emit = (cue: StageCue) => stageEvents.dispatchEvent(new Event(cue))

/** timestamp of the visitor's last look-around input; the camera eases home after a pause */
export const lastInteraction = { t: 0 }

if (import.meta.env.DEV) {
  ;(window as unknown as { __elan: unknown }).__elan = { stage, useApp }
}
