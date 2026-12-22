import { useRef } from 'react'
import { fest, hasRegistration } from '../data/fest'
import { gsap, revealChars, revealLines, scrollToTarget, useGSAP } from '../lib/motion'
import { ROUTES } from '../data/nav'
import { inboxes } from '../data/pages/contact'
import { sponsorshipHeads, telOf } from '../data/pages/sponsors'
import { Link, usePath } from '../lib/router'
import { Logo } from './Nav'
import TentEdge from './TentEdge'
import './footer.css'

const competitionHeads = [
  { name: 'Anushka Gupta', phone: '93585 15278' },
  { name: 'Gouresh Dusa', phone: '98336 46382' },
]

export default function Footer() {
  const root = useRef<HTMLElement>(null)
  const path = usePath()
  const calls = path === '/sponsors' ? sponsorshipHeads : path === '/competitions' ? competitionHeads : []

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealChars(q('.finale__title-a')[0], { start: 'top 90%' })
      revealLines(q('.finale__lede')[0], { delay: 0.2 })
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // the house curtains swing closed around the last act
        const tl = gsap.timeline({ scrollTrigger: { trigger: q('.finale__stage')[0], start: 'top 85%', end: 'center 55%', scrub: 0.8 } })
        tl.fromTo(q('.finale__curtain--l'), { xPercent: -100 }, { xPercent: 0, ease: 'power2.out' }, 0)
          .fromTo(q('.finale__curtain--r'), { xPercent: 100 }, { xPercent: 0, ease: 'power2.out' }, 0)
          .fromTo(q('.finale__spot'), { opacity: 0 }, { opacity: 1, ease: 'none' }, 0.2)
        gsap.from(q('.boxoffice'), { y: 80, rotate: -3, autoAlpha: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: q('.boxoffice')[0], start: 'top 85%', once: true } })
        gsap.from(q('.finale__cols > *'), { y: 30, autoAlpha: 0, duration: 1, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: q('.finale__cols')[0], start: 'top 90%', once: true } })
      })
    },
    { scope: root },
  )

  const tickets = (e: React.MouseEvent) => {
    e.preventDefault()
    scrollToTarget('#tickets')
  }
  const toTop = () => window.dispatchEvent(new CustomEvent('elan:top'))
  const registrationOpen = hasRegistration(fest.registrationUrl)

  return (
    <footer id="finale" ref={root} className="finale">
      <TentEdge />
      <div className="finale__stage">
        <div className="finale__curtain finale__curtain--l" aria-hidden />
        <div className="finale__curtain finale__curtain--r" aria-hidden />
        <div className="finale__spot" aria-hidden />
        <div className="finale__content wrap">
          <p className="eyebrow">The Final Act</p>
          <h2 className="finale__title">
            <span className="finale__title-a display">The Curtain Falls</span>
            <span className="finale__title-b script">but the show never ends</span>
          </h2>
          <p className="finale__lede">The hall is dressed, the candles are lit and the doors lock at midnight. All that is missing is you.</p>

          <div id="tickets" className="boxoffice" aria-labelledby="boxoffice-title">
            <div className="boxoffice__main">
              <span className="boxoffice__admit">Box Office · Admit One · No Refunds</span>
              <h3 id="boxoffice-title" className="boxoffice__title">
                {fest.name} <span>{fest.yearRoman}</span>
              </h3>
              <p className="boxoffice__status">{registrationOpen ? 'Registrations are open.' : 'Registrations open soon. Links will be announced here.'}</p>
              {registrationOpen ? (
                <a className="reg-art" href={fest.registrationUrl} target="_blank" rel="noreferrer">
                  <img src="/assets/ui/register.webp" alt="Register now" width={738} height={233} loading="lazy" />
                </a>
              ) : (
                <button className="btn" disabled aria-disabled="true">
                  Registration opens soon
                </button>
              )}
            </div>
            <div className="boxoffice__stub" aria-hidden>
              <span>{fest.theme}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="finale__bottom">
        <div className="wrap finale__cols">
          <div className="finale__brand">
            <Link to="/" className="finale__logo" aria-label={`${fest.name} — home`}>
              <Logo height={64} />
            </Link>
            <p className="script">{fest.theme}</p>
            {fest.tagline && <p className="finale__small">{fest.tagline}</p>}
          </div>
          <nav aria-label="Footer">
            <h4>Explore</h4>
            <ul>
              {ROUTES.map((l) => (
                <li key={l.path}>
                  <Link to={l.path}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <h4>Follow</h4>
            <ul>
              {fest.socials.map((s) => (
                <li key={s.label}>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noreferrer">
                      {s.label}
                    </a>
                  ) : (
                    <span className="finale__soon" title="Link coming soon">
                      {s.label} <em>soon</em>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Contact</h4>
            <ul className="finale__mails">
              {inboxes.map((m) => (
                <li key={m.email}>
                  <small>{m.label}</small>
                  <a href={`mailto:${m.email}`}>{m.email}</a>
                </li>
              ))}
            </ul>
            {calls.length > 0 && (
              <>
                <p className="finale__sub">Contact</p>
                <ul className="finale__calls">
                  {calls.map((h) => (
                    <li key={h.phone}>
                      <a href={telOf(h.phone)}>
                        <span>{h.name}</span> <b>+91 {h.phone}</b>
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Link className="finale__more" to="/contact">
              All contacts →
            </Link>
            <a className="btn btn--gold ticket-btn finale__reg" href="#tickets" onClick={tickets}>
              Box Office
            </a>
          </div>
        </div>
        <div className="wrap finale__legal">
          <p>
            © {fest.year} {fest.name}
            {fest.themeRevealed && ` · ${fest.theme}`}. All rights reserved.
          </p>
          <p>Event details shown are provisional until officially announced.</p>
          <button className="finale__top" onClick={toTop}>
            Back to top ↑
          </button>
        </div>
      </div>
    </footer>
  )
}
