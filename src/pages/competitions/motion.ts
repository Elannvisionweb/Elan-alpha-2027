import { Flip } from 'gsap/Flip'
import { gsap, ScrollTrigger } from '../../lib/motion'
import { setText } from '../../lib/format'

gsap.registerPlugin(Flip)
export { Flip }

/**
 * Shared pieces for the competitions page's motion.
 *
 * Every section builds its own animations inside useGSAP + gsap.matchMedia with
 * these conditions, so each reverts cleanly on unmount and when the layout mode
 * changes (rotate a tablet, resize a window).
 */
export const MQ = {
  /** wide enough for the pinned horizontal categories and the asymmetric grid */
  desk: '(min-width: 1024px) and (min-height: 600px)',
  reduce: '(prefers-reduced-motion: reduce)',
  fine: '(hover: hover) and (pointer: fine)',
}
export type Conditions = { desk: boolean; reduce: boolean; fine: boolean }

export const reducedMotion = () => window.matchMedia(MQ.reduce).matches

/**
 * A number that counts up when it scrolls into view. data-roll holds the final
 * text ("50,000+", "1.2M+", "4.15"); prefix and suffix are kept as written.
 */
export function roll(el: HTMLElement, start = 'top 88%') {
  const final = el.dataset.roll ?? el.textContent ?? ''
  const m = final.match(/^(\D*)([\d,]+(?:\.\d+)?)(.*)$/)
  if (!m) return
  const [, pre, num, post] = m
  const target = parseFloat(num.replace(/,/g, ''))
  const decimals = num.includes('.') ? num.split('.')[1].length : 0
  const fmt = (v: number) => pre + v.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + post
  const o = { v: 0 }
  setText(el, fmt(0))
  gsap.to(o, {
    v: target,
    duration: 1.6,
    ease: 'power3.out',
    onUpdate: () => {
      setText(el, fmt(decimals ? o.v : Math.round(o.v)))
    },
    onComplete: () => {
      setText(el, final)
    },
    scrollTrigger: { trigger: el, start, once: true },
  })
  return () => {
    setText(el, final)
  }
}

/** Elements marked data-magnetic lean toward the pointer while it's near (fine pointers only). */
export function magnetic(root: HTMLElement) {
  const offs: (() => void)[] = []
  root.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
    const x = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' })
    const y = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' })
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      x((e.clientX - (r.left + r.width / 2)) * 0.28)
      y((e.clientY - (r.top + r.height / 2)) * 0.36)
    }
    const leave = () => {
      x(0)
      y(0)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    offs.push(() => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
      gsap.set(el, { clearProps: 'transform' })
    })
  })
  return () => offs.forEach((f) => f())
}

/** A small accent rule that draws itself under a heading as it scrolls in. */
export function drawRules(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-rule]').forEach((el) =>
    gsap.fromTo(el, { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 92%', end: 'top 60%', scrub: 0.6 } }),
  )
}

/** Re-measure scroll positions after layout changes that no resize observer sees. */
export const refreshSoon = () => requestAnimationFrame(() => ScrollTrigger.refresh())
