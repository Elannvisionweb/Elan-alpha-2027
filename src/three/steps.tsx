import { createContext, startTransition, useContext, useEffect, useState, type ReactNode } from 'react'
import { useApp } from '../lib/store'

/**
 * The stage's world mounted a piece at a time, in tree order: each <Step i> renders once every step before it has
 * committed, as its own transition. Mounted as one transition the world still committed in a few large blocks: on a
 * 4x-throttled phone two frames of ~450 ms at the gate, each building several heavy pieces (the big top, the house,
 * the turntable, the title sign: measured 2026-12-26). One piece per commit, the browser paints between them.
 * Pieces are built in the same order as before, and nothing is drawn until the warm-up (the last step) has run.
 * A step with nothing to show (its condition false) still passes the turn on, so its children may be conditional.
 * Only at the gate: from the press on (or mounted after it) the rest mounts at once, since the visitor is now waiting
 * on the stage and the way in plays on the compositor. Stepped after the press, the opening came ~0.2-0.7 s later on
 * the Intel UHD and on fast 4G, where the files arrive after the press (measured 2026-12-26).
 */
type Steps = { at: number; done: (i: number) => void }
export const StepCtx = createContext<Steps | null>(null)

export function useSteps(last: number): Steps {
  const [at, setAt] = useState(-1)
  const pressed = useApp((s) => s.phase !== 'loading')
  useEffect(() => startTransition(() => setAt(0)), [])
  useEffect(() => {
    if (pressed) startTransition(() => setAt(last))
  }, [pressed, last])
  return {
    at,
    done: (i) => {
      if (i < last) startTransition(() => setAt((a) => Math.max(a, i + 1)))
    },
  }
}

export function Step({ i, children }: { i: number; children?: ReactNode }) {
  const c = useContext(StepCtx)
  const on = !c || c.at >= i
  useEffect(() => {
    if (on) c?.done(i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on])
  return on ? children : null
}

/** which step has mounted last (Zone re-tags its layers after each) */
export const useStepAt = () => useContext(StepCtx)?.at ?? 0
