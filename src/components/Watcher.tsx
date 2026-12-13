import { useRef } from 'react'
import { gsap, useGSAP } from '../lib/motion'
import './watcher.css'

const LINES = ['They saw you come in.', 'They see you now.']

/**
 * Pinned scroll scene: a face surfaces from the black, closes in while the
 * lines are delivered, stutters like a failing bulb — then asks you to smile.
 */
export default function Watcher() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const [l1, l2] = q('.watch__line')
        const face = q('.watch__face')[0]
        const tl = gsap.timeline({
          // a short film that plays once when the face comes into view, instead of a 220% pinned scrub
          defaults: { ease: 'none' },
          scrollTrigger: { trigger: q('.watch__pin')[0], start: 'top 55%', once: true },
        })
        tl.timeScale(1.6)
        tl.fromTo(face, { scale: 1.7, autoAlpha: 0 }, { scale: 1, autoAlpha: 0.92, duration: 3, ease: 'power1.out' })
          .fromTo(l1, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 1 }, 1.4)
          .to(l1, { autoAlpha: 0, y: -20, duration: 0.8 }, 3.4)
          .fromTo(l2, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 1 }, 3.9)
          .to(face, { scale: 1.32, duration: 4 }, 3)
          .to(l2, { autoAlpha: 0, y: -20, duration: 0.8 }, 5.6)
          // the bulb fails: the face stutters in and out
          .to(face, { keyframes: { autoAlpha: [0.92, 0.05, 0.8, 0, 0.6, 0.02, 1] }, duration: 1.2 }, 6.2)
          .to(q('.watch__glow')[0], { autoAlpha: 1, duration: 1 }, 6.6)
          .fromTo(q('.watch__smile')[0], { autoAlpha: 0, scale: 1.6 }, { autoAlpha: 1, scale: 1, duration: 0.9, ease: 'expo.out' }, 7.2)
          .to({}, { duration: 1 })
      })
    },
    { scope: root },
  )

  return (
    <section id="watcher" ref={root} className="watch" aria-label="Interlude">
      <div className="watch__pin">
        <div className="watch__glow" aria-hidden />
        <img className="watch__face" src="/assets/watcher.webp" alt="" loading="lazy" decoding="async" width={831} height={831} />
        <div className="watch__copy">
          {LINES.map((l) => (
            <p key={l} className="watch__line editorial">
              {l}
            </p>
          ))}
          <p className="watch__smile eerie">Smile.</p>
        </div>
      </div>
    </section>
  )
}
