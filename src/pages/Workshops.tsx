import BoothHero from '../components/page/BoothHero'
import { SectionHead } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import { workshops, workshopsAbout, workshopsBadge, workshopsIntro, workshopsStay } from '../data/pages/workshops'
import { Link } from '../lib/router'
import './workshops.css'

/**
 * Workshops is the apprentice hall's back wall: each session's poster pasted up
 * as a bill and printed in the midway's own two inks (so the bright tech posters
 * sit in the night), its particulars on a card tacked beside it.
 */
export default function Workshops() {
  return (
    <div className="page page--workshops">
      <BoothHero side="left" intro={workshopsIntro} banner={{ art: { src: '/assets/porcelain-mask.webp', w: 499, h: 687 }, top: 'The Mask Maker', foot: 'Apprentices wanted', tone: 'verdigris' }} />
      <PageBody>
        <section className="brick" aria-label="About the workshops">
          <div className="wrap wintro">
            <div className="wintro__text">
              <p className="wintro__stencil" aria-hidden>
                Notice to apprentices
              </p>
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

        <section className="brick brick--posters" aria-labelledby="tracks-title">
          <div className="wrap">
            <SectionHead id="tracks-title" eyebrow={workshopsBadge} title="Upcoming Workshops" />
            <ol className="wlist">
              {workshops.map((w, i) => (
                <li key={w.id} className={`wshop ${i % 2 ? 'is-flip' : ''}`}>
                  <div className="wshop__poster">
                    <a href={w.unstopUrl} target="_blank" rel="noreferrer" className="wshop__frame" aria-label={`Register for ${w.title} on Unstop`}>
                      <img src={w.poster.src} alt={w.poster.alt} width={w.poster.w} height={w.poster.h} loading="lazy" />
                    </a>
                  </div>
                  <div className="wshop__body" data-reveal="up">
                    <p className="wshop__domain">{w.domain}</p>
                    <h3 className="wshop__title">{w.title}</h3>
                    <p className="wshop__sub">{w.subtitle}</p>
                    <ul className="wshop__pills">
                      <li>{w.dates}</li>
                      <li>{w.venue}</li>
                    </ul>
                    <p className="wshop__desc">{w.description}</p>
                    <p className="wshop__label">What you will learn</p>
                    <ul className="wshop__learn">
                      {w.highlights.map((h) => (
                        <li key={h}>
                          <i aria-hidden>✦</i>
                          {h}
                        </li>
                      ))}
                    </ul>
                    <div className="wshop__foot">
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
