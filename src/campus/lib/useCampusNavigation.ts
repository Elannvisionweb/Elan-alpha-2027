// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildInstructions,
  createOffRouteTracker,
  cumulativeDistances,
  locateOnRoute,
  offRouteState,
} from "./guidance";

/**
 * Navigation state machine on top of the campus graph.
 *   idle -> preview (route shown, from GPS or a chosen start place)
 *        -> active  (live: progress, off-route detection, rerouting)
 *        -> arrived
 */
export function useCampusNavigation({ graph, userPos, accuracy }) {
  const [dest, setDest] = useState(null); // place object
  const [startPlace, setStartPlace] = useState(null); // place object when not using GPS
  const [route, setRoute] = useState(null);
  const [error, setError] = useState(null);
  const [phase, setPhase] = useState("idle");
  const [rerouteCount, setRerouteCount] = useState(0);
  const tracker = useRef(createOffRouteTracker());
  const userRef = useRef(userPos);
  userRef.current = userPos;

  const compute = useCallback(
    (from, destination) => {
      if (!graph || !destination || !from) return null;
      const r = graph.route(from, {
        point: destination.point,
        footprint: destination.footprint,
        entrances: destination.entrances,
      });
      if (!r.ok) {
        setError(
          r.reason === "no_network_near_start"
            ? "No mapped walking path connects your start point to this destination."
            : "No walking route is available to this destination with the current path data."
        );
        setRoute(null);
        return null;
      }
      setError(null);
      // Progress is tracked along the whole walk, including the short access leg
      // from the start position onto the network, so standing at the start
      // point is never reported as "off route".
      const lead = r.accessStart.length > 1 ? [r.accessStart.from] : [];
      const track = [...lead, ...r.points];
      const cum = cumulativeDistances(track);
      const offset = lead.length ? r.accessStart.length : 0;
      const steps = buildInstructions(r).map((s) => ({ ...s, distanceFromStart: s.distanceFromStart + offset }));
      const routeObj = { ...r, track, cum, steps, destination };
      setRoute(routeObj);
      return routeObj;
    },
    [graph]
  );

  const plan = useCallback(
    (destination, { from } = {}) => {
      setDest(destination);
      setPhase("preview");
      tracker.current.reset();
      const start = from ?? userRef.current;
      if (!start) {
        setRoute(null);
        setError(null);
        return;
      }
      compute(start, destination);
    },
    [compute]
  );

  const chooseStartPlace = useCallback(
    (place) => {
      setStartPlace(place);
      if (dest && place) compute(place.point, dest);
    },
    [compute, dest]
  );

  const start = useCallback(() => {
    if (!route) return;
    setPhase("active");
    tracker.current.reset();
  }, [route]);

  /** Location was turned off mid-route: keep the route on screen, stop live guidance. */
  const pause = useCallback(() => {
    setPhase((p) => (p === "active" ? "preview" : p));
    tracker.current.reset();
  }, []);

  const stop = useCallback(() => {
    setPhase("idle");
    setDest(null);
    setRoute(null);
    setError(null);
    setStartPlace(null);
    setRerouteCount(0);
  }, []);

  // When GPS becomes available during preview without a chosen start place, compute from GPS.
  useEffect(() => {
    if (phase === "preview" && dest && !route && !startPlace && userPos) compute(userPos, dest);
  }, [phase, dest, route, startPlace, userPos, compute]);

  // Live progress
  const progress = useMemo(() => {
    if (!route || !userPos || phase !== "active") return null;
    const loc = locateOnRoute(route.track, route.cum, userPos);
    const state = offRouteState(loc.crossTrack, accuracy);
    const remaining = loc.remaining + route.accessEnd.length;
    const next = route.steps.find((s) => s.distanceFromStart > loc.along + 3) ?? route.steps[route.steps.length - 1];
    const arrived = remaining < Math.max(15, Math.min(accuracy ?? 15, 30));
    return { ...loc, remaining, state, next, distanceToNext: Math.max(0, next.distanceFromStart - loc.along), arrived };
  }, [route, userPos, accuracy, phase]);

  useEffect(() => {
    if (!progress || phase !== "active") return;
    if (progress.arrived) {
      setPhase("arrived");
      return;
    }
    if (tracker.current.update(progress.state)) {
      setRerouteCount((c) => c + 1);
      compute(userPos, dest);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress]);

  return {
    dest,
    route,
    error,
    phase,
    progress,
    rerouteCount,
    startPlace,
    plan,
    start,
    stop,
    pause,
    chooseStartPlace,
    usingGps: !startPlace,
  };
}
