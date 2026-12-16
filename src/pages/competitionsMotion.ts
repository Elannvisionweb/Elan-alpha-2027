import { gsap, getLenis, ScrollTrigger, SplitText } from '../lib/motion'

/**
 * All scroll motion for the Competitions page.
 *
 * One gsap.matchMedia() picks a layout mode and builds every trigger for it in
 * page order (so pins measure correctly); crossing a breakpoint reverts the lot
 * and builds it again. The mode is written to the page root as data-mode and the
 * CSS lays the arenas out to match:
 *
 *   rail   wide and tall enough: each arena's competitions run sideways on a pinned strip
 *   deck   narrow and tall enough: cards stick and stack like a dealt deck (CSS sticky)
 *   flow   anything shorter: a plain grid, cards rise in as they arrive
 *   still  reduced motion: nothing moves; the dock still tracks where you are
 *
 * Cost: only transform and opacity are animated (plus clip-path on the arena
 * names), nothing triggers layout while scrolling, and the dock writes to the DOM
 * only when its numbers change.
 */

const RAIL = '(min-width: 1024px) and (min-height: 600px)'
const DECK = '(max-width: 1023.98px) and (min-height: 600px)'
const STILL = '(prefers-reduced-motion: reduce)'

type Mode = 'rail' | 'deck' | 'flow' | 'still'

