// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
/**
 * Campus pedestrian graph + A* routing.
 *
 * Input is the processed pedestrian-network.json:
 *   nodes: [{id, e, n, component}]
 *   edges: [{id, a, b, length, geometry:[[e,n],...], pathType, isAvailable, isRestricted, accessibility}]
 * All coordinates are map-frame metres (ENU). Routes only ever follow edge
 * geometry; the only non-network legs are the short "access" legs from the
 * user's snapped position / to a destination, which are returned separately
 * so the UI can draw them differently (they are NOT verified paths).
 */
import { dist, projectOnSegment, polylineLength } from "./geometry2d";

const P = ([e, n]) => ({ e, n });

class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(item, pri) {
    const a = this.a;
    a.push({ item, pri });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].pri <= a[i].pri) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].pri < a[m].pri) m = l;
        if (r < a.length && a[r].pri < a[m].pri) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top.item;
  }
}

export function createCampusGraph(network, { avoidSteps = false } = {}) {
  const nodes = new Map(network.nodes.map((n) => [n.id, { ...n }]));
  const edges = new Map();
  const adj = new Map([...nodes.keys()].map((k) => [k, []]));

  for (const raw of network.edges) {
    if (!nodes.has(raw.a) || !nodes.has(raw.b)) continue;
    const e = { ...raw, pts: raw.geometry.map(P) };
    edges.set(e.id, e);
    adj.get(e.a).push(e);
    adj.get(e.b).push(e);
  }

  const usable = (e) =>
    e.isAvailable !== false && !e.isRestricted && !(avoidSteps && e.accessibility === "steps");

  const degree = (id) => (adj.get(id) ?? []).filter(usable).length;

  /** Nearest point on any usable edge, optionally limited to a component. */
  function snap(point, { component = null, maxDistance = Infinity } = {}) {
    let best = null;
    for (const e of edges.values()) {
      if (!usable(e)) continue;
      if (component !== null && nodes.get(e.a).component !== component) continue;
      let along = 0;
      for (let i = 1; i < e.pts.length; i++) {
        const segLen = dist(e.pts[i - 1], e.pts[i]);
        const pr = projectOnSegment(point, e.pts[i - 1], e.pts[i]);
        if (!best || pr.distance < best.distance) {
          best = { edge: e, segIndex: i - 1, point: pr.point, distance: pr.distance, along: along + pr.t * segLen };
        }
        along += segLen;
      }
    }
    if (!best || best.distance > maxDistance) return null;
    return best;
  }

  /** Best snap per edge, nearest first, within `slack` m of the overall nearest. */
  function snapCandidates(point, { component = null, k = 5, slack = 60 } = {}) {
    const perEdge = [];
    for (const e of edges.values()) {
      if (!usable(e)) continue;
      if (component !== null && nodes.get(e.a).component !== component) continue;
      let best = null, along = 0;
      for (let i = 1; i < e.pts.length; i++) {
        const segLen = dist(e.pts[i - 1], e.pts[i]);
        const pr = projectOnSegment(point, e.pts[i - 1], e.pts[i]);
        if (!best || pr.distance < best.distance) {
          best = { edge: e, segIndex: i - 1, point: pr.point, distance: pr.distance, along: along + pr.t * segLen };
        }
        along += segLen;
      }
      if (best) perEdge.push(best);
    }
    perEdge.sort((a, b) => a.distance - b.distance);
    if (!perEdge.length) return [];
    const limit = perEdge[0].distance + slack;
    return perEdge.filter((c) => c.distance <= limit).slice(0, k);
  }

  /** Nearest graph node (optionally restricted to a component). */
  function nearestNode(point, component = null) {
    let best = null;
    for (const n of nodes.values()) {
      if (component !== null && n.component !== component) continue;
      if (degree(n.id) === 0) continue;
      const d = dist(point, n);
      if (!best || d < best.d) best = { node: n, d };
    }
    return best;
  }

  /**
   * Destination resolution: entrance nodes if mapped, else the closest
   * network point(s) to the target polygon / point. Returns graph goal info.
   */
  function resolveTargets(target) {
    // target: {point:{e,n}, footprint?:[{e,n}], entrances?:[{position:[e,n]}]}
    // Mapped entrances win. Otherwise: the nearest network point on each of
    // a few edges around the footprint (a building may face several paths).
    const ents = (target.entrances ?? []).map((ent) => P(ent.position));
    if (ents.length) {
      return ents
        .map((pt) => snap(pt))
        .filter(Boolean)
        .map((s, i) => ({ snapped: s, accessFrom: s.point, accessTo: ents[i] }));
    }
    if (target.footprint?.length) {
      const byEdge = new Map();
      for (const v of target.footprint) {
        for (const c of snapCandidates(v, { k: 4, slack: 25 })) {
          const d = distanceToFootprint(c.point, target.footprint);
          const cur = byEdge.get(c.edge.id);
          if (!cur || d < cur.d) byEdge.set(c.edge.id, { c, d });
        }
      }
      const list = [...byEdge.values()].sort((a, b) => a.d - b.d);
      if (list.length) {
        const limit = list[0].d + 25;
        return list
          .filter((x) => x.d <= limit)
          .slice(0, 4)
          .map(({ c }) => ({ snapped: c, accessFrom: c.point, accessTo: nearestVertex(target.footprint, c.point) }));
      }
    }
    const s = snap(target.point);
    return s ? [{ snapped: s, accessFrom: s.point, accessTo: target.point }] : [];
  }

  function distanceToFootprint(p, poly) {
    let bd = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) bd = Math.min(bd, projectOnSegment(p, poly[j], poly[i]).distance);
    return bd;
  }

  function nearestVertex(poly, p) {
    let best = poly[0], bd = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const pr = projectOnSegment(p, poly[j], poly[i]);
      if (pr.distance < bd) { bd = pr.distance; best = pr.point; }
    }
    return best;
  }

  /**
   * A* between two snapped positions. Each snapped position lies on an edge;
   * we add virtual start/goal vertices that split those edges.
   */
  function route(startPoint, target) {
    const goals = resolveTargets(target);
    if (!goals.length) return { ok: false, reason: "destination_unreachable" };
    // Try a few nearby entry points onto the network (and a few goal-side
    // points) and keep the shortest total walk: the very nearest path is not
    // always the one that leads to the destination efficiently.
    let best = null;
    let anyStart = false;
    for (const goal of goals) {
      const goalComp = nodes.get(goal.snapped.edge.a).component;
      const starts = snapCandidates(startPoint, { component: goalComp });
      if (starts.length) anyStart = true;
      for (const s of starts) {
        const r = routeFrom(startPoint, s, goal);
        if (r.ok && (!best || r.totalLength < best.totalLength)) best = r;
      }
    }
    if (!anyStart) return { ok: false, reason: "no_network_near_start" };
    return best ?? { ok: false, reason: "no_path" };
  }

  function routeFrom(startPoint, start, goal) {

    const S = "__start", G = "__goal";
    const virt = new Map(); // node -> [{to, cost, pts}]
    const addVirt = (from, to, cost, pts) => {
      if (!virt.has(from)) virt.set(from, []);
      virt.get(from).push({ to, cost, pts });
    };
    const splitEdge = (snapInfo, vId) => {
      const e = snapInfo.edge;
      const before = [...e.pts.slice(0, snapInfo.segIndex + 1), snapInfo.point];
      const after = [snapInfo.point, ...e.pts.slice(snapInfo.segIndex + 1)];
      const lb = polylineLength(before), la = polylineLength(after);
      addVirt(vId, e.a, lb, [...before].reverse());
      addVirt(e.a, vId, lb, before);
      addVirt(vId, e.b, la, after);
      addVirt(e.b, vId, la, [...after].reverse());
      return { e, before, after };
    };
    const sSplit = splitEdge(start, S);
    splitEdge(goal.snapped, G);
    // Both on same edge: direct leg along the edge
    if (start.edge.id === goal.snapped.edge.id) {
      const a = start.along, b = goal.snapped.along;
      const pts = a <= b ? sliceAlong(start.edge.pts, a, b) : sliceAlong(start.edge.pts, b, a).reverse();
      addVirt(S, G, Math.abs(b - a), pts);
    }
    void sSplit;

    const coord = (id) => (id === S ? start.point : id === G ? goal.snapped.point : nodes.get(id));
    const goalPt = goal.snapped.point;
    const gScore = new Map([[S, 0]]);
    const prev = new Map();
    const open = new MinHeap();
    open.push(S, dist(start.point, goalPt));
    const closed = new Set();

    while (open.size) {
      const cur = open.pop();
      if (cur === G) break;
      if (closed.has(cur)) continue;
      closed.add(cur);
      const neighbours = [];
      if (cur !== S) {
        for (const e of adj.get(cur) ?? []) {
          if (!usable(e)) continue;
          if (e.id === start.edge.id || e.id === goal.snapped.edge.id) continue; // replaced by virtual splits
          const fwd = e.a === cur;
          neighbours.push({ to: fwd ? e.b : e.a, cost: e.length, pts: fwd ? e.pts : [...e.pts].reverse(), edge: e });
        }
      }
      for (const v of virt.get(cur) ?? []) neighbours.push(v);
      for (const nb of neighbours) {
        const g = gScore.get(cur) + nb.cost;
        if (g < (gScore.get(nb.to) ?? Infinity)) {
          gScore.set(nb.to, g);
          prev.set(nb.to, { from: cur, pts: nb.pts, edge: nb.edge ?? null });
          open.push(nb.to, g + dist(coord(nb.to), goalPt));
        }
      }
    }
    if (!prev.has(G)) return { ok: false, reason: "no_path" };

    const legs = [];
    for (let v = G; v !== S; v = prev.get(v).from) legs.push({ node: v, ...prev.get(v) });
    legs.reverse();
    const points = [];
    const junctions = []; // indexes into points where a graph vertex sits
    for (const leg of legs) {
      for (let i = points.length ? 1 : 0; i < leg.pts.length; i++) points.push(leg.pts[i]);
      if (leg.node !== G) junctions.push({ index: points.length - 1, nodeId: leg.node, degree: degree(leg.node) });
    }
    const networkLength = gScore.get(G);
    return {
      ok: true,
      points,
      junctions,
      networkLength,
      accessStart: { from: startPoint, to: start.point, length: start.distance },
      accessEnd: { from: goal.accessFrom, to: goal.accessTo, length: dist(goal.accessFrom, goal.accessTo) },
      totalLength: networkLength + start.distance + dist(goal.accessFrom, goal.accessTo),
      edgesUsed: legs.filter((l) => l.edge).map((l) => l.edge.id),
    };
  }

  return { nodes, edges, snap, nearestNode, route, degree, usable };
}

/** Sub-polyline between distances a <= b along pts. */
export function sliceAlong(pts, a, b) {
  const out = [];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const L = dist(pts[i - 1], pts[i]);
    const lerp = (d) => {
      const t = L === 0 ? 0 : (d - acc) / L;
      return { e: pts[i - 1].e + t * (pts[i].e - pts[i - 1].e), n: pts[i - 1].n + t * (pts[i].n - pts[i - 1].n) };
    };
    if (!out.length && a <= acc + L) out.push(lerp(Math.max(a, acc)));
    if (out.length) {
      if (b <= acc + L) { out.push(lerp(b)); return out; }
      out.push(pts[i]);
    }
    acc += L;
  }
  return out;
}
