import { gsap, SplitText } from '../lib/motion'

/**
 * Scroll motion for About & Contact (the card room).
 *
 * One gsap.matchMedia(): with motion allowed every trigger is built in page
 * order; with reduced motion nothing moves and every card simply lies face up.
 * Only transform and opacity animate. The domain table's deal lives in
 * Contact.tsx (it runs on clicks, not on scroll); the "whole deck" view sets up
 * its own triggers when it mounts.
 *
 * The felt behind the page is one fixed layer taller than the screen; it slides
 * up by its extra height over the whole page, slower than the content.
 */

const MOVE = '(prefers-reduced-motion: no-preference)'
const FINE = '(hover: hover) and (pointer: fine)'

export function setupContactMotion(root: HTMLElement) {
  const all = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => [...scope.querySelectorAll<T>(sel)]
  const one = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => scope.querySelector<T>(sel)!
  let introPlayed = false

  const mm = gsap.matchMedia()
  mm.add({ move: MOVE, fine: FINE }, (ctx) => {
    const c = ctx.conditions as Record<'move' | 'fine', boolean>
    const cleanups: (() => void)[] = []
    if (!c.move) return

    felt()
    hero()
    heads()
    lines()
    team()
    place()
    closing()
    if (c.fine) tilt()

    return () => cleanups.forEach((f) => f())

    /* ───────────── the felt drifts behind everything ───────────── */
    function felt() {
      const v = one('.ctveil__felt')
      gsap.to(v, {
        y: () => -(v.offsetHeight - window.innerHeight),
        ease: 'none',
        scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6, invalidateOnRefresh: true },
      })
    }

    /* ───────────── the opening deal: a face-down deck fans open and turns over ───────────── */
    function hero() {
      const sec = one('.cthero')
      const slots = all('.cthero__slot', sec)
      const cards = slots.map((s) => one('.ccard', s))
      const flips = slots.map((s) => one('.ccard__flip', s))
      const mid = (slots.length - 1) / 2 // offsets are from the middle of the fan
      if (!introPlayed) {
        introPlayed = true
        const split = SplitText.create(one('.cthero__title', sec), { type: 'words,chars', mask: 'words' })
        gsap
          .timeline({ delay: 0.15 })
          // the deck sits stacked in the middle, face down
          .set(flips, { rotationY: 180 }, 0)
          .from(cards, { x: (i) => (mid - i) * 80, rotate: (i) => (i - mid) * -9, y: 40, scale: 0.85, autoAlpha: 0, duration: 0.7, ease: 'expo.out', stagger: 0.06 }, 0)
          // ...is cut, fanned, and each card is turned face up
          .from(slots, { rotate: 0, x: 0, duration: 1.1, ease: 'expo.inOut', stagger: 0.04 }, 0.55)
          .to(flips, { rotationY: 0, duration: 0.9, ease: 'back.out(1.4)', stagger: 0.14 }, 1.1)
          .from(split.chars, { yPercent: 110, duration: 1, ease: 'expo.out', stagger: 0.025 }, 0.25)
          .from(all('.cthero__eyebrow, .cthero__script, .cthero__lede, .cthero__cta > *, .cthero__cue', sec), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.07 }, 0.6)
      }
      // scrolling away: the fan opens wider and lifts off, the words drift up
      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom top', scrub: true } })
        .to(cards, { y: (i) => -60 - Math.abs(i - mid) * 30, rotate: (i) => (i - mid) * 8, autoAlpha: 0.2 }, 0)
        .to(one('.cthero__text', sec), { yPercent: -18, autoAlpha: 0 }, 0)
        .to(one('.cthero__glow', sec), { scale: 1.3, autoAlpha: 0 }, 0)
    }

    /* section headings rise in */
    function heads() {
      all('.cthead').forEach((h) => {
        if (h.closest('.cthero')) return
        gsap.from(h.children, { y: 40, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: h, start: 'top 85%', once: true } })
      })
    }

    /* ───────────── the lines are dealt like three cards ───────────── */
    function lines() {
      const grid = one('.ctlines__grid')
      gsap.from(all('.ctline', grid), {
        y: 90,
        rotate: (i) => (i - 1) * 6,
        autoAlpha: 0,
        duration: 1.2,
        ease: 'expo.out',
        stagger: 0.12,
        scrollTrigger: { trigger: grid, start: 'top 82%', once: true },
      })
      gsap.from(all('.ctline__pip', grid), { scale: 0, rotate: -90, duration: 0.8, ease: 'back.out(2.4)', stagger: 0.12, delay: 0.35, scrollTrigger: { trigger: grid, start: 'top 82%', once: true } })
    }

    /* ───────────── the banners slide in like name boards ───────────── */
    function team() {
      const sec = one('.cteam')
      gsap.from(one('.cteam__views', sec), { y: 20, autoAlpha: 0, duration: 0.9, ease: 'expo.out', scrollTrigger: { trigger: sec, start: 'top 75%', once: true } })
      const tabs = all('.cteam__tab', sec)
      if (tabs.length) gsap.from(tabs, { x: -50, autoAlpha: 0, duration: 0.9, ease: 'expo.out', stagger: 0.04, scrollTrigger: { trigger: one('.cteam__tabs', sec), start: 'top 85%', once: true } })
    }

    /* ───────────── address and socials ───────────── */
    function place() {
      const sec = one('.ctplace')
      const go = { trigger: sec, start: 'top 78%', once: true }
      gsap.from(all('.ctplace__address span, .ctplace .link-arrow', sec), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08, delay: 0.2, scrollTrigger: go })
      gsap.from(all('.ctsocials li', sec), { x: 40, autoAlpha: 0, duration: 0.9, ease: 'expo.out', stagger: 0.07, scrollTrigger: go })
    }

    /* ───────────── last call: three backs fan open behind the words ───────────── */
    function closing() {
      const sec = one('.ctclose')
      const go = { trigger: sec, start: 'top 70%', once: true }
      gsap.from(all('.ctclose__fan .ccard', sec), { rotate: 0, x: 0, y: 40, autoAlpha: 0, duration: 1.3, ease: 'expo.out', stagger: 0.08, scrollTrigger: go })
      const split = SplitText.create(one('.ctclose__title', sec), { type: 'chars', mask: 'chars' })
      gsap.from(split.chars, { yPercent: 110, duration: 1, ease: 'expo.out', stagger: 0.04, delay: 0.2, scrollTrigger: go })
      gsap.from(all('.ctclose__text, .ctclose .btn', sec), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.1, delay: 0.5, scrollTrigger: go })
    }

    /* on a mouse, whichever card you're over leans toward the pointer (one listener for the page) */
    function tilt() {
      const movers = new WeakMap<HTMLElement, { rx: gsap.QuickToFunc; ry: gsap.QuickToFunc; y: gsap.QuickToFunc; s: gsap.QuickToFunc }>()
      let current: HTMLElement | null = null
      const get = (el: HTMLElement) => {
        let m = movers.get(el)
        if (!m) {
          m = {
            rx: gsap.quickTo(el, 'rotateX', { duration: 0.5, ease: 'power3' }),
            ry: gsap.quickTo(el, 'rotateY', { duration: 0.5, ease: 'power3' }),
            y: gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3' }),
            s: gsap.quickTo(el, 'scale', { duration: 0.45, ease: 'power3' }),
          }
          movers.set(el, m)
        }
        return m
      }
      const release = () => {
        if (!current) return
        const m = get(current)
        m.rx(0)
        m.ry(0)
        m.y(0)
        m.s(1)
        current = null
      }
      const move = (e: PointerEvent) => {
        const el = (e.target as Element | null)?.closest<HTMLElement>('.ccard__tilt') ?? null
        if (el !== current) release()
        if (!el) return
        const m = get(el)
        if (el !== current) {
          // picked up: lifted off the felt
          m.y(-14)
          m.s(1.04)
        }
        current = el
        const r = el.getBoundingClientRect()
        m.ry(((e.clientX - r.left) / r.width - 0.5) * 16)
        m.rx(((e.clientY - r.top) / r.height - 0.5) * -16)
      }
      root.addEventListener('pointermove', move)
      root.addEventListener('pointerleave', release)
      cleanups.push(() => {
        root.removeEventListener('pointermove', move)
        root.removeEventListener('pointerleave', release)
        all('.ccard__tilt').forEach((el) => gsap.set(el, { clearProps: 'transform' }))
      })
    }
  })
  return () => mm.revert()
}