export function setupCompetitionsMotion(root: HTMLElement) {
  const all = <T extends HTMLElement = HTMLElement>(sel: string, scope: ParentNode = root) => [...scope.querySelectorAll<T>(sel)]
  const one = <T extends HTMLElement = HTMLElement>(sel: string, scope: ParentNode = root) => scope.querySelector<T>(sel)!
  let introPlayed = false

  const mm = gsap.matchMedia()
  mm.add({ rail: RAIL, deck: DECK, still: STILL }, (ctx) => {
    const c = ctx.conditions as Record<'rail' | 'deck' | 'still', boolean>
    const mode: Mode = c.still ? 'still' : c.rail ? 'rail' : c.deck ? 'deck' : 'flow'
    root.dataset.mode = mode // set first: the layout the triggers measure depends on it
    const cleanups: (() => void)[] = []
    const moving = mode !== 'still'
    const dock = makeDock(one('.cdock'))
    /** per arena: which of its cards is current right now (asked when you enter an arena) */
    const pickers = new Map<HTMLElement, () => HTMLElement | undefined>()

    if (moving) {
      hero()
      story()
      numbers()
      doors()
    }
    all('.arena').forEach((arena) => {
      if (moving) arenaHead(arena)
      const stage = arena.querySelector<HTMLElement>('.arena__stage')
      if (!stage) {
        if (moving) soon(arena)
        return
      }
      if (mode === 'rail') rail(arena, stage)
      else column(arena, mode)
    })
    trackArenas()
    if (moving) closing()
    if (moving && matchMedia('(hover: hover) and (pointer: fine)').matches) cardGlow()

    return () => {
      cleanups.forEach((f) => f())
      one('.cdock').classList.remove('is-on')
      delete root.dataset.mode
    }

    /* ───────────── stage-lit title ───────────── */
    function hero() {
      const sec = one('.chero')
      if (!introPlayed) {
        introPlayed = true
        // no mask: the second line glows, and a mask would clip the glow
        const split = SplitText.create(all('.chero__line', sec), { type: 'words,chars' })
        gsap
          .timeline({ delay: 0.1 })
          .from(all('.chero__beam', sec), { autoAlpha: 0, duration: 1.8, ease: 'power2.out', stagger: 0.18 }, 0)
          .from(split.chars, { yPercent: 70, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.035 }, 0.1)
          .from(all('.chero__eyebrow, .chero__tag, .chero__arenas > a, .chero__cue', sec), { y: 22, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.07 }, 0.45)
      }
      // scrolling away: the two lines part like curtains, the lights swell and dim
      const [l1, l2] = all('.chero__line', sec)
      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom top', scrub: true } })
        .to(l1, { xPercent: -9 }, 0)
        .to(l2, { xPercent: 9 }, 0)
        .to(one('.chero__inner', sec), { yPercent: -18, autoAlpha: 0 }, 0)
        .to(one('.chero__lights', sec), { scale: 1.18, autoAlpha: 0.3 }, 0)
    }

    /* ───────────── manifesto: each word lights as you read down ───────────── */
    function story() {
      const sec = one('.cstory')
      const split = SplitText.create(all('p', sec), { type: 'words' })
      gsap.fromTo(split.words, { opacity: 0.14 }, { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: sec, start: 'top 75%', end: 'bottom 62%', scrub: true } })
    }

    /* ───────────── numbers ───────────── */
    function numbers() {
      const sec = one('.cnums')
      const go = { trigger: one('.cnums__grid', sec), start: 'top 82%', once: true }
      gsap.from(all('.cnum', sec), { y: 44, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: go })
      gsap.from(all('.cnum__rule', sec), { scaleX: 0, transformOrigin: '0 50%', duration: 1.4, ease: 'expo.out', stagger: 0.08, scrollTrigger: go })
      all('[data-roll]', sec).forEach((el) => roll(el, { trigger: el, start: 'top 92%' }))
    }

    /* ───────────── the three doors open from the floor ───────────── */
    function doors() {
      const sec = one('.cdoors')
      const list = one('.cdoors__list', sec)
      const go = { trigger: list, start: 'top 80%', once: true }
      gsap.from(all('.cdoors__head > *', sec), { y: 40, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: sec, start: 'top 80%', once: true } })
      gsap.fromTo(all('.cdoor', sec), { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut', stagger: 0.12, clearProps: 'clipPath', scrollTrigger: go })
      gsap.from(all('.cdoor__body > *, .cdoor__no, .cdoor__icon', sec), { y: 34, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.035, delay: 0.45, scrollTrigger: go })
    }

    /* ───────────── an arena's name inks in as you reach it ───────────── */
    function arenaHead(arena: HTMLElement) {
      const head = one('.arena__head', arena)
      const word = one('.arena__word', arena)
      // the ink wipes in left to right: a window slides one way while the
      // lettering inside slides back the other, so it's two transforms and no repaint
      const ink = one('.arena__ink', arena)
      const inkText = one('.arena__inktext', ink)
      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: word, start: 'top 85%', end: 'top 25%', scrub: true, invalidateOnRefresh: true } })
        .fromTo(ink, { x: () => -ink.offsetWidth }, { x: 0 }, 0)
        .fromTo(inkText, { x: () => ink.offsetWidth }, { x: 0 }, 0)
      gsap.fromTo(word, { xPercent: 5 }, { xPercent: -3, ease: 'none', scrollTrigger: { trigger: head, start: 'top bottom', end: 'bottom top', scrub: true } })
      gsap.from(one('.arena__no', arena), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: head, start: 'top 85%', once: true } })
      const intro = one('.arena__intro', arena)
      gsap.from(all('.arena__headline, .arena__facts li, .arena__story > p', intro), { y: 36, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.06, scrollTrigger: { trigger: intro, start: 'top 85%', once: true } })
      all('[data-roll]', head).forEach((el) => roll(el, { trigger: el, start: 'top 95%' }))
    }

    /* an arena with no line-up yet: its sealed cards are dealt face down */
    function soon(arena: HTMLElement) {
      const box = one('.arena__soon', arena)
      gsap.from(all('.arena__sealed i', box), { y: 80, rotate: (i) => [-14, 4, 18][i] ?? 0, autoAlpha: 0, duration: 1.3, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: box, start: 'top 82%', once: true } })
      gsap.from(all('.arena__soontext > *', box), { y: 30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08, delay: 0.2, scrollTrigger: { trigger: box, start: 'top 82%', once: true } })
    }

    /* ───────────── rail: competitions run past sideways ───────────── */
    function rail(arena: HTMLElement, stage: HTMLElement) {
      const track = one('.arena__track', stage)
      const back = one('.arena__back', stage)
      const cards = all('.comp', track)
      const items = all('.plate, .comp, .arena__end', track)
      const ticks = all('.arena__tick', stage)
      const groups = all('.arena__group', track)
      let D = 0 // how far the strip travels
      let W = 0
      let centres: number[] = []
      const measure = () => {
        W = stage.clientWidth
        D = Math.max(0, track.scrollWidth - W)
        centres = cards.map((el) => el.offsetLeft + el.offsetWidth / 2)
        // a tick under the bar wherever a category's plate reaches the left edge
        const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0
        ticks.forEach((t, i) => (t.style.left = `${D ? gsap.utils.clamp(0, 100, ((groups[i].offsetLeft - pad) / D) * 100) : 0}%`))
      }
      measure()

      // a lean into fast scrolling that settles back when you stop
      const lean = gsap.quickTo(track, 'skewX', { duration: 0.7, ease: 'power3' })
      const settle = gsap.delayedCall(0.14, () => lean(0)).pause()
      const nearest = () => {
        const mid = strip.progress() * D + W / 2
        let best = 0
        for (let i = 1; i < centres.length; i++) if (Math.abs(centres[i] - mid) < Math.abs(centres[best] - mid)) best = i
        return cards[best]
      }

      const strip = gsap
        .timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: stage,
            start: 'top top',
            end: () => `+=${D}`,
            pin: true,
            scrub: 0.5,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onRefreshInit: measure,
            onUpdate: (st) => {
              lean(gsap.utils.clamp(-2.4, 2.4, st.getVelocity() / -450))
              settle.restart(true)
            },
          },
          // the card nearest the middle of the screen is the one the dock names
          onUpdate: () => dock.where(arena, nearest()),
        })
        .to(track, { x: () => -D }, 0)
        .fromTo(one('.arena__fill', stage), { scaleX: 0 }, { scaleX: 1 }, 0)
        .to(back, { x: () => -D * 0.35 }, 0)
      pickers.set(arena, nearest)

      // cards already on screen when the strip pins rise in with the stage;
      // the rest are dealt in from the right as the strip brings them
      const onScreen = (el: HTMLElement) => el.offsetLeft + el.offsetWidth * 0.3 < W
      const first = items.filter(onScreen)
      const body = (el: HTMLElement) => (el.classList.contains('arena__end') ? el : ((el.firstElementChild as HTMLElement | null) ?? el))
      // opacity, not autoAlpha, wherever a hidden card holds a link: `visibility: hidden`
      // would take it out of the Tab order until it has been scrolled to
      gsap.from(
        first.map(body),
        { y: 70, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: 0.09, scrollTrigger: { trigger: stage, start: 'top 75%', once: true } },
      )
      items.forEach((el) => {
        const inner = body(el)
        if (!first.includes(el)) {
          gsap.fromTo(inner, { y: 90, rotate: 5, autoAlpha: 0.2 }, { y: 0, rotate: 0, autoAlpha: 1, ease: 'power2.out', scrollTrigger: { trigger: el, containerAnimation: strip, start: 'left 100%', end: 'left 58%', scrub: true } })
        }
        if (el.classList.contains('arena__end')) return
        // ...and fold away to the left on the way out
        gsap.fromTo(inner, { y: 0, rotate: 0, autoAlpha: 1 }, { y: -40, rotate: -4, autoAlpha: 0.3, ease: 'power1.in', immediateRender: false, scrollTrigger: { trigger: el, containerAnimation: strip, start: 'right 38%', end: 'right 0%', scrub: true } })
      })
      // the big numbers behind each card drift at their own pace
      all('.comp__ghost, .plate__num', track).forEach((g) => {
        const item = g.closest('.comp, .plate') as HTMLElement
        gsap.fromTo(g, { xPercent: 35 }, { xPercent: -35, ease: 'none', scrollTrigger: { trigger: item, containerAnimation: strip, start: 'left right', end: 'right left', scrub: true } })
      })
      all('.comp [data-roll]', track).forEach((el) => {
        const card = el.closest('.comp') as HTMLElement
        roll(el, first.includes(card) ? { trigger: stage, start: 'top 70%' } : { trigger: card, containerAnimation: strip, start: 'left 96%' })
      })

      // keyboard: tabbing onto a card off to the side scrolls the strip to it
      const onFocus = (e: FocusEvent) => {
        const item = (e.target as Element).closest<HTMLElement>('.plate, .comp, .arena__end')
        const st = strip.scrollTrigger
        if (!item || !st) return
        const y = st.start + gsap.utils.clamp(0, D, item.offsetLeft + item.offsetWidth / 2 - W / 2)
        const lenis = getLenis()
        if (lenis) lenis.scrollTo(y, { immediate: true, force: true })
        else window.scrollTo(0, y)
      }
      track.addEventListener('focusin', onFocus)
      cleanups.push(() => {
        track.removeEventListener('focusin', onFocus)
        settle.kill()
        ticks.forEach((t) => (t.style.left = ''))
      })
    }

    /* ───────────── deck / flow: one column, or a grid ───────────── */
    function column(arena: HTMLElement, m: Mode) {
      const cards = all('.comp', arena)
      if (m === 'deck') {
        // each card slides over the one before it; the covered card sinks and dims
        all('.arena__group', arena).forEach((group) => {
          const list = all('.comp', group)
          const marks = all('.comp__mark', group)
          list.forEach((card, i) => {
            const next = list[i + 1]
            if (!next) return
            gsap
              .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: marks[i + 1], start: 'top bottom', end: () => `top ${parseFloat(getComputedStyle(next).top) || 0}px`, scrub: true, invalidateOnRefresh: true } })
              .to(one('.comp__in', card), { scale: 0.9, y: -8 }, 0)
              .to(one('.comp__shade', card), { opacity: 0.6 }, 0)
          })
        })
        all('.plate', arena).forEach((p) => gsap.from(p.firstElementChild, { y: 50, autoAlpha: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: p, start: 'top 85%', once: true } }))
      } else if (m === 'flow') {
        all('.plate, .comp, .arena__end', arena).forEach((el) => gsap.from(el, { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } }))
      }
      if (m !== 'still') all('.comp [data-roll]', arena).forEach((el) => roll(el, { trigger: el, start: 'top bottom' }))

      // which card is "current" for the dock: deck cards are sticky, so their
      // static markers stand in for them (a stuck card measures in the wrong place)
      const marks = all('.comp__mark', arena)
      const sts = cards.map((card, i) =>
        ScrollTrigger.create({
          trigger: m === 'deck' ? marks[i] : card,
          start: 'top 62%',
          onEnter: () => dock.where(arena, card),
          onLeaveBack: () => dock.where(arena, cards[i - 1] ?? card),
        }),
      )
      pickers.set(arena, () => {
        let k = 0
        sts.forEach((st, i) => st.scroll() >= st.start && (k = i))
        return cards[k]
      })
    }

    /* ───────────── the dock follows you through the arenas ───────────── */
    function trackArenas() {
      const dockEl = one('.cdock')
      const enter = (arena: HTMLElement) => dock.arena(arena, pickers.get(arena)?.())
      ScrollTrigger.create({ trigger: one('.arenas'), start: 'top 55%', end: 'bottom 55%', onToggle: (st) => dockEl.classList.toggle('is-on', st.isActive) })
      all('.arena').forEach((arena) => {
        ScrollTrigger.create({
          trigger: arena,
          start: 'top 55%',
          end: 'bottom 55%',
          onToggle: (st) => st.isActive && enter(arena),
          // also on every update while inside: a fast jump can skip the toggle
          onUpdate: (st) => {
            if (st.isActive) enter(arena)
            dock.progress(arena, st.progress)
          },
        })
      })
    }

    /* ───────────── more than a competition ───────────── */
    function closing() {
      const sec = one('.cclose')
      const [a, b] = all('.cclose__row', sec)
      const run = { trigger: sec, start: 'top bottom', end: 'bottom top', scrub: 0.4 }
      gsap.fromTo(a, { xPercent: 0 }, { xPercent: -28, ease: 'none', scrollTrigger: run })
      gsap.fromTo(b, { xPercent: -28 }, { xPercent: 0, ease: 'none', scrollTrigger: run })
      const inner = one('.cclose__inner', sec)
      const title = one('.cclose__title', inner)
      const split = SplitText.create(title, { type: 'words' }) // no mask: it would clip the glow into boxes
      gsap.from(all('.eyebrow, .cclose__text', inner), { y: 30, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: inner, start: 'top 80%', once: true } })
      gsap.from(split.words, { yPercent: 60, autoAlpha: 0, duration: 1.2, ease: 'expo.out', stagger: 0.07, scrollTrigger: { trigger: title, start: 'top 85%', once: true } })
      gsap.from(all('.cclose__dates, .btn', inner), { y: 24, opacity: 0, duration: 1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: title, start: 'top 75%', once: true } })
    }

    /* ───────────── a soft light follows the pointer over a card ───────────── */
    function cardGlow() {
      // the card under the pointer only changes when the target does; the glow slides relative to where it rests
      let lastTarget: EventTarget | null = null
      let card: HTMLElement | null = null
      let glow: HTMLElement | null = null
      const onMove = (e: PointerEvent) => {
        if (e.target !== lastTarget) {
          lastTarget = e.target
          card = (e.target as Element).closest('.comp__in')
          glow = card?.querySelector<HTMLElement>('.comp__glow') ?? null
        }
        if (!card || !glow) return
        const r = card.getBoundingClientRect()
        glow.style.setProperty('--tx', `${(e.clientX - r.left - r.width * 0.5).toFixed(1)}px`)
        glow.style.setProperty('--ty', `${(e.clientY - r.top + r.height * 0.3).toFixed(1)}px`)
      }
      root.addEventListener('pointermove', onMove, { passive: true })
      cleanups.push(() => root.removeEventListener('pointermove', onMove))
    }

    /* ───────────── numbers roll up from zero when they first come into view ───────────── */
    function roll(el: HTMLElement, st: ScrollTrigger.Vars) {
      const final = el.dataset.roll ?? ''
      const m = final.match(/^([\d,.]+)(.*)$/)
      if (!m) return
      const to = Number(m[1].replace(/,/g, ''))
      const dec = m[1].split('.')[1]?.length ?? 0
      const fmt = (v: number) => v.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[2]
      const n = { v: to }
      gsap.from(n, {
        v: 0,
        duration: 1.6,
        ease: 'power3.out',
        onUpdate: () => void (el.textContent = fmt(n.v)),
        onComplete: () => void (el.textContent = final),
        scrollTrigger: { ...st, toggleActions: 'play none none none' },
      })
      el.textContent = fmt(0)
      cleanups.push(() => void (el.textContent = final))
    }
  })

  return () => mm.revert()
}

