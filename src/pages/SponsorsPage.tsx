import BoothHero from '../components/page/BoothHero'
import { Tba } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import { fest, hasRegistration, themed } from '../data/fest'
import { brochureUrl, sponsors, sponsorshipHeads, sponsorsIntro, sponsorTiers, telOf, whyPartner } from '../data/pages/sponsors'
import { Link } from '../lib/router'
import './sponsors-page.css'

/**
 * Sponsors is the marquee: a rack of light boxes ringed with bulbs, one row per
 * tier. Empty boxes glow faintly, waiting for a name; the reasons to partner are
 * three more boxes, and the pitch is the big sign over the gate.
 */
export default function SponsorsPage() {
  return (
    <div className="page page--sponsors">
      <BoothHero side="left" intro={sponsorsIntro} banner={{ art: { src: '/assets/jester-mask.webp', w: 536, h: 668 }, top: 'Our Patrons', foot: 'Names in lights', tone: 'blood' }} />
      <PageBody>
        <section className="marquee" aria-labelledby="sponsors-title">
          <div className="wrap">
            <header className="marquee__head">
              <p className="eyebrow" data-reveal="up">
                The Marquee
              </p>
              <h2 id="sponsors-title" className="marquee__title display" data-reveal="chars">
                Names in Lights
              </h2>
              <p className="marquee__lede" data-reveal="up">
                {sponsors.length
                  ? themed('The patrons who keep the chandeliers lit and the gala on its feet.', 'The patrons who keep the chandeliers lit and the show on its feet.')
                  : 'Sponsors for this edition have not been announced. These boxes are waiting for their names in lights.'}
              </p>
            </header>

            <div className="marquee__rack">
              {sponsorTiers.map((tier) => {
                const list = sponsors.filter((s) => s.tier === tier.id)
                const count = Math.max(list.length, tier.slots)
                return (
                  <div key={tier.id} className={`marquee__tier tier-${tier.id}`}>
                    <h3 className="marquee__tier-label">{tier.label}</h3>
                    <ul className="marquee__boxes" data-reveal="stagger">
                      {Array.from({ length: count }, (_, i) => {
                        const s = list[i]
                        return (
                          <li key={i} className={`lbox ${s ? 'is-lit' : ''}`}>
                            {s ? (
                              <a href={s.url} target="_blank" rel="noreferrer" className="lbox__glass">
                                <img src={s.logo} alt={s.name} loading="lazy" />
                              </a>
                            ) : (
                              <span className="lbox__glass">
                                <span className="lbox__script">your name</span>
                                <span className="lbox__lights" data-text="in lights">in lights</span>
                                <span className="sr-only"> — open slot</span>
                              </span>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        <section className="marquee marquee--why" aria-labelledby="why-title">
          <div className="wrap">
            <header className="marquee__head">
              <p className="eyebrow" data-reveal="up">
                Partner With Us
              </p>
              <h2 id="why-title" className="marquee__title display" data-reveal="chars">
                {themed('Why Sponsor the Gala', 'Why Sponsor the Fest')}
              </h2>
              <p className="marquee__lede" data-reveal="up">
                Partnership details will be shared in the sponsorship brochure.
              </p>
            </header>
            <ul className="why-boxes" data-reveal="stagger">
              {whyPartner.map((w) => (
                <li key={w.title} className="why-box">
                  <h3 className="why-box__title">{w.title}</h3>
                  <p>{w.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="gate" aria-labelledby="pitch-title">
          <div className="wrap">
            <div className="gate__sign" data-reveal="up">
              <p className="eyebrow">Sponsorship</p>
              <h2 id="pitch-title" className="gate__title display">
                Put your name in lights
              </h2>
              <p className="gate__text">
                Write to the sponsorship team at{' '}
                <a href={`mailto:${fest.sponsorshipEmail}`} className="gate__mail">
                  {fest.sponsorshipEmail}
                </a>
                , or call one of the heads.
              </p>
              <ul className="gate__people" aria-label="Sponsorship heads">
                {sponsorshipHeads.map((h) => (
                  <li key={h.phone}>
                    <a href={telOf(h.phone)}>
                      <small>Sponsorship Head</small>
                      <b>{h.name}</b>
                      <span>+91 {h.phone}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <div className="gate__actions">
                {hasRegistration(brochureUrl) ? (
                  <a className="btn btn--gold ticket-btn" href={brochureUrl} target="_blank" rel="noreferrer">
                    Sponsorship brochure
                  </a>
                ) : (
                  <Tba label="Brochure TBA" />
                )}
                <Link className="btn btn--ghost" to="/contact">
                  All contacts
                </Link>
              </div>
            </div>
          </div>
        </section>
      </PageBody>
    </div>
  )
}
