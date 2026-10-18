import { SectionHead, Tba } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import { hasRegistration } from '../data/fest'
import { workshops, workshopsIntro, workshopsNote } from '../data/pages/workshops'

const FIELDS = [
  ['dates', 'Dates'],
  ['duration', 'Duration'],
  ['venue', 'Venue'],
  ['mentor', 'Led by'],
] as const

/** Workshops: editorial rows, one per session, each with its meta sheet and registration. */
export default function Workshops() {
  return (
    <div className="page page--workshops">
      <PageHero intro={workshopsIntro} />
      <PageBody>
        <section className="page-section" aria-labelledby="ws-title">
          <div className="wrap">
            <SectionHead id="ws-title" eyebrow="The Sessions" title="Learn the Tricks" lede="Each session lists its topic, mentor, timing and registration once announced." />
            <ol className="wlist">
              {workshops.map((w, i) => (
                <li key={w.id} className="wrow">
                  <i className="wrow__rule" aria-hidden data-reveal="draw" />
                  <span className="wrow__no display" aria-hidden data-parallax="8">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className="wrow__body" data-reveal="up">
                    <h3 className="wrow__title">{w.title}</h3>
                    <p className="wrow__summary editorial">{w.summary}</p>
                    <p className="wrow__desc">{w.description}</p>
                  </div>
                  <div className="wrow__side" data-reveal="up">
                    <dl className="wrow__meta">
                      {FIELDS.map(([key, label]) => (
                        <div key={key}>
                          <dt>{label}</dt>
                          <dd>{w[key] ? w[key] : <Tba label="TBA" />}</dd>
                        </div>
                      ))}
                    </dl>
                    {hasRegistration(w.registerUrl) ? (
                      <a className="btn" href={w.registerUrl} target="_blank" rel="noreferrer">
                        Register{w.platform ? ` on ${w.platform}` : ''}
                        <span className="sr-only"> for {w.title}</span>
                      </a>
                    ) : (
                      <Tba label="Registration TBA" />
                    )}
                  </div>
                </li>
              ))}
            </ol>
            <p className="page-note wlist__note" data-reveal="up">
              <Tba label="More coming" /> {workshopsNote}
            </p>
          </div>
        </section>
      </PageBody>
    </div>
  )
}
