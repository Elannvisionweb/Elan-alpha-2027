import { Fragment, memo, useRef, type CSSProperties } from 'react'
import { rupees } from '../../data/pages/competitions'
import { gsap, useGSAP } from '../../lib/motion'
import { Arrow } from './CategoryPanel'
import { headliners, stageOf } from './model'
import { drawRules, MQ, type Conditions } from './motion'
import Poster from './Poster'

const top = headliners[0]?.prize ?? 0
const allTied = headliners.every((c) => c.prize === top)

/**
 * The one place cards stack: the biggest prize pools. Each card sticks just
 * under the one before; as the next arrives, the previous sinks back and dims
 * but stays in sight. Plain CSS sticky, so it never holds the scroll.
 */
function HeadlinerStack({ onOpen }: { onOpen: (id: string, from: HTMLElement) => void }) {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const sec = root.current!
      const mm = gsap.matchMedia()
      mm.add(MQ, (ctx) => {
        if ((ctx.conditions as Conditions).reduce) return
        const cards = [...sec.querySelectorAll<HTMLElement>('.cstack__card')]
        const marks = [...sec.querySelectorAll<HTMLElement>('.cstack__mark')]
        cards.forEach((card, i) => {
          const next = cards[i + 1]
          if (!next) return
          // markers sit in normal flow where each card starts: stuck cards measure wrong
          gsap
            .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: marks[i + 1], start: 'top bottom', end: () => `top ${parseFloat(getComputedStyle(next).top) || 0}px`, scrub: true, invalidateOnRefresh: true } })
            .to(card.querySelector('.cstack__in'), { scale: 0.9, yPercent: -3 }, 0)
            .to(card.querySelector('.cstack__shade'), { opacity: 0.65 }, 0)
        })
        gsap.from(sec.querySelectorAll('.cstack__intro > *'), { y: 30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: sec, start: 'top 78%', once: true } })
        cards.forEach((card) =>
          gsap
            .timeline({ scrollTrigger: { trigger: card, start: 'top 85%', once: true } })
            .fromTo(card.querySelector('.cstack__visual'), { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.2, ease: 'power3.inOut', clearProps: 'clipPath' })
            .from(card.querySelectorAll('.cstack__body > *'), { y: 24, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06 }, 0.3),
        )
        drawRules(sec)
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  if (headliners.length < 2) return null
  return (
    <section className="cstack" ref={root} aria-labelledby="stack-title">
      <div className="wrap cstack__grid">
        <header className="cstack__intro">
          <p className="eyebrow">Top prizes</p>
          <h2 id="stack-title" className="ctitle">
            Headline acts
          </h2>
          <span className="crule" data-rule aria-hidden />
          <p className="cstack__lede">{allTied ? `${headliners.length} competitions with ₹${rupees(top)} each on the line.` : 'The biggest prize pools of the fest.'}</p>
        </header>
        <div className="cstack__list" role="list">
          {headliners.map((c, i) => {
            const s = stageOf(c)
            return (
              <Fragment key={c.id}>
                <span className="cstack__mark" aria-hidden />
                <article className="cstack__card" role="listitem" style={{ '--i': i, '--a': s.accent } as CSSProperties}>
                  <div className="cstack__in">
                    <div className="cstack__visual">
                      <Poster c={c} stage={s} sizes="(min-width: 1024px) 26vw, 90vw" />
                    </div>
                    <div className="cstack__body">
                      <p className="cstack__tag">
                        {s.arena.label} · {s.short}
                      </p>
                      <h3 className="cstack__title">{c.title}</h3>
                      <p className="cstack__type">{c.type}</p>
                      <p className="cstack__desc">{c.description}</p>
                      <p className="cstack__prize">
                        <small>Prize pool</small>₹{rupees(c.prize ?? 0)}
                      </p>
                      <div className="cstack__actions">
                        <button type="button" className="clink" onClick={(e) => onOpen(c.id, e.currentTarget.closest('article')!)} aria-haspopup="dialog">
                          View details<span className="sr-only">: {c.title}</span> <Arrow />
                        </button>
                        {c.registerUrl && (
                          <a className="btn btn--sm" href={c.registerUrl} target="_blank" rel="noopener noreferrer">
                            Register<span className="sr-only"> for {c.title} on Unstop (opens in a new tab)</span>
                          </a>
                        )}
                      </div>
                    </div>
                    <span className="cstack__shade" aria-hidden />
                  </div>
                </article>
              </Fragment>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export default memo(HeadlinerStack)
