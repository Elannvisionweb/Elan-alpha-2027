import { useRef, useState } from 'react'
import { domains } from '../../data/pages/about'
import { prefersReducedMotion } from '../../lib/device'
import { gsap, useGSAP } from '../../lib/motion'
import PlayingCard from './PlayingCard'

/**
 * The whole company, every domain and every head. Each domain is a table: its
 * name on a brass plate beside a deck, and as it scrolls in the ringmaster deals
 * its heads off the deck, face-down, flipping each over as it lands.
 */
export default function TeamRoster() {
  const root = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<string>('all')

  useGSAP(
    () => {
      const el = root.current
      if (!el || prefersReducedMotion()) return
      el.querySelectorAll<HTMLElement>('.table').forEach((table) => {
        const deck = table.querySelector<HTMLElement>('.table__deck')
        const cards = table.querySelectorAll<HTMLElement>('.table__card')
        const flips = table.querySelectorAll('.pcard__flip')
        const plate = table.querySelector('.table__plate')
        // scrubbed: the deal follows the scroll, so it plays forward and gathers back up again
        const tl = gsap.timeline({ scrollTrigger: { trigger: table, start: 'top 88%', end: 'top 22%', scrub: 0.8, invalidateOnRefresh: true } })
        tl.fromTo(table, { '--lit': 0 }, { '--lit': 1, duration: 2.2, ease: 'none' }, 0)
        if (plate) tl.from(plate, { x: -40, autoAlpha: 0, duration: 0.6, ease: 'power3.out' }, 0)
        if (deck) tl.from(deck, { scale: 0.7, rotate: -12, autoAlpha: 0, duration: 0.6, ease: 'back.out(1.6)' }, 0.05)
        // dealt off the deck: stacked, then fanned out to their slots and turned face-up
        tl.from(
          cards,
          {
            x: (_i: number, t: HTMLElement) => (deck ? deck.getBoundingClientRect().left - t.getBoundingClientRect().left : -120),
            y: (_i: number, t: HTMLElement) => (deck ? deck.getBoundingClientRect().top - t.getBoundingClientRect().top : 0),
            rotate: () => gsap.utils.random(-30, 30),
            scale: 0.5,
            autoAlpha: 0,
            duration: 1.2,
            ease: 'power3.out',
            stagger: 0.3,
            invalidateOnRefresh: true,
          },
          0.3,
        )
        const pcards = table.querySelectorAll('.pcard')
        // the card is picked up, turned over in the air on a slow sine ease, and set back down
        tl.from(flips, { rotationY: 180, duration: 1.2, ease: 'sine.inOut', stagger: 0.3 }, 0.6)
        tl.to(pcards, { keyframes: [{ y: -44, scale: 1.16, duration: 0.6, ease: 'sine.out' }, { y: 0, scale: 1, duration: 0.6, ease: 'sine.in' }], stagger: 0.3 }, 0.6)
      })
    },
    { scope: root, dependencies: [active], revertOnUpdate: true },
  )

  return (
    <div className="roster" ref={root}>
      <div className="roster__menu" role="group" aria-label="Pick a domain">
        <button aria-pressed={active === 'all'} onClick={() => setActive('all')}>
          All <b>{domains.length}</b>
        </button>
        {domains.map((d, i) => (
          <button key={d.id} aria-pressed={active === d.id} onClick={() => setActive(d.id)}>
            <span>{String(i + 1).padStart(2, '0')}</span>
            {d.name}
          </button>
        ))}
      </div>
      {domains.map((d, di) =>
        active !== 'all' && active !== d.id ? null : (
        <section key={d.id} className="table" aria-label={d.name}>
          <header className="table__head">
            <div className="table__deck" aria-hidden>
              <i />
              <i />
              <i />
            </div>
            <div className="table__plate">
              <span className="table__no" aria-hidden>
                {String(di + 1).padStart(2, '0')}
              </span>
              <h3 className="table__name">{d.name}</h3>
              <p className="table__tag">{d.tagline}</p>
            </div>
          </header>
          <ul className="table__cards">
            {d.heads.map((h, i) => (
              <li key={h.name} className="table__card">
                <PlayingCard name={h.name} role={h.role} suit={di + i} />
              </li>
            ))}
          </ul>
        </section>
        ),
      )}
    </div>
  )
}
