import { SectionHead } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import PlayingCard from '../components/page/PlayingCard'
import { fest } from '../data/fest'
import { contactIntro, inboxes, team, zonalDesk } from '../data/pages/contact'

/** Contact: the inboxes, the zonals desk, the team, the address and the socials. */
export default function Contact() {
  return (
    <div className="page page--contact">
      <PageHero intro={contactIntro}>
        <a className="contact-mail" href={`mailto:${fest.contactEmail}`}>
          {fest.contactEmail}
        </a>
      </PageHero>
      <PageBody>
        <section className="page-section" aria-labelledby="route-title">
          <div className="wrap">
            <SectionHead id="route-title" eyebrow="Write To" title="Which Door to Knock On" />
            <ul className="routes" data-reveal="stagger">
              {inboxes.map((q) => (
                <li key={q.label} className="route">
                  <span className="route__label">{q.label}</span>
                  <a className="route__mail" href={`mailto:${q.email}`}>
                    {q.email}
                  </a>
                </li>
              ))}
              {zonalDesk.people.map((p) => (
                <li key={p.tel} className="route">
                  <span className="route__label">{p.name}</span>
                  <a className="route__mail" href={`tel:${p.tel}`}>
                    {zonalDesk.title} · {p.phone}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="page-section page-section--paper" aria-labelledby="team-title">
          <div className="wrap">
            <SectionHead id="team-title" eyebrow="The Company" title="The Team Behind the Show" />
            <ul className="team" data-reveal="stagger">
              {team.map((h, i) => (
                <li key={h.name}>
                  <PlayingCard name={h.name} role={h.role} suit={i} />
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="page-section" aria-labelledby="find-title">
          <div className="wrap find">
            <div>
              <SectionHead id="find-title" eyebrow="Find Us" title="The Big Top Stands At" />
              <address className="find__address" data-reveal="up">
                {fest.address.map((l) => (
                  <span key={l}>{l}</span>
                ))}
              </address>
              <a className="link-arrow" href={fest.mapUrl} target="_blank" rel="noreferrer" data-reveal="up">
                Open in Google Maps <span aria-hidden>→</span>
              </a>
            </div>
            <div className="find__socials">
              <p className="eyebrow" data-reveal="up">
                Follow the Circus
              </p>
              <ul data-reveal="stagger">
                {fest.socials.map((s) => (
                  <li key={s.label}>
                    <a href={s.url} target="_blank" rel="noreferrer" className="social">
                      <span className="social__label">{s.label}</span>
                      <span className="social__arrow" aria-hidden>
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
