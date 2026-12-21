import { gsap, ScrollTrigger, SplitText } from '../../lib/motion'
import { startFireworks } from './fireworks'

/**
 * All motion for the Events page.
 *
 * One gsap.matchMedia(): with motion allowed every trigger is built in page order;
 * with reduced motion nothing is built, the curtain never shows (CSS keys it to
 * data-motion) and the page sits still. Only transform and opacity animate, plus
 * stroke-dashoffset on the small line icons as they draw in. Entrances play
 * forward and are never `once` (a self-killing trigger inside ScrollTrigger's first
 * refresh has crashed a page here before).
 */

const MOVE = '(prefers-reduced-motion: no-preference)'
const WIDE = '(min-width: 1024px)'
const PLAY = 'play none none none'

/** set every stroke in an icon to length 1, so they can draw in by dashoffset */
function prepIcon(svg: Element) {
  const parts = [...svg.querySelectorAll('path, circle, line, rect')]
  parts.forEach((p) => p.setAttribute('pathLength', '1'))
  gsap.set(parts, { strokeDasharray: 1, strokeDashoffset: 1 })
  return parts
}
const draw = (parts: Element[]) => gsap.to(parts, { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut', stagger: 0.06 })

export function setupEventsMotion(root: HTMLElement) {
  const all = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => [...scope.querySelectorAll<T>(sel)]
  const one = <T extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => scope.querySelector<T>(sel)!
  let introPlayed = false

  const mm = gsap.matchMedia()
  mm.add({ move: MOVE, wide: WIDE }, (ctx) => {
    const c = ctx.conditions as Record<'move' | 'wide', boolean>
    root.dataset.motion = c.move ? 'on' : 'still'
    if (!c.move) return
    const cleanups: (() => void)[] = []

    hero()
    heads()
    if (c.wide) reel()
    else stack()
    grounds()
    tents()
    veils()
    marquee()
    return () => cleanups.forEach((f) => f())

    /* ───────────── the curtain rises, the title rises, the fireworks start ───────────── */
    function hero() {
      const sec = one('.evhero')
      const curtain = one('.evcurtain', sec)
      const lowTier = document.documentElement.dataset.quality === 'low'
      const fire = () => {
        if (!lowTier) cleanups.push(startFireworks(one<HTMLCanvasElement>('.evhero__fireworks', sec)))
      }
      if (!introPlayed) {
        introPlayed = true
        const split = SplitText.create(one('.evhero__title', sec), { type: 'words,chars', mask: 'words' })
        gsap
          .timeline({ delay: 0.2, onComplete: () => gsap.set(curtain, { display: 'none' }) })
          .to(one('.evcurtain__half--l', curtain), { yPercent: -104, duration: 1.5, ease: 'power3.inOut' }, 0)
          .to(one('.evcurtain__half--r', curtain), { yPercent: -104, duration: 1.5, ease: 'power3.inOut' }, 0.08)
          .to(one('.evcurtain__valance', curtain), { yPercent: -110, duration: 1.1, ease: 'power3.in' }, 0.5)
          .add(fire, 0.9)
          .from(split.chars, { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.035, onComplete: () => split.revert() }, 0.75)
          .from(all('.evhero__eyebrow, .evhero__script, .evhero__text', sec), { y: 24, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.08 }, 1.05)
          .from(all('.evhero__days li', sec), { y: 30, rotationX: -70, autoAlpha: 0, transformOrigin: '50% 0', duration: 1, ease: 'expo.out', stagger: 0.1 }, 1.25)
          .from(all('.evhero__jumps a', sec), { y: 14, autoAlpha: 0, duration: 0.8, ease: 'expo.out', stagger: 0.06 }, 1.5)
          .from(one('.evhero__cue', sec), { autoAlpha: 0, duration: 1 }, 1.8)
      } else {
        gsap.set(curtain, { display: 'none' })
        fire()
      }
      // scrolling away: the words fade, the fireworks dim
      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom top', scrub: true } })
        .to(one('.evhero__inner', sec), { autoAlpha: 0, yPercent: -10 }, 0)
        .to(one('.evhero__fireworks', sec), { autoAlpha: 0.2 }, 0)
    }

    /* section heads rise */
    function heads() {
      all('.evhead').forEach((h) => {
        gsap.from(h.children, { y: 36, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: h, start: 'top 85%', toggleActions: PLAY } })
      })
    }

    /* ───────────── wide: the Main Stage pins and the reel of acts slides past the spotlight ───────────── */
    function reel() {
      const sec = one('.evstage')
      const pin = one('.evstage__pin', sec)
      const view = one('.evstage__viewport', sec)
      const track = one('.evstage__reel', sec)
      const bar = one('.evstage__progress span', sec)
      const acts = all('.evact', track)
      const dist = () => Math.max(0, track.scrollWidth - view.clientWidth)
      // each act leans back and dims away from the centre, and comes up to full under the spotlight
      const setters = acts.map((a) => ({ s: gsap.quickSetter(a, 'scale'), o: gsap.quickSetter(a, 'opacity'), r: gsap.quickSetter(a, 'rotationY', 'deg') }))
      const lightUp = () => {
        const x = Number(gsap.getProperty(track, 'x')) || 0
        const mid = view.clientWidth / 2
        acts.forEach((a, i) => {
          const c = a.offsetLeft + a.offsetWidth / 2 + x
          const d = Math.max(-1, Math.min(1, (c - mid) / (view.clientWidth * 0.6)))
          const k = 1 - Math.abs(d)
          setters[i].s(0.86 + 0.14 * k)
          setters[i].o(0.45 + 0.55 * k)
          setters[i].r(d * -14)
        })
      }
      gsap.set(acts, { transformPerspective: 1100 })
      // the reel glides (scrub smoothing) after the scroll: light the cards from where it really is.
      // (onUpdate can run while gsap.to() is still building the tween, so it reads `this`, not the const)
      const tween = gsap.to(track, {
        x: () => -dist(),
        ease: 'none',
        onUpdate(this: gsap.core.Tween) {
          bar.style.transform = `scaleX(${this.progress()})`
          lightUp()
        },
        scrollTrigger: {
          trigger: pin,
          // pinned just under the nav bar, so the heading stays in view
          start: 'top 56px',
          end: () => `+=${dist()}`,
          pin: true,
          scrub: 0.6,
          invalidateOnRefresh: true,
          onRefresh: lightUp,
        },
      })
      lightUp()
      // each card's icon draws itself as the card reaches the stage
      acts.forEach((a) => {
        const parts = prepIcon(one('.evact__icon', a))
        ScrollTrigger.create({ trigger: a, containerAnimation: tween, start: 'left 80%', onEnter: () => draw(parts) })
      })
      // the hint arrow nudges until you start
      gsap.to(one('.evstage__hint span', sec), { x: 8, duration: 0.7, ease: 'sine.inOut', repeat: -1, yoyo: true })
    }

    /* ───────────── narrow: the acts stack and come in one by one ───────────── */
    function stack() {
      all('.evact').forEach((a) => {
        const parts = prepIcon(one('.evact__icon', a))
        gsap
          .timeline({ scrollTrigger: { trigger: a, start: 'top 88%', toggleActions: PLAY } })
          .from(a, { y: 60, autoAlpha: 0, duration: 1, ease: 'expo.out' }, 0)
          .add(() => {
            draw(parts)
          }, 0.2)
      })
    }

    /* ───────────── the stalls are set up: awnings drop, the counters rise ───────────── */
    function grounds() {
      const grid = one('.evgrounds__grid')
      const stalls = all('.evstall', grid)
      stalls.forEach((s, i) => {
        const parts = prepIcon(one('.evstall__icon', s))
        gsap
          .timeline({ scrollTrigger: { trigger: s, start: 'top 90%', toggleActions: PLAY } })
          .from(s, { y: 70, autoAlpha: 0, duration: 1, ease: 'expo.out', delay: (i % 3) * 0.08 }, 0)
          .from(one('.evstall__awning', s), { scaleY: 0, transformOrigin: '50% 0', duration: 0.7, ease: 'back.out(2)' }, 0.25 + (i % 3) * 0.08)
          .add(() => {
            draw(parts)
          }, 0.45 + (i % 3) * 0.08)
      })
      // the wheel rides up as the grounds go by
      gsap.fromTo(one('.evwheel'), { yPercent: 12 }, { yPercent: -12, ease: 'none', scrollTrigger: { trigger: one('.evgrounds'), start: 'top bottom', end: 'bottom top', scrub: true } })
    }

    function tents() {
      all('.evtent').forEach((t, i) => {
        const parts = prepIcon(one('.evtent__icon', t))
        gsap
          .timeline({ scrollTrigger: { trigger: t, start: 'top 85%', toggleActions: PLAY } })
          .from(t, { y: 60, autoAlpha: 0, duration: 1.1, ease: 'expo.out', delay: i * 0.1 }, 0)
          .from(one('.evtent__flap', t), { yPercent: -100, duration: 0.8, ease: 'expo.out' }, 0.3 + i * 0.1)
          .add(() => {
            draw(parts)
          }, 0.5 + i * 0.1)
      })
    }

    /* the veiled frames are hung */
    function veils() {
      const grid = one('.evacts__grid')
      gsap.from(all('.evveil', grid), {
        y: -60,
        rotation: (i) => [-4, 3, -2][i] ?? 0,
        autoAlpha: 0,
        duration: 1.4,
        ease: 'elastic.out(1, 0.6)',
        stagger: 0.12,
        transformOrigin: '50% 0',
        scrollTrigger: { trigger: grid, start: 'top 80%', toggleActions: PLAY },
      })
    }

    /* the last marquee switches on with a flicker */
    function marquee() {
      const sign = one('.evmarquee')
      gsap
        .timeline({ scrollTrigger: { trigger: sign, start: 'top 80%', toggleActions: PLAY } })
        .from(sign, { scale: 0.92, autoAlpha: 0, duration: 0.9, ease: 'expo.out' }, 0)
        .fromTo(one('.evmarquee__title', sign), { opacity: 0.15 }, { opacity: 1, duration: 0.6, ease: 'steps(6)' }, 0.4)
        .from(all('.evmarquee__links > *', sign), { y: 18, autoAlpha: 0, duration: 0.8, ease: 'expo.out', stagger: 0.08 }, 0.7)
    }
  })
  return () => mm.revert()
}
