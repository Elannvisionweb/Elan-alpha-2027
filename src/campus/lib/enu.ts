// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
/**
 * Geodetic (WGS84 lat/lon) <-> local East-North-Up (ENU) conversion.
 *
 * Implemented as an exact geodetic -> ECEF -> ENU rotation about a fixed
 * campus origin (not a lat/lon multiplier). Over the ~3 km IITH campus the
 * horizontal error versus a true geodesic is well under 1 cm. Altitude is
 * treated as 0 because the campus model is a flat ground plane.
 *
 * Units: metres. East = +e, North = +n.
 * This module has no browser/Three.js dependencies so it can be used by the
 * Node import pipeline and by unit tests.
 */

const WGS84_A = 6378137.0;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = WGS84_F * (2 - WGS84_F);

const DEG = Math.PI / 180;

export function geodeticToEcef(latDeg, lonDeg, h = 0) {
  const lat = latDeg * DEG;
  const lon = lonDeg * DEG;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  return {
    x: (N + h) * cosLat * Math.cos(lon),
    y: (N + h) * cosLat * Math.sin(lon),
    z: (N * (1 - WGS84_E2) + h) * sinLat,
  };
}

export function ecefToGeodetic(x, y, z) {
  // Iterative solution; converges to sub-millimetre in a few iterations.
  const lon = Math.atan2(y, x);
  const p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - WGS84_E2));
  let h = 0;
  for (let i = 0; i < 6; i++) {
    const sinLat = Math.sin(lat);
    const N = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
    h = p / Math.cos(lat) - N;
    lat = Math.atan2(z, p * (1 - (WGS84_E2 * N) / (N + h)));
  }
  return { lat: lat / DEG, lon: lon / DEG, h };
}

/**
 * Creates a local ENU frame anchored at a geographic origin.
 * @param {{lat:number, lon:number}} origin
 */
export function createEnuFrame(origin) {
  if (!isFiniteLatLon(origin?.lat, origin?.lon)) {
    throw new Error("createEnuFrame: invalid origin");
  }
  const lat0 = origin.lat * DEG;
  const lon0 = origin.lon * DEG;
  const sLat = Math.sin(lat0);
  const cLat = Math.cos(lat0);
  const sLon = Math.sin(lon0);
  const cLon = Math.cos(lon0);
  const o = geodeticToEcef(origin.lat, origin.lon, 0);

  return {
    origin: { lat: origin.lat, lon: origin.lon },
    /** lat/lon (deg) -> {e, n, u} metres */
    toEnu(lat, lon, h = 0) {
      const p = geodeticToEcef(lat, lon, h);
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const dz = p.z - o.z;
      return {
        e: -sLon * dx + cLon * dy,
        n: -sLat * cLon * dx - sLat * sLon * dy + cLat * dz,
        u: cLat * cLon * dx + cLat * sLon * dy + sLat * dz,
      };
    },
    /** {e, n, u} metres -> lat/lon (deg). u defaults to the ellipsoid surface. */
    toGeodetic(e, n, u) {
      // If u is not given, solve for the point on the ellipsoid (h = 0)
      // directly below (e, n): iterate on the up component.
      let up = u ?? 0;
      let result;
      for (let i = 0; i < (u === undefined ? 3 : 1); i++) {
        const dx = -sLon * e - sLat * cLon * n + cLat * cLon * up;
        const dy = cLon * e - sLat * sLon * n + cLat * sLon * up;
        const dz = cLat * n + sLat * up;
        result = ecefToGeodetic(o.x + dx, o.y + dy, o.z + dz);
        if (u === undefined) up -= result.h;
      }
      return { lat: result.lat, lon: result.lon };
    },
  };
}

export function isFiniteLatLon(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/** Great-circle distance in metres (haversine, mean Earth radius). */
export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371008.8;
  const dLat = (lat2 - lat1) * DEG;
  const dLon = (lon2 - lon1) * DEG;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
