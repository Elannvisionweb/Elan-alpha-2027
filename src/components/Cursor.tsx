import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/device'
import { gsap } from '../lib/motion'
import './cursor.css'

/**
 * A cream dot with a lagging gold ring. Over anything clickable the ring turns
 * into a small gold diamond; over the 3D stage gold arrows sit either side of
 * it (cursor.css). Fine pointers only.
 */
export default function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!window.matchMedia('(pointer: fine)').matches || !dot.current || !ring.current) return
    document.documentElement.classList.add('has-cursor')
    // the ring is placed with `translate`, which sits outside its `scale` (cursor.css): in `transform` the scale would
    // shrink the position too and park the ring at half the pointer's coordinates
    const r = ring.current
    const d = dot.current
    const reduced = prefersReducedMotion()
    let mx = -100
    let my = -100
    let rx = -100
    let ry = -100
    let seen = false
    let visible = false
    let active = false
    let lastTarget: EventTarget | null = null

    const tick = (_time: number, deltaMs: number) => {
      if (!seen) return
      const dt = Math.min(deltaMs, 50) / 1000
      const k = reduced ? 1 : 1 - Math.exp(-20 * dt)
      rx += (mx - rx) * k
      ry += (my - ry) * k
      r.style.translate = `${rx.toFixed(2)}px ${ry.toFixed(2)}px`
      if (Math.abs(mx - rx) < 0.05 && Math.abs(my - ry) < 0.05) {
        rx = mx
        ry = my
        r.style.translate = `${rx}px ${ry}px`
        gsap.ticker.remove(tick)
        active = false
      }
    }

    const startTick = () => {
      if (!active) {
        active = true
        gsap.ticker.add(tick)
      }
    }

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      mx = e.clientX
      my = e.clientY
      d.style.transform = `translate3d(${mx}px, ${my}px, 0)`
      if (!seen) {
        seen = true
        rx = mx
        ry = my
        r.style.translate = `${rx}px ${ry}px`
      }
      if (!visible) {
        visible = true
        d.style.opacity = ''
        r.style.opacity = ''
      }
      startTick()

      if (e.target !== lastTarget) {
        lastTarget = e.target
        const t = e.target as Element | null
        const hover = !!t?.closest('a, button, [role="tab"], [data-cursor="hover"]')
        const stage = !hover && !!t?.closest('.hero.is-ready')
        const torch = !hover && !!t?.closest('[data-cursor="torch"]')
        r.classList.toggle('is-hover', hover)
        r.classList.toggle('is-drag', stage)
        r.classList.toggle('is-torch', torch)
        d.classList.toggle('is-hidden', hover || torch)
      }
    }
    const down = () => r.classList.add('is-down')
    const up = () => r.classList.remove('is-down')
    const leave = () => {
      visible = false
      d.style.opacity = '0'
      r.style.opacity = '0'
    }
    const enter = () => {
      if (!seen) return
      visible = true
      d.style.opacity = ''
      r.style.opacity = ''
    }
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    document.addEventListener('mouseleave', leave)
    document.addEventListener('mouseenter', enter)
    return () => {
      if (active) gsap.ticker.remove(tick)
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
