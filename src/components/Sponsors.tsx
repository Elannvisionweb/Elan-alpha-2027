import { useRef } from 'react'
import { fest } from '../data/fest'
import { sponsors, sponsorTiers } from '../data/pages/sponsors'
import { Link } from '../lib/router'
import { gsap, revealChars, revealStagger, useGSAP } from '../lib/motion'
import './sponsors.css'

/** Sponsor marquee, tier by tier. Empty tiers show open slots until sponsors are added in data/pages/sponsors.ts. */
export default function Sponsors() {
  const root = useRef<HTMLElement>(null)
  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealChars(q('.sponsors__title')[0])
      q('.sponsors__tier').forEach((t) => revealStagger(t.querySelectorAll('.marquee-slot'), t, { y: 30, stagger: 0.08 }))
    },
    { scope: root },
  )

  return (
    <section id="sponsors" ref={root} className="sponsors section" aria-labelledby="sponsors-title">
      <div className="wrap">
        <div className="sponsors__head">
          <p className="eyebrow">The Marquee</p>
          <h2 id="sponsors-title" className="sponsors__title display">
            Names in Lights
          </h2>
          <p className="sponsors__intro">
            {sponsors.length
              ? 'The patrons who keep the lamps lit and the big top standing.'
              : 'Sponsors for this edition have not been announced. These marquee slots are waiting for their names in lights.'}
          </p>
        </div>

        {sponsorTiers.map((tier) => {
          const list = sponsors.filter((s) => s.tier === tier.id)
          const count = Math.max(list.length, tier.slots)
          return (
            <div key={tier.id} className={`sponsors__tier tier-${tier.id}`}>
              <h3 className="sponsors__tier-label">{tier.label}</h3>
              <ul className="sponsors__slots">
                {Array.from({ length: count }, (_, i) => {
                  const s = list[i]
                  return (
                    <li key={i} className={`marquee-slot ${s ? 'is-filled' : ''}`}>
                      {s ? (
                        <a href={s.url} target="_blank" rel="noreferrer" aria-label={s.name}>
                          <img src={s.logo} alt={s.name} loading="lazy" />
                        </a>
                      ) : (
                        <span className="marquee-slot__empty">
                          <span className="script">your name</span>
                          <span className="marquee-slot__lights">in lights</span>
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}

        <div className="sponsors__cta">
          <p>Interested in sponsoring {fest.name}? Reach the organising team through the contact page.</p>
          <Link className="btn btn--ghost" to="/contact">
            Contact the organisers
          </Link>
        </div>
      </div>
    </section>
  )
}
