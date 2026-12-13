// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
/** Small 2D geometry helpers in local metres ({e, n} or [e, n]). */

export const dist = (a, b) => Math.hypot(a.e - b.e, a.n - b.n);

/** Projects p onto segment ab. Returns {point, t (0..1), distance}. */
export function projectOnSegment(p, a, b) {
  const dx = b.e - a.e;
  const dy = b.n - a.n;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p.e - a.e) * dx + (p.n - a.n) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const point = { e: a.e + t * dx, n: a.n + t * dy };
  return { point, t, distance: dist(p, point) };
}

export function polylineLength(pts) {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
  return L;
}

/** Ray-casting point-in-polygon. poly: [{e,n}] (open or closed ring). */
export function pointInPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if (
      a.n > p.n !== b.n > p.n &&
      p.e < ((b.e - a.e) * (p.n - a.n)) / (b.n - a.n) + a.e
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/** Signed area (positive = counter-clockwise in e/n). */
export function signedArea(poly) {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    s += poly[j].e * poly[i].n - poly[i].e * poly[j].n;
  }
  return s / 2;
}

/** Area-weighted polygon centroid (falls back to vertex mean). */
export function polygonCentroid(poly) {
  const A = signedArea(poly);
  if (Math.abs(A) < 1e-6) {
    const m = poly.reduce((t, p) => ({ e: t.e + p.e, n: t.n + p.n }), { e: 0, n: 0 });
    return { e: m.e / poly.length, n: m.n / poly.length };
  }
  let ce = 0, cn = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const f = poly[j].e * poly[i].n - poly[i].e * poly[j].n;
    ce += (poly[j].e + poly[i].e) * f;
    cn += (poly[j].n + poly[i].n) * f;
  }
  return { e: ce / (6 * A), n: cn / (6 * A) };
}

/** Distance from p to the polygon boundary (0 if inside when insideIsZero). */
export function distanceToPolygon(p, poly, insideIsZero = true) {
  if (insideIsZero && pointInPolygon(p, poly)) return 0;
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    best = Math.min(best, projectOnSegment(p, poly[j], poly[i]).distance);
  }
  return best;
}

/** Bearing in degrees clockwise from north, for vector a->b. */
export function bearingDeg(a, b) {
  const deg = (Math.atan2(b.e - a.e, b.n - a.n) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Signed smallest difference b - a in degrees, range (-180, 180]. */
export function angleDiff(a, b) {
  let d = ((b - a) % 360 + 540) % 360 - 180;
  return d === -180 ? 180 : d;
}
