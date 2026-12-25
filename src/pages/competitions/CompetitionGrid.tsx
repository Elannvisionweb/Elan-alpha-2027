import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type CSSProperties, type MouseEvent, type Ref } from 'react'
import CategoryIcon from '../../components/CategoryIcon'
import { arenas, competitions, rupees } from '../../data/pages/competitions'
import { gsap, ScrollTrigger, scrollToTarget, useGSAP } from '../../lib/motion'
import CompetitionCard, { type CardSize } from './CompetitionCard'
import { arenaAccent, matches, stages, type Filter, type Stage } from './model'
import { Flip, MQ, reducedMotion, type Conditions } from './motion'

/*
 * Entrances play once but never use `once: true`: a once-trigger kills itself when it
 * fires, and a trigger on a hidden arena (another one chosen, e.g. ?category=tech)
 * fires during ScrollTrigger's own refresh loop, so the kill shifted its list mid-loop
 * and the page crashed. Playing forward and never reversing does the same job.
 */
const PLAY = 'play none none none'

export interface GridApi {
  /** call right before the filter changes: the listing animates from what it records */
  capture: () => void
  /** cards rise in (after the chapter transition) */
  reveal: () => void
}

/** inside a sub-section: an odd count opens with one wide card, the rest pair up */
const sizesFor = (n: number): CardSize[] => Array.from({ length: n }, (_, i) => (n % 2 === 1 && i === 0 ? 'wide' : 'half'))

/**
 * The listing, as three arenas (Cultural, Technical, Literary), each a chapter
 * with its own header, each holding its sub-sections (Dance, Photo & Film…) with
 * their competitions. Search and filters hide cards, then empty sub-sections,
 * then empty arenas; everything that stays glides into place (GSAP Flip).
 */
