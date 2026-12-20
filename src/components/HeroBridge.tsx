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
 * never from script, so a main thread held by the compile never stalls them. It fades, closed curtain onto closed
 * curtain, once the stage has drawn the midway and handed the inside's shaders to the driver (`sceneReady`) and the
 * thrown card's canvas is up with its shaders done (`cardReady`: its mount and first frames are the longest stalls
 * left, and while its shaders compile the stage's frames can wait behind them). Hero opens the curtain two frames into
 * the fade (in the fade's 0.45 s the live curtain parts by ~2%), not after it. sceneReady now waits for the inside's
 * first draws and both canvases' compiles to finish on the GPU (StageScene: gpuFence): on Direct3D they finish there,
 * after the calls return, and froze the opening for up to 1.6 s on the medium and high tiers.
 */
export default function HeroBridge({ waiting, onFade, onGone }: { waiting: boolean; onFade: () => void; onGone: () => void }) {
  // the stage drawn and its inside handed to the driver (sceneReady), and the card's canvas up (cardReady); or, should
  // the card's own frame loop be starved (a throttled tab), the stage settled by Hero's safety timer
  const settled = useApp((s) => s.sceneReady && (s.cardReady || s.stageSettled))
  const [frame, setFrame] = useState(() => framing(window.innerWidth, window.innerHeight))

  useEffect(() => {
    const fit = () => setFrame(framing(window.innerWidth, window.innerHeight))
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // settled: first uncovered (the stage's canvas back in the compositor's frame, under the still picture: bridge.css),
  // then the fade, once the long frame that costs has gone by (two frames after it), or after eight frames that never
  // showed one. It lands a few frames after the class changes, on the GPU process: a fixed two frames let it slip
  // into the opening on a slow GPU
  const [fading, setFading] = useState(false)
  useEffect(() => {
    if (!settled) return
    let id = 0
    let last = 0
    let frames = 0
    let after = -1
    const tick = (t: number) => {
      if (last && t - last > 120 && after < 0) after = 0
      else if (after >= 0) after++
      last = t
      if (after >= 2 || ++frames >= 8) return setFading(true)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [settled])

  useEffect(() => {
    if (!fading) return
    performance.mark?.('bridge:fade')
    onFade()
    // it fades (bridge.css), then goes; still under the loader, nobody sees it go
    const id = window.setTimeout(onGone, useApp.getState().phase === 'loading' ? 0 : 480)
    return () => window.clearTimeout(id)
  }, [fading, onFade, onGone])

  return (
    <div className={`bridge ${settled ? 'is-uncovered' : ''} ${fading ? 'is-fading' : ''} ${waiting && !settled ? 'is-waiting' : ''}`} aria-hidden>
      <img className="bridge__still" src={frame.src} style={{ width: frame.width, height: frame.height }} alt="" decoding="async" />
      <p className="bridge__hint">Preparing the stage…</p>
    </div>
  )
}
