import { useRef } from 'react'
import BoothHero from '../components/page/BoothHero'
import PageBody from '../components/page/PageBody'
import TeamRoster from '../components/page/TeamRoster'
import { fest } from '../data/fest'
import { domains } from '../data/pages/about'
import { contactIntro, inboxes, zonalDesk } from '../data/pages/contact'
import { prefersReducedMotion } from '../lib/device'
import { gsap, useGSAP } from '../lib/motion'
import './contact.css'

const headCount = domains.reduce((n, d) => n + d.heads.length, 0)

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
  const root = useRef<HTMLDivElement>(null)

  // the exchange wakes up: lamps flicker on down the board, the cords swing in, the telegram types out its lines
  useGSAP(
    () => {
      const el = root.current
      if (!el || prefersReducedMotion()) return
      const board = el.querySelector('.board-sw')
      if (board) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: board, start: 'top 70%', once: true } })
        tl.from(board, { y: 50, autoAlpha: 0, duration: 1, ease: 'expo.out' })
        tl.from(el.querySelectorAll('.sw-line'), { x: (i) => (i % 2 ? 40 : -40), autoAlpha: 0, duration: 0.8, ease: 'expo.out', stagger: 0.1 }, 0.2)
        el.querySelectorAll('.sw-line').forEach((line, i) => tl.call(() => line.classList.add('is-lit'), [], 0.5 + i * 0.12))
        tl.from(el.querySelectorAll('.board-sw__cords i'), { scaleY: 0, transformOrigin: 'top center', duration: 1, ease: 'elastic.out(1, 0.45)', stagger: 0.1 }, 0.9)
      }
      const tg = el.querySelector('.telegram')
      if (tg) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: tg, start: 'top 78%', once: true } })
        tl.from(tg, { y: 80, rotate: -6, autoAlpha: 0, duration: 1.1, ease: 'expo.out' })
        tl.from(tg.querySelectorAll('.telegram__body span'), { clipPath: 'inset(0 100% 0 0)', duration: 0.7, ease: 'steps(18)', stagger: 0.35 }, 0.7)
        tl.from(tg.querySelector('.telegram__link'), { autoAlpha: 0, y: 10, duration: 0.6 }, '>-0.1')
      }
      el.querySelectorAll('.plug__head').forEach((h, i) =>
        gsap.from(h, { x: -60, autoAlpha: 0, duration: 0.9, ease: 'back.out(1.4)', delay: i * 0.08, scrollTrigger: { trigger: h, start: 'top 92%', once: true } }),
      )
    },
    { scope: root },
  )

  return (
    <div className="page page--contact" ref={root}>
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
              <ul className="sw-lines">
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
            <p className="duty__lede" data-reveal="up">
              Every vertical of the fest and the people who run it — {domains.length} domains, {headCount} heads. Reach out to whoever holds the card you need.
            </p>
            <TeamRoster />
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
