import Faq from '../components/page/Faq'
import { SectionHead, Tba } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import { fest, hasRegistration, isTba } from '../data/fest'
import { accommodationIntro, bookingUrl, facilities, faqs, gettingThere, guides, packages } from '../data/pages/accommodation'

/** Accommodation: what a stay includes, stay options, how to reach the campus, guides and FAQ. */
export default function Accommodation() {
  const bookingOpen = hasRegistration(bookingUrl)
  return (
    <div className="page page--accommodation">
      <PageHero intro={accommodationIntro}>
        {bookingOpen ? (
          <a className="btn" href={bookingUrl} target="_blank" rel="noreferrer">
            Book your stay
          </a>
        ) : (
          <Tba label="Booking opens soon" />
        )}
      </PageHero>
      <PageBody>
        <section className="page-section" aria-labelledby="stay-title">
          <div className="wrap">
            <SectionHead id="stay-title" eyebrow="The Stay" title="What Awaits You" />
            <ul className="facilities" data-reveal="stagger">
              {facilities.map((f, i) => (
                <li key={f.title} className="facility">
                  <span className="facility__no">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="facility__title">{f.title}</h3>
                  <p>{f.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="page-section page-section--paper" aria-labelledby="packages-title">
          <div className="wrap">
            <SectionHead id="packages-title" eyebrow="Stay Options" title="Choose Your Nights" lede="Prices and inclusions will be published when booking opens." align="center" />
            <ul className="packages" data-reveal="stagger">
              {packages.map((p) => (
                <li key={p.name} className="package">
                  <span className="package__admit">Admit one · stay</span>
                  <h3 className="package__name display">{p.name}</h3>
                  <p className="package__detail">{p.detail}</p>
                  <p className="package__price">{isTba(p.price) ? <Tba label="Price TBA" /> : p.price}</p>
                </li>
              ))}
            </ul>
            <div className="packages__cta" data-reveal="up">
              {bookingOpen ? (
                <a className="btn" href={bookingUrl} target="_blank" rel="noreferrer">
                  Book your stay
                </a>
              ) : (
                <button className="btn" disabled aria-disabled="true">
                  Booking opens soon
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="page-section" aria-labelledby="reach-title">
          <div className="wrap reach">
            <div>
              <SectionHead id="reach-title" eyebrow="Getting Here" title="Finding the Big Top" />
              <ol className="reach__steps" data-reveal="stagger">
                {gettingThere.map((line, i) => (
                  <li key={i}>
                    <span className="reach__no">{i + 1}</span>
                    <p>{line}</p>
                  </li>
                ))}
              </ol>
            </div>
            <aside className="reach__card" data-reveal="up" aria-label="Campus address">
              <p className="eyebrow">The Venue</p>
              <address>
                {fest.address.map((l) => (
                  <span key={l}>{l}</span>
                ))}
              </address>
              <a className="link-arrow" href={fest.mapUrl} target="_blank" rel="noreferrer">
                Open in Google Maps <span aria-hidden>→</span>
              </a>
              <div className="reach__guides">
                <p className="eyebrow">Guides</p>
                <ul>
                  {guides.map((g) => (
                    <li key={g.label}>
                      {hasRegistration(g.url) ? (
                        <a className="link-arrow" href={g.url} target="_blank" rel="noreferrer">
                          {g.label} <span aria-hidden>↓</span>
                        </a>
                      ) : (
                        <span className="reach__guide">
                          {g.label} <Tba label="TBA" />
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </section>

        <section className="page-section page-section--paper" aria-labelledby="faq-title">
          <div className="wrap faq-wrap">
            <SectionHead id="faq-title" eyebrow="Questions" title="Before You Book" lede="Answers will be added once the accommodation policy is confirmed." />
            <Faq items={faqs} />
          </div>
        </section>
      </PageBody>
    </div>
  )
}
