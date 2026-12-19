import { useRef } from 'react'
import { fest } from '../data/fest'
import { gsap, parallax, revealImage, revealLines, revealStagger, useGSAP } from '../lib/motion'
import TentEdge from './TentEdge'
import './story.css'

const ACTS = [
  { day: fest.days[0], text: 'The doors open. The doors close behind you.' },
  { day: fest.days[1], text: 'Competitions at full tilt. The audience is always watching.' },
  { day: fest.days[2], text: 'One last night under the lights. Not everyone takes a bow.' },
]

const WHISPERS = ['Come Closer', 'No Exit', 'Smile', 'The Show Must Go On', 'Don’t Look Away', 'Admit One']

/**
 * Where the 3D stage hands the page over (the hero scrolls to #story): only the tent's scalloped edge now. The prologue
 * that used to sit here was removed.
 */
export default function Story() {
  return (
    <section id="story" className="story">
      <TentEdge />
    </section>
  )
}

/** The ringmaster's note, followed by a marquee of whispers that drifts with the scroll. */
export function Note() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealLines(q('.story__note-title')[0])
      revealLines(q('.story__note-copy')[0], { delay: 0.15 })
      revealStagger(q('.story__act'), q('.story__acts')[0], { stagger: 0.12 })
      revealImage(q('.story__frame')[0], q('.story__frame img')[0])
      parallax(q('.story__frame img')[0], 6, q('.story__frame')[0])
      q('.marquee__row').forEach((row, i) => {
        gsap.fromTo(
          row,
          { xPercent: i % 2 ? -30 : 0 },
          { xPercent: i % 2 ? 0 : -30, ease: 'none', scrollTrigger: { trigger: q('.marquee')[0], start: 'top bottom', end: 'bottom top', scrub: 0.4 } },
        )
      })
    },
    { scope: root },
  )

  return (
    <section id="note" ref={root} className="story story--note">
      <div className="wrap story__note">
        <figure className="story__frame">
          <img src="/assets/screamer.webp" alt="A painted clown screaming, her mouth trailing red ribbons, against a black, star-flecked sky" loading="lazy" decoding="async" width={961} height={956} />
          <figcaption>Theme art · the opening act</figcaption>
        </figure>
        <div className="story__note-body">
          <p className="eyebrow">The Ringmaster’s Note</p>
          <h2 className="story__note-title display">Step inside. The exits are only decorative.</h2>
          <p className="story__note-copy">
            {fest.name} is where every corner of campus takes the ring — the bands and the coders, the dancers and the debaters, the painters, players and
            pranksters. This edition the house throws a gala of the grotesque: velvet and gilt, cracked porcelain, painted grins and laughter that doesn’t stop when it should.
          </p>
          <ol className="story__acts">
            {ACTS.map(({ day, text }) => (
              <li key={day.day} className="story__act">
                <span className="story__act-day">{day.label}</span>
                <span className="story__act-title editorial">{day.title}</span>
                <span className="story__act-text">{text}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="marquee" aria-hidden data-skew="y">
        {[0, 1].map((r) => (
          <div key={r} className={`marquee__row ${r ? 'is-outline' : ''}`}>
            {[...WHISPERS, ...WHISPERS, ...WHISPERS].map((w, i) => (
              <span key={i}>
                {w} <i>✦</i>
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
