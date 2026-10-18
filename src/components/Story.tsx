import { useRef } from 'react'
import { fest } from '../data/fest'
import { gsap, parallax, revealImage, revealLines, revealStagger, useGSAP } from '../lib/motion'
import TentEdge from './TentEdge'
import './story.css'

const STATEMENT: { w: string; accent?: 'red' | 'gold' | 'eerie' }[] = [
  ...'Once a year the house lights die, the velvet parts, and something in the big top starts to'.split(' ').map((w) => ({ w })),
  { w: 'smile.', accent: 'red' },
  ...'Music and mayhem, machines and marvels —'.split(' ').map((w) => ({ w })),
  { w: 'three', accent: 'gold' },
  { w: 'nights', accent: 'gold' },
  ...'you will not be allowed to'.split(' ').map((w) => ({ w })),
  { w: 'forget.', accent: 'eerie' },
]

const ACTS = [
  { day: fest.days[0], text: 'The doors open. The doors close behind you.' },
  { day: fest.days[1], text: 'Competitions at full tilt. The audience is always watching.' },
  { day: fest.days[2], text: 'One last night under the lights. Not everyone takes a bow.' },
]

const WHISPERS = ['Come Closer', 'No Exit', 'Smile', 'The Show Must Go On', 'Don’t Look Away', 'Admit One']

function Star({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      <path d="M50 0 L58 42 L100 50 L58 58 L50 100 L42 58 L0 50 L42 42 Z" />
    </svg>
  )
}

/** Prologue: words light up one after another as you scroll, like a follow-spot finding them. */
export default function Story() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      const mm = gsap.matchMedia()
      mm.add(
        {
          desktop: '(min-width: 1024px) and (prefers-reduced-motion: no-preference)',
          mobile: '(max-width: 1023px) and (prefers-reduced-motion: no-preference)',
        },
        (ctx) => {
          const desktop = ctx.conditions?.desktop
          gsap.fromTo(
            q('.story__word'),
            { opacity: 0.1 },
            {
              opacity: 1,
              stagger: 0.1,
              ease: 'none',
              scrollTrigger: {
                trigger: q('.story__prologue')[0],
                start: desktop ? 'top top' : 'top 75%',
                end: desktop ? '+=140%' : 'bottom 45%',
                scrub: 0.6,
                pin: desktop,
                anticipatePin: 1,
              },
            },
          )
          gsap.to(q('.story__ring'), {
            rotate: 120,
            ease: 'none',
            scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: true },
          })
        },
      )
      q('.story__star').forEach((el, i) => parallax(el, 30 + i * 25, root.current))
    },
    { scope: root },
  )

  return (
    <section id="story" ref={root} className="story">
      <TentEdge />
      <div className="story__prologue">
        <svg className="story__ring" viewBox="0 0 600 600" aria-hidden>
          <circle cx="300" cy="300" r="290" />
          <circle cx="300" cy="300" r="250" />
          {Array.from({ length: 48 }, (_, i) => (
            <line key={i} x1="300" y1="10" x2="300" y2={i % 4 ? 30 : 50} transform={`rotate(${i * 7.5} 300 300)`} />
          ))}
        </svg>
        <Star className="story__star story__star--a" />
        <Star className="story__star story__star--b" />
        <Star className="story__star story__star--c" />
        <div className="wrap story__prologue-inner">
          <p className="eyebrow">The Story · Prologue</p>
          <p className="story__words">
            {STATEMENT.map((t, i) => (
              <span key={i} className={`story__word ${t.accent ? `is-${t.accent}` : ''}`}>
                {t.w}{' '}
              </span>
            ))}
          </p>
        </div>
      </div>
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
          <img src="/assets/screamer.webp" alt="A painted clown screaming, her mouth trailing red ribbons, against a black, star-flecked sky" loading="lazy" width={961} height={956} />
          <figcaption>Theme art · the opening act</figcaption>
        </figure>
        <div className="story__note-body">
          <p className="eyebrow">The Ringmaster’s Note</p>
          <h2 className="story__note-title display">Step inside. The exits are only decorative.</h2>
          <p className="story__note-copy">
            {fest.name} is where every corner of campus takes the ring — the bands and the coders, the dancers and the debaters, the painters, players and
            pranksters. This edition the big top goes dark: a circus of cracked porcelain, painted grins and laughter that doesn’t stop when it should.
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
