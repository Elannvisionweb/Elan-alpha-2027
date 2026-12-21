import { useEffect, useRef, useState } from 'react'
import { countdown } from '../lib/countdown'
import { gsap } from '../lib/motion'
import { stage } from '../lib/store'
import './fallback.css'

/**
 * Stage for devices without WebGL (or after a GPU failure): a still of the midway and the tent
 * (taken from the 3D stage) behind CSS velvet, and driven by the same `stage` values as the
 * 3D scene, so the intro timeline still opens the curtains and raises the lights.
 */
/** the signpost is hidden on narrow screens (hero.css): there it is not even fetched (315 KB on a phone's line) */
const signShown = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 761px)').matches

export default function HeroFallback() {
  const root = useRef<HTMLDivElement>(null)
  const [sign] = useState(signShown)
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
      {/* a still of the midway at midnight, taken from the 3D stage: the tent, its shadow play and the marquee */}
      <picture>
        {/* a tall screen gets its own capture of the stage: the wide one, cropped, cut the marquee's name in half */}
        <source media="(orientation: portrait)" srcSet="/assets/stage/fallback-midway-portrait.webp" />
        <img className="fallback__midway" src="/assets/stage/fallback-midway.webp" alt="" />
      </picture>
      <div className="fallback__dark" />
      <div className="fallback__curtain fallback__curtain--l" />
      <div className="fallback__curtain fallback__curtain--r" />
      <div className="fallback__valance" />
      <div className="fallback__spot" />
      <div className="fallback__frame" />
      {sign && (
        <div className="fallback__sign">
          <img src="/assets/design/signpost.webp" alt="" />
          <p>
            <b>{countdown().big}</b>
            {countdown().small}
          </p>
        </div>
      )}
    </div>
  )
}
