import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../../lib/device'
import { gsap } from '../../lib/motion'
import { setNavigationGuard, usePath } from '../../lib/router'
import './page.css'

/**
 * Between booths the tent's striped canvas flaps swing shut, the route changes
 * behind them, and they are drawn back on the new page. With reduced motion pages just swap.
 */
export default function RouteCurtain({ prepare }: { prepare?: (to: string) => Promise<unknown> }) {
  const root = useRef<HTMLDivElement>(null)
  const path = usePath()
  const closed = useRef(false)

  useEffect(() => {
    setNavigationGuard((to) => {
      const el = root.current
      const ready = prepare?.(to) ?? Promise.resolve()
      if (!el || prefersReducedMotion()) return ready.then(() => undefined)
      const q = gsap.utils.selector(el)
      el.querySelector('.rcurtain__label')!.textContent = labelFor(to)
      const shut = new Promise<void>((resolve) => {
        gsap.set(el, { visibility: 'visible' })
        gsap
          .timeline({
            onComplete: () => {
              closed.current = true
              resolve()
            },
          })
          .fromTo(q('.rcurtain__panel--l'), { xPercent: -101 }, { xPercent: 0, duration: 0.6, ease: 'power3.inOut' }, 0)
          .fromTo(q('.rcurtain__panel--r'), { xPercent: 101 }, { xPercent: 0, duration: 0.6, ease: 'power3.inOut' }, 0)
          .fromTo(q('.rcurtain__label'), { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 0.35)
      })
      // the next page's code downloads while the curtain is closing
      return Promise.all([shut, ready]).then(() => undefined)
    })
    return () => setNavigationGuard(null)
  }, [prepare])

  // the new page has rendered behind the curtain: open it
  useEffect(() => {
    const el = root.current
    if (!el || !closed.current) return
    closed.current = false
    const q = gsap.utils.selector(el)
    gsap
      .timeline({ delay: 0.12, onComplete: () => void gsap.set(el, { visibility: 'hidden' }) })
      .to(q('.rcurtain__label'), { autoAlpha: 0, duration: 0.25 }, 0)
      .to(q('.rcurtain__panel--l'), { xPercent: -101, duration: 0.85, ease: 'power3.inOut' }, 0.1)
      .to(q('.rcurtain__panel--r'), { xPercent: 101, duration: 0.85, ease: 'power3.inOut' }, 0.1)
  }, [path])

  return (
    <div className="rcurtain" ref={root} aria-hidden>
      <div className="rcurtain__panel rcurtain__panel--l" />
      <div className="rcurtain__panel rcurtain__panel--r" />
      <p className="rcurtain__label" />
    </div>
  )
}

const LABELS: Record<string, string> = {
  '/': 'Back to the big top',
  '/about': 'Behind the curtain',
  '/events': 'The programme',
  '/zonals': 'Spin the wheel',
  '/competitions': 'Enter the ring',
  '/workshops': 'The apprentice hall',
  '/accommodation': 'Stay the night',
  '/sponsors': 'Our patrons',
  '/contact': 'Find us after dark',
  '/campus-map': 'Finding your way',
}
const labelFor = (to: string) => LABELS[to] ?? 'This way…'
