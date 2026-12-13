import BoothHero from '../components/page/BoothHero'
import Faq from '../components/page/Faq'
import { SectionHead } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import { fest } from '../data/fest'
import { accommodationIntro, bookingUrl, directionsDoc, faqs, generalInfo, gettingThere, inclusions, mapEmbed, stayText } from '../data/pages/accommodation'
import './accommodation.css'

const SPOKES = 12

/** A cartwheel: iron tyre, painted felloe, spokes and a brass hub. */
function Wheel({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" aria-hidden>
      <circle cx="100" cy="100" r="94" className="cv-wheel__tyre" />
      <circle cx="100" cy="100" r="84" className="cv-wheel__felloe" />
      {Array.from({ length: SPOKES }, (_, i) => {
        const a = (i * 2 * Math.PI) / SPOKES
        return <line key={i} x1="100" y1="100" x2={100 + Math.cos(a) * 80} y2={100 + Math.sin(a) * 80} className="cv-wheel__spoke" />
      })}
      <circle cx="100" cy="100" r="18" className="cv-wheel__hub" />
      <circle cx="100" cy="100" r="6" className="cv-wheel__pin" />
    </svg>
  )
}

/**
 * Accommodation is the caravan behind the midway, its door left ajar and lamp-lit.
 * What a stay includes is painted in its windows; the charge and the ID rule hang
 * by the door with the way in; the road to campus and the questions follow.
 */
export default function Accommodation() {
  const { charges, identification } = generalInfo
  return (
    <div className="page page--accommodation">
      <BoothHero intro={accommodationIntro} banner={{ art: { src: '/assets/elephant.webp', w: 686, h: 962 }, top: 'Beds for the Night', foot: 'The elephant sleeps here too', tone: 'moon' }}>
        <a className="btn" href={bookingUrl} target="_blank" rel="noreferrer">
          Avail accommodation
        </a>
      </BoothHero>
      <PageBody>
        <section className="cv-yard" aria-labelledby="stay-title">
          <div className="cv-yard__moon" aria-hidden />
          <div className="wrap">
            <div className="caravan">
              <div className="caravan__roof" aria-hidden>
                <span className="caravan__chimney" />
              </div>
              <div className="caravan__body">
                <div className="caravan__inside">
                  <p className="caravan__board" data-reveal="up">
                    {stayText}
                  </p>
                  <h2 id="stay-title" className="caravan__title display">
                    What Awaits You
                  </h2>
                  <ul className="caravan__windows" data-reveal="stagger">
                    {inclusions.map((f, i) => (
                      <li key={f.title} className="cv-window">
                        <span className="cv-window__no">{String(i + 1).padStart(2, '0')}</span>
                        <h3>{f.title}</h3>
                        <p>{f.text}</p>
                      </li>
                    ))}
                  </ul>
                  <div className="caravan__plaques" data-reveal="stagger">
                    <article className="cv-ticket" aria-labelledby="charges-title">
                      <span className="cv-ticket__admit">Admit one · {charges.per}</span>
                      <p className="cv-ticket__price">{charges.price}</p>
                      <h3 id="charges-title">{charges.title}</h3>
                      <p>{charges.text}</p>
                    </article>
                    <article className="cv-plaque" aria-labelledby="id-title">
                      <h3 id="id-title">{identification.title}</h3>
                      <p>{identification.text}</p>
                    </article>
                  </div>
                </div>
                <div className="caravan__doorway">
                  <span className="caravan__lamp" aria-hidden />
                  <div className="caravan__light" aria-hidden />
                  <div className="caravan__door" aria-hidden>
                    <span className="caravan__knob" />
                  </div>
                  <div className="caravan__way">
                    <p className="caravan__sign">Door’s open</p>
                    <a className="btn btn--gold ticket-btn" href={bookingUrl} target="_blank" rel="noreferrer">
                      Avail accommodation
                    </a>
                  </div>
                </div>
              </div>
              <div className="caravan__chassis" aria-hidden>
                <Wheel className="cv-wheel cv-wheel--back" />
                <span className="caravan__steps" />
                <Wheel className="cv-wheel cv-wheel--front" />
              </div>
            </div>
          </div>
        </section>

        <section className="road" aria-labelledby="reach-title">
          <div className="wrap road__grid">
            <div>
              <SectionHead id="reach-title" eyebrow="Getting to IITH" title="The Road to the Midway" />
              <ol className="road__steps" data-reveal="stagger">
                {gettingThere.map((line, i) => (
                  <li key={line}>
                    <span className="road__mile" aria-hidden>
                      {i + 1}
                    </span>
                    <p>{line}</p>
                  </li>
                ))}
              </ol>
              <div className="road__links" data-reveal="up">
                <a className="link-arrow" href={fest.mapUrl} target="_blank" rel="noreferrer">
                  Google Maps <span aria-hidden>↗</span>
                </a>
                <a className="link-arrow" href={directionsDoc} target="_blank" rel="noreferrer">
                  More details <span aria-hidden>↗</span>
                </a>
              </div>
            </div>
            <figure className="road__map" data-reveal="up">
              <iframe src={mapEmbed} title="Map of IIT Hyderabad" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </figure>
          </div>
        </section>

        <section className="cv-faq" aria-labelledby="faq-title">
          <div className="wrap faq-wrap">
            <SectionHead id="faq-title" eyebrow="Questions" title="Before You Book" />
            <Faq items={faqs} />
          </div>
        </section>
      </PageBody>
    </div>
  )
}
