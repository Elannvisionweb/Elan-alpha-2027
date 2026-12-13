import * as THREE from 'three'
import { newBeat } from '../../lib/showTimeline'

export const DECK_Y = 3.2
export const PERFORMER_R = 6.6
/** stage angle of the mark a selected performer is carried to (0 = dead centre, towards the house) */
export const MARK_ANGLE = -0.46
export const CAM_START_Z = 66
export const TENT_R = 80

/** the seating rises with distance from the ring */
export const rakeY = (r: number) => Math.max(0, r - 16) * 0.2
/** the ground outside: the tent is sunk in, so the midway is level with the top of the seats */
export const GROUND_Y = rakeY(TENT_R)
/** where the visitor stands at the start, out on the midway */
export const OUT_Z = TENT_R + 88

/** Per-frame values shared by the show's components: written once a frame by the director. */
export const show = {
  beat: newBeat(),
  /** world position of the throwing hand's fingertips */
  grip: new THREE.Vector3(),
  /** the stage's current rotation */
  angle: 0,
  /** the Register link is hovered or focused */
  ctaHot: false,
  cta: null as HTMLAnchorElement | null,
  /** the current act's colour world blended over the moonlit base (written by Atmosphere's ActWorld) */
  world: { ambient: new THREE.Color(), fog: new THREE.Color(), under: new THREE.Color(), weight: 0 },
  /** 0..1: the beat of black while the ring carries the next performer to the mark (written by ShowLights) */
  cut: 0,
}

export const markPoint = (out = new THREE.Vector3()) => out.set(Math.sin(MARK_ANGLE) * PERFORMER_R, DECK_Y, Math.cos(MARK_ANGLE) * PERFORMER_R)
