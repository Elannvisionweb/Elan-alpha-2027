import Faq from '../components/page/Faq'
import { SectionHead } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import WordReveal from '../components/page/WordReveal'
import { fest } from '../data/fest'
import { accommodationIntro, bookingUrl, directionsDoc, faqs, generalInfo, gettingThere, inclusions, mapEmbed, stayText } from '../data/pages/accommodation'

/** Accommodation: why stay, what is included, charges and ID, how to reach campus, FAQ. */
export default function Accommodation() {
  const { charges, identification } = generalInfo
  return (
    <div className="page page--accommodation">
      <PageHero intro={accommodationIntro}>
        <a className="btn" href={bookingUrl} target="_blank" rel="noreferrer">
          Avail accommodation
        </a>
      </PageHero>
      <PageBody>
        <section className="page-section statement" aria-label="Why stay on campus">
          <div className="wrap">
            <WordReveal text={stayText} className="statement__text" />
          </div>
        </section>

        <section className="page-section page-section--paper" aria-labelledby="stay-title">
          <div className="wrap">
            <SectionHead id="stay-title" eyebrow="Included in Your Stay" title="What Awaits You" />
            <ul className="stays" data-reveal="stagger">
              {inclusions.map((f, i) => (
                <li key={f.title}>
                  <span>{String(i + 1).padStart(2, '0')}</span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="page-section" aria-labelledby="info-title">
          <div className="wrap">
            <SectionHead id="info-title" eyebrow="General Information" title="Before You Arrive" />
            <div className="ginfo">
              <article className="ginfo__ticket" data-reveal="up">
                <span className="ginfo__admit">Admit one · {charges.per}</span>
                <p className="ginfo__price">{charges.price}</p>
                <h3>{charges.title}</h3>
                <p>{charges.text}</p>
              </article>
              <article className="ginfo__card" data-reveal="up">
                <h3>{identification.title}</h3>
                <p>{identification.text}</p>
              </article>
            </div>
          </div>
        </section>

        <section className="page-section page-section--paper" aria-labelledby="reach-title">
          <div className="wrap reach">
            <div>
              <SectionHead id="reach-title" eyebrow="Getting to IITH" title="Finding the Big Top" />
              <ol className="reach__steps" data-reveal="stagger">
                {gettingThere.map((line, i) => (
                  <li key={line}>
                    <span className="reach__no">{i + 1}</span>
                    <p>{line}</p>
                  </li>
                ))}
              </ol>
              <div className="reach__links" data-reveal="up">
                <a className="link-arrow" href={fest.mapUrl} target="_blank" rel="noreferrer">
                  Google Maps <span aria-hidden>↗</span>
                </a>
                <a className="link-arrow" href={directionsDoc} target="_blank" rel="noreferrer">
                  More details <span aria-hidden>↗</span>
                </a>
              </div>
            </div>
            <figure className="reach__map" data-reveal="up">
              <iframe src={mapEmbed} title="Map of IIT Hyderabad" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </figure>
          </div>
        </section>

        <section className="page-section" aria-labelledby="faq-title">
          <div className="wrap faq-wrap">
            <SectionHead id="faq-title" eyebrow="Questions" title="Before You Book" />
            <Faq items={faqs} />
          </div>
        </section>
      </PageBody>
    </div>
  )
}
