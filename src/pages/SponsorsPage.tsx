import { SectionHead, Tba } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import Sponsors from '../components/Sponsors'
import { fest, hasRegistration } from '../data/fest'
import { brochureUrl, sponsorsIntro, whyPartner } from '../data/pages/sponsors'
import { Link } from '../lib/router'

/** Sponsors: the tiered marquee, why partner with the fest, and how to get in touch. */
export default function SponsorsPage() {
  return (
    <div className="page page--sponsors">
      <PageHero intro={sponsorsIntro} />
      <PageBody>
        <Sponsors />

        <section className="page-section page-section--paper" aria-labelledby="why-title">
          <div className="wrap">
            <SectionHead id="why-title" eyebrow="Partner With Us" title="Why Sponsor the Circus" lede="Partnership details will be shared in the sponsorship brochure." />
            <ul className="why" data-reveal="stagger">
              {whyPartner.map((w, i) => (
                <li key={w.title} className="why__item">
                  <span className="why__no display">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="why__title">{w.title}</h3>
                  <p>{w.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="page-section" aria-labelledby="pitch-title">
          <div className="wrap">
            <div className="pitch" data-reveal="up">
              <div>
                <p className="eyebrow">Sponsorship</p>
                <h2 id="pitch-title" className="pitch__title display">
                  Put your name in lights
                </h2>
                <p className="pitch__text">
                  Write to the organising team at{' '}
                  <a href={`mailto:${fest.contactEmail}`} className="pitch__mail">
                    {fest.contactEmail}
                  </a>
                  .
                </p>
              </div>
              <div className="pitch__actions">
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