export default function CompetitionGrid({ filter, onOpen, onHere, api }: { filter: Filter; onOpen: (id: string, from: HTMLElement) => void; onHere: (stage: string | null) => void; api: Ref<GridApi> }) {
  const root = useRef<HTMLDivElement>(null)
  const state = useRef<Flip.FlipState | null>(null)
  const height = useRef(0)
  const flip = useRef<gsap.core.Timeline | null>(null)

  const shown = useMemo(() => new Set(competitions.filter((c) => matches(c, filter)).map((c) => c.id)), [filter])
  // arenas still waiting for their line-up show only while nothing narrows the list
  const plain = !filter.q && filter.status === 'all'
  const subShown = (s: Stage) => (s.soon ? plain && (filter.stage === 'all' || filter.stage === s.id) : s.items.some((c) => shown.has(c.id)))
  const key = `${[...shown].join()}|${filter.stage}|${plain}`

  const targets = () => [...root.current!.querySelectorAll<HTMLElement>('.ccard, .csub, .carena')]
  const cards = () => [...root.current!.querySelectorAll<HTMLElement>('.ccard')]

  useImperativeHandle(api, () => ({
    capture() {
      if (reducedMotion() || !root.current) return
      flip.current?.kill()
      state.current = Flip.getState(targets())
      height.current = root.current.offsetHeight
    },
    reveal() {
      if (reducedMotion()) return
      const els = cards().filter((c) => c.offsetParent)
      // compositor-only: each card rises on its own layer, and its photo slides up inside the
      // frame (the frame clips it) instead of animating clip-path, which repaints every frame
      gsap.set(els, { willChange: 'transform, opacity' })
      gsap.fromTo(els, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 1, ease: 'expo.out', stagger: 0.07, clearProps: 'transform,opacity,willChange' })
      gsap.fromTo(
        els.map((c) => c.querySelector('.ccard__img .poster')).filter(Boolean),
        { yPercent: 100 },
        { yPercent: 0, duration: 1.1, ease: 'power3.inOut', stagger: 0.07, clearProps: 'transform' },
      )
    },
  }))

  // after the filter changes: what stays glides to its new place, leavers shrink out, newcomers grow in
  useLayoutEffect(() => {
    const from = state.current
    state.current = null
    const box = root.current
    if (!from || !box) return
    const h = box.offsetHeight
    flip.current = Flip.from(from, {
      targets: targets(),
      duration: 0.7,
      ease: 'power3.inOut',
      absolute: '.ccard',
      nested: true,
      prune: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.6, delay: 0.2, ease: 'power3.out', clearProps: 'opacity,transform' }),
      onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.94, duration: 0.3, ease: 'power2.in' }),
      onComplete: () => ScrollTrigger.refresh(),
    })
    // the listing's own height eases too, so the page below doesn't jump
    if (height.current !== h) flip.current.fromTo(box, { height: height.current }, { height: h, duration: 0.7, ease: 'power3.inOut', clearProps: 'height' }, 0)
  }, [key])

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MQ, (ctx) => {
        const { reduce, desk } = ctx.conditions as Conditions
        const q = (el: ParentNode, s: string) => [...el.querySelectorAll<HTMLElement>(s)]

        // the sticky bar follows the reader: the category on screen gets the marker,
        // and the section's mood light takes the colour of the arena being read
        const live = new Set<HTMLElement>()
        const tell = () => {
          const now = [...live].at(-1)
          onHere(now?.dataset.stage ?? null)
          const arena = now?.closest<HTMLElement>('.carena')
          if (arena) root.current!.closest('.cfind')?.querySelector<HTMLElement>('.cfind__mood')?.style.setProperty('--mood', arena.style.getPropertyValue('--a'))
        }
        q(root.current!, '.csub').forEach((sub) =>
          ScrollTrigger.create({
            trigger: sub,
            start: 'top 58%',
            end: 'bottom 58%',
            onToggle: (st) => {
              if (st.isActive) live.add(sub)
              else live.delete(sub)
              tell()
            },
          }),
        )
        if (reduce) return

        q(root.current!, '.carena').forEach((arena) => {
          const head = arena.querySelector<HTMLElement>('.carena__head')!
          // the arena's name fills with colour as it scrolls up: a window and the lettering inside it slide past each other
          const ink = head.querySelector<HTMLElement>('.carena__ink')!
          const inkText = ink.firstElementChild as HTMLElement
          gsap
            .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: head, start: 'top 88%', end: 'top 40%', scrub: 0.5, invalidateOnRefresh: true } })
            .fromTo(ink, { x: () => -ink.offsetWidth }, { x: 0 }, 0)
            .fromTo(inkText, { x: () => ink.offsetWidth }, { x: 0 }, 0)
            .fromTo(head.querySelector('.carena__rule'), { scaleX: 0 }, { scaleX: 1 }, 0)
          const emblem = q(head, '.carena__emblem path, .carena__emblem circle, .carena__emblem ellipse')
          if (emblem.length) {
            const draw = gsap.timeline({ scrollTrigger: { trigger: head, start: 'top 85%', end: 'bottom 45%', scrub: 0.6 } })
            emblem.forEach((p, i) => {
              const len = Math.ceil((p as unknown as SVGGeometryElement).getTotalLength())
              draw.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, ease: 'none', duration: 1 }, i * 0.15)
            })
          }
          gsap.from(q(head, '.carena__kicker, .carena__tag, .carena__pitch, .carena__subs > *'), { y: 26, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.05, scrollTrigger: { trigger: head, start: 'top 80%', toggleActions: PLAY } })
        })

        q(root.current!, '.csub').forEach((sub) => {
          const side = sub.querySelector<HTMLElement>('.csub__side')
          if (side) {
            const tl = gsap.timeline({ scrollTrigger: { trigger: sub, start: 'top 80%', toggleActions: PLAY } })
            tl.from(q(side, '.csub__title, .csub__headline, .csub__text, .csub__meta'), { y: 30, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.07 }, 0)
            // the category's line emblem draws itself
            q(side, '.csub__icon path, .csub__icon circle, .csub__icon ellipse').forEach((p, i) => {
              const len = Math.ceil((p as unknown as SVGGeometryElement).getTotalLength())
              tl.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.4, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' }, 0.1 + i * 0.08)
            })
          }
          const sealed = q(sub, '.csealed i')
          if (sealed.length)
            gsap.from(sealed, { y: 90, rotate: (i: number) => [-16, 4, 18][i] ?? 0, opacity: 0, duration: 1.3, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: sub, start: 'top 82%', toggleActions: PLAY } })
        })

        q(root.current!, '.csub__grid').forEach((grid) => {
          ScrollTrigger.create({
            trigger: grid,
            start: 'top 85%',
            onEnter: (st) => {
              // played once; the trigger is disabled rather than killed (see PLAY)
              st.disable(false)
              const els = q(grid, '.ccard').filter((c) => c.offsetParent)
              if (!els.length) return
              // desktop: from a pile at the left of the row; phone swipe rows: from the right edge
              const g = grid.getBoundingClientRect()
              const pileX = grid.scrollWidth > grid.clientWidth + 4 ? g.right - 60 : g.left + 40
              // the cards fly on their own layers and are released when they land
              gsap.set(els, { willChange: 'transform, opacity' })
              const tl = gsap.timeline({ defaults: { ease: 'expo.out' }, onComplete: () => gsap.set(els, { willChange: 'auto' }) })
              els.forEach((c, i) => {
                const r = c.getBoundingClientRect()
                tl.from(
                  c,
                  {
                    x: pileX - r.left - 40,
                    y: 70 + i * 6,
                    rotate: gsap.utils.random(-9, 9),
                    opacity: 0,
                    duration: 1.1,
                    clearProps: 'transform,opacity',
                  },
                  i * 0.11,
                )
              })
              tl.from(els.map((c) => c.querySelector('.ccard__tag')), { xPercent: -30, opacity: 0, duration: 0.8, stagger: 0.11, clearProps: 'transform,opacity' }, 0.45)
            },
          })
        })
        // photos drift a little inside their frames
        if (desk)
          cards().forEach((c) =>
            gsap.fromTo(c.querySelector('.ccard__img'), { yPercent: -5 }, { yPercent: 5, ease: 'none', scrollTrigger: { trigger: c, start: 'top bottom', end: 'bottom top', scrub: true } }),
          )
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  const jump = (e: MouseEvent, id: string) => {
    e.preventDefault()
    scrollToTarget(`#sub-${id}`, -130)
  }

  return (
    <div className="carenas" ref={root} data-single={filter.stage !== 'all' || undefined}>
      {arenas.map((a) => {
        const subs = stages.filter((s) => s.arena.id === a.id)
        const total = competitions.filter((c) => c.category === a.id).length
        const visible = subs.some(subShown)
        return (
          <section key={a.id} className="carena" id={`arena-${a.id}`} data-arena={a.id} hidden={!visible} aria-labelledby={`arena-title-${a.id}`} style={{ '--a': arenaAccent(a.id) } as CSSProperties}>
            <header className="carena__head">
              <p className="carena__kicker">
                {total ? `${total} competition${total === 1 ? '' : 's'} in ${a.groups.length} categor${a.groups.length === 1 ? 'y' : 'ies'}` : 'Line-up soon'}
              </p>
              <h3 className="carena__name" id={`arena-title-${a.id}`}>
                <span className="carena__ghost">{a.label}</span>
                <span className="carena__ink" aria-hidden>
                  <span>{a.label}</span>
                </span>
              </h3>
              <CategoryIcon id={a.icon} className="carena__emblem" />
              <p className="carena__tag">{a.headline ?? a.tagline}</p>
              <p className="carena__pitch">{a.story?.[0] ?? a.pitch}</p>
              {a.groups.length > 1 && (
                <nav className="carena__subs" aria-label={`${a.label} categories`}>
                  {subs.map((s) => (
                    <a key={s.id} href={`#sub-${s.id}`} onClick={(e) => jump(e, s.id)} hidden={!subShown(s)} style={{ '--a': s.accent } as CSSProperties}>
                      <CategoryIcon id={s.icon} /> {s.short}
                    </a>
                  ))}
                </nav>
              )}
              <span className="carena__rule" aria-hidden />
            </header>

            {subs.map((s) => {
              if (s.soon)
                return (
                  <div key={s.id} className="csub csub--soon" id={`sub-${s.id}`} data-stage={s.id} hidden={!subShown(s)}>
                    <div className="csealed" aria-hidden>
                      <i />
                      <i />
                      <i />
                    </div>
                    <div className="csub__soontext">
                      <p className="csub__meta">Line-up · coming soon</p>
                      <p className="csub__soonline">The {a.label.toLowerCase()} competitions are announced soon.</p>
                      <p className="csub__text">{a.pitch}</p>
                    </div>
                  </div>
                )
              const items = s.items.filter((c) => shown.has(c.id))
              const sizes = sizesFor(items.length)
              return (
                <div key={s.id} className="csub" id={`sub-${s.id}`} data-stage={s.id} hidden={!items.length} style={{ '--a': s.accent } as CSSProperties}>
                  <aside className="csub__side">
                    <CategoryIcon id={s.icon} className="csub__icon" />
                    <h4 className="csub__title">{s.title}</h4>
                    {s.headline && <p className="csub__headline">{s.headline}</p>}
                    <p className="csub__text">{s.text}</p>
                    <p className="csub__meta">
                      {s.items.length} competitions · ₹{rupees(s.prize)} in prizes
                    </p>
                  </aside>
                  <div className="csub__grid">
                    {s.items.map((c) => (
                      <CompetitionCard key={c.id} c={c} size={sizes[items.indexOf(c)] ?? 'half'} shown={shown.has(c.id)} onOpen={onOpen} />
                    ))}
                  </div>
                </div>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
