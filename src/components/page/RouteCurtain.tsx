import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../../lib/device'
import { gsap } from '../../lib/motion'
import { setNavigationGuard, usePath } from '../../lib/router'
import { emit } from '../../lib/store'
import './page.css'
import { themed } from '../../data/fest'

/**
 * Between pages the house curtain comes in: the valance drops, two velvet drapes sweep shut from the wings (gathered at
 * first, falling open into full folds as they travel), a follow-spot finds the centre and a lit marquee plaque spells
 * out where you are going. The route changes behind them, then the drapes are hauled back into the wings, bunching up
 * as they go. Everything that moves is a transform or an opacity, so it stays on the compositor on phones too.
 * With reduced motion pages just swap.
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
      setTitle(el.querySelector('.rcurtain__title')!, labelFor(to))
      const shut = new Promise<void>((resolve) => {
        gsap.set(el, { visibility: 'visible' })
        el.classList.add('is-on')
        gsap
          .timeline({
            defaults: { overwrite: 'auto' },
            onComplete: () => {
              closed.current = true
              resolve()
            },
          })
          .fromTo(q('.rcurtain__valance'), { yPercent: -105 }, { yPercent: 0, duration: 0.45, ease: 'power3.out' }, 0)
          .fromTo(
            q('.rcurtain__drape--l'),
            { xPercent: -101, scaleX: 0.42, skewX: 0 },
            { xPercent: 0, scaleX: 1, duration: 0.72, ease: 'power3.inOut' },
            0.05,
          )
          .fromTo(
            q('.rcurtain__drape--r'),
            { xPercent: 101, scaleX: 0.42, skewX: 0 },
            { xPercent: 0, scaleX: 1, duration: 0.72, ease: 'power3.inOut' },
            0.05,
          )
          // the fabric settles after the sweep: a soft sway at the hem
          .to(q('.rcurtain__drape'), { keyframes: { skewX: [1.4, -0.8, 0.3, 0] }, duration: 0.7, ease: 'sine.out' }, 0.62)
          .fromTo(q('.rcurtain__sheen'), { xPercent: -130 }, { xPercent: 130, duration: 1.1, ease: 'power2.inOut' }, 0.3)
          .fromTo(q('.rcurtain__spot'), { autoAlpha: 0, scale: 0.6 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'power2.out' }, 0.5)
          .fromTo(
            q('.rcurtain__plaque'),
            { autoAlpha: 0, y: -28, rotate: -2.5, scale: 0.92 },
            { autoAlpha: 1, y: 0, rotate: 0, scale: 1, duration: 0.55, ease: 'back.out(1.6)' },
            0.55,
          )
          .fromTo(
            q('.rcurtain__ch'),
            { autoAlpha: 0, yPercent: 60 },
            { autoAlpha: 1, yPercent: 0, duration: 0.4, stagger: 0.022, ease: 'power3.out' },
            0.65,
          )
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
    emit('curtain')
    const q = gsap.utils.selector(el)
    gsap
      .timeline({
        delay: 0.1,
        defaults: { overwrite: 'auto' },
        onComplete: () => {
          el.classList.remove('is-on')
          gsap.set(el, { visibility: 'hidden' })
        },
      })
      .to(q('.rcurtain__plaque'), { autoAlpha: 0, y: -40, duration: 0.35, ease: 'power2.in' }, 0)
      .to(q('.rcurtain__spot'), { autoAlpha: 0, duration: 0.4 }, 0.05)
      // hauled back into the wings, bunching into gathers as they go
      .to(q('.rcurtain__drape--l'), { xPercent: -101, scaleX: 0.38, duration: 0.95, ease: 'power3.inOut' }, 0.15)
      .to(q('.rcurtain__drape--r'), { xPercent: 101, scaleX: 0.38, duration: 0.95, ease: 'power3.inOut' }, 0.15)
      .to(q('.rcurtain__valance'), { yPercent: -105, duration: 0.5, ease: 'power3.in' }, 0.75)
  }, [path])

  return (
    <div className="rcurtain" ref={root} aria-hidden>
      <div className="rcurtain__drape rcurtain__drape--l">
        <span className="rcurtain__sheen" />
      </div>
      <div className="rcurtain__drape rcurtain__drape--r">
        <span className="rcurtain__sheen" />
      </div>
      <div className="rcurtain__spot" />
      <div className="rcurtain__valance" />
      <div className="rcurtain__plaque">
        <span className="rcurtain__kicker">Now showing</span>
        <span className="rcurtain__title" />
      </div>
    </div>
  )
}

/** one span per letter, words kept whole so a long title only breaks between words */
function setTitle(node: Element, text: string) {
  node.textContent = ''
  text.split(' ').forEach((word, wi, words) => {
    const w = document.createElement('span')
    w.className = 'rcurtain__word'
    for (const c of word) {
      const s = document.createElement('span')
      s.className = 'rcurtain__ch'
      s.textContent = c
      w.appendChild(s)
    }
    node.appendChild(w)
    if (wi < words.length - 1) node.appendChild(document.createTextNode(' '))
  })
}

const LABELS: Record<string, string> = {
  '/': themed('Back to the gala', 'Back to the show'),
  '/events': 'The programme',
  '/competitions': 'Enter the ring',
  '/workshops': 'The apprentice hall',
  '/accommodation': 'Stay the night',
  '/sponsors': 'Our patrons',
  '/contact': 'Deal us in',
  '/campus-map': 'Finding your way',
  '/gallery': 'The gallery',
  '/faq': 'Questions, answered',
}
const labelFor = (to: string) => LABELS[to.split(/[?#]/)[0]] ?? 'This way…'
