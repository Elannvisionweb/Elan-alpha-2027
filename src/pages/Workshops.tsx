import { SectionHead } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import { workshops, workshopsAbout, workshopsBadge, workshopsIntro, workshopsStay } from '../data/pages/workshops'
import { Link } from '../lib/router'

/** Workshops: each session is a poster tacked to the wall, held in place while its details scroll past. */
export default function Workshops() {
  return (
    <div className="page page--workshops">
      <PageHero intro={workshopsIntro} />
      <PageBody>
        <section className="page-section" aria-label="About the workshops">
          <div className="wrap wintro">
            <div className="wintro__text">
              {workshopsAbout.map((p) => (
                <p key={p} data-reveal="lines">
                  {p}
                </p>
              ))}
            </div>
            <aside className="wstay" data-reveal="up" aria-labelledby="stay-title">
              <p className="wstay__tag">{workshopsStay.tag}</p>
              <h2 id="stay-title" className="wstay__title">
                {workshopsStay.title}
              </h2>
              <p>{workshopsStay.text}</p>
              <Link className="btn" to="/accommodation">
                {workshopsStay.cta}
              </Link>
            </aside>
          </div>
        </section>

        <section className="page-section page-section--paper" aria-labelledby="tracks-title">
          <div className="wrap">
            <SectionHead id="tracks-title" eyebrow={workshopsBadge} title="Upcoming Workshops" />
            <ol className="wlist">
              {workshops.map((w, i) => (
                <li key={w.id} className={`wshop ${i % 2 ? 'is-flip' : ''}`}>
                  <div className="wshop__poster">
                    <a href={w.unstopUrl} target="_blank" rel="noreferrer" className="wshop__frame" data-reveal="mask" aria-label={`Register for ${w.title} on Unstop`}>
                      <img src={w.poster.src} alt={w.poster.alt} width={w.poster.w} height={w.poster.h} loading="lazy" />
                    </a>
                  </div>
                  <div className="wshop__body">
                    <p className="wshop__domain" data-reveal="up">
                      {w.domain}
                    </p>
                    <h3 className="wshop__title" data-reveal="lines">
                      {w.title}
                    </h3>
                    <p className="wshop__sub" data-reveal="up">
                      {w.subtitle}
                    </p>
                    <ul className="wshop__pills" data-reveal="stagger">
                      <li>{w.dates}</li>
                      <li>{w.venue}</li>
                    </ul>
                    <p className="wshop__desc" data-reveal="lines">
                      {w.description}
                    </p>
                    <p className="wshop__label" data-reveal="up">
                      What you will learn
                    </p>
                    <ul className="wshop__learn" data-reveal="stagger">
                      {w.highlights.map((h) => (
                        <li key={h}>
                          <i aria-hidden>✦</i>
                          {h}
                        </li>
                      ))}
                    </ul>
                    <div className="wshop__foot" data-reveal="up">
                      <p className="wshop__people">
                        Coordinators:{' '}
                        {w.coordinators.map((c, n) => (
                          <span key={c.tel}>
                            {n > 0 && ' · '}
                            {c.name} (<a href={`tel:${c.tel}`}>{c.phone}</a>)
                          </span>
                        ))}
                      </p>
                      <a className="btn" href={w.unstopUrl} target="_blank" rel="noreferrer">
                        Register on Unstop<span className="sr-only"> for {w.title}</span>
                      </a>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </PageBody>
    </div>
  )
}
