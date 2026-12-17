import { useEffect, useState } from 'react'
import { curtainStillFor } from '../lib/curtainStill'
import { useApp } from '../lib/store'
import './bridge.css'

/** the still sized and centred so its curtain lands where the live one will be drawn on this screen (curtainStill.ts) */
function framing(w: number, h: number) {
  const still = curtainStillFor(w / h)
  // height for height: the live curtain always fills the frame's height
  let height = h
  // past 2.4:1 the still is too narrow to cover: fill the width (a slight mismatch, on very few screens)
  if (height * still.aspect < w) height = w / still.aspect
  return { src: still.src, width: Math.ceil(height * still.aspect), height: Math.ceil(height) }
}

/**
 * The closed curtain, as a picture, over the 3D stage while it finishes compiling. The stage mounts and compiles on
 * the way in (from the Enter press: Loader), so for a few seconds after it the canvas has nothing to show yet; this
 * covers it with the same curtain in the same light, framed as the live one is (lib/curtainStill.ts).
 *
 * Its spot and the announcement in it are CSS animations timed from the Enter press (bridge.css, `html.stage-going`),
 * never from script, so a main thread held by the compile never stalls them. Once the stage has settled
 * (`stageSettled`) it fades, closed curtain onto closed curtain, and is gone; Hero holds the opening until then.
 */
export default function HeroBridge({ waiting, onGone }: { waiting: boolean; onGone: () => void }) {
  const settled = useApp((s) => s.stageSettled)
  const [frame, setFrame] = useState(() => framing(window.innerWidth, window.innerHeight))

  useEffect(() => {
    const fit = () => setFrame(framing(window.innerWidth, window.innerHeight))
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  useEffect(() => {
    if (!settled) return
    performance.mark?.('bridge:fade')
    // it fades (bridge.css), then goes; still under the loader, nobody sees it go
    const id = window.setTimeout(onGone, useApp.getState().phase === 'loading' ? 0 : 480)
    return () => window.clearTimeout(id)
  }, [settled, onGone])

  return (
    <div className={`bridge ${settled ? 'is-fading' : ''} ${waiting && !settled ? 'is-waiting' : ''}`} aria-hidden>
      <img className="bridge__still" src={frame.src} style={{ width: frame.width, height: frame.height }} alt="" decoding="async" />
      <p className="bridge__hint">Preparing the stage…</p>
    </div>
  )
}
