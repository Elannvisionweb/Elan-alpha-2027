import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/device'

/** half the size of the window the graffiti shows through, and of the lamp's glow (base.css draws both at these sizes) */
const WIN = 230
const GLOW = 360

/**
 * The lamp that follows a mouse round the inner pages, and the ultraviolet
 * graffiti ("SMILE", handprints) it picks out on the walls. Touch, coarse pointers and reduced motion get nothing
 * (no listener, no layer).
 *
 * Everything moves on the compositor: the glow is a small pre-drawn circle and the graffiti shows through a small
 * pre-masked window, both slid with transforms (the graffiti counter-slid inside its window so the wall stays put).
 * Nothing repaints or lays out as the mouse moves. (It used to move the centre of two page-sized gradients through
 * custom properties, which re-laid out and repainted both layers on every frame: ~100 ms of paint a second.)
 */
export default function Haunt({ active }: { active: boolean }) {
  const wall = useRef<HTMLDivElement>(null)
  const win = useRef<HTMLDivElement>(null)
  const graffiti = useRef<HTMLDivElement>(null)
  const lamp = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const w = wall.current
    const n = win.current
    const g = graffiti.current
    const l = lamp.current
    if (!active || !w || !n || !g || !l || prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const root = document.documentElement
    let x = 0
    let y = 0
    let raf = 0
    // scroll position is taken in the scroll event, where it is free; read inside the frame it can force a layout
    let sy = window.scrollY
    const paint = () => {
      raf = 0
      const py = y + sy
      n.style.transform = `translate3d(${x - WIN}px, ${py - WIN}px, 0)`
      g.style.transform = `translate3d(${WIN - x}px, ${WIN - py}px, 0)`
      l.style.transform = `translate3d(${x - GLOW}px, ${y - GLOW}px, 0)`
    }
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(paint)
    }
    const onScroll = () => {
      sy = window.scrollY
      queue()
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      x = e.clientX
      y = e.clientY
      root.classList.add('has-spot')
      queue()
    }
    const leave = () => root.classList.remove('has-spot')
    // the graffiti is laid out against the whole wall (its art sits at fixed heights down the page), but lives inside
    // the small window: give it the wall's size, which only changes when the page does
    const size = new ResizeObserver(() => {
      g.style.width = `${w.clientWidth}px`
      g.style.height = `${w.clientHeight}px`
    })
    size.observe(w)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('mouseleave', leave)
    return () => {
      cancelAnimationFrame(raf)
      size.disconnect()
      window.removeEventListener('pointermove', move)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('mouseleave', leave)
      root.classList.remove('has-spot')
    }
  }, [active])

  return (
    <>
      <div className="haunt" aria-hidden ref={wall}>
        <div className="haunt__win" ref={win}>
          <div className="haunt__graffiti" ref={graffiti} />
        </div>
      </div>
      <div className="haunt__spot" aria-hidden ref={lamp} />
    </>
  )
}
