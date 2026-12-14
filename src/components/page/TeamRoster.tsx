import { useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { domains } from '../../data/pages/about'
import { prefersReducedMotion } from '../../lib/device'
import { gsap, SplitText, useGSAP } from '../../lib/motion'
import PlayingCard from './PlayingCard'

/**
 * The whole company, every domain and every head. Each domain is a table: its
 * name on a brass plate beside a deck. As it comes up the spotlight swings on, the name stutters alight,
 * the deck riffles, and the ringmaster deals its heads off it as ghosts of glass, each turned over in the
 * air and made solid, face burning in from the medallion out (see --solid in content.css).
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
        const deckCards = table.querySelectorAll<HTMLElement>('.table__deck i')
        const cards = table.querySelectorAll<HTMLElement>('.table__card')
        const pcards = table.querySelectorAll<HTMLElement>('.pcard')
        const flips = table.querySelectorAll('.pcard__flip')
        const medals = table.querySelectorAll('.pcard__medal')
        const no = table.querySelector<HTMLElement>('.table__no')
        const name = table.querySelector<HTMLElement>('.table__name')
        const tag = table.querySelector<HTMLElement>('.table__tag')
        // plays once as the table comes up, runs backwards (the cards fading back into the deck) if you scroll back above it
        const tl = gsap.timeline({ scrollTrigger: { trigger: table, start: 'top 78%', toggleActions: 'play none none reverse', invalidateOnRefresh: true } })

        // the spotlight swings in from the wings and settles on the table
        tl.fromTo(table, { '--lit': 0, '--sx': -70 }, { '--lit': 1, '--sx': 0, duration: 1.1, ease: 'power3.out' }, 0)

        // the plate: its number counts up, the name stutters on like a failing bulb, the tagline is written in
        if (no) {
          const target = Number(no.dataset.n ?? 0)
          const n = { v: 0 }
          tl.to(n, { v: target, duration: 0.6, ease: 'power2.out', onUpdate: () => (no.textContent = String(Math.round(n.v)).padStart(2, '0')) }, 0.1)
          tl.from(no, { autoAlpha: 0, x: -14, duration: 0.4 }, 0.1)
        }
        if (name) {
          const split = SplitText.create(name, { type: 'chars' })
          tl.from(split.chars, { autoAlpha: 0, duration: 0.04, stagger: { each: 0.035, from: 'random' } }, 0.2)
          tl.to(split.chars, { keyframes: { opacity: [1, 0.15, 1, 0.45, 1] }, duration: 0.45, ease: 'none', stagger: { each: 0.025, from: 'random' } }, 0.3)
        }
        if (tag) tl.fromTo(tag, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.9, ease: 'power2.inOut' }, 0.45)

        // the deck lands and riffles: fanned open, snapped shut
        if (deck) tl.from(deck, { scale: 0.6, rotate: -16, autoAlpha: 0, duration: 0.5, ease: 'back.out(1.8)' }, 0.05)
        if (deckCards.length) {
          tl.to(deckCards, { rotate: (i: number) => [-26, 3, 30][i] ?? 0, x: (i: number) => [-10, 0, 12][i] ?? 0, duration: 0.28, ease: 'power2.out' }, 0.45)
          tl.to(deckCards, { rotate: (i: number) => [-5, 2, 7][i] ?? 0, x: 0, duration: 0.22, ease: 'power3.in' }, 0.75)
        }

        // dealt off the deck as ghosts of glass, then each one turned over in the air and made real
        const D = 1.05
        tl.set(pcards, { '--solid': 0 }, 0)
        tl.from(
          cards,
          {
            x: (_i: number, t: HTMLElement) => (deck ? deck.getBoundingClientRect().left - t.getBoundingClientRect().left : -120),
            y: (_i: number, t: HTMLElement) => (deck ? deck.getBoundingClientRect().top - t.getBoundingClientRect().top : 0),
            rotate: () => gsap.utils.random(-34, 34),
            scale: 0.45,
            autoAlpha: 0,
            duration: 0.9,
            ease: 'power3.out',
            stagger: 0.22,
            invalidateOnRefresh: true,
          },
          D,
        )
        tl.from(flips, { rotationY: 180, duration: 1.15, ease: 'power2.inOut', stagger: 0.22 }, D + 0.4)
        // the face burns in as it comes round: still a ghost until the turn is half done, solid by the end
        tl.to(pcards, { '--solid': 1, duration: 1.0, ease: 'sine.inOut', stagger: 0.22 }, D + 0.75)
        tl.from(medals, { scale: 0.55, duration: 0.7, ease: 'back.out(2.2)', stagger: 0.22 }, D + 0.95)
        // lifted off the felt for the turn, set back down
        tl.to(pcards, { keyframes: [{ y: -40, scale: 1.12, duration: 0.58, ease: 'sine.out' }, { y: 0, scale: 1, duration: 0.6, ease: 'sine.in' }], stagger: 0.22 }, D + 0.4)
      })
    },
    { scope: root, dependencies: [active], revertOnUpdate: true },
  )

  // tap a card to see it again: it fades back to glass as it turns away, and comes round solid
  const replay = (e: MouseEvent<HTMLElement>) => {
    if (prefersReducedMotion()) return
    const card = e.currentTarget.querySelector<HTMLElement>('.pcard')
    const flip = card?.querySelector('.pcard__flip')
    if (!card || !flip || gsap.isTweening(flip)) return
    gsap
      .timeline()
      .to(card, { y: -36, scale: 1.1, duration: 0.45, ease: 'sine.out' }, 0)
      .to(flip, { rotationY: 180, duration: 0.7, ease: 'power2.in' }, 0)
      .to(card, { '--solid': 0, duration: 0.55, ease: 'sine.in' }, 0)
      .to(flip, { rotationY: 360, duration: 0.95, ease: 'power2.out' }, 0.75)
      .to(card, { '--solid': 1, duration: 0.9, ease: 'sine.inOut' }, 0.95)
      .to(card, { y: 0, scale: 1, duration: 0.6, ease: 'sine.in' }, 1.15)
      .set(flip, { rotationY: 0 })
  }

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
              <span className="table__no" aria-hidden data-n={di + 1}>
                {String(di + 1).padStart(2, '0')}
              </span>
              <h3 className="table__name">{d.name}</h3>
              <p className="table__tag">{d.tagline}</p>
            </div>
          </header>
          <ul className="table__cards">
            {d.heads.map((h, i) => (
              <li key={h.name} className="table__card" onClick={replay}>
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
