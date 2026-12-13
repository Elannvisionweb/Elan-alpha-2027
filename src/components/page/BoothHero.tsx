import { useRef, type ReactNode } from 'react'
import type { PageIntro } from '../../data/pages/types'
import { prefersReducedMotion } from '../../lib/device'
import { gsap, useGSAP } from '../../lib/motion'
import { useReveals } from './useReveals'
import './page.css'
import './booth.css'

/** The painted canvas that hangs over a booth: who is inside, and the patter under them. */
export interface Banner {
  /** cut-out performer art with alpha */
  art: { src: string; w: number; h: number }
  /** lettering on the ribbon across the top */
  top: string
  /** the patter painted along the bottom */
  foot: string
  /** colourway of the painted ground (see booth.css) */
  tone: 'blood' | 'uv' | 'moon' | 'verdigris' | 'night'
}

const FESTOON = 17

/**
 * The front of a booth on the Midnight Midway. A string of bulbs sags across the
 * dark, the tent's canvas falls into shadow overhead, and a painted sideshow banner
 * hangs from its rope beside the booth's name. Each page passes its own banner and
 * chooses which side it hangs on; the rest of the booth is the page's own.
 */
export default function BoothHero({ intro, banner, side = 'right', children }: { intro: PageIntro; banner: Banner; side?: 'left' | 'right'; children?: ReactNode }) {
  const root = useRef<HTMLElement>(null)
  useReveals(root)

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const q = gsap.utils.selector(root)
      gsap.from(q('.bhero__booth, .bhero__copy .eyebrow, .bhero__script, .bhero__intro, .bhero__extra'), { y: 22, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.1, delay: 0.25 })
      // the banner is let down on its rope and settles with a little swing
      gsap.from(q('.banner__cloth'), { yPercent: -16, rotate: side === 'right' ? 3 : -3, autoAlpha: 0, duration: 1.6, ease: 'elastic.out(1, .55)', delay: 0.2 })
      gsap.from(q('.bhero__festoon i'), { autoAlpha: 0, duration: 0.2, stagger: { each: 0.04, from: 'random' }, delay: 0.6 })
      const tl = gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } })
      tl.to(q('.bhero__canvas'), { yPercent: -10, autoAlpha: 0.3, ease: 'none' }, 0)
        .to(q('.banner'), { yPercent: 10, ease: 'none' }, 0)
        .to(q('.bhero__copy'), { yPercent: -14, autoAlpha: 0.25, ease: 'none' }, 0)
    },
    { scope: root },
  )

  const bulbs = Array.from({ length: FESTOON }, (_, i) => {
    const t = i / (FESTOON - 1)
    // two sags between three poles, on the same parabola as the wire (Q control at y 106 → sag of 46)
    const s = (t * 2) % 1 || (t === 1 ? 1 : 0)
    return { x: t * 100, y: 14 + 4 * 46 * s * (1 - s) }
  })

  return (
    <section className={`bhero bhero--${side}`} ref={root} aria-labelledby="page-title">
      <div className="bhero__canvas" aria-hidden />
      <div className="bhero__festoon" aria-hidden>
        <svg viewBox="0 0 100 70" preserveAspectRatio="none">
          <path d={`M0 14 Q25 106 50 14 Q75 106 100 14`} />
        </svg>
        {bulbs.map((b, i) => (
          <i key={i} className={i % 6 === 3 ? 'is-dead' : i === 11 ? 'is-stutter' : ''} style={{ left: `${b.x}%`, top: `${(b.y / 70) * 100}%` }} />
        ))}
      </div>
      <div className="wrap bhero__grid">
        <div className="bhero__copy">
          <p className="bhero__booth">{intro.act.replace(/^Act/, 'Booth')}</p>
          <p className="eyebrow">{intro.eyebrow}</p>
          <h1 id="page-title" className="bhero__title display" data-reveal="chars">
            {intro.title}
          </h1>
          <p className="bhero__script script">{intro.script}</p>
          <p className="bhero__intro">{intro.intro}</p>
          {children && <div className="bhero__extra">{children}</div>}
        </div>
        <figure className={`banner banner--${banner.tone}`} aria-hidden>
          <span className="banner__lamp" />
          <div className="banner__cloth">
            <span className="banner__grommets" />
            <p className="banner__top">
              <span>{banner.top}</span>
            </p>
            <div className="banner__field">
              <img src={banner.art.src} alt="" width={banner.art.w} height={banner.art.h} fetchPriority="high" decoding="async" />
            </div>
            <p className="banner__foot">{banner.foot}</p>
          </div>
        </figure>
      </div>
    </section>
  )
}