/** The dock: which arena you're in, which competition, how far along. Writes only on change. */
function makeDock(el: HTMLElement) {
  const tabs = [...el.querySelectorAll<HTMLElement>('.cdock__tabs a')]
  const i = el.querySelector<HTMLElement>('.cdock__i')!
  const of = el.querySelector<HTMLElement>('.cdock__of')!
  const group = el.querySelector<HTMLElement>('.cdock__group')!
  const fill = el.querySelector<HTMLElement>('.cdock__fill')!
  let current: HTMLElement | null = null
  let shown = ''
  return {
    arena(arena: HTMLElement, card?: HTMLElement) {
      if (current === arena) return
      current = arena
      const id = arena.dataset.arena ?? ''
      el.dataset.arena = id
      tabs.forEach((t) => (t.dataset.arena === id ? t.setAttribute('aria-current', 'true') : t.removeAttribute('aria-current')))
      const count = Number(arena.dataset.count) || 0
      el.classList.toggle('is-empty', !count)
      of.textContent = `/${String(count).padStart(2, '0')}`
      if (card) this.where(arena, card)
    },
    where(arena: HTMLElement, card: HTMLElement) {
      if (arena !== current) return
      const key = `${card.dataset.n}|${card.dataset.group}`
      if (key === shown) return
      shown = key
      i.textContent = String(card.dataset.n ?? '').padStart(2, '0')
      group.textContent = card.dataset.group ?? ''
    },
    progress(arena: HTMLElement, p: number) {
      if (arena === current) fill.style.transform = `scaleX(${p.toFixed(4)})`
    },
  }
}
