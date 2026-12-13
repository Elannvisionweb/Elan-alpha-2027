// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
import { useCallback, useEffect, useRef, useState } from "react";
import { createLocationFilter } from "./locationFilter";

/**
 * Live browser GPS via navigator.geolocation.watchPosition().
 *
 * - Nothing starts until start() is called from a user action.
 * - Positions stay in memory on the client; nothing is stored or sent.
 * - clearWatch() runs on stop(), on unmount, and when the page is hidden
 *   for a long time (tracking resumes automatically when it is visible again
 *   only if the user had it enabled).
 *
 * status: idle | unsupported | insecure | requesting | searching | active |
 *         weak | stale | denied | unavailable | timeout
 */
export const WATCH_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 20000, // per-reading timeout; watchPosition keeps trying after it fires
  maximumAge: 5000, // accept a cached fix up to 5 s old
};

const STALE_AFTER_MS = 30000;
const HIDDEN_STOP_MS = 60000;

export function useLiveLocation({ toMap, geolocation = typeof navigator !== "undefined" ? navigator.geolocation : undefined }) {
  const [status, setStatus] = useState("idle");
  const [position, setPosition] = useState(null);
  const [error, setError] = useState(null);
  const [permission, setPermission] = useState("unknown");
  const [enabled, setEnabled] = useState(false);
  const watchId = useRef(null);
  const wanted = useRef(false);
  const lastFixAt = useRef(0);
  const filterRef = useRef(null);
  const toMapRef = useRef(toMap);
  toMapRef.current = toMap;

  if (!filterRef.current) {
    filterRef.current = createLocationFilter({ toMap: (lat, lon) => toMapRef.current?.(lat, lon) ?? null });
  }

  // Observe permission state without prompting (where supported).
  useEffect(() => {
    let perm;
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((p) => {
        perm = p;
        setPermission(p.state);
        p.onchange = () => setPermission(p.state);
      })
      .catch(() => {});
    return () => {
      if (perm) perm.onchange = null;
    };
  }, []);

  const clear = useCallback(() => {
    if (watchId.current !== null && geolocation) {
      geolocation.clearWatch(watchId.current);
    }
    watchId.current = null;
  }, [geolocation]);

  const begin = useCallback(() => {
    if (!geolocation) {
      setStatus("unsupported");
      return;
    }
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setStatus("insecure");
      return;
    }
    clear();
    setError(null);
    setStatus((s) => (s === "active" || s === "weak" ? s : "requesting"));
    watchId.current = geolocation.watchPosition(
      (pos) => {
        const c = pos.coords;
        const res = filterRef.current.push({
          latitude: c.latitude,
          longitude: c.longitude,
          accuracy: c.accuracy,
          altitude: c.altitude,
          altitudeAccuracy: c.altitudeAccuracy,
          heading: c.heading,
          speed: c.speed,
          timestamp: pos.timestamp,
        });
        lastFixAt.current = Date.now();
        setPermission("granted");
        if (res.position.e === null) {
          setStatus("searching");
          return;
        }
        // Re-render only when something visible changed
        setPosition((prev) => {
          const p = res.position;
          if (
            prev &&
            !res.accepted &&
            prev.accuracy === p.accuracy &&
            prev.heading === p.heading &&
            prev.speed === p.speed
          ) {
            return { ...prev, timestamp: p.timestamp };
          }
          return p;
        });
        setStatus(res.position.quality === "poor" ? "weak" : "active");
      },
      (err) => {
        setError(err.message || String(err.code));
        if (err.code === 1) {
          // PERMISSION_DENIED: stop; never re-prompt without a user action.
          wanted.current = false;
          setEnabled(false);
          clear();
          setPermission("denied");
          setStatus("denied");
        } else if (err.code === 2) {
          setStatus("unavailable");
        } else if (err.code === 3) {
          setStatus((s) => (s === "active" || s === "weak" ? "stale" : "timeout"));
        }
      },
      WATCH_OPTIONS
    );
    if (lastFixAt.current === 0) setStatus("searching");
  }, [geolocation, clear]);

  const start = useCallback(() => {
    wanted.current = true;
    setEnabled(true);
    filterRef.current.reset();
    lastFixAt.current = 0;
    begin();
  }, [begin]);

  const stop = useCallback(() => {
    wanted.current = false;
    setEnabled(false);
    clear();
    filterRef.current.reset();
    setPosition(null);
    setStatus("idle");
  }, [clear]);

  // Stale detection
  useEffect(() => {
    const id = setInterval(() => {
      if (!wanted.current || !lastFixAt.current) return;
      if (Date.now() - lastFixAt.current > STALE_AFTER_MS) setStatus("stale");
    }, 5000);
    return () => clearInterval(id);
  }, []);

  // Pause when the tab stays hidden; resume if the user still wants tracking.
  useEffect(() => {
    let timer = null;
    const onVis = () => {
      if (document.hidden) {
        timer = setTimeout(() => clear(), HIDDEN_STOP_MS);
      } else {
        clearTimeout(timer);
        if (wanted.current && watchId.current === null) begin();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [begin, clear]);

  // Cleanup on unmount
  useEffect(() => () => clear(), [clear]);

  return {
    status,
    position,
    error,
    permission,
    isTracking: enabled && status !== "denied" && status !== "unsupported" && status !== "insecure",
    start,
    stop,
  };
}
