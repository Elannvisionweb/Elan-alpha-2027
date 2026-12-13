import BoothHero from '../components/page/BoothHero'
import PageBody from '../components/page/PageBody'
import { fest } from '../data/fest'
import { contactIntro, inboxes, team, zonalDesk } from '../data/pages/contact'
import './contact.css'

/**
 * Contact is the midway's exchange: a switchboard on a night desk. Every inbox
 * and phone is a line with its own lamp and jack (the lamp lights when you reach
 * for it), the people on duty are brass name plates above, the address goes out
 * as a telegram, and the socials are the wires leaving the tent.
 */
export default function Contact() {
  const lines = [
    ...inboxes.map((q) => ({ key: q.email, label: q.label, href: `mailto:${q.email}`, value: q.email, kind: 'Wire' })),
    ...zonalDesk.people.map((p) => ({ key: p.tel, label: p.name, href: `tel:${p.tel}`, value: `${zonalDesk.title} · ${p.phone}`, kind: 'Line' })),
  ]
  return (
    <div className="page page--contact">
      <BoothHero intro={contactIntro} banner={{ art: { src: '/assets/watcher-face.webp', w: 465, h: 650 }, top: 'The Listener', foot: 'Someone is always awake', tone: 'night' }}>
        <a className="contact-mail" href={`mailto:${fest.contactEmail}`}>
          {fest.contactEmail}
        </a>
      </BoothHero>
      <PageBody>
        <section className="desk" aria-labelledby="route-title">
          <div className="wrap">
            <div className="board-sw">
              <header className="board-sw__plate">
                <p className="board-sw__maker" aria-hidden>
                  Midway Exchange · No. 8
                </p>
                <h2 id="route-title" className="board-sw__title display">
                  Which Door to Knock On
                </h2>
              </header>
              <ul className="sw-lines" data-reveal="stagger">
                {lines.map((l) => (
                  <li key={l.key} className="sw-line">
                    <span className="sw-line__lamp" aria-hidden />
                    <span className="sw-line__jack" aria-hidden />
                    <span className="sw-line__label">{l.label}</span>
                    <a className="sw-line__link" href={l.href}>
                      <span className="sw-line__kind" aria-hidden>
                        {l.kind}
                      </span>
                      {l.value}
                    </a>
                  </li>
                ))}
              </ul>
              {/* the patch cords dangling off the board */}
              <div className="board-sw__cords" aria-hidden>
                {[0, 1, 2, 3, 4].map((c) => (
                  <i key={c} />
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="duty" aria-labelledby="team-title">
          <div className="wrap">
            <header className="duty__head">
              <p className="eyebrow" data-reveal="up">
                The Company
              </p>
              <h2 id="team-title" className="duty__title display" data-reveal="chars">
                Operators on Duty
              </h2>
            </header>
            <ul className="plates" data-reveal="stagger">
              {team.map((h) => (
                <li key={h.name} className="plate">
                  <h3 className="plate__name">{h.name}</h3>
                  <p className="plate__role">{h.role}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="wire" aria-labelledby="find-title">
          <div className="wrap wire__grid">
            <article className="telegram" data-reveal="up">
              <header className="telegram__head">
                <p className="telegram__brand" aria-hidden>
                  Telegram
                </p>
                <h2 id="find-title" className="telegram__title">
                  The Big Top Stands At
                </h2>
              </header>
              <address className="telegram__body">
                {fest.address.map((l) => (
                  <span key={l}>
                    {l}
                    <b aria-hidden> stop</b>
                  </span>
                ))}
              </address>
              <a className="telegram__link" href={fest.mapUrl} target="_blank" rel="noreferrer">
                Open in Google Maps <span aria-hidden>→</span>
              </a>
            </article>
            <div className="wire__out">
              <p className="eyebrow" data-reveal="up">
                Follow the Circus
              </p>
              <ul className="plugs" data-reveal="stagger">
                {fest.socials.map((s) => (
                  <li key={s.label}>
                    <a href={s.url} target="_blank" rel="noreferrer" className="plug">
                      <span className="plug__head" aria-hidden />
                      <span className="plug__label">{s.label}</span>
                      <span className="plug__arrow" aria-hidden>
                        ↗
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </PageBody>
    </div>
  )
}
