import { useRef } from 'react'
import { competitionsPage as P } from '../../data/pages/competitions'
import { gsap, SplitText, useGSAP } from '../../lib/motion'
import { drawRules, MQ, roll, type Conditions } from './motion'

/**
 * The editorial band that slides up over the hero: the doc's story on the left,
 * the festival's numbers counting up on the right. Its motion is typographic:
 * lines rising out of masks, figures rolling.
 */
export default function CompetitionStory() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const sec = root.current!
      const mm = gsap.matchMedia()
      mm.add(MQ, (ctx) => {
        if ((ctx.conditions as Conditions).reduce) return
        const lead = sec.querySelector<HTMLElement>('.cstory__lead')!
        const split = SplitText.create(lead, {
          type: 'lines',
          mask: 'lines',
          autoSplit: true,
          onSplit: (self) => gsap.from(self.lines, { yPercent: 105, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: lead, start: 'top 85%', once: true } }),
        })
        gsap.from(sec.querySelectorAll('.cstory__more p'), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: lead, start: 'top 70%', once: true } })
        gsap.from(sec.querySelectorAll('.cstory__num'), { y: 28, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.06, scrollTrigger: { trigger: sec.querySelector('.cstory__nums'), start: 'top 85%', once: true } })
        const undo = [...sec.querySelectorAll<HTMLElement>('[data-roll]')].map((el) => roll(el))
        drawRules(sec)
        return () => {
          undo.forEach((f) => f?.())
          split.revert()
        }
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section className="cstory" ref={root} aria-label="About the competitions">
      <div className="wrap cstory__grid">
        <div className="cstory__copy">
          <p className="cstory__lead">{P.story[0]}</p>
          <div className="cstory__more">
            {P.story.slice(1).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </div>
        <div className="cstory__stats">
          <h2 className="cstory__stitle">{P.numbersTitle}</h2>
          <span className="crule" data-rule aria-hidden />
          <dl className="cstory__nums">
            {P.numbers.map((n) => (
              <div className="cstory__num" key={n.label}>
                <dt>{n.label}</dt>
                <dd data-roll={n.value}>{n.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}
