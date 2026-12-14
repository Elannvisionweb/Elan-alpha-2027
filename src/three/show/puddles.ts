/*
 * Shared between the avenue's ground, the bulbs' reflections and every glow laid on the mud, so they all
 * agree on where the water lies. All in world xz, no textures: a few value-noise taps per pixel.
 *
 *   puddle(xz) -> vec2(water, damp)  water: 1 inside a puddle (a crisp shoreline), damp: the dark wet
 *                                    rim around it
 */
export const PUDDLE_GLSL = /* glsl */ `
  float pzHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float pzNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(pzHash(i), pzHash(i + vec2(1.0, 0.0)), f.x), mix(pzHash(i + vec2(0.0, 1.0)), pzHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  vec2 puddle(vec2 p) {
    // two cart ruts wander down the avenue; water collects in them first
    float wander = sin(p.y * 0.07) * 0.8 + sin(p.y * 0.19 + 1.3) * 0.35;
    float r1 = (p.x - 2.3 - wander) / 0.7;
    float r2 = (p.x + 2.1 - wander) / 0.7;
    float rut = max(exp(-r1 * r1), exp(-r2 * r2));
    float n = pzNoise(p * 0.16) * 0.62 + pzNoise(p * 0.55 + 7.0) * 0.26 + pzNoise(p * 2.3 + 3.0) * 0.12;
    float field = n + rut * 0.3;
    // the crown of the road and the far verges drain
    field -= smoothstep(9.0, 20.0, abs(p.x)) * 0.3;
    // and the road is dry where you stand at the gate: no dark pools filling the foreground
    field -= smoothstep(138.0, 158.0, p.y) * 0.14;
    // after the rain on the plaza: small pools in the hollows, damp stone round them, most of it drained
    float water = smoothstep(0.685, 0.70, field);
    float damp = smoothstep(0.56, 0.685, field) * (1.0 - water);
    return vec2(water, damp);
  }
`

/**
 * The lure: every scroll gesture sends a ripple of light down the festoons towards the tent. `t0` is
 * performance time in seconds; anything lit along the avenue reads it and flares as the front passes.
 */
export const lure = { t0: -99 }
export const LURE_SPEED = 55
export const lureNow = () => performance.now() / 1000

/** how hard a thing at depth `z` flares right now (0..1): a soft front running from the camera to the door */
export function lureAt(z: number, now: number, fromZ: number, toZ: number) {
  const age = now - lure.t0
  if (age < 0 || age > 2.4) return 0
  // a bright crest, and a dimmer wake behind it
  const front = fromZ - age * LURE_SPEED
  if (front < toZ - 6) return 0
  const d = (z - front) / 3.6
  const wake = d > 0 ? 0.22 * Math.exp(-d * 0.35) : 0
  return (Math.exp(-d * d) + wake) * (1 - age / 2.4)
}
