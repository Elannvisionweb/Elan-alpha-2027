import { useImperativeHandle, useRef, type Ref } from 'react'
import { gsap } from '../../lib/motion'

export interface CurtainApi {
  /**
   * from: the clicked cover. commit: switch the filter and jump the page to the
   * listing (runs while the screen is covered). target: the listing's heading,
   * where the title lands. done: after the curtain has lifted.
   */
  play: (o: { from: HTMLElement; title: string; accent: string; commit: () => void; target: () => HTMLElement | null; done: () => void }) => void
}

/**
 * Scene 3, the chapter change. A sheet in the category's colour opens out of the
 * clicked cover until it fills the screen, carrying the category's name; behind
 * it the page moves to the listing; the sheet lifts away and the name settles
 * into the listing's heading, so the category stays in view the whole way.
 */
export default function CategoryCurtain({ api }: { api: Ref<CurtainApi> }) {
  const sheet = useRef<HTMLDivElement>(null)
  const word = useRef<HTMLSpanElement>(null)
  const busy = useRef(false)

  useImperativeHandle(api, () => ({
    play({ from, title, accent, commit, target, done }) {
      if (busy.current) return
      busy.current = true
      const el = sheet.current!
      const t = word.current!
      el.style.setProperty('--a', accent)
      t.textContent = title
      const W = innerWidth
      const H = innerHeight
      const r = from.getBoundingClientRect()
      const src = from.querySelector('.cpanel__title, .cstages__endtext') ?? from
      const sr = src.getBoundingClientRect()
      const before = target()
      const fsT = before ? parseFloat(getComputedStyle(before).fontSize) : 64
      const fs0 = parseFloat(getComputedStyle(src).fontSize)
      t.style.fontSize = `${fsT}px`
      const inset = (top: number, right: number, bottom: number, left: number) => `inset(${top}px ${right}px ${bottom}px ${left}px)`

      gsap.set(el, { visibility: 'visible', clipPath: inset(r.top, W - r.right, H - r.bottom, r.left) })
      gsap.set(t, { x: sr.left, y: sr.top, scale: fs0 / fsT, opacity: 1 })
      const tl = gsap.timeline({
        onComplete: () => {
          gsap.set(el, { visibility: 'hidden', clearProps: 'clipPath' })
          busy.current = false
          // the landing title must be visible again before it can take focus
          const h = target()
          if (h) h.style.visibility = ''
          done()
        },
      })
      tl.to(el, { clipPath: inset(0, 0, 0, 0), duration: 0.75, ease: 'power3.inOut' }, 0)
        .to(t, { x: Math.max(24, W * 0.06), y: H * 0.42, scale: 1, duration: 0.75, ease: 'power3.inOut' }, 0)
        .add(() => {
          commit()
          const h = target()
          if (!h) return
          h.style.visibility = 'hidden'
          const tr = h.getBoundingClientRect()
          gsap
            .timeline({ onComplete: () => void (h.style.visibility = '') })
            .to(t, { x: tr.left, y: tr.top, duration: 0.85, ease: 'power3.inOut' }, 0.1)
            .to(el, { clipPath: inset(0, 0, H, 0), duration: 0.85, ease: 'power3.inOut' }, 0.15)
            .set(h, { visibility: '' })
            .set(t, { opacity: 0 })
        }, '+=0.12')
        .to({}, { duration: 1.05 })
    },
  }))

  return (
    <div className="ccurtain" ref={sheet} aria-hidden>
      <span className="ccurtain__title" ref={word} />
    </div>
  )
}
