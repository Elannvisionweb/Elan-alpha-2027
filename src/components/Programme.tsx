import { useRef } from 'react'
import { ACCOMMODATION_ENABLED, accommodationIntro } from '../data/pages/accommodation'
import { CA_PROGRAM_ENABLED, caIntro } from '../data/pages/caProgram'
import { competitionsIntro } from '../data/pages/competitions'
import { contactIntro } from '../data/pages/contact'
import { EVENTS_ENABLED, eventsIntro } from '../data/pages/events'
import { SPONSORS_ENABLED, sponsorsIntro } from '../data/pages/sponsors'
import type { PageIntro } from '../data/pages/types'
import { workshopsIntro } from '../data/pages/workshops'
import { prefersReducedMotion } from '../lib/device'
import { gsap, revealChars, useGSAP } from '../lib/motion'
import { Link } from '../lib/router'
import './programme.css'

const BILL: { to: string; intro: PageIntro }[] = [
  ...(EVENTS_ENABLED ? [{ to: '/events', intro: eventsIntro }] : []),
  { to: '/competitions', intro: competitionsIntro },
  { to: '/workshops', intro: workshopsIntro },
  ...(ACCOMMODATION_ENABLED ? [{ to: '/accommodation', intro: accommodationIntro }] : []),
  ...(SPONSORS_ENABLED ? [{ to: '/sponsors', intro: sponsorsIntro }] : []),
  { to: '/contact', intro: contactIntro },
  ...(CA_PROGRAM_ENABLED ? [{ to: '/ca-program', intro: caIntro }] : []),
]

/**
 * The evening's bill: every other page listed like acts on a playbill.
 * Hovering a row floats that page's artwork beside the cursor.
 */
export default function Programme() {
  const root = useRef<HTMLElement>(null)
  const peek = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealChars(q('.bill__title')[0])
      if (prefersReducedMotion()) return
      gsap.from(q('.bill__row'), { yPercent: 60, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.07, scrollTrigger: { trigger: q('.bill__list')[0], start: 'top 82%', once: true } })
      gsap.fromTo(q('.bill__rule'), { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: 'power3.inOut', stagger: 0.07, scrollTrigger: { trigger: q('.bill__list')[0], start: 'top 82%', once: true } })
    },
    { scope: root },
  )

  // the floating preview follows the pointer (mouse only)
  const follow = useRef<{ x: gsap.QuickToFunc; y: gsap.QuickToFunc } | null>(null)
  function move(e: React.PointerEvent) {
    const el = peek.current
    if (e.pointerType !== 'mouse' || !el || !root.current) return
    follow.current ??= { x: gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3' }), y: gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3' }) }
    const r = root.current.getBoundingClientRect()
    follow.current.x(e.clientX - r.left)
    follow.current.y(e.clientY - r.top)
  }
  function show(i: number | null) {
    const el = peek.current
    if (!el) return
    el.querySelectorAll('img').forEach((img, j) => img.classList.toggle('is-on', j === i))
    gsap.to(el, { autoAlpha: i === null ? 0 : 1, scale: i === null ? 0.85 : 1, duration: 0.45, ease: 'power3.out', overwrite: 'auto' })
  }

  return (
    <section id="bill" ref={root} className="bill section" aria-labelledby="bill-title" onPointerMove={move}>
      <div className="wrap">
        <header className="bill__head">
          <p className="eyebrow">Tonight’s Bill</p>
          <h2 id="bill-title" className="bill__title display">
            Choose Your Act
          </h2>
        </header>
        <ol className="bill__list" onPointerLeave={() => show(null)}>
          {BILL.map(({ to, intro }, i) => (
            <li key={to} className="bill__item">
              <i className="bill__rule" aria-hidden />
              <Link to={to} className="bill__row" onPointerEnter={() => show(i)} onFocus={() => show(null)}>
                <span className="bill__act">{intro.act}</span>
                <span className="bill__name">{intro.eyebrow}</span>
                <span className="bill__line script">{intro.script}</span>
                <span className="bill__arrow" aria-hidden>
                  →
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
      <div className="bill__peek" ref={peek} aria-hidden>
        {BILL.map(({ to, intro }) => (
          <img key={to} src={intro.art.src} alt="" loading="lazy" decoding="async" />
        ))}
      </div>
    </section>
  )
}
