import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import Lenis from 'lenis'
import { prefersReducedMotion } from './device'

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP)

/**
 * Motion language — one set of curves and timings for the whole site.
 *  - reveal:  expo.out, 1.1–1.3s  (text and images entering)
 *  - stage:   power3.inOut        (curtains, camera, section-level moves)
 *  - micro:   power2.out, .35s    (hover and UI feedback)
 */
export const ease = { reveal: 'expo.out', stage: 'power3.inOut', micro: 'power2.out' }
export const dur = { micro: 0.35, base: 0.8, reveal: 1.2, stage: 1.8 }

export { gsap, ScrollTrigger, SplitText, useGSAP }

/* ───────────── smooth scrolling ───────────── */

let lenis: Lenis | null = null
export const getLenis = () => lenis

export function initSmoothScroll() {
  if (prefersReducedMotion()) return () => undefined
  // lerp (rather than a fixed duration) keeps chasing the target every frame, which
  // reads as continuous momentum instead of separate eased hops per wheel tick
  lenis = new Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95, touchMultiplier: 1.4 })
  lenis.on('scroll', ScrollTrigger.update)
  if (import.meta.env.DEV) (window as unknown as { __lenis: Lenis }).__lenis = lenis
  ScrollTrigger.config({ ignoreMobileResize: true })
  const raf = (time: number) => lenis?.raf(time * 1000)
  gsap.ticker.add(raf)
  gsap.ticker.lagSmoothing(0)
  return () => {
    gsap.ticker.remove(raf)
    lenis?.destroy()
    lenis = null
  }
}

/**
 * Elements marked data-skew="x" or "y" lean into fast scrolling and settle when
 * it stops. Driven by Lenis' velocity, applied per element (no global CSS var,
 * which would restyle the whole document every frame).
 */
export function initVelocitySkew() {
  if (!lenis || prefersReducedMotion()) return () => undefined
  const els = [...document.querySelectorAll<HTMLElement>('[data-skew]')]
  const setters = els.map((el) => gsap.quickTo(el, el.dataset.skew === 'x' ? 'skewX' : 'skewY', { duration: 0.6, ease: 'power3' }))
  const onScroll = ({ velocity }: { velocity: number }) => {
    const v = gsap.utils.clamp(-4, 4, velocity * 0.15)
    setters.forEach((s) => s(-v))
  }
  lenis.on('scroll', onScroll)
  return () => lenis?.off('scroll', onScroll)
}

export function scrollToTarget(target: string | HTMLElement, offset = 0) {
  const el = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target
  if (!el) return
  if (lenis) lenis.scrollTo(el, { offset, duration: 1.6 })
  else el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}

/** straight to the top of the page, no glide (also while the smooth scroller is stopped) */
export function jumpToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true })
  else window.scrollTo(0, 0)
}

export function lockScroll(locked: boolean) {
  document.documentElement.classList.toggle('is-locked', locked)
  if (locked) lenis?.stop()
  else lenis?.start()
}

/* ───────────── reusable reveals (all no-ops under reduced motion) ───────────── */

const reduce = () => prefersReducedMotion()

/** Lines rise out of a clipping mask, Crency-style. Re-splits on resize. */
export function revealLines(el: Element | null, opts: { delay?: number; start?: string; stagger?: number } = {}) {
  if (!el || reduce()) return
  SplitText.create(el, {
    type: 'lines',
    mask: 'lines',
    linesClass: 'split-line',
    autoSplit: true,
    onSplit: (self) =>
      gsap.from(self.lines, {
        yPercent: 115,
        rotate: 2.5,
        duration: dur.reveal,
        ease: ease.reveal,
        stagger: opts.stagger ?? 0.09,
        delay: opts.delay ?? 0,
        scrollTrigger: { trigger: el, start: opts.start ?? 'top 85%', once: true },
      }),
  })
}

/** Characters pop up with a slight overshoot — for display headlines. */
export function revealChars(el: Element | null, opts: { start?: string } = {}) {
  if (!el || reduce()) return
  SplitText.create(el, {
    type: 'words,chars', // word wrappers keep words from breaking mid-way on narrow screens
    mask: 'chars',
    autoSplit: true,
    onSplit: (self) =>
      gsap.from(self.chars, {
        yPercent: 120,
        duration: 1,
        ease: 'back.out(1.6)',
        stagger: { each: 0.035, from: 'start' },
        scrollTrigger: { trigger: el, start: opts.start ?? 'top 85%', once: true },
      }),
  })
}

/** Image opens from a horizontal slit while the picture settles from a zoom. */
export function revealImage(frame: Element | null, img?: Element | null, start = 'top 80%') {
  if (!frame || reduce()) return
  const tl = gsap.timeline({ scrollTrigger: { trigger: frame, start, once: true } })
  tl.fromTo(frame, { clipPath: 'inset(48% 0% 48% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: ease.stage })
  if (img) tl.fromTo(img, { scale: 1.35 }, { scale: 1, duration: 1.8, ease: ease.reveal }, 0)
}

/** Scrubbed vertical drift for layered parallax. */
export function parallax(el: Element | null, amount: number, trigger?: Element | null) {
  if (!el || reduce()) return
  gsap.fromTo(el, { yPercent: -amount }, { yPercent: amount, ease: 'none', scrollTrigger: { trigger: trigger ?? el, start: 'top bottom', end: 'bottom top', scrub: true } })
}

/** Fade-and-rise for groups of small elements. */
export function revealStagger(targets: gsap.TweenTarget, trigger: Element | null, opts: { y?: number; stagger?: number } = {}) {
  if (!trigger || reduce()) return
  gsap.from(targets, {
    y: opts.y ?? 40,
    autoAlpha: 0,
    duration: 1,
    ease: ease.reveal,
    stagger: opts.stagger ?? 0.08,
    scrollTrigger: { trigger, start: 'top 82%', once: true },
  })
}
