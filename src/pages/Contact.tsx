import { SectionHead, Tba } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import { fest } from '../data/fest'
import { contactIntro, contacts, queryTypes } from '../data/pages/contact'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

/** Contact: the general inbox, who handles what, the team, socials and the campus address. */
export default function Contact() {
  const firstFor = (role?: string) => contacts.find((c) => c.role === role && c.email)?.email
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
              {queryTypes.map((q) => {
                const email = q.key === 'general' ? fest.contactEmail : firstFor(q.role)
                return (
                  <li key={q.label} className="route">
                    <span className="route__label">{q.label}</span>
                    {email ? (
                      <a className="route__mail" href={`mailto:${email}`}>
                        {email}
                      </a>
                    ) : (
                      <Tba label="Address TBA" />
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        <section className="page-section page-section--paper" aria-labelledby="team-title">
          <div className="wrap">
            <SectionHead id="team-title" eyebrow="The Company" title="The Team Behind the Show" lede="Names and numbers for this year’s team will be added here." />
            <ul className="team" data-reveal="stagger">
              {contacts.map((c, i) => (
                <li key={i} className="tcard">
                  <div className="tcard__portrait" aria-hidden>
                    {c.name ? initials(c.name) : '?'}
                  </div>
                  <p className="tcard__role">{c.role}</p>
                  <h3 className="tcard__name">{c.name || <Tba label="Name TBA" />}</h3>
                  <ul className="tcard__lines">
                    <li>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : <span className="tcard__empty">Email to be added</span>}</li>
                    <li>{c.phone ? <a href={`tel:${c.phone.replace(/\s+/g, '')}`}>{c.phone}</a> : <span className="tcard__empty">Phone to be added</span>}</li>
                  </ul>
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
