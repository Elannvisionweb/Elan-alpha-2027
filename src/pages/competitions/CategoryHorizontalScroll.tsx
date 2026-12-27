import { memo, useImperativeHandle, useRef, type CSSProperties, type Ref } from 'react'
import { competitions, competitionsPage as P, rupees } from '../../data/pages/competitions'
import { gsap, ScrollTrigger, scrollToTarget, useGSAP } from '../../lib/motion'
import CategoryPanel, { Arrow } from './CategoryPanel'
import { arenaStages, getStage, subsOf, type Stage } from './model'
import { Flip, MQ, reducedMotion, type Conditions } from './motion'

export interface StagesApi {
  /** bring a cover back into view (browser back from its competitions) */
  reveal: (id: string) => void
  /** open an arena (or close it, null) with the transition; `commit` makes the change in React */
  show: (id: string | null, commit: () => void) => void
}

/**
 * Scene 2: "Explore your arena". Three covers, Cultural, Technical and
 * Literary. Opening one turns its cover into a banner and deals its categories
 * in below (Dance, Photo & Film…); a category then opens its competitions in the
 * listing. Arenas whose line-up isn't out yet show three sealed cards instead.
 * On phones every row is a swipe row so the page stays short.
 */
function CategoryHorizontalScroll({ arena, onArena, onChoose, api }: { arena: string | null; onArena: (id: string | null) => void; onChoose: (s: Stage | null, from: HTMLElement) => void; api: Ref<StagesApi> }) {
  const root = useRef<HTMLElement>(null)
  /** true only while the old pieces leave (before the change lands); clicks then are ignored */
  const busy = useRef(false)
  /** the show after the change; a new click finishes it at once instead of waiting */
  const run = useRef<gsap.core.Timeline | null>(null)

  const current = arena ? arenaStages.find((s) => s.id === arena) : undefined
  const subs = current ? subsOf(current.id) : []

  /** the change itself: old pieces leave, the cover and banner morph into each other, new pieces are dealt in */
  const show = (next: string | null, commit: () => void) => {
    const sec = root.current
    // mid-transition (or not mounted) a history step still has to land: apply it without the show
    if (!sec || busy.current) {
      commit()
      return
    }
    const view = sec.querySelector<HTMLElement>('.cstages__view')!
    const focusAfter = () => {
      const el = next ? sec.querySelector<HTMLElement>('.cdrill__name') : sec.querySelector<HTMLElement>(`.cpanel[data-stage="${arena}"]`)
      el?.focus({ preventScroll: true })
    }
    if (reducedMotion()) {
      commit()
      focusAfter()
      ScrollTrigger.refresh()
      return
    }
    run.current?.progress(1).kill()
    run.current = null
    busy.current = true
    const morphFrom = next ? sec.querySelector<HTMLElement>(`[data-flip-id="arena-${next}"]`) : sec.querySelector<HTMLElement>('.cdrill__banner')
    // everything goes except the box that morphs; that box empties itself first
    const leaving = [...view.querySelectorAll<HTMLElement>('.cstages__grid > li, .cdrill__soon, .cdrill__banner > *')].filter((el) => !morphFrom || !el.contains(morphFrom))
    if (morphFrom?.classList.contains('cpanel')) leaving.push(...(morphFrom.children as HTMLCollectionOf<HTMLElement>))
    gsap.to(leaving, {
      y: 26,
      opacity: 0,
      duration: 0.3,
      ease: 'power2.in',
      stagger: 0.03,
      onComplete: () => {
        const state = morphFrom ? Flip.getState(morphFrom) : null
        const h0 = view.offsetHeight
        commit()
        busy.current = false
        const h1 = view.offsetHeight
        const tl = gsap.timeline({ onComplete: () => ScrollTrigger.refresh() })
        run.current = tl
        if (h0 !== h1) tl.fromTo(view, { height: h0 }, { height: h1, duration: 0.8, ease: 'power3.inOut', clearProps: 'height' }, 0)
        const morphTo = next ? sec.querySelector<HTMLElement>('.cdrill__banner') : sec.querySelector<HTMLElement>(`[data-flip-id="arena-${arena}"]`)
        if (state && morphTo) tl.add(Flip.from(state, { targets: morphTo, duration: 0.8, ease: 'power3.inOut', absolute: true, scale: false }), 0)
        // what's inside the morphing box appears once it has its shape
        if (morphTo) tl.from(morphTo.children, { opacity: 0, y: 14, duration: 0.5, ease: 'power3.out', stagger: 0.05, clearProps: 'opacity,transform' }, 0.45)
        // the new covers are dealt in, each picture opening as a window
        const cards = [...view.querySelectorAll<HTMLElement>('.cstages__grid .cpanel, .cdrill__soon')].filter((c) => c !== morphTo)
        cards.forEach((c, i) => {
          const at = 0.3 + i * 0.09
          tl.from(c, { y: 70, rotate: gsap.utils.random(-4, 4), opacity: 0, duration: 0.9, ease: 'expo.out', clearProps: 'transform,opacity' }, at)
          const mask = c.querySelector('.cpanel__mask')
          if (mask) tl.fromTo(mask, { xPercent: 100 }, { xPercent: 0, duration: 1.1, ease: 'expo.inOut' }, at).fromTo(c.querySelector('.cpanel__shift'), { xPercent: -100 }, { xPercent: 0, duration: 1.1, ease: 'expo.inOut' }, at)
          const sealed = c.querySelectorAll('.csealed i')
          if (sealed.length) tl.from(sealed, { y: 80, rotate: (k: number) => [-16, 4, 18][k] ?? 0, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.1 }, at + 0.15)
        })
        focusAfter()
      },
    })
  }

  useImperativeHandle(api, () => ({
    reveal(id) {
      const sec = root.current
      if (!sec) return
      scrollToTarget(sec, -70)
      const row = sec.querySelector<HTMLElement>('.cstages__row')
      const card = sec.querySelector<HTMLElement>(`.cpanel[data-stage="${id}"]`) ?? sec.querySelector<HTMLElement>(`.cpanel[data-stage="${getStage(id)?.arena.id}"]`)
      if (row && card && row.scrollWidth > row.clientWidth) row.scrollTo({ left: card.parentElement!.offsetLeft - row.offsetLeft, behavior: 'smooth' })
    },
    show,
  }))

  // the first arrival: the heading rises, the covers rise and their pictures open as windows
  useGSAP(
    () => {
      const sec = root.current!
      const mm = gsap.matchMedia()
      mm.add(MQ, (ctx) => {
        if ((ctx.conditions as Conditions).reduce) return
        const panels = [...sec.querySelectorAll<HTMLElement>('.cstages__grid .cpanel, .cdrill__banner')]
        const tl = gsap.timeline({ scrollTrigger: { trigger: sec.querySelector('.cstages__view'), start: 'top 82%', once: true } })
        tl.from(sec.querySelectorAll('.cstages__head > *'), { y: 30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08 }, 0)
        panels.forEach((p, i) => {
          tl.from(p, { y: 60, autoAlpha: 0, duration: 1.1, ease: 'expo.out' }, 0.1 + i * 0.12)
          const mask = p.querySelector('.cpanel__mask')
          if (mask)
            tl.fromTo(mask, { xPercent: 100 }, { xPercent: 0, duration: 1.3, ease: 'expo.inOut' }, 0.15 + i * 0.12)
              .fromTo(p.querySelector('.cpanel__shift'), { xPercent: -100 }, { xPercent: 0, duration: 1.3, ease: 'expo.inOut' }, '<')
              .from(p.querySelectorAll('.cpanel__title, .cpanel__headline, .cpanel__lineup, .cpanel__foot'), { y: 22, autoAlpha: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06 }, 0.45 + i * 0.12)
        })
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  // on whichever covers are showing: the photo drifts in its frame and the picture leans to the pointer
  useGSAP(
    () => {
      const sec = root.current!
      const mm = gsap.matchMedia()
      mm.add(MQ, (ctx) => {
        const { reduce, fine } = ctx.conditions as Conditions
        if (reduce) return
        const offs: (() => void)[] = []
        const panels = [...sec.querySelectorAll<HTMLElement>('.cstages__grid .cpanel')]
        panels.forEach((p) => {
          gsap.fromTo(p.querySelector('.cpanel__img'), { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: p, start: 'top bottom', end: 'bottom top', scrub: true } })
          if (!fine) return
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
    { scope: root, dependencies: [arena], revertOnUpdate: true },
  )

  const open = (id: string | null) => {
    if (!busy.current) show(id, () => onArena(id))
  }

  return (
    <section className="cstages" id="stages" ref={root} aria-labelledby="stages-title" data-open={arena ?? undefined}>
      <header className="wrap cstages__head">
        <div>
          <p className="eyebrow">{current ? current.arena.label : 'Three arenas'}</p>
          <h2 id="stages-title" className="ctitle">
            {P.arenasTitle}
          </h2>
        </div>
        <button type="button" className="clink cstages__all" onClick={(e) => onChoose(null, e.currentTarget)}>
          See all {competitions.length} competitions <Arrow />
        </button>
      </header>

      <div className="cstages__view">
        {!current ? (
          <div className="cstages__row">
            <ol className="wrap cstages__grid">
              {arenaStages.map((s, i) => {
                const subs = subsOf(s.arena.id)
                const direct = subs.length === 1
                return (
                  <li key={s.id}>
                    <CategoryPanel
                      stage={s}
                      index={i}
                      lineup={subs.map((g) => g.short)}
                      href={direct ? `?category=${subs[0].id}` : `?arena=${s.id}`}
                      flipId={`arena-${s.id}`}
                      onChoose={(st, from) => (direct ? onChoose(subs[0], from) : open(st.id))}
                    />
                  </li>
                )
              })}
            </ol>
          </div>
        ) : (
          <div className="cdrill" style={{ '--a': current.accent } as CSSProperties}>
            <div className="wrap">
              <div className="cdrill__banner" data-flip-id={`arena-${current.id}`}>
                <button type="button" className="cdrill__back" onClick={() => open(null)}>
                  <Arrow /> All arenas
                </button>
                <div className="cdrill__text">
                  <h3 className="cdrill__name" tabIndex={-1}>
                    {current.title}
                  </h3>
                  {current.headline && <p className="cdrill__headline">{current.headline}</p>}
                </div>
                <p className="cdrill__meta">{current.soon ? 'Line-up announced soon' : `${subs.length} categor${subs.length === 1 ? 'y' : 'ies'} · ${current.items.length} competition${current.items.length === 1 ? '' : 's'} · ₹${rupees(current.prize)} in prizes`}</p>
                {!current.soon && (
                  <button type="button" className="clink cdrill__all" onClick={(e) => onChoose(current, e.currentTarget)}>
                    All {current.items.length} {current.title.toLowerCase()} competitions <Arrow />
                  </button>
                )}
              </div>
            </div>

            {current.soon ? (
              <div className="wrap">
                <div className="cdrill__soon">
                  <span className="csealed" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                  <div className="cdrill__soontext">
                    <p className="cdrill__soonline">The {current.title.toLowerCase()} competitions are announced soon.</p>
                    <p className="cdrill__soonpitch">{current.text}</p>
                    <button type="button" className="clink" onClick={(e) => onChoose(null, e.currentTarget)}>
                      See the {competitions.length} competitions already open <Arrow />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="cstages__row">
                <ol className="wrap cstages__grid cstages__grid--subs" aria-label={`${current.title} categories`} style={{ '--n': Math.min(subs.length, 4) } as CSSProperties}>
                  {subs.map((g, i) => (
                    <li key={g.id}>
                      <CategoryPanel stage={g} index={i} onChoose={onChoose} />
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

export default memo(CategoryHorizontalScroll)
