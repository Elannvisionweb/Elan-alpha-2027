// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * All builders take points already converted to model space: [{x, z}].
 * Shapes are built in the XY plane with y = -z and rotated -90° about X,
 * so shape Y maps to world -Z... we instead build directly in XZ.
 */

/** Flat ribbon along a polyline, width in metres, at height y. */
export function ribbonGeometry(points, width, y = 0) {
  const n = points.length;
  if (n < 2) return null;
  const pos = new Float32Array(n * 2 * 3);
  const idx = [];
  const half = width / 2;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z;
    const L = Math.hypot(dx, dz) || 1;
    dx /= L; dz /= L;
    // normal in XZ plane
    const nx = -dz, nz = dx;
    pos.set([p.x + nx * half, y, p.z + nz * half, p.x - nx * half, y, p.z - nz * half], i * 6);
    if (i < n - 1) {
      const k = i * 2;
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // ensure normals point up regardless of winding
  const nrm = g.getAttribute("normal");
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  return g;
}

export function mergedRibbons(lines, y) {
  const geos = lines.map((l) => ribbonGeometry(l.points, l.width, y)).filter(Boolean);
  if (!geos.length) return null;
  const m = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return m;
}

/** THREE.Shape from model points. Shape (u, v) = (x, -z) so that after rotateX(-90°) it lands on (x, z). */
function shapeOf(points) {
  const s = new THREE.Shape();
  points.forEach((p, i) => (i ? s.lineTo(p.x, -p.z) : s.moveTo(p.x, -p.z)));
  s.closePath();
  return s;
}

/** Extruded building prism standing on y = 0. */
export function buildingGeometry(points, height) {
  const g = new THREE.ExtrudeGeometry(shapeOf(points), { depth: height, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); // extrude +Z becomes +Y
  return g;
}

/** Flat filled polygon at height y. */
export function flatPolygonGeometry(points, y = 0) {
  const g = new THREE.ShapeGeometry(shapeOf(points));
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

export function mergedFlatPolygons(polys, y) {
  const geos = polys.map((p) => flatPolygonGeometry(p, y));
  if (!geos.length) return null;
  const m = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return m;
}

/** Closed outline as line positions. */
export function outlineGeometry(points, y = 0) {
  const arr = [];
  for (const p of points) arr.push(p.x, y, p.z);
  arr.push(points[0].x, y, points[0].z);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3));
  return g;
}

/** Outward-tapered ground skirt hugging a closed footprint (v = 0 inner rim, v = 1 outer edge). */
export function perimeterSkirtGeometry(points, width, y = 0.44) {
  const n = points?.length ?? 0;
  if (n < 3) return null;
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    area2 += a.x * b.z - b.x * a.z;
  }
  const s = area2 >= 0 ? 1 : -1;
  const pos = new Float32Array((n + 1) * 2 * 3);
  const uv = new Float32Array((n + 1) * 2 * 2);
  const idx = [];
  for (let i = 0; i <= n; i++) {
    const k = i % n;
    const prev = points[(k - 1 + n) % n];
    const cur = points[k];
    const next = points[(k + 1) % n];
    let ax = cur.x - prev.x, az = cur.z - prev.z;
    const al = Math.hypot(ax, az) || 1;
    ax /= al; az /= al;
    let bx = next.x - cur.x, bz = next.z - cur.z;
    const bl = Math.hypot(bx, bz) || 1;
    bx /= bl; bz /= bl;
    const n1x = s * az, n1z = -s * ax;
    const n2x = s * bz, n2z = -s * bx;
    let mx = n1x + n2x, mz = n1z + n2z;
    const ml = Math.hypot(mx, mz);
    if (ml < 1e-4) {
      mx = n1x; mz = n1z;
    } else {
      mx /= ml; mz /= ml;
    }
    const dot = Math.max(0.45, mx * n1x + mz * n1z);
    const miter = Math.min(width * 2.2, width / dot);
    const v = i * 6;
    pos[v] = cur.x; pos[v + 1] = y; pos[v + 2] = cur.z;
    pos[v + 3] = cur.x + mx * miter; pos[v + 4] = y; pos[v + 5] = cur.z + mz * miter;
    const t = i * 4;
    uv[t] = i / n; uv[t + 1] = 0;
    uv[t + 2] = i / n; uv[t + 3] = 1;
    if (i < n) {
      const p = i * 2;
      idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
