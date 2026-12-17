/**
 * Stills of the stage's own closed curtain (MidwayCurtain, the seam spot on, the house dark) that HeroBridge shows
 * while the stage compiles. MidwayCurtain is built in the camera's own space to fill the frame: its height is always
 * the screen's, its spot and its press sit at fixed fractions of that height, and only its folds change with the
 * screen's shape (their width is the height × 0.15 × clamp(aspect / 1.6, 0.62, 1)). So a still sized to the screen's
 * height and centred lands on the live curtain, as long as it was taken at a shape with the same fold width: one at
 * 2.4:1 (any screen from 1.6:1 up), one at 4:3 (1.1 to 1.6) and one square (narrower, phones included).
 */
const STILLS = [
  { from: 1.6, src: '/assets/stage/curtain-closed-wide.webp', aspect: 2.4 },
  { from: 1.1, src: '/assets/stage/curtain-closed-mid.webp', aspect: 1366 / 1024 },
  { from: 0, src: '/assets/stage/curtain-closed-square.webp', aspect: 1 },
]

/** the still for a screen of this shape */
export const curtainStillFor = (aspect: number) => STILLS.find((s) => aspect >= s.from) ?? STILLS[STILLS.length - 1]
