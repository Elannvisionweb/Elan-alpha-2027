import { useRef } from 'react'
import type { PageIntro } from '../../data/pages/types'
import { prefersReducedMotion } from '../../lib/device'
import { gsap, useGSAP } from '../../lib/motion'
import TentEdge from '../TentEdge'
import { Ornament } from './Ornament'
import { useReveals } from './useReveals'
import './page.css'

/** Bulbs round the arch that frames each page's artwork. */
const ARCH_BULBS = 23

/**
 * The opening of every inner page: an act number, an oversized headline that
 * rises letter by letter, and the page's theme artwork revealed inside a lit
 * proscenium arch. The sunburst behind it turns as you scroll away.
 */
export default function PageHero({ intro, children }: { intro: PageIntro; children?: React.ReactNode }) {
  const root = useRef<HTMLElement>(null)
  useReveals(root)

  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const q = gsap.utils.selector(root)
      gsap.from(q('.phero__act, .phero__eyebrow, .phero__script'), { y: 24, autoAlpha: 0, duration: 1.1, ease: 'expo.out', stagger: 0.12, delay: 0.25 })
      gsap.fromTo(q('.phero__frame'), { clipPath: 'inset(50% 0% 0% 0% round 999px 999px 4px 4px)' }, { clipPath: 'inset(0% 0% 0% 0% round 999px 999px 4px 4px)', duration: 1.6, ease: 'power3.inOut', delay: 0.15 })
      gsap.fromTo(q('.phero__frame img'), { scale: 1.3 }, { scale: 1, duration: 2.2, ease: 'expo.out', delay: 0.15 })
      gsap.from(q('.phero__bulb'), { autoAlpha: 0, duration: 0.25, stagger: { each: 0.035, from: 'center' }, delay: 0.9 })
      // leaving the hero: rays turn, the art sinks, the title lifts away
      const tl = gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true } })
      tl.to(q('.phero__rays'), { rotate: 40, ease: 'none' }, 0)
        .to(q('.phero__art'), { yPercent: 14, ease: 'none' }, 0)
        .to(q('.phero__copy'), { yPercent: -18, autoAlpha: 0.2, ease: 'none' }, 0)
    },
    { scope: root },
  )

  const bulbs = Array.from({ length: ARCH_BULBS }, (_, i) => {
    // spaced around the semicircle of the arch, then down both legs
    const t = i / (ARCH_BULBS - 1)
    const a = Math.PI * (1 - t)
    // centred on the frame's arch (frame inset 5% of the height + its 45%-of-width radius)
    return { x: 50 + Math.cos(a) * 50, y: 53.5 - Math.sin(a) * 50 }
  })

  return (
    <section className="phero" ref={root} aria-labelledby="page-title">
      <div className="phero__rays" aria-hidden />
      <div className="wrap phero__grid">
        <div className="phero__copy">
          <p className="phero__act" aria-hidden>
            {intro.act}
          </p>
          <p className="eyebrow phero__eyebrow">{intro.eyebrow}</p>
          <h1 id="page-title" className="phero__title display" data-reveal="chars">
            {intro.title}
          </h1>
          <p className="phero__script script">{intro.script}</p>
          <Ornament className="phero__orn" />
          <p className="phero__intro" data-reveal="lines">
            {intro.intro}
          </p>
          {children}
        </div>
        <div className="phero__art" aria-hidden>
          <div className="phero__arch">
            {bulbs.map((b, i) => (
              <i key={i} className={`phero__bulb ${i % 9 === 4 ? 'is-dead' : ''} ${i === 15 ? 'is-stutter' : ''}`} style={{ left: `${b.x}%`, top: `${b.y * (2 / 3.4)}%` }} />
            ))}
            <figure className="phero__frame">
              <img src={intro.art.src} alt="" width={intro.art.w} height={intro.art.h} />
            </figure>
          </div>
        </div>
      </div>
      <TentEdge flip className="phero__edge" />
    </section>
  )
}
