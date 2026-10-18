import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/device'
import { gsap } from '../lib/motion'
import './cursor.css'

/**
 * A bone-white dot with a lagging ring. The ring swells over anything
 * clickable, and over the stage it reads DRAG. Fine pointers only.
 */
export default function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches || !dot.current || !ring.current) return
    document.documentElement.classList.add('has-cursor')
    const lag = prefersReducedMotion() ? 0.01 : 0.45
    const dx = gsap.quickTo(dot.current, 'x', { duration: 0.08, ease: 'power3' })
    const dy = gsap.quickTo(dot.current, 'y', { duration: 0.08, ease: 'power3' })
    const rx = gsap.quickTo(ring.current, 'x', { duration: lag, ease: 'power3' })
    const ry = gsap.quickTo(ring.current, 'y', { duration: lag, ease: 'power3' })
    const r = ring.current
    const d = dot.current

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      dx(e.clientX)
      dy(e.clientY)
      rx(e.clientX)
      ry(e.clientY)
      const t = e.target as Element | null
      const hover = !!t?.closest('a, button, [role="tab"], [data-cursor="hover"]')
      const stage = !hover && !!t?.closest('.hero.is-ready')
      const torch = !hover && !!t?.closest('[data-cursor="torch"]')
      r.classList.toggle('is-hover', hover)
      r.classList.toggle('is-drag', stage)
      r.classList.toggle('is-torch', torch)
      d.classList.toggle('is-hidden', hover || torch)
    }
    const down = () => r.classList.add('is-down')
    const up = () => r.classList.remove('is-down')
    const leave = () => gsap.to([d, r], { autoAlpha: 0, duration: 0.3 })
    const enter = () => gsap.to([d, r], { autoAlpha: 1, duration: 0.3 })
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    document.addEventListener('mouseleave', leave)
    document.addEventListener('mouseenter', enter)
    return () => {
      document.documentElement.classList.remove('has-cursor')
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      document.removeEventListener('mouseleave', leave)
      document.removeEventListener('mouseenter', enter)
    }
  }, [])

  return (
    <>
      <div ref={ring} className="cursor-ring" aria-hidden>
        <span>Drag</span>
      </div>
      <div ref={dot} className="cursor-dot" aria-hidden />
    </>
  )
}
