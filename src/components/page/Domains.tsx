import { useRef, useState } from 'react'
import { domains } from '../../data/pages/about'
import { prefersReducedMotion } from '../../lib/device'
import { gsap, useGSAP } from '../../lib/motion'
import { SectionHead } from './Ornament'
import PlayingCard from './PlayingCard'

/**
 * Domains & Leadership: pick a domain and the ringmaster deals its heads
 * as a fanned hand of playing cards.
 */
export default function Domains() {
  const [active, setActive] = useState(0)
  const hand = useRef<HTMLDivElement>(null)
  const d = domains[active]

  // the deal: cards spin in from the deck and settle into the fan
  useGSAP(
    () => {
      if (prefersReducedMotion() || !hand.current) return
      const dealt = hand.current.querySelectorAll<HTMLElement>('.dealt')
      const flips = hand.current.querySelectorAll('.pcard__flip')
      // each card slides off the deck (the first slot), arcs over and turns face-up
      gsap.from(dealt, { x: (i) => -i * 150, y: -70, rotate: -24, scale: 0.8, autoAlpha: 0, duration: 0.9, ease: 'expo.out', stagger: 0.12 })
      gsap.from(flips, { rotationY: 180, duration: 0.8, ease: 'back.out(1.2)', stagger: 0.12, delay: 0.15 })
      gsap.from(hand.current.querySelectorAll('.domains__line'), { y: 18, autoAlpha: 0, duration: 0.6, ease: 'expo.out', stagger: 0.06 })
    },
    { scope: hand, dependencies: [active], revertOnUpdate: true },
  )

  const n = d.heads.length
  return (
    <section className="page-section page-section--paper" id="domains" aria-labelledby="domains-title">
      <div className="wrap">
        <SectionHead id="domains-title" eyebrow={`${domains.length} Fest Verticals`} title="Domains & Leadership" lede="The company behind the show. Pick a domain to see who runs it." />
        <div className="domains">
          <div className="domains__list" role="group" aria-label="Fest domains">
            {domains.map((x, i) => (
              <button key={x.id} aria-pressed={i === active} onClick={() => setActive(i)}>
                <span>{String(i + 1).padStart(2, '0')}</span>
                {x.name}
              </button>
            ))}
          </div>
          <div className="domains__panel" ref={hand} aria-live="polite">
            <h3 className="domains__name domains__line">{d.name}</h3>
            <p className="domains__tagline domains__line">{d.tagline}</p>
            <p className="domains__desc domains__line">{d.description}</p>
            <div className="domains__hand">
              {d.heads.map((h, i) => (
                <div key={h.name} className="domains__slot" style={{ '--a': `${(i - (n - 1) / 2) * 7}deg`, '--lift': `${Math.abs(i - (n - 1) / 2) * 12}px` } as React.CSSProperties}>
                  <div className="dealt">
                    <PlayingCard name={h.name} role={h.role} suit={active + i} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
