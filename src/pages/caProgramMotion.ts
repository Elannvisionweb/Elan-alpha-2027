import { gsap, ScrollTrigger, SplitText } from '../lib/motion'

/**
 * All motion for the Campus Ambassador page.
 *
 * One gsap.matchMedia(): with motion allowed every trigger is built in page order;
 * with reduced motion nothing is built and the page sits still (the CSS stops the
 * sunburst too). Only transform and opacity animate. Entrances play forward and are
 * never `once` (a self-killing trigger inside ScrollTrigger's first refresh has
 * crashed a page before).
 */

const MOVE = '(prefers-reduced-motion: no-preference)'
const WIDE = '(min-width: 1024px)'
const FINE = '(hover: hover) and (pointer: fine)'
const PLAY = 'play none none none'

export function setupCaMotion(root: HTMLElement) {
  const all = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => [...scope.querySelectorAll<T>(sel)]
  const one = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => scope.querySelector<T>(sel)!
  let introPlayed = false

  const mm = gsap.matchMedia()
  mm.add({ move: MOVE, wide: WIDE, fine: FINE }, (ctx) => {
    const c = ctx.conditions as Record<'move' | 'wide' | 'fine', boolean>
    if (!c.move) return
    const cleanups: (() => void)[] = []

    hero()
    call()
    heads()
    tickets()
    script()
    track(c.wide)
    spoils()
    rules()
    contacts()
    closing()
    dividers()
    if (c.fine) pointer()
    return () => cleanups.forEach((f) => f())

    /* ───────────── the Ringmaster steps into the light ───────────── */
    function hero() {
      const sec = one('.cahero')
      if (!introPlayed) {
        introPlayed = true
        const split = SplitText.create(one('.cahero__title', sec), { type: 'words,chars', mask: 'words' })
        gsap
          .timeline({ delay: 0.15 })
          .from(one('.cahero__burst', sec), { autoAlpha: 0, duration: 1.6, ease: 'power2.out' }, 0)
          .from(one('.cahero__spot', sec), { autoAlpha: 0, duration: 1.2, ease: 'power2.out' }, 0.2)
          .from(one('.cahero__ringmaster', sec), { y: 70, autoAlpha: 0, duration: 1.5, ease: 'expo.out' }, 0.35)
          .from(split.chars, { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.025, onComplete: () => split.revert() }, 0.3)
          .from(all('.cahero__eyebrow, .cahero__script, .cahero__cta > *', sec), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08 }, 0.7)
          .from(one('.cahero__cue', sec), { autoAlpha: 0, duration: 1 }, 1.4)
        // the lights come up and he flings his hand of cards: each arcs out, turns, and is gone
        all('.caflung', sec).forEach((card, i) => {
          const dx = (i - 2.5) * 46 + gsap.utils.random(-20, 20)
          gsap
            .timeline({ delay: 1.25 + i * 0.07 })
            .set(card, { opacity: 1, scale: 0.5, rotation: -20 })
            .to(card, { x: dx * 0.6, y: -120 - gsap.utils.random(0, 70), scale: 1, rotation: gsap.utils.random(-60, 60), duration: 0.55, ease: 'power2.out' })
            .to(card, { x: dx, y: gsap.utils.random(180, 320), rotation: `+=${gsap.utils.random(120, 260)}`, duration: 1.1, ease: 'power2.in' })
            .to(card, { opacity: 0, duration: 0.35 }, '-=0.35')
        })
      }
      // scrolling away: the words fade, the Ringmaster sinks a little into the dark
      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom top', scrub: true } })
        .to(one('.cahero__text', sec), { autoAlpha: 0 }, 0)
        .to(one('.cahero__stage', sec), { yPercent: 12, autoAlpha: 0.3 }, 0)
    }

    /* the call lights word by word as you read */
    function call() {
      const sec = one('.cacall')
      gsap.from(one('.cahead__kicker', sec), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: sec, start: 'top 82%', toggleActions: PLAY } })
      gsap.fromTo(all('.cacall__word', sec), { opacity: 0.14 }, { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: one('.cacall__text', sec), start: 'top 80%', end: 'bottom 50%', scrub: true } })
    }

    /* section heads rise */
    function heads() {
      all('.cahead').forEach((h) => {
        gsap.from(h.children, { y: 36, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: h, start: 'top 85%', toggleActions: PLAY } })
      })
    }

    /* the tickets are dealt onto the table */
    function tickets() {
      const grid = one('.cawhy__grid')
      gsap.from(all('.caticket', grid), {
        y: 90,
        rotation: (i) => [-8, 6, -5, 9][i] ?? 0,
        autoAlpha: 0,
        duration: 1.2,
        ease: 'expo.out',
        stagger: 0.1,
        scrollTrigger: { trigger: grid, start: 'top 82%', toggleActions: PLAY },
      })
    }

    /* the playbill unrolls, then its lines */
    function script() {
      const bill = one('.caplaybill')
      gsap
        .timeline({ scrollTrigger: { trigger: bill, start: 'top 80%', toggleActions: PLAY } })
        .from(bill, { y: 60, autoAlpha: 0, duration: 1.2, ease: 'expo.out' }, 0)
        .from(all('.caplaybill__list li', bill), { x: -24, autoAlpha: 0, duration: 0.8, ease: 'expo.out', stagger: 0.07 }, 0.3)
    }

    /* a spotlight runs the gold track as you scroll; each step lights as it passes */
    function track(wide: boolean) {
      const t = one('.catrack')
      const fill = one('.catrack__fill', t)
      const spot = one('.catrack__spot', t)
      const rail = one('.catrack__rail', t)
      const steps = all('.castep', t)
      // finishes while the whole track is still on screen, so every step is lit before it leaves
      const go = { trigger: t, start: 'top 80%', end: 'bottom 80%', scrub: 0.6, invalidateOnRefresh: true }
      const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: go })
      if (wide) tl.fromTo(fill, { scaleX: 0 }, { scaleX: 1 }, 0).fromTo(spot, { x: 0 }, { x: () => rail.offsetWidth }, 0)
      else tl.fromTo(fill, { scaleY: 0 }, { scaleY: 1 }, 0).fromTo(spot, { y: 0 }, { y: () => rail.offsetHeight }, 0)
      steps.forEach((s, i) => {
        tl.fromTo(s, { autoAlpha: 0.25, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.12, ease: 'power2.out' }, (i / steps.length) * 0.85)
      })
    }

    /* the medallions are struck */
    function spoils() {
      const grid = one('.caspoils__grid')
      gsap.from(all('.camedal__coin', grid), { scale: 0.4, rotation: -30, autoAlpha: 0, duration: 1.1, ease: 'back.out(1.8)', stagger: 0.1, scrollTrigger: { trigger: grid, start: 'top 82%', toggleActions: PLAY } })
      gsap.from(all('.camedal__title, .camedal__text', grid), { y: 18, autoAlpha: 0, duration: 0.9, ease: 'expo.out', stagger: 0.05, delay: 0.3, scrollTrigger: { trigger: grid, start: 'top 82%', toggleActions: PLAY } })
    }

    /* the house rules are nailed up */
    function rules() {
      const board = one('.caboard')
      // the board sways a little on its ropes as it passes
      gsap.fromTo(one('.caboard__hang'), { rotation: -1.6 }, { rotation: 1.6, ease: 'sine.inOut', scrollTrigger: { trigger: one('.carules'), start: 'top bottom', end: 'bottom top', scrub: 1 } })
      gsap
        .timeline({ scrollTrigger: { trigger: board, start: 'top 80%', toggleActions: PLAY } })
        .from(board, { y: -50, rotation: -2.5, autoAlpha: 0, duration: 1.4, ease: 'elastic.out(1, 0.6)', transformOrigin: '50% 0' }, 0)
        .from(all('.caboard__list li', board), { y: 14, autoAlpha: 0, duration: 0.7, ease: 'expo.out', stagger: 0.06 }, 0.4)
        .from(one('.caboard__seal', board), { autoAlpha: 0, duration: 0.8 }, 1)
    }

    function contacts() {
      const grid = one('.cacontacts__grid')
      gsap.from(all('.cacard', grid), { y: 40, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: grid, start: 'top 88%', toggleActions: PLAY } })
    }

    function closing() {
      const sec = one('.caclose')
      gsap.from(all('.caclose__inner > *', sec), { y: 40, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: sec, start: 'top 78%', toggleActions: PLAY } })
      // a burst of suits when the last call comes on: up and out, then down, turning
      const bits = all('.caclose__burst span', sec)
      const burst = gsap.timeline({ paused: true, delay: 0.35 })
      bits.forEach((b, i) => {
        const dx = gsap.utils.random(-0.46, 0.46) * window.innerWidth
        const up = gsap.utils.random(160, 380)
        burst
          .set(b, { opacity: 1, x: 0, y: 0, scale: gsap.utils.random(0.7, 1.4), rotation: 0 }, i * 0.012)
          .to(b, { x: dx * 0.55, y: -up, rotation: gsap.utils.random(-180, 180), duration: 0.7, ease: 'power2.out' }, i * 0.012)
          .to(b, { x: dx, y: gsap.utils.random(120, 300), rotation: `+=${gsap.utils.random(90, 240)}`, duration: 1.4, ease: 'power2.in' }, i * 0.012 + 0.7)
          .to(b, { opacity: 0, duration: 0.4 }, i * 0.012 + 1.7)
      })
      ScrollTrigger.create({ trigger: sec, start: 'top 60%', onEnter: () => burst.restart(true) })
    }

    /* the gilt dividers draw out from their suit */
    function dividers() {
      all('.cadivider').forEach((d) => {
        gsap
          .timeline({ scrollTrigger: { trigger: d, start: 'top 88%', toggleActions: PLAY } })
          .from(all('.cadivider__line', d), { scaleX: 0, duration: 1.2, ease: 'expo.inOut', transformOrigin: (i: number) => (i ? '0% 50%' : '100% 50%') }, 0)
          .from(one('.cadivider__pip', d), { scale: 0, rotation: -90, duration: 0.8, ease: 'back.out(2.4)' }, 0.2)
      })
    }

    /* fine pointers: the visitor's own spotlight, the Ringmaster leaning in, tickets tilting */
    function pointer() {
      const follow = one('.caveil__follow')
      const fx = gsap.quickTo(follow, 'x', { duration: 0.8, ease: 'power3' })
      const fy = gsap.quickTo(follow, 'y', { duration: 0.8, ease: 'power3' })
      const fig = one('.cahero__figure')
      const burstW = one('.cahero__burstwrap')
      const figX = gsap.quickTo(fig, 'x', { duration: 0.9, ease: 'power3' })
      const figR = gsap.quickTo(fig, 'rotation', { duration: 0.9, ease: 'power3' })
      const bX = gsap.quickTo(burstW, 'x', { duration: 1.2, ease: 'power3' })
      const bY = gsap.quickTo(burstW, 'y', { duration: 1.2, ease: 'power3' })
      gsap.set(fig, { transformOrigin: '50% 100%' })
      let tilted: HTMLElement | null = null
      const tiltOf = new WeakMap<HTMLElement, { rx: gsap.QuickToFunc; ry: gsap.QuickToFunc }>()
      const tiltFor = (el: HTMLElement) => {
        let t = tiltOf.get(el)
        if (!t) {
          gsap.set(el, { transformPerspective: 900 })
          t = { rx: gsap.quickTo(el, 'rotationX', { duration: 0.5, ease: 'power3' }), ry: gsap.quickTo(el, 'rotationY', { duration: 0.5, ease: 'power3' }) }
          tiltOf.set(el, t)
        }
        return t
      }
      const move = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return
        if (root.dataset.follow !== 'on') root.dataset.follow = 'on'
        fx(e.clientX)
        fy(e.clientY)
        const nx = e.clientX / window.innerWidth - 0.5
        const ny = e.clientY / window.innerHeight - 0.5
        figX(nx * 18)
        figR(nx * 1.6)
        bX(nx * -26)
        bY(ny * -18)
        const t = (e.target as Element | null)?.closest<HTMLElement>('.caticket') ?? null
        if (tilted && t !== tilted) {
          const o = tiltFor(tilted)
          o.rx(0)
          o.ry(0)
        }
        tilted = t
        if (t) {
          const r = t.getBoundingClientRect()
          const o = tiltFor(t)
          o.ry(((e.clientX - r.left) / r.width - 0.5) * 14)
          o.rx(((e.clientY - r.top) / r.height - 0.5) * -12)
        }
      }
      const leave = () => {
        root.dataset.follow = 'off'
      }
      window.addEventListener('pointermove', move, { passive: true })
      document.addEventListener('mouseleave', leave)
      cleanups.push(() => {
        window.removeEventListener('pointermove', move)
        document.removeEventListener('mouseleave', leave)
        delete root.dataset.follow
      })
    }
  })
  return () => mm.revert()
}
