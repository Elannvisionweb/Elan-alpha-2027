import type { RefObject } from 'react'
import { prefersReducedMotion } from '../../lib/device'
import { gsap, parallax, revealChars, revealImage, revealLines, useGSAP } from '../../lib/motion'

/**
 * One declarative animation pass for every inner page. Mark elements and this
 * wires them to the shared motion helpers (same curves and timings everywhere):
 *
 *   data-reveal="chars"    display headline: letters rise from a mask
 *   data-reveal="lines"    paragraph: lines rise from a mask
 *   data-reveal="up"       element fades and rises
 *   data-reveal="stagger"  its direct children rise one after another
 *   data-reveal="mask"     image frame opens from a slit; its <img> settles from a zoom
 *   data-reveal="draw"     a rule / line draws across with the scroll
 *   data-parallax="12"     drifts ±12% while it crosses the viewport
 *
 * Everything is created inside useGSAP's context, so it is reverted when the
 * page unmounts. With reduced motion, content is simply shown.
 */
export function useReveals(root: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useGSAP(
    () => {
      const el = root.current
      if (!el) return
      const all = <T extends Element = HTMLElement>(sel: string) => [...el.querySelectorAll<T & HTMLElement>(sel)]
      if (prefersReducedMotion()) return

      all('[data-reveal="chars"]').forEach((n) => revealChars(n))
      all('[data-reveal="lines"]').forEach((n) => revealLines(n))
      all('[data-reveal="up"]').forEach((n) =>
        gsap.from(n, { y: 50, autoAlpha: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: n, start: 'top 88%', once: true } }),
      )
      all('[data-reveal="stagger"]').forEach((n) =>
        gsap.from(n.children, { y: 60, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.09, scrollTrigger: { trigger: n, start: 'top 85%', once: true } }),
      )
      all('[data-reveal="mask"]').forEach((n) => revealImage(n, n.querySelector('img')))
      all('[data-reveal="draw"]').forEach((n) =>
        gsap.fromTo(n, { scaleX: 0 }, { scaleX: 1, ease: 'none', transformOrigin: 'left center', scrollTrigger: { trigger: n, start: 'top 90%', end: 'top 45%', scrub: 0.6 } }),
      )
      all('[data-parallax]').forEach((n) => parallax(n, Number(n.dataset.parallax) || 10))
    },
    { scope: root, dependencies: deps, revertOnUpdate: true },
  )
}
