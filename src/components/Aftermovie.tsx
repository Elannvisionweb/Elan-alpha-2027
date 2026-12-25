import { useEffect, useRef, useState } from 'react'
import { aftermovie, aftermovieCover, aftermovieEmbed } from '../data/pages/aftermovie'
import { prefersReducedMotion } from '../lib/device'
import { gsap, revealChars, revealLines, useGSAP } from '../lib/motion'
import './aftermovie.css'

/** sprocket holes per film strip */
const HOLES = 14
/** marquee bulbs along the screen's header */
const BULBS = 22

/**
 * The Reel: last edition's aftermovie on a gala cinema screen, under "About the fest".
 *
 * A projector beam fades in from the flies, the red curtains part and the gilt screen grows into place as the
 * section scrolls in (scrubbed on wide screens, played once on phones), with film strips drifting down either side
 * and marquee bulbs chasing along the header. The screen shows YouTube's cover until someone presses the stamp:
 * a short film-leader countdown (3, 2, 1), then the player loads already playing. Nothing from YouTube but the cover
 * loads before that press (the player is ~1 MB of script), and the cover is lazy. The idle animations run only while
 * the section is on screen. Everything that moves is a transform or an opacity. Reduced motion: the finished scene,
 * no countdown.
 */
export default function Aftermovie() {
  const root = useRef<HTMLElement>(null)
  const [phase, setPhase] = useState<'cover' | 'leader' | 'playing'>('cover')
  const [count, setCount] = useState(3)
  const cover = aftermovieCover(aftermovie.youtubeId)
  const label = `${aftermovie.title}: ${aftermovie.tagline}`

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      if (prefersReducedMotion()) return
      revealChars(q('.hrl__title')[0])
      revealLines(q('.hrl__note')[0], { delay: 0.15 })
      const mm = gsap.matchMedia()
      mm.add({ wide: '(min-width: 1024px)', narrow: '(max-width: 1023px)' }, (ctx) => {
        const wide = ctx.conditions?.wide
        const tl = gsap.timeline({
          defaults: { ease: 'power2.inOut' },
          scrollTrigger: wide ? { trigger: q('.hrl__theatre')[0], start: 'top 85%', end: 'center 55%', scrub: 0.8 } : { trigger: q('.hrl__theatre')[0], start: 'top 80%', toggleActions: 'play none none none' },
        })
        tl.fromTo(q('.hrl__beam'), { autoAlpha: 0, scaleY: 0.6 }, { autoAlpha: 1, scaleY: 1, duration: 0.5 }, 0)
          .fromTo(q('.hrl__screen'), { scale: 0.84, y: 40 }, { scale: 1, y: 0, duration: 1 }, 0)
          // x: 0 clears the open position the CSS gives them (for reduced motion), which GSAP would otherwise add to
          .fromTo(q('.hrl__curtain--l'), { x: 0, xPercent: 0 }, { x: 0, xPercent: -101, duration: 0.9 }, 0.1)
          .fromTo(q('.hrl__curtain--r'), { x: 0, xPercent: 0 }, { x: 0, xPercent: 101, duration: 0.9 }, 0.1)
          .fromTo(q('.hrl__strip'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, 0.5)
          .fromTo(q('.hrl__play'), { scale: 0.4, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.4, ease: 'back.out(2)' }, 0.75)
        if (!wide) tl.duration(1.8)
      })
    },
    { scope: root },
  )

  // the idle loops (bulbs, film strips, the stamp's pulse, the flicker) run only while the section is on screen
  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => el.classList.toggle('is-live', e.isIntersecting), { rootMargin: '120px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // the film leader: 3, 2, 1, then the player
  useEffect(() => {
    if (phase !== 'leader') return
    const id = window.setTimeout(() => (count <= 1 ? setPhase('playing') : setCount(count - 1)), 420)
    return () => window.clearTimeout(id)
  }, [phase, count])

  const play = () => {
    if (phase !== 'cover') return
    if (prefersReducedMotion()) setPhase('playing')
    else {
      setCount(3)
      setPhase('leader')
    }
  }

  return (
    <section ref={root} id="aftermovie" className="hrl" aria-labelledby="hrl-title">
      <div className="wrap hrl__head">
        <p className="eyebrow">{aftermovie.eyebrow}</p>
        <h2 id="hrl-title" className="hrl__title display">
          {aftermovie.heading}
        </h2>
        <p className="hrl__bulbs" aria-hidden>
          {Array.from({ length: BULBS }, (_, i) => (
            <i key={i} style={{ animationDelay: `${(i % 3) * 0.22}s` }} />
          ))}
        </p>
        <p className="hrl__note">{aftermovie.note}</p>
      </div>

      <div className="hrl__theatre">
        <div className="hrl__beam" aria-hidden />
        {(['l', 'r'] as const).map((side) => (
          <div key={side} className={`hrl__strip hrl__strip--${side}`} aria-hidden>
            <div className="hrl__reel">
              {Array.from({ length: HOLES * 2 }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          </div>
        ))}

        <div className={`hrl__screen is-${phase}`}>
          <div className="hrl__frame">
            {phase === 'playing' ? (
              <iframe
                className="hrl__player"
                src={aftermovieEmbed(aftermovie.youtubeId)}
                title={label}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            ) : (
              <button type="button" className="hrl__cover" onClick={play} aria-label={`Play the ${label}`}>
                <picture>
                  <source media="(min-width: 761px)" srcSet={cover.large} />
                  <img src={cover.small} alt="" width={1280} height={720} loading="lazy" decoding="async" />
                </picture>
                <span className="hrl__grain" aria-hidden />
                <span className="hrl__vignette" aria-hidden />
                <span className="hrl__caption" aria-hidden>
                  <b>{aftermovie.edition}</b> {aftermovie.tagline}
                </span>
                {phase === 'leader' ? (
                  <span className="hrl__leader" aria-hidden>
                    <span key={count} className="hrl__count">
                      {count}
                    </span>
                  </span>
                ) : (
                  <span className="hrl__play" aria-hidden>
                    <svg viewBox="0 0 24 24">
                      <path d="M8 5.5v13l11-6.5z" />
                    </svg>
                    <span>Play</span>
                  </span>
                )}
              </button>
            )}
            <div className="hrl__curtain hrl__curtain--l" aria-hidden />
            <div className="hrl__curtain hrl__curtain--r" aria-hidden />
          </div>
          <p className="hrl__credit">
            <span>
              {aftermovie.title} · <em>{aftermovie.tagline}</em>
            </span>
            <a href={`https://www.youtube.com/watch?v=${aftermovie.youtubeId}`} target="_blank" rel="noopener noreferrer">
              Watch on YouTube <span aria-hidden>↗</span>
            </a>
          </p>
        </div>
      </div>
    </section>
  )
}
