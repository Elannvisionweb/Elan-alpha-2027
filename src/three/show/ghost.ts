import * as THREE from 'three'
import { PAL, mix } from '../../lib/palette'

/**
 * The ghost audience's shared pieces: palette colours as GLSL constants and the GLSL that the bodies,
 * their eyes and the painted rows all agree on (who is here right now, and where each head is looking).
 */

/** a hex colour as a GLSL vec3 in linear light, normalised so its brightest channel is k */
export const glslColor = (hex: string, k = 1) => {
  const c = new THREE.Color(hex)
  const m = Math.max(c.r, c.g, c.b, 1e-4) / k
  return `vec3(${(c.r / m).toFixed(4)}, ${(c.g / m).toFixed(4)}, ${(c.b / m).toFixed(4)})`
}

/** cold against the warm tent: the moon fill, some leaning a little towards the interact accent */
export const GHOST_A = glslColor(PAL.fill)
export const GHOST_B = glslColor(mix(PAL.fill, PAL.interact, 0.38))
/** most eyes are a dim cold glint; the few that really look at you burn in the poison accent */
export const EYE_DIM = glslColor(mix(PAL.fill, PAL.lightCore, 0.5))
export const EYE_HOT = glslColor(mix(PAL.poison, PAL.lightCore, 0.25))

export const GHOST_GLSL = /* glsl */ `
  float gHash(float n) { return fract(sin(n) * 43758.5453); }
  // 0..1: whether this spectator is here right now. Most are, most of the time; each fades out on its
  // own slow clock, and the fade itself is not smooth but a stutter, like a bad bulb.
  float gPresence(float s, float t) {
    float n = sin(t * (0.11 + 0.09 * gHash(s + 11.0)) + s * 3.1) * 0.6
            + sin(t * (0.27 + 0.2 * gHash(s + 12.0)) + s * 1.7) * 0.4;
    float p = smoothstep(-0.62, 0.05, n);
    float edge = clamp(p * (1.0 - p) * 4.0, 0.0, 1.0);
    float chatter = step(0.42, gHash(floor(t * 17.0) + s * 0.37));
    return mix(p, p * chatter, edge);
  }
  // the head's yaw, given the visitor in the figure's own frame: the near ones turn to follow you,
  // further than a living neck would; the rest keep to the ring, a few glancing about
  float gYaw(float s, vec3 cam, float t) {
    float watch = smoothstep(19.0, 6.0, length(cam.xz)) * step(0.12, gHash(s + 5.0));
    float toward = clamp(atan(-cam.x, -cam.z), -2.2, 2.2);
    float idle = sin(t * (0.09 + 0.12 * gHash(s)) + s * 7.0) * 0.55 * step(0.55, gHash(s + 2.0));
    // a tremor while they hold you in view
    float tremor = sin(t * 23.0 + s * 5.0) * 0.012 * watch;
    return mix(idle, toward, watch) + tremor;
  }
  vec3 gTurn(vec3 p, float neck, float yaw) {
    float c = cos(yaw), sn = sin(yaw);
    vec3 d = p - vec3(0.0, neck, 0.0);
    return vec3(0.0, neck, 0.0) + vec3(d.x * c + d.z * sn, d.y, -d.x * sn + d.z * c);
  }
`
