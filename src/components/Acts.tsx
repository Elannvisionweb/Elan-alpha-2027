import { useRef } from 'react'
import { headliners } from '../data/fest'
import { gsap, revealChars, revealLines, useGSAP } from '../lib/motion'
import './acts.css'

export default function Acts() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealChars(q('.acts__title')[0])
      revealLines(q('.acts__intro')[0], { delay: 0.2 })
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        q('.act').forEach((card, i) => {
          gsap.from(card, { y: 120, autoAlpha: 0, duration: 1.3, ease: 'expo.out', delay: i * 0.12, scrollTrigger: { trigger: q('.acts__grid')[0], start: 'top 80%', once: true } })
        })
        // the veils part a little as the section scrolls into view
        gsap.fromTo(
          q('.act__veil'),
          { scaleX: 1 },
          { scaleX: 0.86, ease: 'none', scrollTrigger: { trigger: q('.acts__grid')[0], start: 'top 75%', end: 'bottom 40%', scrub: true } },
        )
      })
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        gsap.to(q('.act:nth-child(2)'), { yPercent: -10, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: true } })
      })
    },
    { scope: root },
  )

  return (
    <section id="acts" ref={root} className="acts section" aria-labelledby="acts-title">
      <div className="wrap">
        <div className="acts__head">
          <p className="eyebrow">Headliners &amp; Attractions</p>
          <h2 id="acts-title" className="acts__title display">
            Main Attractions
          </h2>
          <p className="acts__intro">
            The names behind the curtain have not been announced yet. When they are confirmed, the veils come down — right here.
          </p>
        </div>

        <ul className="acts__grid">
          {headliners.map((h) => (
            <li key={h.id} className="act">
              <div className="act__frame">
                <img className="act__art" src={h.art} alt="" loading="lazy" />
                <div className="act__shade" />
                <div className="act__veil act__veil--l" aria-hidden />
                <div className="act__veil act__veil--r" aria-hidden />
                <span className="act__q eerie" aria-hidden>
                  ?
                </span>
                <div className="act__label">
                  <span className="act__slot">{h.slot}</span>
                  <span className="act__name">{h.confirmed && h.name ? h.name : 'To Be Unveiled'}</span>
                  <span className="act__night script">{h.night}</span>
                </div>
              </div>
              <p className="act__note">
                {!h.confirmed && <span className="provisional">Unannounced</span>} {h.revealNote}
              </p>
            </li>
          ))}
        </ul>

        <aside className="acts__call">
          <span className="acts__call-mark eerie" aria-hidden>
            ✦
          </span>
          <div>
            <h3 className="display">Have an act?</h3>
            <p>Performer and society applications will open on this page. Fire-breathers, folk bands, magicians, mimes — the ring will be yours.</p>
          </div>
          <span className="provisional">Coming soon</span>
        </aside>
      </div>
    </section>
  )
}
