import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/device'

/**
 * The lamp that follows a mouse round the inner pages, and the ultraviolet
 * graffiti ("SMILE", handprints) it picks out on the walls. Pure CSS: one passive
 * pointer listener writes --mx / --my / --py on its own two layers (never on <html>: a custom property there
 * restyles every element on the page), at most once a frame.
 * Touch, coarse pointers and reduced motion get nothing (no listener, no layer).
 */
export default function Haunt({ active }: { active: boolean }) {
  const wall = useRef<HTMLDivElement>(null)
  const lamp = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!active || prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const root = document.documentElement
    let x = 0
    let y = 0
    let raf = 0
    const paint = () => {
      raf = 0
      for (const el of [wall.current, lamp.current]) {
        if (!el) continue
        el.style.setProperty('--mx', `${x}px`)
        el.style.setProperty('--my', `${y}px`)
        el.style.setProperty('--py', `${y + window.scrollY}px`)
      }
    }
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(paint)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      x = e.clientX
      y = e.clientY
      root.classList.add('has-spot')
      queue()
    }
    const leave = () => root.classList.remove('has-spot')
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('scroll', queue, { passive: true })
    document.addEventListener('mouseleave', leave)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('scroll', queue)
      document.removeEventListener('mouseleave', leave)
      root.classList.remove('has-spot')
    }
  }, [active])

  return (
    <>
      <div className="haunt" aria-hidden ref={wall}>
        <div className="haunt__graffiti" />
      </div>
      <div className="haunt__spot" aria-hidden ref={lamp} />
    </>
  )
}
