import { useEffect, useRef, useState } from 'react'
import { gsap, ScrollTrigger } from '../lib/motion'
import { useApp } from '../lib/store'
import './loader.css'

/**
 * A plain black veil held over the page while the hero's assets load and the
 * stage renders its first frame. It then fades away onto the closed curtains.
 */
export default function Loader() {
  const loaded = useApp((s) => s.loaded)
  const sceneReady = useApp((s) => s.sceneReady)
  const root = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState(false)
  const exiting = useRef(false)
  const tween = useRef<gsap.core.Tween | null>(null)

  useEffect(() => {
    if (!loaded || !sceneReady || exiting.current || !root.current) return
    exiting.current = true
    // measure every scroll trigger now, while the screen is still black, so the
    // hand-off from the intro to scrolling never stalls
    ScrollTrigger.refresh()
    useApp.getState().setPhase('intro')
    tween.current = gsap.to(root.current, {
      autoAlpha: 0,
      duration: 1.2,
      ease: 'sine.inOut',
      onComplete: () => setGone(true),
    })
  }, [loaded, sceneReady])

  useEffect(() => () => void tween.current?.kill(), [])

  if (gone) return null
  return (
    <div className="loader" ref={root} role="status" aria-live="polite">
      <span className="sr-only">Loading</span>
    </div>
  )
}
