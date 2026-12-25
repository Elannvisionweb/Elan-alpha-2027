import { useEffect, useRef, useState } from 'react'
import { aftermovie, aftermovieCover, aftermovieEmbed, YT_ORIGIN } from '../data/pages/aftermovie'
import { prefersReducedMotion } from '../lib/device'
import { gsap, revealChars, revealLines, useGSAP } from '../lib/motion'
import './aftermovie.css'

/** sprocket holes per film strip */
const HOLES = 14
/** marquee bulbs along the screen's header */
const BULBS = 22
/** one number of the leader, ms (the sweep hand goes round once in it) */
const TICK = 760
/** the reveal: white flash, then the iris opens onto the film */
const REVEAL = 720
/** the leader's slate line */
const SLATE = `${aftermovie.edition} · ${aftermovie.tagline} · Reel 1`

type Phase = 'cover' | 'leader' | 'reveal' | 'playing'

/**
 * The Reel: last edition's aftermovie on a gala cinema screen, under "About the fest".
 *
 * A projector beam fades in from the flies, the red curtains part and the gilt screen grows into place as the
 * section scrolls in (scrubbed on wide screens, played once on phones), with film strips drifting down either side
 * and marquee bulbs chasing along the header. The screen shows YouTube's cover until someone presses the stamp.
 *
 * The press is a projector starting: the stamp punches (a gold shock-ring), the beam flares, and a sepia film leader
 * wipes open out of the stamp. 3, 2, 1: rings and a crosshair, a sweep hand round once per number, a frame flash on
 * each, gate weave, scratches, dust and sprockets racing down the edges, the reel's slate along the foot. Then a
 * white flash and the iris opens onto the film, already playing: the player loads paused behind the leader from the
 * press, and is told to play at the reveal (so there is no black wait after the countdown, and no sound under it).
 * A second press skips to the reveal.
 *
 * Nothing from YouTube but the cover loads before that press (the player is ~1 MB of script), and the cover is lazy.
 * The idle animations run only while the section is on screen. Everything that moves is a transform, an opacity or a
 * mask. Reduced motion: the finished scene; the press loads the player playing, no countdown.
 */
export default function Aftermovie() {
  const root = useRef<HTMLElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const [phase, setPhase] = useState<Phase>('cover')
  const [count, setCount] = useState(3)
  const [calm] = useState(prefersReducedMotion)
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

  // the film leader: 3, 2, 1, the reveal, then the player alone
  useEffect(() => {
    if (phase === 'leader') {
      const id = window.setTimeout(() => (count <= 1 ? setPhase('reveal') : setCount(count - 1)), TICK)
      return () => window.clearTimeout(id)
    }
    if (phase === 'reveal') {
      const id = window.setTimeout(() => setPhase('playing'), REVEAL)
      return () => window.clearTimeout(id)
    }
  }, [phase, count])

  // from the reveal on, tell the paused player to play until it says it is (it ignores commands until it is ready)
  useEffect(() => {
    if (calm || (phase !== 'reveal' && phase !== 'playing')) return
    let done = false
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT_ORIGIN || typeof e.data !== 'string') return
      try {
        const m = JSON.parse(e.data) as { info?: { playerState?: number } }
        if (m.info?.playerState === 1) done = true
      } catch {
        // not the player's
      }
    }
    window.addEventListener('message', onMessage)
    const send = (msg: object) => frame.current?.contentWindow?.postMessage(JSON.stringify(msg), YT_ORIGIN)
    let tries = 0
    const id = window.setInterval(() => {
      if (done || ++tries > 20) return window.clearInterval(id)
      send({ event: 'listening', id: 'reel' })
      send({ event: 'command', func: 'playVideo', args: [] })
    }, 300)
    send({ event: 'command', func: 'playVideo', args: [] })
    return () => {
      window.clearInterval(id)
      window.removeEventListener('message', onMessage)
    }
  }, [phase, calm])

  const press = () => {
    if (phase === 'cover') {
      if (calm) setPhase('playing')
      else {
        setCount(3)
        setPhase('leader')
      }
    } else if (phase === 'leader') setPhase('reveal')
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

      <div className={`hrl__theatre${phase === 'leader' || phase === 'reveal' ? ' is-rolling' : ''}`}>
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
            {phase !== 'cover' && (
              <iframe
                ref={frame}
                className="hrl__player"
                src={aftermovieEmbed(aftermovie.youtubeId, calm)}
                title={label}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                onLoad={() => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'reel' }), YT_ORIGIN)}
              />
            )}
            {phase !== 'playing' && (
              <button type="button" className={`hrl__cover is-${phase}`} onClick={press} aria-label={phase === 'cover' ? `Play the ${label}` : 'Skip the countdown'}>
                <picture>
                  <source media="(min-width: 761px)" srcSet={cover.large} />
                  <img src={cover.small} alt="" width={1280} height={720} loading="lazy" decoding="async" />
                </picture>
                <span className="hrl__grain" aria-hidden />
                <span className="hrl__vignette" aria-hidden />
                <span className="hrl__caption" aria-hidden>
                  <b>{aftermovie.edition}</b> {aftermovie.tagline}
                </span>
                {phase === 'cover' ? (
                  <span className="hrl__play" aria-hidden>
                    <svg viewBox="0 0 24 24">
                      <path d="M8 5.5v13l11-6.5z" />
                    </svg>
                    <span>Play</span>
                  </span>
                ) : (
                  <>
                    <span className="hrl__leader" aria-hidden>
                      <span className="hrl__gate hrl__gate--l">
                        <i />
                      </span>
                      <span className="hrl__gate hrl__gate--r">
                        <i />
                      </span>
                      <span className="hrl__weave">
                        <span className="hrl__rings" />
                        <span key={count} className="hrl__tick">
                          <span className="hrl__sweep" />
                          <span className="hrl__count">{count}</span>
                          <span className="hrl__flash" />
                        </span>
                      </span>
                      <span className="hrl__scratches">
                        <i />
                        <i />
                        <i />
                      </span>
                      <span className="hrl__dust" />
                      <span className="hrl__slate">{SLATE}</span>
                    </span>
                    <span className="hrl__shock" aria-hidden />
                    <span className="hrl__whiteout" aria-hidden />
                  </>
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
