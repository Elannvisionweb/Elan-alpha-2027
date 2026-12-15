import { create } from 'zustand'
import { jumpToTop, lockScroll } from '../lib/motion'
import { stage } from '../lib/store'
import { holdFrames } from '../three/frameHold'

/**
 * Explore mode's state. The DOM (button, hints, prompt, panel) reads the zustand part; the 3D side reads
 * `walk`, a plain mutable object, every frame so nothing here causes a React render while walking.
 */
export type Mode = 'off' | 'on' | 'leaving'

interface ExploreState {
  mode: Mode
  /** the board the visitor is standing at (its prompt shows) */
  near: string | null
  /** the board whose panel is open */
  panel: string | null
  /** the player model is still downloading */
  loading: boolean
  /** the walk's props and player are being readied in the background (see ExploreWarm), so entering costs no frames */
  warm: boolean
  prewarm: () => void
  enter: () => void
  exit: () => void
  /** called by the 3D side once the camera has glided back to the landing view */
  finishExit: () => void
  setNear: (id: string | null) => void
  openPanel: (id: string) => void
  closePanel: () => void
  setLoading: (b: boolean) => void
}

const html = () => document.documentElement

export const useExplore = create<ExploreState>((set, get) => ({
  mode: 'off',
  near: null,
  panel: null,
  loading: false,
  warm: false,
  prewarm: () => {
    if (get().warm) return
    holdFrames(400) // the first build, and the font swap it sets off, land in the next few frames
    set({ warm: true })
  },
  enter: () => {
    if (get().mode !== 'off') return
    walk.reset()
    stage.interactive = false // the landing's drag and scroll handlers stand down
    // the walk fills the landing's frame: if the page had been nudged down (a short phone held sideways shows
    // the next section under the stage), the game would sit half off screen
    if (window.scrollY > 0) jumpToTop()
    lockScroll(true)
    html().dataset.explore = '1'
    set({ mode: 'on', near: null, panel: null })
  },
  exit: () => {
    if (get().mode !== 'on') return
    set({ mode: 'leaving', near: null, panel: null })
  },
  finishExit: () => {
    stage.interactive = true
    lockScroll(false)
    delete html().dataset.explore
    set({ mode: 'off' })
  },
  setNear: (near) => get().near !== near && set({ near }),
  openPanel: (panel) => set({ panel }),
  closePanel: () => set({ panel: null }),
  setLoading: (loading) => get().loading !== loading && set({ loading }),
}))

/** the touch thumbstick: pushes under `dead` (of its reach) are ignored, past `run` he runs */
export const STICK = { dead: 0.14, run: 0.88 }

/** per-frame values shared between the input, the player and the camera (never read through React) */
export const walk = {
  keys: new Set<string>(),
  /** the touch thumbstick, -1..1 each way (y up = forward), already past its dead zone; 0,0 when let go */
  stick: { x: 0, y: 0 },
  /** two-finger pinch on a touch screen: how far it asks the camera in (negative) or out, consumed by the rig */
  pinch: 0,
  /** camera orbit around the player: yaw 0 = camera behind a player facing -z */
  yaw: 0,
  pitch: 0.3,
  /** 0..1: how far the camera has glided from the landing view to the follow camera */
  blend: 0,
  /** world position / heading of the player */
  x: 0,
  z: 0,
  heading: Math.PI,
  speed: 0,
  /** the velocity vector itself, so a change of direction costs momentum instead of snapping */
  vx: 0,
  vz: 0,
  /** this frame's acceleration, which the lean and the hat spring are driven from */
  ax: 0,
  az: 0,
  /** how fast the body is swinging round, rad/s */
  turnRate: 0,
  /** height above the ground and vertical speed: the jump */
  y: 0,
  vy: 0,
  grounded: true,
  /** seconds since the jump key was pressed (buffered so a press just before landing still jumps) */
  jumpAsk: 9,
  /** 0..1, a landing's thump: squashes the body and dips the camera, then springs back */
  land: 0,
  /** seconds since the visitor last turned the camera by hand; the follow camera waits before taking over */
  lookIdle: 9,
  reset() {
    this.keys.clear()
    this.stick.x = this.stick.y = 0
    this.pinch = 0
    this.yaw = 0
    this.pitch = 0.3
    this.blend = 0
    this.speed = 0
    this.vx = this.vz = this.ax = this.az = this.turnRate = 0
    this.y = this.vy = this.land = 0
    this.grounded = true
    this.jumpAsk = this.lookIdle = 9
  },
}
