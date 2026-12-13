// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
/**
 * Campus coordinate transforms.
 *
 * Three coordinate systems are involved:
 *   1. Geographic  – WGS84 lat/lon (what GPS and OpenStreetMap use)
 *   2. Map frame   – local ENU metres (e east, n north) around the campus origin
 *   3. Model frame – Three.js world units (x right, y up, z towards viewer)
 *
 * map -> model is a 2D similarity transform (rotation, uniform scale, offset)
 * followed by the axis swap  x = e', z = -n'. For the generated OSM model the
 * transform is the identity (1 unit = 1 metre, north = -z), but a hand-made
 * GLB model can be aligned by changing campus-map-settings.json.
 *
 * GPS readings use a *separate* calibration (gpsCalibration) that corrects a
 * systematic offset between real GPS and the source map data (OSM imagery
 * offsets are typically 1–10 m). It is fitted from surveyed reference points
 * with fitSimilarity2D().
 */
import { createEnuFrame, isFiniteLatLon } from "./enu";

const DEG = Math.PI / 180;

/** Applies a 2D similarity {rotationDeg, scale, offsetE, offsetN} to (e, n). */
export function applySimilarity(sim, e, n) {
  const r = (sim?.rotationDeg ?? 0) * DEG;
  const s = sim?.scale ?? 1;
  const c = Math.cos(r);
  const si = Math.sin(r);
  return {
    e: s * (c * e - si * n) + (sim?.offsetE ?? 0),
    n: s * (si * e + c * n) + (sim?.offsetN ?? 0),
  };
}

export function invertSimilarity(sim, e, n) {
  const r = (sim?.rotationDeg ?? 0) * DEG;
  const s = sim?.scale ?? 1;
  const x = e - (sim?.offsetE ?? 0);
  const y = n - (sim?.offsetN ?? 0);
  const c = Math.cos(-r);
  const si = Math.sin(-r);
  return { e: (c * x - si * y) / s, n: (si * x + c * y) / s };
}

/**
 * Builds the campus transform from settings (see public/campus-data/campus-map-settings.json).
 */
export function createCampusTransform(settings) {
  const frame = createEnuFrame(settings.origin);
  const model = settings.model ?? {};
  const gps = settings.gpsCalibration ?? {};

  const mapToModel = (e, n) => {
    const p = applySimilarity(model, e, n);
    return { x: p.e, z: -p.n };
  };
  const modelToMap = (x, z) => invertSimilarity(model, x, -z);

  return {
    frame,
    settings,
    /** Source-data lat/lon -> map ENU metres */
    geoToMap(lat, lon) {
      const p = frame.toEnu(lat, lon);
      return { e: p.e, n: p.n };
    },
    mapToGeo(e, n) {
      return frame.toGeodetic(e, n);
    },
    mapToModel,
    modelToMap,
    geoToModel(lat, lon) {
      const p = frame.toEnu(lat, lon);
      return mapToModel(p.e, p.n);
    },
    modelToGeo(x, z) {
      const p = modelToMap(x, z);
      return frame.toGeodetic(p.e, p.n);
    },
    /**
     * Raw GPS reading -> map ENU metres, applying the GPS calibration.
     * Returns null for invalid coordinates (never a fallback position).
     */
    gpsToMap(lat, lon) {
      if (!isFiniteLatLon(lat, lon)) return null;
      const p = frame.toEnu(lat, lon);
      return applySimilarity(gps, p.e, p.n);
    },
    calibrationStatus: gps.status ?? "uncalibrated",
  };
}

/**
 * Least-squares 2D similarity (Umeyama) mapping `from` points onto `to` points.
 * pairs: [{from:{e,n}, to:{e,n}}]  (needs >= 2 non-coincident pairs)
 * Returns {rotationDeg, scale, offsetE, offsetN, rmsError, residuals}.
 */
export function fitSimilarity2D(pairs, { allowScale = true } = {}) {
  if (!Array.isArray(pairs) || pairs.length < 2) {
    throw new Error("fitSimilarity2D needs at least 2 reference point pairs");
  }
  const k = pairs.length;
  let fx = 0, fy = 0, tx = 0, ty = 0;
  for (const p of pairs) {
    fx += p.from.e; fy += p.from.n; tx += p.to.e; ty += p.to.n;
  }
  fx /= k; fy /= k; tx /= k; ty /= k;

  let a = 0, b = 0, varF = 0;
  for (const p of pairs) {
    const x1 = p.from.e - fx, y1 = p.from.n - fy;
    const x2 = p.to.e - tx, y2 = p.to.n - ty;
    a += x1 * x2 + y1 * y2;
    b += x1 * y2 - y1 * x2;
    varF += x1 * x1 + y1 * y1;
  }
  if (varF < 1e-9) throw new Error("Reference points are coincident");
  const theta = Math.atan2(b, a);
  const scale = allowScale ? Math.hypot(a, b) / varF : 1;
  const c = Math.cos(theta), s = Math.sin(theta);
  const offsetE = tx - scale * (c * fx - s * fy);
  const offsetN = ty - scale * (s * fx + c * fy);
  const sim = { rotationDeg: theta / DEG, scale, offsetE, offsetN };

  const residuals = pairs.map((p) => {
    const q = applySimilarity(sim, p.from.e, p.from.n);
    return Math.hypot(q.e - p.to.e, q.n - p.to.n);
  });
  const rmsError = Math.sqrt(residuals.reduce((t, r) => t + r * r, 0) / k);
  return { ...sim, rmsError, residuals };
}

/**
 * Validates a transform against surveyed reference points:
 * refs: [{name, gps:{lat,lon}, map:{e,n}}] where `map` is where that point
 * is in the source data / model. Returns per-point error in metres.
 */
export function validateReferencePoints(transform, refs) {
  return refs.map((r) => {
    const p = transform.gpsToMap(r.gps.lat, r.gps.lon);
    return {
      name: r.name,
      errorMeters: p ? Math.hypot(p.e - r.map.e, p.n - r.map.n) : null,
    };
  });
}
