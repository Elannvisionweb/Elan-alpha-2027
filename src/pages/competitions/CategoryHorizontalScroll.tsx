import { memo, useImperativeHandle, useRef, type Ref } from 'react'
import { competitions, competitionsPage as P } from '../../data/pages/competitions'
import { gsap, scrollToTarget, useGSAP } from '../../lib/motion'
import CategoryPanel, { Arrow } from './CategoryPanel'
import { arenaStages, ROMAN, subsOf, type Stage } from './model'
import { MQ, type Conditions } from './motion'

export interface StagesApi {
  /** bring an arena's cover back into view (browser back from its competitions) */
  reveal: (id: string) => void
}

/**
 * Scene 2: the three arenas, Cultural, Technical and Literary, as three covers
 * side by side. Each picture opens as a moving window when the row arrives, then
 * drifts inside its frame while the page scrolls; the numeral slides against it.
 * On phones the three sit in a swipe row so the page stays short.
 */
function CategoryHorizontalScroll({ onChoose, api }: { onChoose: (s: Stage | null, from: HTMLElement) => void; api: Ref<StagesApi> }) {
  const root = useRef<HTMLElement>(null)

  useImperativeHandle(api, () => ({
    reveal(id) {
      const sec = root.current
      if (!sec) return
      scrollToTarget(sec, -70)
      const row = sec.querySelector<HTMLElement>('.cstages__row')
      const card = sec.querySelector<HTMLElement>(`.cpanel[data-stage="${id}"]`)
      if (row && card && row.scrollWidth > row.clientWidth) row.scrollTo({ left: card.parentElement!.offsetLeft - row.offsetLeft, behavior: 'smooth' })
    },
  }))

  useGSAP(
    () => {
      const sec = root.current!
      const panels = [...sec.querySelectorAll<HTMLElement>('.cpanel')]
      const mm = gsap.matchMedia()
      mm.add(MQ, (ctx) => {
        const { reduce, fine } = ctx.conditions as Conditions
        if (reduce) return
        const offs: (() => void)[] = []

        const tl = gsap.timeline({ scrollTrigger: { trigger: sec.querySelector('.cstages__row'), start: 'top 82%', once: true } })
        tl.from(sec.querySelectorAll('.cstages__head > *'), { y: 30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08 }, 0)
        panels.forEach((p, i) => {
          // the cover rises, and its picture opens as a window: the frame one way, the photo the other
          tl.from(p, { y: 60, autoAlpha: 0, duration: 1.1, ease: 'expo.out' }, 0.1 + i * 0.12)
            .fromTo(p.querySelector('.cpanel__mask'), { xPercent: 100 }, { xPercent: 0, duration: 1.3, ease: 'expo.inOut' }, 0.15 + i * 0.12)
            .fromTo(p.querySelector('.cpanel__shift'), { xPercent: -100 }, { xPercent: 0, duration: 1.3, ease: 'expo.inOut' }, '<')
            .from(p.querySelectorAll('.cpanel__title, .cpanel__headline, .cpanel__lineup, .cpanel__foot'), { y: 22, autoAlpha: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06 }, 0.45 + i * 0.12)
          // while the page scrolls the photo drifts in its frame and the numeral slides against it
          gsap.fromTo(p.querySelector('.cpanel__img'), { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: p, start: 'top bottom', end: 'bottom top', scrub: true } })
          gsap.fromTo(p.querySelector('.cpanel__no'), { y: 24 }, { y: -24, ease: 'none', scrollTrigger: { trigger: p, start: 'top bottom', end: 'bottom top', scrub: true } })
        })

        // a little life under the pointer: the picture leans toward it
        if (fine)
          panels.forEach((p) => {
            const art = p.querySelector('.poster')
            const x = gsap.quickTo(art, 'x', { duration: 0.8, ease: 'power3' })
            const y = gsap.quickTo(art, 'y', { duration: 0.8, ease: 'power3' })
            const move = (e: PointerEvent) => {
              const r = p.getBoundingClientRect()
              x(((e.clientX - r.left) / r.width - 0.5) * 16)
              y(((e.clientY - r.top) / r.height - 0.5) * 12)
            }
            const leave = () => {
              x(0)
              y(0)
            }
            p.addEventListener('pointermove', move)
            p.addEventListener('pointerleave', leave)
            offs.push(() => {
              p.removeEventListener('pointermove', move)
              p.removeEventListener('pointerleave', leave)
            })
          })
        return () => offs.forEach((f) => f())
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section className="cstages" id="stages" ref={root} aria-labelledby="stages-title">
      <header className="wrap cstages__head">
        <div>
          <p className="eyebrow">Three arenas</p>
          <h2 id="stages-title" className="ctitle">
            {P.arenasTitle}
          </h2>
        </div>
        <button type="button" className="clink cstages__all" onClick={(e) => onChoose(null, e.currentTarget)}>
          See all {competitions.length} competitions <Arrow />
        </button>
      </header>
      <div className="cstages__row">
        <ol className="wrap cstages__grid">
          {arenaStages.map((s, i) => (
            <li key={s.id}>
              <CategoryPanel stage={s} index={i} no={ROMAN[i]} lineup={subsOf(s.arena.id).map((g) => g.short)} onChoose={onChoose} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export default memo(CategoryHorizontalScroll)
