import { useEffect, useRef } from 'react'
import BoothHero from '../components/page/BoothHero'
import { Tba } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import { fest } from '../data/fest'
import { eventKinds, eventsIntro, headliners } from '../data/pages/events'
import { prefersReducedMotion } from '../lib/device'
import { gsap, scrollToTarget, useGSAP } from '../lib/motion'
import { predecode } from '../lib/predecode'
import { Link } from '../lib/router'
import './events.css'

const jump = (id: string) => (e: React.MouseEvent) => {
  e.preventDefault()
  scrollToTarget(id)
}

/** Stock each bill is printed on, in the order they go up on the hoarding. */
const STOCK = ['paper', 'blood', 'paper']

/**
 * Events is the bill hoarding: a wooden fence at the edge of the midway, pasted
 * over with the programme. The headline bill says the line-up is not out yet; the
 * kinds of event are older bills beside it; the headliners are still papered over.
 */
export default function EventsPage() {
  const root = useRef<HTMLDivElement>(null)
  // the bills' artwork is decoded while the visitor reads the title, not mid-reveal
  useEffect(() => predecode([...eventKinds.map((k) => k.art.src), ...headliners.map((h) => h.art)]), [])
  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const q = gsap.utils.selector(root)
      // bills slap onto the boards one after another. Each bill (torn clip, drop shadow, blended
      // art) is costly to draw the first time, so it waits at 1% opacity rather than hidden: the
      // browser draws it as it nears the screen, before the slap, and the slap only fades and
      // moves what is already drawn (hidden, every bill was first drawn mid-tween: 100 ms frames).
      // No scale: a scaling bill is re-drawn at every step.
      q('.hoarding').forEach((wall) =>
        gsap.from(wall.querySelectorAll('.hbill'), {
          y: -22,
          opacity: 0.01,
          duration: 0.7,
          ease: 'power3.out',
          stagger: 0.12,
          scrollTrigger: { trigger: wall, start: 'top 78%', once: true },
        }),
      )
      // the lamp letters of the headline come on at random
      gsap.from(q('.tbas__word i'), { opacity: 0.08, duration: 0.08, stagger: { each: 0.05, from: 'random' }, scrollTrigger: { trigger: q('.tbas')[0], start: 'top 75%', once: true } })
    },
    { scope: root },
  )

  return (
    <div className="page page--events" ref={root}>
      <BoothHero side="left" intro={eventsIntro} banner={{ art: { src: '/assets/booths/ringmaster.webp', w: 487, h: 900 }, top: 'The Ringmaster', foot: 'Presents the programme', tone: 'blood' }}>
        <nav className="bhero__jumps" aria-label="On this page">
          <a href="#programme" onClick={jump('#programme')}>
            What to expect
          </a>
          <a href="#acts" onClick={jump('#acts')}>
            Headliners
          </a>
        </nav>
      </BoothHero>
      <PageBody>
        <section id="programme" className="hoarding" aria-labelledby="tba-title">
          <div className="wrap">
            <ul className="hoarding__wall">
              {/* the headline bill */}
              <li className="hbill hbill--night tbas">
                <div className="hbill__sheet">
                  <p className="hbill__kicker">This Year’s Line-up</p>
                  <h2 id="tba-title" className="tbas__title" aria-label="To be announced soon">
                    {['To Be', 'Announced', 'Soon'].map((w) => (
                      <span key={w} className="tbas__word" aria-hidden>
                        {w.split('').map((c, i) => (
                          <i key={i}>{c}</i>
                        ))}
                      </span>
                    ))}
                  </h2>
                  <ol className="tbas__days">
                    {fest.days.map((d) => (
                      <li key={d.day} className="tbas__day">
                        <span>{d.label}</span>
                        <b>{d.date}</b>
                        <em>{d.title}</em>
                      </li>
                    ))}
                  </ol>
                  <p className="hbill__small">{eventsIntro.intro}</p>
                </div>
              </li>

              {eventKinds.map((k, i) => (
                <li key={k.id} className={`hbill hbill--${STOCK[i % STOCK.length]} ekind ekind--${k.id}`}>
                  <article className="hbill__sheet" aria-labelledby={`kind-${k.id}`}>
                    <figure className="hbill__art" aria-hidden>
                      <img src={k.art.src} alt="" width={k.art.w} height={k.art.h} decoding="async" fetchPriority="low" />
                    </figure>
                    <h2 id={`kind-${k.id}`} className="hbill__title">
                      {k.title}
                    </h2>
                    <p className="hbill__text">{k.text}</p>
                    <div className="hbill__foot">
                      <Tba label="To be announced soon" />
                      {k.link && (
                        <Link className="hbill__link" to={k.link.to}>
                          {k.link.label} <span aria-hidden>→</span>
                        </Link>
                      )}
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="acts" className="hoarding hoarding--acts" aria-labelledby="acts-title">
          <div className="wrap">
            <header className="hoarding__head">
              <p className="eyebrow">Pronites</p>
              <h2 id="acts-title" className="hoarding__title display">
                The Headliners
              </h2>
              <p className="hoarding__lede">Three nights, three names — still pasted over until the reveal.</p>
            </header>
            <ul className="hoarding__wall hoarding__wall--acts">
              {headliners.map((h) => (
                <li key={h.id} className="hbill hbill--veiled">
                  <article className="hbill__sheet" aria-label={`${h.slot}, ${h.night}: ${h.confirmed && h.name ? h.name : 'to be unveiled'}`}>
                    <img className="hbill__under" src={h.art} alt="" decoding="async" fetchPriority="low" />
                    <span className="hbill__paper" aria-hidden />
                    <p className="hbill__kicker">{h.slot}</p>
                    <p className="hbill__name">{h.confirmed && h.name ? h.name : 'To Be Unveiled'}</p>
                    <p className="hbill__night">{h.night}</p>
                    <p className="hbill__note">
                      {!h.confirmed && <Tba label="Unannounced" />} {h.revealNote}
                    </p>
                  </article>
                </li>
              ))}
              <li className="hbill hbill--call">
                <div className="hbill__sheet">
                  <h3 className="hbill__title">Have an act?</h3>
                  <p className="hbill__text">If performer applications open for this edition, the details will be posted on this page.</p>
                  <Tba label="Coming soon" />
                </div>
              </li>
            </ul>
          </div>
        </section>
      </PageBody>
    </div>
  )
}
