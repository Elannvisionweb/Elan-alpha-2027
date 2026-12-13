import type { PerformerId } from '../../data/pages/show'

/**
 * Performances, as joint rotations away from the pose each figure was drawn in.
 * Seen from the front, +z turns a joint counter-clockwise; −x brings a limb towards the viewer.
 * L is the figure's own left, on the viewer's right: the throwing arm for all four.
 */
export type Euler = [number, number, number]
export const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR', 'thL', 'knL', 'anL', 'thR', 'knR', 'anR'] as const
export type Joint = (typeof JOINTS)[number]
export type Pose = Partial<Record<Joint, Euler>> & {
  /** whole figure: lift, shift towards the viewer, lean sideways, turn */
  hop?: number
  push?: number
  slide?: number
  spin?: number
}

/** how a key is reached: smooth, sharp (a flick), overshoot (a settle with weight), hold (dead still, then gone) */
type Ease = 'smooth' | 'sharp' | 'over' | 'hold'
export type Key = [number, Pose, Ease?]
export type Clip = Key[]

const WIND: Pose = {
  hips: [0, 0.04, 0.03],
  spine: [-0.1, 0.1, 0.08],
  chest: [-0.1, 0.14, 0.06],
  head: [0.1, -0.24, -0.1],
  shL: [0.5, 0.2, 0.75],
  elL: [0.25, 0, 0.95],
  wrL: [0.2, 0, 0.75],
  shR: [-0.5, 0, -0.32],
  thL: [0.08, 0, 0.05],
  hop: -0.05,
  slide: -0.12,
}
const RELEASE: Pose = {
  hips: [0.05, -0.04, -0.05],
  spine: [0.22, -0.1, -0.06],
  chest: [0.2, -0.14, -0.08],
  head: [0.08, 0.2, 0.05],
  shL: [-1.0, 0, -0.12],
  elL: [-0.4, 0, -1.25],
  wrL: [-0.5, 0, -1.2],
  shR: [0.4, 0, 0.24],
  thL: [-0.18, 0, 0],
  push: 0.2,
  slide: 0.14,
}
const FOLLOW: Pose = { ...RELEASE, spine: [0.28, -0.14, -0.08], chest: [0.2, -0.16, -0.1], shL: [-0.6, 0, -0.3], elL: [-0.2, 0, -1.0], wrL: [0.2, 0, -0.5], push: 0.26 }
const PRESENT: Pose = { spine: [0.02, -0.08, 0], chest: [-0.02, -0.1, -0.02], head: [0.03, 0.14, 0.04], shL: [-0.25, 0, 0.18], elL: [-0.1, 0, -0.95], wrL: [0, 0, -0.32], push: 0.05 }

const throwing = (w: Pose, tail: Pose): Clip => [
  [2, w],
  [2.11, RELEASE, 'sharp'],
  [2.5, FOLLOW],
  [3.3, tail, 'over'],
  [4, { ...tail, chest: tail.chest && [tail.chest[0], tail.chest[1] + 0.04, tail.chest[2]] }],
]

