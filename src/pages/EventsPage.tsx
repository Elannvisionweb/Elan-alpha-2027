import { useRef } from 'react'
import Acts from '../components/Acts'
import EventKinds from '../components/EventKinds'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import { fest } from '../data/fest'
import { eventKinds, eventsIntro } from '../data/pages/events'
import { prefersReducedMotion } from '../lib/device'
import { gsap, scrollToTarget, useGSAP } from '../lib/motion'

const jump = (id: string) => (e: React.MouseEvent) => {
  e.preventDefault()
  scrollToTarget(id)
}

/** The bulbs come on letter by letter: this year's programme is not announced yet. */
function Announce() {
  const root = useRef<HTMLElement>(null)
  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const q = gsap.utils.selector(root)
      gsap.from(q('.tbas__word i'), {
        opacity: 0.06,
        duration: 0.08,
        stagger: { each: 0.05, from: 'random' },
        scrollTrigger: { trigger: root.current, start: 'top 72%', once: true },
      })
      gsap.from(q('.tbas__day'), { y: 40, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: q('.tbas__days')[0], start: 'top 90%', once: true } })
    },
    { scope: root },
  )
  return (
    <section ref={root} className="tbas" aria-labelledby="tba-title">
      <div className="wrap">
        <p className="eyebrow">This Year’s Line-up</p>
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
      </div>
    </section>
  )
}

/** Events: to be announced. What each kind of event is, and the veiled headliners. */
export default function EventsPage() {
  return (
    <div className="page page--events">
      <PageHero intro={eventsIntro}>
        <ul className="phero__chips" aria-label="Kinds of events">
          {eventKinds.map((k) => (
            <li key={k.id}>{k.title}</li>
          ))}
          <li>{fest.datesLabel}</li>
        </ul>
        <nav className="phero__jumps" aria-label="On this page">
          <a href="#programme" onClick={jump('#programme')}>
            What to expect
          </a>
          <a href="#acts" onClick={jump('#acts')}>
            Headliners
          </a>
        </nav>
      </PageHero>
      <PageBody>
        <Announce />
        <EventKinds />
        <Acts />
      </PageBody>
    </div>
  )
}
