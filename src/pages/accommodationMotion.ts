import { gsap, ScrollTrigger, SplitText } from '../lib/motion'

/**
 * All scroll motion for the Accommodation page.
 *
 * One gsap.matchMedia(): with motion allowed every trigger is built in page order;
 * with reduced motion nothing is built and the page simply sits still (the CSS
 * also stops the ribbon and the badge). Only transform and opacity animate,
 * except the route lines, which draw by stroke-dashoffset on one small SVG.
 *
 * The velvet behind the page is one fixed layer taller than the screen; it
 * slides up by its extra height over the whole page, so you pass every mask
 * once, slower than the text.
 */

const MOVE = '(prefers-reduced-motion: no-preference)'
const WIDE = '(min-width: 900px)'
const FINE = '(hover: hover) and (pointer: fine)'

export function setupAccommodationMotion(root: HTMLElement) {
  const all = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => [...scope.querySelectorAll<T>(sel)]
  const one = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => scope.querySelector<T>(sel)!
  let introPlayed = false

  const mm = gsap.matchMedia()
  mm.add({ move: MOVE, wide: WIDE, fine: FINE }, (ctx) => {
    const c = ctx.conditions as Record<'move' | 'wide' | 'fine', boolean>
    root.dataset.motion = c.move ? 'on' : 'still'
    const float = one('.afloat')
    const floatOn = (on: boolean) => float.classList.toggle('is-on', on)

    // the floating book button: on once the title is behind you, off at the last call
    ScrollTrigger.create({
      trigger: one('.ahero'),
      start: 'bottom 20%',
      endTrigger: one('.aclose'),
      end: 'top 80%',
      onToggle: (st) => floatOn(st.isActive),
    })
    const cleanups: (() => void)[] = [() => floatOn(false)]

    if (!c.move) return () => cleanups.forEach((f) => f())

    velvet()
    hero()
    welcome()
    picker()
    terms(c.wide)
    pack()
    road()
    rise('.aguides', '.ahead > *, .aguide')
    rise('.afaq', '.ahead > *')
    rise('.acall', '.ahead > *, .acard', 0.04)
    closing()
    if (c.fine) tilt()

    return () => cleanups.forEach((f) => f())

    /* ───────────── the velvet drifts behind everything ───────────── */
    function velvet() {
      const v = one('.aveil__velvet')
      gsap.to(v, {
        y: () => -(v.offsetHeight - window.innerHeight),
        ease: 'none',
        scrollTrigger: { trigger: root, start: 'top top', end: 'bottom bottom', scrub: 0.6, invalidateOnRefresh: true },
      })
    }

    /* ───────────── curtained title ───────────── */
    function hero() {
      const sec = one('.ahero')
      const title = one('.ahero__title', sec)
      if (!introPlayed) {
        introPlayed = true
        const split = SplitText.create(title, { type: 'chars', mask: 'chars' })
        gsap
          .timeline({ delay: 0.15 })
          .from(all('.ahero__drape', sec), { scaleX: 1.6, duration: 1.8, ease: 'power3.inOut' }, 0)
          .from(all('.ahero__mask', sec), { autoAlpha: 0, y: 40, duration: 2, ease: 'expo.out', stagger: 0.15 }, 0.2)
          .from(split.chars, { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: { each: 0.045, from: 'center' } }, 0.35)
          .from(all('.ahero__tag, .ahero__dates, .ahero__lede, .ahero__cta > *', sec), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08 }, 0.8)
          .from(one('.ahero__badge', sec), { scale: 0, rotate: -120, duration: 1.3, ease: 'back.out(1.6)' }, 1.1)
          .from(one('.aribbon', sec), { yPercent: 160, duration: 1.2, ease: 'expo.out' }, 1)
      }
      // scrolling away: the masks drift at their own depths, the drapes close in
      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom top', scrub: true } })
        .to(one('.ahero__mask--a', sec), { yPercent: -60, rotate: -8 }, 0)
        .to(one('.ahero__mask--b', sec), { yPercent: -110, rotate: 10 }, 0)
        .to(one('.ahero__mask--c', sec), { yPercent: -30 }, 0)
        .to(one('.ahero__inner', sec), { yPercent: -22, autoAlpha: 0 }, 0)
        .to(one('.ahero__drape--l', sec), { xPercent: 30 }, 0)
        .to(one('.ahero__drape--r', sec), { xPercent: -30 }, 0)
        .to(one('.ahero__badge', sec), { yPercent: -80 }, 0)
    }

    /* ───────────── each word of the welcome lights as you read down ───────────── */
    function welcome() {
      const sec = one('.awelcome')
      const split = SplitText.create(one('.awelcome__text', sec), { type: 'words' })
      gsap.fromTo(split.words, { opacity: 0.16 }, { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: one('.awelcome__text', sec), start: 'top 78%', end: 'bottom 55%', scrub: true } })
      gsap.from(one('.awelcome__kicker', sec), { y: 30, autoAlpha: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: sec, start: 'top 82%', once: true } })
      gsap.from(all('.aperk', sec), { y: 60, rotate: (i) => (i ? 3 : -3), autoAlpha: 0, duration: 1.2, ease: 'expo.out', stagger: 0.12, scrollTrigger: { trigger: one('.awelcome__perks', sec), start: 'top 85%', once: true } })
      gsap.from(all('.adetail', sec), { y: 40, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: one('.adetails', sec), start: 'top 88%', once: true } })
    }

    /* ───────────── the stay picker is dealt in ───────────── */
    function picker() {
      const sec = one('.apick')
      heads(sec)
      const go = { trigger: one('.apick__grid', sec), start: 'top 80%', once: true }
      gsap.from(all('.anight', sec), { y: 70, rotateX: -50, autoAlpha: 0, transformOrigin: '50% 0', duration: 1.3, ease: 'expo.out', stagger: 0.1, scrollTrigger: go })
      gsap.from(all('.arate', sec), { x: -30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.05, delay: 0.3, scrollTrigger: go })
      // the key tag drops on its ring and swings to rest
      gsap.from(one('.akey', sec), { y: -120, rotate: 9, autoAlpha: 0, transformOrigin: '50% 0', duration: 1.8, ease: 'elastic.out(1, 0.45)', delay: 0.2, scrollTrigger: go })
    }

    /* ───────────── booking terms stack like cards ───────────── */
    function terms(wide: boolean) {
      const sec = one('.aterms')
      heads(sec)
      const cards = all('.aterm', sec)
      // each card, as the next one slides over it, sinks back and dims
      cards.forEach((li, i) => {
        const next = cards[i + 1]
        if (!next) return
        gsap.to(one('.aterm__card', li), {
          scale: 0.9 + i * 0.012,
          autoAlpha: 0.35,
          ease: 'none',
          scrollTrigger: { trigger: next, start: 'top 85%', end: wide ? 'top 30%' : 'top 25%', scrub: true },
        })
      })
      gsap.from(cards.map((li) => one('.aterm__card', li)), { y: 80, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: one('.aterms__stack', sec), start: 'top 88%', once: true } })
    }

    /* ───────────── pack: ticks pop in, banned things get struck out ───────────── */
    function pack() {
      const sec = one('.apack')
      heads(sec)
      all('.atrunk', sec).forEach((t, i) => {
        const go = { trigger: t, start: 'top 82%', once: true }
        gsap.from(t, { y: 60, rotate: i ? 2 : -2, autoAlpha: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: go })
        gsap.from(all('li', t), { x: -20, autoAlpha: 0, duration: 0.9, ease: 'expo.out', stagger: 0.07, delay: 0.25, scrollTrigger: go })
        gsap.from(all('.atick', t), { scale: 0, duration: 0.6, ease: 'back.out(3)', stagger: 0.07, delay: 0.45, scrollTrigger: go })
      })
      const ban = one('.aban', sec)
      const go = { trigger: ban, start: 'top 80%', once: true }
      gsap.from(one('.aban__stamp', ban), { scale: 2.4, rotate: -24, autoAlpha: 0, duration: 0.7, ease: 'power4.in', scrollTrigger: go })
      gsap.from(all('.aban__list li', ban), { y: 20, autoAlpha: 0, duration: 0.8, ease: 'expo.out', stagger: 0.06, delay: 0.5, scrollTrigger: go })
      gsap.from(all('.aban__strike', ban), { scaleX: 0, duration: 0.5, ease: 'power3.inOut', stagger: 0.1, delay: 1, scrollTrigger: go })
      gsap.from(all('.arules li', sec), { y: 34, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.05, scrollTrigger: { trigger: one('.arules', sec), start: 'top 85%', once: true } })
    }

    /* ───────────── the road draws itself as you reach it ───────────── */
    function road() {
      const sec = one('.aroad')
      heads(sec)
      const map = one('.amap', sec)
      const lines = all<SVGPathElement>('.amap__way, .amap__trunk', map)
      gsap
        .timeline({ scrollTrigger: { trigger: map, start: 'top 75%', end: 'center 45%', scrub: 0.8 } })
        .fromTo(lines.filter((l) => !l.classList.contains('amap__trunk')), { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: 'none', stagger: 0.08 }, 0)
        .fromTo(one('.amap__trunk', map), { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: 'none' }, 0.45)
        .from(all('.amap__stop, .amap__hub', map), { autoAlpha: 0, scale: 0.4, transformOrigin: '50% 50%', ease: 'back.out(2)', stagger: 0.05 }, 0)
        .from(one('.amap__home', map), { autoAlpha: 0, scale: 0.5, transformOrigin: '50% 50%', ease: 'back.out(2)' }, 0.75)
        .from(one('.amap__pulse', map), { autoAlpha: 0, ease: 'none' }, 0.75)
      gsap.from(all('.aroutes, .aroute__panel, .atips', sec), { y: 40, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: one('.aroad__side', sec), start: 'top 85%', once: true } })
      gsap.from(all('.agate__steps li', sec), { y: 30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: one('.agate', sec), start: 'top 85%', once: true } })
      gsap.from(all('.ashuttle', sec), { y: 60, autoAlpha: 0, duration: 1.2, ease: 'expo.out', stagger: 0.12, scrollTrigger: { trigger: one('.ashuttles', sec), start: 'top 85%', once: true } })
      gsap.from(all('.aplaces__map, .aplaces__title, .aplaces__list li', sec), { y: 30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.03, scrollTrigger: { trigger: one('.aplaces', sec), start: 'top 85%', once: true } })
    }

    /* ───────────── last call ───────────── */
    function closing() {
      const sec = one('.aclose')
      const split = SplitText.create(one('.aclose__title', sec), { type: 'words', mask: 'words' })
      const go = { trigger: sec, start: 'top 70%', once: true }
      gsap.from(split.words, { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: 0.06, scrollTrigger: go })
      gsap.from(all('.aclose__text, .aclose .btn', sec), { y: 30, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.1, delay: 0.4, scrollTrigger: go })
    }

    /* a section heading rises in */
    function heads(sec: HTMLElement) {
      gsap.from(all('.ahead > *', sec), { y: 40, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: one('.ahead', sec), start: 'top 85%', once: true } })
    }

    function rise(sel: string, items: string, each = 0.08) {
      const sec = one(sel)
      gsap.from(all(items, sec), { y: 40, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: each, scrollTrigger: { trigger: sec, start: 'top 80%', once: true } })
    }

    /* on a mouse, the key tag and the calling cards lean toward the pointer */
    function tilt() {
      all('.akey, .acard a, .aperk, .aguide').forEach((el) => {
        const rx = gsap.quickTo(el, 'rotateX', { duration: 0.6, ease: 'power3' })
        const ry = gsap.quickTo(el, 'rotateY', { duration: 0.6, ease: 'power3' })
        const move = (e: PointerEvent) => {
          const r = el.getBoundingClientRect()
          ry(((e.clientX - r.left) / r.width - 0.5) * 8)
          rx(((e.clientY - r.top) / r.height - 0.5) * -8)
        }
        const leave = () => {
          rx(0)
          ry(0)
        }
        el.addEventListener('pointermove', move as EventListener)
        el.addEventListener('pointerleave', leave)
        cleanups.push(() => {
          el.removeEventListener('pointermove', move as EventListener)
          el.removeEventListener('pointerleave', leave)
          gsap.set(el, { clearProps: 'rotateX,rotateY' })
        })
      })
    }
  })
  return () => mm.revert()
}