const CLIPS: Record<PerformerId, Clip> = {
  // the showman: lifts his chin, rolls his shoulders, the card appears from the fan
  ringmaster: [
    [0, { head: [-0.04, 0, 0] }],
    [0.28, { head: [0.1, 0.34, 0.04], chest: [0, 0.08, 0] }, 'sharp'],
    [0.62, { spine: [-0.1, 0.1, 0.02], chest: [-0.12, 0.14, 0], head: [-0.1, 0.26, -0.08], shL: [0.05, 0, 0.3], elL: [0, 0, 0.2], hop: 0.03 }],
    [1, { spine: [-0.03, 0.14, 0], chest: [-0.04, 0.18, 0], head: [0.1, 0.1, 0.1], shL: [-0.2, 0, 0.42], elL: [-0.2, 0, 0.34], wrL: [0, 0, 0.3] }, 'over'],
    [1.5, { spine: [0, 0.16, 0], chest: [-0.02, 0.2, 0], head: [0.14, 0.04, 0.14], shL: [-0.3, 0, 0.5], elL: [-0.2, 0, 0.42], wrL: [0, 0, 0.42] }],
    ...throwing(WIND, { ...PRESENT, head: [0.04, 0.2, 0.1] }),
  ],
  // the predator: every move a lurch, the head arrives before the body
  clown: [
    [0, { head: [0.08, 0.1, 0.18], spine: [0.08, 0, 0] }],
    [0.2, { head: [0.1, 0.1, 0.18], spine: [0.08, 0, 0] }, 'hold'],
    [0.26, { head: [-0.05, 0.14, -0.5], spine: [0.12, 0, 0.04] }, 'sharp'],
    [0.56, { head: [-0.02, 0.1, -0.5], spine: [0.18, 0, 0.04], chest: [0.1, 0, 0], push: 0.25 }],
    [0.66, { head: [-0.14, -0.14, 0.46], spine: [0.34, 0, -0.05], chest: [0.24, 0, 0], neck: [0.2, 0, 0], push: 0.62, shR: [-0.3, 0, 0], shL: [-0.3, 0, 0.22] }, 'sharp'],
    [1, { head: [-0.1, -0.1, 0.42], spine: [0.3, 0, -0.04], chest: [0.2, 0, 0], neck: [0.14, 0, 0], push: 0.66, shL: [-0.42, 0, 0.5], elL: [-0.4, 0, 0.5] }],
    [1.46, { head: [-0.1, 0.2, -0.36], spine: [0.26, 0.04, 0], chest: [0.16, 0, 0], neck: [0.14, 0, 0], push: 0.6, shL: [-0.5, 0, 0.8], elL: [-0.5, 0, 1.2] }],
    [1.54, { head: [-0.14, -0.1, 0.5], spine: [0.26, 0.04, 0], chest: [0.16, 0, 0], neck: [0.14, 0, 0], push: 0.6, shL: [-0.5, 0, 0.8], elL: [-0.5, 0, 1.2] }, 'sharp'],
    ...throwing({ ...WIND, push: 0.42, head: [0, -0.5, 0.4] }, { ...PRESENT, spine: [0.16, 0, 0], head: [-0.06, 0.2, 0.44], push: 0.3 }),
  ],
  // the fool: both faces get their moment, a spring off the planted foot and a full turn in the air
  jester: [
    [0, { head: [0, 0.1, 0] }],
    [0.16, { hop: -0.12, knR: [0.34, 0, 0], thR: [-0.2, 0, 0], spine: [0.14, 0, 0], head: [0.1, -0.9, 0], shL: [0.2, 0, 0.3], shR: [0.2, 0, -0.3] }],
    [0.48, { hop: 0.75, spin: Math.PI, chest: [-0.2, 0, 0], head: [-0.1, 0, 0], shL: [0, 0, 1.1], elL: [0, 0, -0.4], shR: [0, 0, -1.1], elR: [0, 0, 0.4], thL: [0, 0, 0.35], knR: [0.5, 0, 0] }, 'sharp'],
    [0.76, { hop: -0.14, spin: Math.PI * 2, spine: [0.2, 0, 0], knR: [0.42, 0, 0], thR: [-0.28, 0, 0], head: [0.14, 0.9, 0], shL: [0.2, 0, -0.2], shR: [0.2, 0, 0.2] }],
    [1, { spin: Math.PI * 2, head: [0, 0.86, 0.12], chest: [-0.05, 0.12, 0], shL: [-0.1, 0, 0.2] }, 'over'],
    [1.25, { spin: Math.PI * 2, head: [0, -0.86, -0.12], chest: [-0.05, -0.12, 0], shL: [-0.1, 0, 0.2] }, 'sharp'],
    [1.55, { spin: Math.PI * 2, head: [0.04, 0.12, 0.1], chest: [-0.05, 0.1, 0], shL: [-0.26, 0, 0.42], elL: [-0.2, 0, 0.4] }, 'over'],
    ...[...throwing({ ...WIND, spin: Math.PI * 2 }, { ...PRESENT, head: [0, 0.3, 0.08], spin: Math.PI * 2 })].map(([t, p, e]): Key => [t, { ...p, spin: Math.PI * 2 }, e]),
  ],
  // the conjurer: stillness, a slow inclined hat, then the arms open and the room follows
  magician: [
    [0, { head: [0.02, 0, 0] }],
    [0.42, { spine: [0.24, 0, 0], chest: [0.18, 0, 0], head: [0.3, 0, 0], shL: [0.14, 0, -0.1], shR: [0.14, 0, 0.1] }],
    [0.58, { spine: [0.24, 0, 0], chest: [0.18, 0, 0], head: [0.32, 0, 0], shL: [0.14, 0, -0.1], shR: [0.14, 0, 0.1] }, 'hold'],
    [0.92, { spine: [-0.08, 0, 0], chest: [-0.12, 0, 0], head: [-0.16, 0.06, 0], shL: [-0.1, 0, 0.5], elL: [0, 0, 0.2], shR: [-0.1, 0, -0.5], elR: [0, 0, -0.2], hop: 0.05 }, 'sharp'],
    [1.12, { spine: [-0.03, 0, 0], chest: [-0.05, 0, 0], head: [-0.02, 0.08, 0], shL: [-0.05, 0, 0.42], shR: [-0.05, 0, -0.42] }, 'over'],
    [1.56, { spine: [0, 0.1, 0], chest: [0, 0.1, 0], head: [0.1, 0.1, 0.1], shL: [-0.25, 0, 0.56], elL: [-0.1, 0, 0.3], wrL: [0, 0, 0.4], shR: [0, 0, -0.32] }],
    ...throwing(WIND, { ...PRESENT, head: [0.06, 0.16, 0.02], shR: [-0.1, 0, -0.14] }),
  ],
}

export const clipFor = (id: PerformerId) => CLIPS[id]

const ease = (t: number, e: Ease = 'smooth') => {
  if (e === 'sharp') return 1 - Math.pow(1 - t, 3.4)
  if (e === 'hold') return t < 0.92 ? 0 : (t - 0.92) / 0.08
  if (e === 'over') {
    const c = 1.9
    const u = t - 1
    return 1 + (c + 1) * u * u * u + c * u * u
  }
  return t * t * (3 - 2 * t)
}

/** Writes the pose at clock `tau` into `out`, keyed by joint then axis. */
export function samplePose(clip: Clip, tau: number, out: Record<string, number>) {
  let i = 0
  while (i < clip.length - 2 && tau >= clip[i + 1][0]) i++
  const [t0, a] = clip[i]
  const [t1, b, e] = clip[i + 1]
  const k = ease(Math.min(1, Math.max(0, (tau - t0) / (t1 - t0))), e)
  for (const j of JOINTS) {
    const ea = a[j]
    const eb = b[j]
    out[`${j}0`] = (ea?.[0] ?? 0) * (1 - k) + (eb?.[0] ?? 0) * k
    out[`${j}1`] = (ea?.[1] ?? 0) * (1 - k) + (eb?.[1] ?? 0) * k
    out[`${j}2`] = (ea?.[2] ?? 0) * (1 - k) + (eb?.[2] ?? 0) * k
  }
  for (const n of ['hop', 'push', 'slide', 'spin'] as const) out[n] = (a[n] ?? 0) * (1 - k) + (b[n] ?? 0) * k
}
