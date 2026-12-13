// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
/**
 * GPS reading filter (pure, testable; no browser APIs).
 *
 * Every value it outputs comes from a real Geolocation reading. It only
 * decides whether to move the marker, and smooths jitter with a simple
 * accuracy-weighted (1D Kalman-style) blend. It never invents positions.
 *
 *  - Rejects invalid coordinates.
 *  - Ignores sub-accuracy jitter while standing still.
 *  - Treats implausible jumps (> maxSpeed) as outliers until several
 *    consecutive readings agree (then accepts: the user really moved).
 *  - Keeps the last good position when a much worse reading arrives shortly
 *    after a good one, but always reports the *current* reported accuracy.
 */

export const GPS_QUALITY = {
  GOOD: "good", // accuracy <= 20 m
  FAIR: "fair", // <= 50 m
  POOR: "poor", // > 50 m
};

export function qualityFor(accuracy) {
  if (!Number.isFinite(accuracy)) return GPS_QUALITY.POOR;
  if (accuracy <= 20) return GPS_QUALITY.GOOD;
  if (accuracy <= 50) return GPS_QUALITY.FAIR;
  return GPS_QUALITY.POOR;
}

export function createLocationFilter({
  toMap, // (lat, lon) => {e, n} | null
  maxSpeed = 12, // m/s; beyond this a jump is suspicious for a pedestrian
  outlierConfirmations = 3,
  processNoise = 1.5, // m/s of assumed movement uncertainty
  poorAccuracy = 100,
  keepGoodForMs = 30000,
} = {}) {
  let state = null; // {e, n, variance, t, accuracy}
  let outliers = [];

  function reset() {
    state = null;
    outliers = [];
  }

  /**
   * @param {{latitude, longitude, accuracy, timestamp, heading, speed, altitude, altitudeAccuracy}} r
   * @returns {{accepted:boolean, reason:string, position:object|null}}
   */
  function push(r) {
    const map = toMap(r.latitude, r.longitude);
    const accuracy = Number.isFinite(r.accuracy) && r.accuracy > 0 ? r.accuracy : NaN;
    if (!map || !Number.isFinite(accuracy)) {
      return { accepted: false, reason: "invalid", position: snapshot(r, accuracy) };
    }
    const t = r.timestamp ?? Date.now();

    if (!state) {
      state = { e: map.e, n: map.n, variance: accuracy * accuracy, t, accuracy };
      return { accepted: true, reason: "first_fix", position: snapshot(r, accuracy) };
    }

    const dt = Math.max(0.001, (t - state.t) / 1000);
    const d = Math.hypot(map.e - state.e, map.n - state.n);

    // Much worse reading soon after a good fix: keep position, report accuracy honestly.
    if (accuracy > poorAccuracy && state.accuracy <= poorAccuracy / 2 && t - state.t < keepGoodForMs) {
      return { accepted: false, reason: "poor_accuracy_hold", position: snapshot(r, accuracy) };
    }

    // Implausible jump?
    const slack = accuracy + state.accuracy;
    if (d > slack && (d - slack) / dt > maxSpeed) {
      outliers.push({ e: map.e, n: map.n, t });
      if (outliers.length < outlierConfirmations || !outliersAgree(outliers)) {
        if (outliers.length >= outlierConfirmations) outliers.shift();
        return { accepted: false, reason: "outlier", position: snapshot(r, accuracy) };
      }
      // consistent new location: jump there
      outliers = [];
      state = { e: map.e, n: map.n, variance: accuracy * accuracy, t, accuracy };
      return { accepted: true, reason: "relocated", position: snapshot(r, accuracy) };
    }
    outliers = [];

    // Kalman-style blend
    const variance = state.variance + (processNoise * dt) ** 2;
    const k = variance / (variance + accuracy * accuracy);
    const e = state.e + k * (map.e - state.e);
    const n = state.n + k * (map.n - state.n);
    const moved = Math.hypot(e - state.e, n - state.n);
    const jitter = moved < Math.max(1, 0.2 * accuracy);
    state = { e: jitter ? state.e : e, n: jitter ? state.n : n, variance: (1 - k) * variance, t, accuracy };
    return { accepted: !jitter, reason: jitter ? "jitter" : "update", position: snapshot(r, accuracy) };
  }

  function outliersAgree(list) {
    const c = list.reduce((s, p) => ({ e: s.e + p.e / list.length, n: s.n + p.n / list.length }), { e: 0, n: 0 });
    return list.every((p) => Math.hypot(p.e - c.e, p.n - c.n) < 40);
  }

  function snapshot(r, accuracy) {
    const speedOk = Number.isFinite(r.speed) && r.speed !== null && r.speed >= 0;
    // Browsers report heading only while moving; NaN/null means "unknown".
    const headingOk = Number.isFinite(r.heading) && speedOk && r.speed >= 0.5;
    return {
      e: state?.e ?? null,
      n: state?.n ?? null,
      raw: { lat: r.latitude, lon: r.longitude },
      accuracy,
      quality: qualityFor(accuracy),
      timestamp: r.timestamp ?? Date.now(),
      altitude: Number.isFinite(r.altitude) ? r.altitude : null,
      altitudeAccuracy: Number.isFinite(r.altitudeAccuracy) ? r.altitudeAccuracy : null,
      speed: speedOk ? r.speed : null,
      heading: headingOk ? r.heading : null,
    };
  }

  return { push, reset, get state() { return state; } };
}
