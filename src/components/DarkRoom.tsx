import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/device'
import { gsap, revealChars, useGSAP } from '../lib/motion'
import { sound } from '../lib/sound'
import './darkroom.css'

/** Things left on the wall, positioned in % of the room. */
const SCRAWLS: { text: string; x: number; y: number; r: number; size: number; font: 'eerie' | 'script' | 'hand' | 'display'; tone?: 'red' | 'bone' }[] = [
  { text: 'LET ME OUT', x: 8, y: 22, r: -8, size: 4.2, font: 'eerie', tone: 'red' },
  { text: 'the show never ends', x: 58, y: 16, r: 4, size: 3.4, font: 'script' },
  { text: 'IIII IIII IIII IIII II', x: 70, y: 62, r: -3, size: 1.6, font: 'hand' },
  { text: 'who sits in seat 13?', x: 12, y: 70, r: 6, size: 2.6, font: 'script' },
  { text: 'SMILE', x: 40, y: 78, r: -4, size: 5.5, font: 'eerie', tone: 'red' },
  { text: 'HE IS STILL HERE', x: 34, y: 40, r: 2, size: 2.2, font: 'hand', tone: 'bone' },
  { text: 'last show · midnight', x: 76, y: 86, r: -6, size: 1.4, font: 'hand' },
  { text: 'NO EXIT', x: 84, y: 34, r: 90, size: 2.4, font: 'display', tone: 'red' },
]

const PINNED: { src: string; x: number; y: number; w: number; r: number; blend?: boolean }[] = [
  { src: '/assets/porcelain-mask.webp', x: 22, y: 32, w: 11, r: -9 },
  { src: '/assets/jester-mask.webp', x: 62, y: 30, w: 10, r: 7 },
  { src: '/assets/pierrot.webp', x: 78, y: 48, w: 12, r: -4 },
  { src: '/assets/watcher.webp', x: 50, y: 54, w: 14, r: 0, blend: true },
  { src: '/assets/elephant.webp', x: 4, y: 48, w: 9, r: 5 },
]

