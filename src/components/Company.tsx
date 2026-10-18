import { useRef } from 'react'
import { gsap, revealChars, revealLines, ScrollTrigger, useGSAP } from '../lib/motion'
import './company.css'

/** The cast of the evil circus — theme characters drawn from the reference artwork. */
const CAST = [
  { no: 'I', name: 'The Jester', line: 'Laughs at the punchline before you have heard the joke.', src: '/assets/jester-mask.webp', w: 536, h: 668, cutout: true },
  { no: 'II', name: 'The Porcelain Child', line: 'Cracked, mended, cracked again. Still smiling.', src: '/assets/porcelain-mask.webp', w: 499, h: 687, cutout: true },
  { no: 'III', name: 'Pierrot', line: 'Never speaks. Never blinks. Never leaves the front row.', src: '/assets/pierrot.webp', w: 680, h: 948, cutout: false },
  { no: 'IV', name: 'The Contortionist', line: 'Bends in ways a body was never meant to.', src: '/assets/jester-dancer.webp', w: 723, h: 945, cutout: false },
  { no: 'V', name: 'The Screamer', line: 'Opens the show. Nobody remembers how it ends.', src: '/assets/screamer.webp', w: 961, h: 956, cutout: false },
  { no: 'VI', name: 'The Watcher', line: 'You will know it is there when the lights go out.', src: '/assets/watcher.webp', w: 831, h: 831, cutout: false },
]

export default function Company() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealChars(q('.company__title')[0])
      revealLines(q('.company__intro')[0], { delay: 0.2 })
      const track = q('.company__track')[0] as HTMLElement
      const mm = gsap.matchMedia()
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const distance = () => Math.max(0, track.scrollWidth - window.innerWidth + 80)
        const tween = gsap.to(track, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: q('.company__pin')[0],
            start: 'top top',
            end: () => `+=${distance()}`,
            pin: true,
            anticipatePin: 1,
            scrub: 0.8,
            invalidateOnRefresh: true,
          },
        })
        // cards swing on their wires as they pass, and each face surfaces from the dark
        q('.cast').forEach((card) => {
          gsap.fromTo(card, { rotate: 3 }, { rotate: -3, ease: 'none', scrollTrigger: { trigger: card, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } })
          const reveal = { trigger: card, containerAnimation: tween, start: 'left 95%', end: 'center 55%', scrub: true }
          gsap.fromTo(card.querySelector('img'), { scale: 1.15 }, { scale: 1, ease: 'none', scrollTrigger: reveal })
          gsap.fromTo(card.querySelector('.cast__veil'), { autoAlpha: 0.88 }, { autoAlpha: 0, ease: 'none', scrollTrigger: reveal })
        })
      })
      mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
        gsap.from(q('.cast'), { y: 60, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: track, start: 'top 85%', once: true } })
      })
      requestAnimationFrame(() => ScrollTrigger.refresh())
    },
    { scope: root },
  )

  return (
    <section id="company" ref={root} className="company" aria-labelledby="company-title">
      <div className="company__pin">
        <div className="wrap company__head">
          <div>
            <p className="eyebrow">The Company</p>
            <h2 id="company-title" className="company__title display">
              Meet the Cast
            </h2>
          </div>
          <p className="company__intro">They have been rehearsing all year. They would very much like to meet you.</p>
        </div>
        <ul className="company__track">
          {CAST.map((c) => (
            <li key={c.no} className={`cast ${c.cutout ? 'is-cutout' : ''}`}>
              <figure className="cast__frame" data-skew="x">
                <img src={c.src} alt={`${c.name} — theme artwork`} loading="lazy" width={c.w} height={c.h} />
                <span className="cast__veil" aria-hidden />
              </figure>
              <div className="cast__label">
                <span className="cast__no">Act {c.no}</span>
                <h3 className="cast__name">{c.name}</h3>
                <p className="cast__line editorial">{c.line}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
