import { memo, useRef, type MouseEvent } from 'react'
import { competitionsPage as P } from '../../data/pages/competitions'
import { gsap, SplitText, useGSAP } from '../../lib/motion'
import { MQ, type Conditions } from './motion'

/** The sign-off: the perks slide past as you scroll, the farewell line rises word by word. */
function CompetitionClosing({ onJump }: { onJump: (id: 'stages' | 'discover', e: MouseEvent) => void }) {
  const root = useRef<HTMLElement>(null)
  const C = P.closing

  useGSAP(
    () => {
      const sec = root.current!
      const mm = gsap.matchMedia()
      mm.add(MQ, (ctx) => {
        if ((ctx.conditions as Conditions).reduce) return
        gsap.fromTo(sec.querySelector('.cclose__row'), { xPercent: 0 }, { xPercent: -30, ease: 'none', scrollTrigger: { trigger: sec, start: 'top bottom', end: 'bottom top', scrub: true } })
        const title = sec.querySelector('.cclose__title')
        const split = SplitText.create(title, { type: 'words', mask: 'words' })
        gsap.from(split.words, { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.06, scrollTrigger: { trigger: title, start: 'top 88%', once: true } })
        gsap.from(sec.querySelectorAll('.cclose__inner > :not(.cclose__title)'), { y: 24, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.07, scrollTrigger: { trigger: title, start: 'top 85%', once: true } })
        return () => split.revert()
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  const row = [...C.perks, ...C.perks, ...C.perks]
  return (
    <section className="cclose" ref={root} aria-labelledby="cclose-title">
      <div className="cclose__band" aria-hidden>
        <div className="cclose__row">
          {row.map((p, i) => (
            <span key={i}>{p}</span>
          ))}
        </div>
      </div>
      <div className="wrap cclose__inner">
        <p className="eyebrow">{C.eyebrow}</p>
        <ul className="sr-only">
          {C.perks.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <p className="cclose__text">{C.text}</p>
        <h2 id="cclose-title" className="cclose__title">
          {C.signoff}
        </h2>
        <p className="cclose__dates">
          {P.dates} · {P.venue}
        </p>
        <div className="cclose__cta">
          <span className="cmag" data-magnetic>
            <a className="btn" href="#discover" onClick={(e) => onJump('discover', e)}>
              Find your competition
            </a>
          </span>
          <a className="clink" href="#stages" onClick={(e) => onJump('stages', e)}>
            Back to categories
          </a>
        </div>
      </div>
    </section>
  )
}

export default memo(CompetitionClosing)
