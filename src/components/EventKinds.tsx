import { useRef } from 'react'
import { eventKinds, nexus } from '../data/pages/events'
import { gsap, useGSAP } from '../lib/motion'
import { Link } from '../lib/router'
import { Tba } from './page/Ornament'

/** What each kind of event is: a row of big show-cards, pinned and scrolled sideways on desktop. */
export default function EventKinds() {
  const root = useRef<HTMLElement>(null)
  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      const track = q('.ekinds__track')[0] as HTMLElement
      const mm = gsap.matchMedia()
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const distance = () => Math.max(0, track.scrollWidth - window.innerWidth)
        const tween = gsap.to(track, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: { trigger: q('.ekinds__pin')[0], start: 'top top', end: () => `+=${distance()}`, pin: true, anticipatePin: 1, scrub: 0.7, invalidateOnRefresh: true },
        })
        q('.ekind__art img').forEach((img) => {
          gsap.fromTo(img, { xPercent: -8, scale: 1.14 }, { xPercent: 8, ease: 'none', scrollTrigger: { trigger: img, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } })
        })
      })
      mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
        q('.ekind').forEach((card) => gsap.from(card, { y: 70, autoAlpha: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: card, start: 'top 86%', once: true } }))
      })
    },
    { scope: root },
  )

  return (
    <section id="programme" ref={root} className="ekinds" aria-label="Kinds of events">
      <div className="ekinds__pin">
        <ul className="ekinds__track">
          {eventKinds.map((k, i) => (
            <li key={k.id} className="ekind">
              <div className="ekind__copy">
                <p className="ekind__no">No. {String(i + 1).padStart(2, '0')}</p>
                <h2 className="ekind__title">{k.title}</h2>
                <p className="ekind__text">{k.text}</p>
                <div className="ekind__foot">
                  <Tba label="To be announced soon" />
                  {k.link && (
                    <Link className="link-arrow" to={k.link.to}>
                      {k.link.label} <span aria-hidden>→</span>
                    </Link>
                  )}
                </div>
              </div>
              <figure className="ekind__art" aria-hidden>
                <img src={k.art.src} alt="" width={k.art.w} height={k.art.h} loading="lazy" />
              </figure>
            </li>
          ))}
          <li className="ekind ekind--nexus">
            <div className="ekind__copy">
              <p className="ekind__no">Pre-fest</p>
              <h2 className="ekind__title">{nexus.title}</h2>
              <p className="ekind__soon">{nexus.text}</p>
            </div>
          </li>
        </ul>
      </div>
    </section>
  )
}
