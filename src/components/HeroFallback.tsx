import { useEffect, useRef } from 'react'
import { countdown } from '../lib/countdown'
import { gsap } from '../lib/motion'
import { stage } from '../lib/store'

/**
 * Stage for devices without WebGL (or after a GPU failure). Built from the
 * supplied collage and CSS velvet, and driven by the same `stage` values as the
 * 3D scene, so the intro timeline still opens the curtains and raises the lights.
 */
export default function HeroFallback() {
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = root.current
    if (!el) return
    const tick = () => {
      const closing = Math.min(1, Math.max(0, (stage.scroll - 0.08) / 0.54))
      el.style.setProperty('--open', (stage.curtain * (1 - closing)).toFixed(4))
      el.style.setProperty('--lights', stage.lights.toFixed(4))
      el.style.setProperty('--seam', stage.seamSpot.toFixed(4))
      el.style.setProperty('--look', stage.look.toFixed(4))
    }
    gsap.ticker.add(tick)
    tick()
    return () => gsap.ticker.remove(tick)
  }, [])

  return (
    <div className="fallback" ref={root} aria-hidden>
      <div className="fallback__backdrop" />
      <img className="fallback__elephant" src="/assets/elephant.webp" alt="" />
      <div className="fallback__dark" />
      <div className="fallback__curtain fallback__curtain--l" />
      <div className="fallback__curtain fallback__curtain--r" />
      <div className="fallback__valance" />
      <div className="fallback__spot" />
      <div className="fallback__frame" />
      <img className="fallback__title" src="/assets/design/title.svg" alt="" />
      <div className="fallback__sign">
        <img src="/assets/design/signpost.webp" alt="" />
        <p>
          <b>{countdown().big}</b>
          {countdown().small}
        </p>
      </div>
    </div>
  )
}
