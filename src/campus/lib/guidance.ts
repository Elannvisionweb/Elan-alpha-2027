// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
/**
 * Turn-by-turn guidance and live progress along a computed route.
 * Turn instructions are only produced at real graph junctions (degree >= 3),
 * where the network actually offers a choice; elsewhere the route is shown
 * visually without invented instructions.
 */
import { bearingDeg, angleDiff, dist, projectOnSegment } from "./geometry2d";

export const WALKING_SPEED_MPS = 1.25; // ~4.5 km/h, typical campus walking pace

/** Bearing of the route over ~`span` metres starting at index i, in direction dir. */
function bearingAround(points, i, dir, span = 12) {
  const a = points[i];
  let j = i, travelled = 0;
  while (j + dir >= 0 && j + dir < points.length && travelled < span) {
    travelled += dist(points[j], points[j + dir]);
    j += dir;
  }
  if (j === i) return null;
  return dir > 0 ? bearingDeg(a, points[j]) : bearingDeg(points[j], a);
}

export function cumulativeDistances(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + dist(points[i - 1], points[i]));
  return cum;
}

export function buildInstructions(route) {
  if (!route?.ok) return [];
  const { points, junctions } = route;
  const cum = cumulativeDistances(points);
  const steps = [];
  for (const j of junctions) {
    if (j.degree < 3 || j.index <= 0 || j.index >= points.length - 1) continue;
    const inB = bearingAround(points, j.index, -1);
    const outB = bearingAround(points, j.index, +1);
    if (inB === null || outB === null) continue;
    const turn = angleDiff(inB, outB); // + = right (clockwise), - = left
    const abs = Math.abs(turn);
    let action;
    if (abs < 30) continue; // going straight through a junction needs no instruction
    else if (abs < 60) action = turn > 0 ? "slight_right" : "slight_left";
    else if (abs < 135) action = turn > 0 ? "right" : "left";
    else action = turn > 0 ? "sharp_right" : "sharp_left";
    steps.push({ index: j.index, distanceFromStart: cum[j.index], action, turnDeg: Math.round(turn) });
  }
  steps.push({ index: points.length - 1, distanceFromStart: cum[cum.length - 1], action: "arrive" });
  return steps;
}

const PHRASES = {
  straight: "Continue straight at the junction",
  slight_right: "Bear right",
  slight_left: "Bear left",
  right: "Turn right",
  left: "Turn left",
  sharp_right: "Make a sharp right",
  sharp_left: "Make a sharp left",
  arrive: "Destination ahead",
};
export const phraseFor = (action) => PHRASES[action] ?? "";

/**
 * Locates `pos` on the route polyline.
 * Returns {along, remaining, crossTrack, segIndex}.
 */
export function locateOnRoute(points, cum, pos) {
  let best = null;
  for (let i = 1; i < points.length; i++) {
    const pr = projectOnSegment(pos, points[i - 1], points[i]);
    if (!best || pr.distance < best.crossTrack) {
      best = { crossTrack: pr.distance, along: cum[i - 1] + pr.t * (cum[i] - cum[i - 1]), segIndex: i - 1 };
    }
  }
  const total = cum[cum.length - 1];
  return { ...best, remaining: Math.max(0, total - best.along) };
}

/**
 * Off-route decision that respects GPS accuracy:
 *  - unknown when accuracy is too poor to decide (> maxDecisionAccuracy)
 *  - off when cross-track distance exceeds base + accuracy margin
 */
export function offRouteState(crossTrack, accuracy, { base = 20, maxDecisionAccuracy = 40 } = {}) {
  if (!Number.isFinite(accuracy) || accuracy > maxDecisionAccuracy) return "unknown";
  return crossTrack > base + accuracy ? "off" : "on";
}

/**
 * Stateful tracker: requires several consecutive "off" readings before
 * requesting a reroute, and rate-limits reroutes.
 */
export function createOffRouteTracker({ needed = 3, minIntervalMs = 15000 } = {}) {
  let streak = 0;
  let lastReroute = -Infinity;
  return {
    update(state, now = Date.now()) {
      if (state === "off") streak++;
      else if (state === "on") streak = 0;
      // "unknown" keeps the streak unchanged
      if (streak >= needed && now - lastReroute >= minIntervalMs) {
        streak = 0;
        lastReroute = now;
        return true;
      }
      return false;
    },
    reset() { streak = 0; },
  };
}

export function formatDistance(m) {
  if (!Number.isFinite(m)) return "–";
  if (m < 1000) return `${Math.round(m / 5) * 5} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

export function formatWalkTime(m) {
  if (!Number.isFinite(m)) return "–";
  const min = Math.max(1, Math.round(m / WALKING_SPEED_MPS / 60));
  return `${min} min`;
}