export default function DarkRoom() {
  const root = useRef<HTMLElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const visitor = useRef<HTMLImageElement>(null)
  const torch = useRef<HTMLDivElement>(null)
  const lit = useRef<HTMLDivElement>(null)
  const beam = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealChars(q('.dark__title')[0])
      gsap.from(q('.dark__hint'), { autoAlpha: 0, y: 16, duration: 1, delay: 0.6, ease: 'expo.out', scrollTrigger: { trigger: root.current, start: 'top 60%', once: true } })
    },
    { scope: root },
  )

  useEffect(() => {
    const el = room.current
    const tw = torch.current
    const lw = lit.current
    const bm = beam.current
    if (!el || !tw || !lw || !bm) return
    const fine = window.matchMedia('(pointer: fine)').matches
    // The light is a pre-masked circle (and a pre-drawn glow) slid and breathed with transforms; the lit wall inside
    // the circle is counter-transformed so it stays put. Nothing repaints as the torch moves or flickers. (It used to
    // move the centre of a room-sized mask through custom properties: a full repaint of the lit wall every frame,
    // even with the mouse still, because the flicker changed the radius.)
    const R = fine ? 200 : 150 // radius at full strength; the breathing scales it to 0.93..0.99 of this
    const B = R * 1.4 // the glow reaches 1.4 × the light
    tw.style.width = tw.style.height = `${2 * R}px`
    bm.style.width = bm.style.height = `${2 * B}px`
    const fit = new ResizeObserver(() => {
      lw.style.width = `${el.clientWidth}px`
      lw.style.height = `${el.clientHeight}px`
    })
    fit.observe(el)
    const pos = { x: el.clientWidth * 0.5, y: el.clientHeight * 0.45 }
    const lag = prefersReducedMotion() ? 0.01 : 0.35
    const toX = gsap.quickTo(pos, 'x', { duration: lag, ease: 'power3' })
    const toY = gsap.quickTo(pos, 'y', { duration: lag, ease: 'power3' })
    const place = (s: number) => {
      const x = pos.x.toFixed(1)
      const y = pos.y.toFixed(1)
      tw.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s}) translate3d(${-R}px, ${-R}px, 0)`
      lw.style.transform = `translate3d(${R}px, ${R}px, 0) scale(${1 / s}) translate3d(${-x}px, ${-y}px, 0)`
      bm.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s}) translate3d(${-B}px, ${-B}px, 0)`
    }
    place(0.96)

    let lastMove = performance.now()
    let px = 0
    let py = 0
    let shown = false
    let wander = 0

    const aim = (x: number, y: number) => {
      if (Math.hypot(x - px, y - py) > 24) {
        lastMove = performance.now()
        px = x
        py = y
        if (shown) {
          shown = false
          gsap.to(visitor.current, { autoAlpha: 0, duration: 0.15 })
        }
      }
      toX(x)
      toY(y)
    }
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      aim(e.clientX - r.left, e.clientY - r.top)
      wander = performance.now()
    }

    let active = false
    const io = new IntersectionObserver(([e]) => {
      active = e.isIntersecting
    }, { threshold: 0 })
    io.observe(el)

    // the torch breathes like a failing battery; on touch screens it also wanders by itself
    const tick = () => {
      if (!active) return
      const t = performance.now() / 1000
      const flick = Math.random() < 0.02 ? 0.82 : 1
      place((0.96 + Math.sin(t * 3.1) * 0.03) * flick)
      if (!fine && performance.now() - wander > 2500) {
        aim(el.clientWidth * (0.5 + Math.sin(t * 0.37) * 0.36), el.clientHeight * (0.48 + Math.sin(t * 0.53 + 1) * 0.3))
      }
      // hold the light still for a moment and something steps into it
      if (!shown && performance.now() - lastMove > 2200 && px > 0 && visitor.current) {
        shown = true
        sound.scare()
        gsap.set(visitor.current, { x: px, y: py })
        gsap.fromTo(visitor.current, { autoAlpha: 0, scale: 0.8 }, { autoAlpha: 0.95, scale: 1, duration: 0.35, ease: 'power2.out' })
      }
    }
    gsap.ticker.add(tick)
    el.addEventListener('pointermove', onMove, { passive: true })
    el.addEventListener('pointerdown', onMove, { passive: true })
    return () => {
      io.disconnect()
      fit.disconnect()
      gsap.ticker.remove(tick)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerdown', onMove)
    }
  }, [])

  const wall = (isLit: boolean) => (
    <div className={`dark__wall ${isLit ? 'is-lit' : ''}`} aria-hidden ref={isLit ? lit : undefined}>
      {PINNED.map((p) => (
        <img
          key={p.src}
          className={`dark__pinned ${p.blend ? 'is-blend' : ''}`}
          src={p.src}
          alt=""
          loading="lazy"
          decoding="async"
          style={{ left: `${p.x}%`, top: `${p.y}%`, width: `${p.w}%`, rotate: `${p.r}deg` }}
        />
      ))}
      {SCRAWLS.map((s) => (
        <span
          key={s.text}
          className={`dark__scrawl f-${s.font} ${s.tone ? `t-${s.tone}` : ''}`}
          style={{ left: `${s.x}%`, top: `${s.y}%`, rotate: `${s.r}deg`, fontSize: `clamp(${s.size * 0.45}rem, ${s.size * 0.9}vw, ${s.size}rem)` }}
        >
          {s.text}
        </span>
      ))}
      <svg className="dark__hand" viewBox="0 0 100 120" style={{ left: '46%', top: '8%' }}>
        <path d="M30 118c-6-16-14-30-22-44-4-8 6-12 11-5l9 14V20c0-7 10-7 10 0v36-46c0-7 10-7 10 0v46-40c0-7 10-7 10 0v42-30c0-7 10-7 10 0v52c0 26-10 38-18 48z" />
      </svg>
    </div>
  )

  return (
    <section id="darkroom" ref={root} className="dark" aria-labelledby="dark-title">
      <div className="dark__sticky">
        <div ref={room} className="dark__room" data-cursor="torch">
          {wall(false)}
          <div ref={torch} className="dark__torch" aria-hidden>
            {wall(true)}
          </div>
          <div ref={beam} className="dark__beam" aria-hidden />
          <img ref={visitor} className="dark__visitor" src="/assets/watcher-face.webp" alt="" decoding="async" aria-hidden />
        </div>
        <div className="wrap dark__head">
          <p className="eyebrow">The Dark Room</p>
          <h2 id="dark-title" className="dark__title display">
            Somebody left the lights off.
          </h2>
          <p className="dark__hint">
            <span className="dark__hint-fine">Move your light across the wall. Then hold it still.</span>
            <span className="dark__hint-touch">Tap the wall to point your light.</span>
          </p>
        </div>
      </div>
    </section>
  )
}
