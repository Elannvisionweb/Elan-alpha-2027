import { useRef } from 'react'
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin'
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin'
import { fest } from '../data/fest'
import { CARD_BACK, showCards } from '../data/pages/show'
import { nvisionx } from '../data/pages/nvisionx'
import { isCoarsePointer, prefersReducedMotion } from '../lib/device'
import { gsap, revealChars, revealLines, useGSAP } from '../lib/motion'
import { Link } from '../lib/router'
import { countUp } from './page/Stats'
import Aftermovie from './Aftermovie'
import './homeinfo.css'

gsap.registerPlugin(DrawSVGPlugin, ScrambleTextPlugin)

const STATS = [
  { value: '18', suffix: 'th', label: 'edition' },
  { value: '40+', label: 'competitions' },
  { value: '50,000+', label: 'participants' },
  { value: '3', label: 'days' },
]

const ABOUT = [
  `${fest.name} is the annual techno-cultural festival of the Indian Institute of Technology Hyderabad, celebrating its 18th edition. It brings together technology, creativity and culture on one stage, offering students from across the country an opportunity to experience the best of college life.`,
  `With over 40 technical and cultural competitions, exciting workshops and electrifying Pronites featuring acclaimed artists, the festival offers something for everyone. Drawing over 50,000 participants from across the country, ${fest.name} celebrates technical excellence, artistic expression and the spirit of student life, all packed into three unforgettable days.`,
]

const half = (src: string) => src.replace(/\.webp$/, '-half.webp')
/** a card picture: the half-size file on phones, the full one where the card is shown large */
const cardSrc = (src: string) => ({ src, srcSet: `${half(src)} 671w, ${src} 1342w` })

/** where each card of the hand ends up: spread like a magician's fan */
const FAN = [
  { x: -56, y: 10, r: -19 },
  { x: -19, y: 0, r: -6 },
  { x: 19, y: 0, r: 6 },
  { x: 56, y: 10, r: 19 },
]

/**
 * Below the stage, what the four cards said, as three scenes of the show (with last year's aftermovie after the first):
 *  - About: the hand of cards rises from the deck as you scroll, fans out and turns face up one by one, while the
 *    proclamation lights up word by word beside it and the numbers roll up.
 *  - Theme: the sealed card drops from the flies under a swaying follow-spot and spins to a stop; it tilts toward the
 *    pointer. "Reveal soon" flickers like marquee bulbs.
 *  - nVisionX: the title scrambles into place, orbit lines draw themselves, the three tickets are dealt onto the table
 *    and the summit's name drifts behind in outline.
 * Everything that moves is a transform or an opacity, and the long scenes use CSS sticky (no pin spacers), so it
 * stays smooth on phones. Reduced motion shows the finished state.
 */
export default function HomeInfo() {
  const root = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      const reduce = prefersReducedMotion()
      q<HTMLElement>('.hab__stat-value').forEach((el) => countUp(el, el.dataset.value ?? ''))
      if (reduce) return

      revealChars(q('.hab__title')[0])
      revealChars(q('.hth__title')[0])
      revealLines(q('.hth__note')[0], { delay: 0.2 })
      revealLines(q('.hnx__lead')[0])
      revealLines(q('.hnx__body')[0], { delay: 0.1 })

      const mm = gsap.matchMedia()

      // ── about: the hand of cards ──
      mm.add({ wide: '(min-width: 1024px)', narrow: '(max-width: 1023px)' }, (ctx) => {
        const wide = ctx.conditions?.wide
        const cards = q<HTMLElement>('.hcard')
        const flips = q<HTMLElement>('.hcard__flip')
        const section = q('.hab')[0]
        gsap.set(cards, { xPercent: -50, yPercent: -50 })
        const tl = gsap.timeline({
          defaults: { ease: 'power2.inOut' },
          scrollTrigger: wide
            ? { trigger: section, start: 'top top', end: 'bottom bottom', scrub: 0.8 }
            : { trigger: q('.hab__deck')[0], start: 'top 78%', toggleActions: 'play none none none' },
        })
        tl.fromTo(cards, { y: 160, rotation: (i) => -8 + i * 3, scale: 0.82, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.5, stagger: 0.06 })
        tl.to(cards, { x: (i) => `${FAN[i].x}%`, y: (i) => `${FAN[i].y}%`, rotation: (i) => FAN[i].r, duration: 0.7, stagger: 0.04 }, '>-0.05')
        tl.fromTo(flips, { rotationY: 180 }, { rotationY: 0, duration: 0.6, stagger: 0.22, ease: 'back.out(1.4)' }, '<0.25')
        if (!wide) tl.duration(2.4)
        // the proclamation lights up word by word through the same stretch of scroll
        gsap.fromTo(
          q('.hab__copy span'),
          { opacity: 0.16 },
          { opacity: 1, stagger: 0.05, ease: 'none', scrollTrigger: wide ? { trigger: section, start: 'top top', end: 'center center', scrub: 0.6 } : { trigger: q('.hab__copy')[0], start: 'top 85%', end: 'bottom 60%', scrub: 0.6 } },
        )
        gsap.to(q('.hab__ring'), { rotation: 140, ease: 'none', scrollTrigger: { trigger: section, start: 'top bottom', end: 'bottom top', scrub: true } })
      })

      // ── theme: the sealed card drops in and spins to rest ──
      const themeCard = q<HTMLElement>('.hth__card')[0]
      gsap
        .timeline({ scrollTrigger: { trigger: q('.hth')[0], start: 'top 65%', once: true } })
        .fromTo(q('.hth__beam'), { autoAlpha: 0 }, { keyframes: { autoAlpha: [0, 0.7, 0.15, 1, 0.5, 1] }, duration: 0.9, ease: 'none' }, 0)
        .fromTo(themeCard, { y: -520, rotationY: 900, rotationZ: -24, autoAlpha: 0 }, { y: 0, rotationY: 0, rotationZ: 0, autoAlpha: 1, duration: 1.7, ease: 'power4.out' }, 0.15)
        .fromTo(q('.hth__shadow'), { scale: 0.3, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 1.4, ease: 'power3.out' }, 0.4)
        .fromTo(q('.hth__bulbs > span'), { autoAlpha: 0, yPercent: 40 }, { autoAlpha: 1, yPercent: 0, duration: 0.5, stagger: 0.05, ease: 'back.out(2)' }, 0.9)
      // the card leans toward the pointer (only with a real mouse)
      if (!isCoarsePointer()) {
        const tilt = q<HTMLElement>('.hth__tilt')[0]
        const glare = q<HTMLElement>('.hth__glare')[0]
        const rx = gsap.quickTo(tilt, 'rotationX', { duration: 0.6, ease: 'power3.out' })
        const ry = gsap.quickTo(tilt, 'rotationY', { duration: 0.6, ease: 'power3.out' })
        const gx = gsap.quickTo(glare, 'xPercent', { duration: 0.6, ease: 'power3.out' })
        const scene = q<HTMLElement>('.hth')[0]
        const move = (e: PointerEvent) => {
          const b = scene.getBoundingClientRect()
          const nx = (e.clientX - b.left) / b.width - 0.5
          const ny = (e.clientY - b.top) / b.height - 0.5
          ry(nx * 26)
          rx(-ny * 18)
          gx(nx * 90)
        }
        const leave = () => {
          rx(0)
          ry(0)
          gx(0)
        }
        scene.addEventListener('pointermove', move)
        scene.addEventListener('pointerleave', leave)
        mm.add('all', () => () => {
          scene.removeEventListener('pointermove', move)
          scene.removeEventListener('pointerleave', leave)
        })
      }

      // ── nVisionX: the summit ──
      const nx = q('.hnx')[0]
      const title = q<HTMLElement>('.hnx__title')[0]
      gsap.to(title, { duration: 1.6, scrambleText: { text: title.dataset.text ?? '', chars: 'XNV01AI', revealDelay: 0.3, speed: 0.6 }, scrollTrigger: { trigger: title, start: 'top 85%', once: true } })
      gsap.fromTo(q('.hnx__orbit circle, .hnx__orbit path'), { drawSVG: '0%' }, { drawSVG: '100%', ease: 'none', stagger: 0.08, scrollTrigger: { trigger: nx, start: 'top 80%', end: 'center center', scrub: 0.8 } })
      gsap.fromTo(q('.hnx__node'), { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, stagger: 0.06, ease: 'back.out(3)', scrollTrigger: { trigger: nx, start: 'top 55%', once: true } })
      gsap.fromTo(
        q('.hnx__ticket'),
        { x: -260, y: 140, rotation: -28, autoAlpha: 0 },
        { x: 0, y: 0, rotation: (i) => [-2.5, 1.8, -1.2][i] ?? 0, autoAlpha: 1, duration: 1, stagger: 0.16, ease: 'power3.out', scrollTrigger: { trigger: q('.hnx__tickets')[0], start: 'top 80%', once: true } },
      )
      gsap.fromTo(q('.hnx__ghost'), { xPercent: 0 }, { xPercent: -35, ease: 'none', scrollTrigger: { trigger: nx, start: 'top bottom', end: 'bottom top', scrub: true } })
      gsap.fromTo(q('.hnx__ctas > *'), { y: 30, autoAlpha: 0 }, { y: 0, autoAlpha: 1, stagger: 0.12, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: q('.hnx__ctas')[0], start: 'top 90%', once: true } })
    },
    { scope: root },
  )

  return (
    <div ref={root} className="hinfo">
      {/* ───── about ───── */}
      <section id="about" className="hab" aria-labelledby="hab-title">
        <div className="hab__stage">
          <svg className="hab__ring" viewBox="0 0 600 600" aria-hidden>
            <circle cx="300" cy="300" r="290" />
            <circle cx="300" cy="300" r="246" />
            {Array.from({ length: 60 }, (_, i) => (
              <line key={i} x1="300" y1="10" x2="300" y2={i % 5 ? 28 : 52} transform={`rotate(${i * 6} 300 300)`} />
            ))}
          </svg>
          <div className="hab__dust" aria-hidden>
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-i * 1.3}s`, animationDuration: `${11 + (i % 5) * 2}s` }} />
            ))}
          </div>
          <div className="wrap hab__grid">
            <div className="hab__text">
              <p className="eyebrow">About the fest</p>
              <h2 id="hab-title" className="hab__title display">
                {fest.name}
              </h2>
              <div className="hab__copy">
                {ABOUT.map((para, pi) => (
                  <p key={pi} aria-label={para}>
                    {para.split(' ').map((w, i) => (
                      <span key={i} aria-hidden>
                        {w}{' '}
                      </span>
                    ))}
                  </p>
                ))}
              </div>
              <ul className="hab__stats" aria-label="The fest in numbers">
                {STATS.map((s) => (
                  <li key={s.label} className="hab__stat">
                    <span className="hab__stat-num">
                      <span className="hab__stat-value" data-value={s.value}>
                        {s.value}
                      </span>
                      {s.suffix && <span className="hab__stat-suffix">{s.suffix}</span>}
                    </span>
                    <span className="hab__stat-label">{s.label}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="hab__deck" aria-label="The four cards of the show">
              {showCards.map((c) => {
                const face = (
                  <span className="hcard__lift">
                    <span className="hcard__flip">
                      <img className="hcard__front" {...cardSrc(c.face)} sizes="(max-width: 1023px) 40vw, 300px" alt={c.title} loading="lazy" decoding="async" width={1342} height={1803} />
                      <img className="hcard__back" {...cardSrc(CARD_BACK)} sizes="(max-width: 1023px) 40vw, 300px" alt="" loading="lazy" decoding="async" width={1342} height={1803} />
                    </span>
                  </span>
                )
                return c.cta ? (
                  <Link key={c.performer} to={c.cta.href} className="hcard" aria-label={c.cta.label}>
                    {face}
                  </Link>
                ) : (
                  <div key={c.performer} className="hcard">
                    {face}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ───── the aftermovie: last edition on film ───── */}
      <Aftermovie />

      {/* ───── theme ───── */}
      <section id="theme" className="hth" aria-labelledby="hth-title">
        <div className="hth__beam" aria-hidden />
        <div className="wrap hth__grid">
          <div className="hth__stagearea">
            <div className="hth__shadow" aria-hidden />
            <div className="hth__card">
              <div className="hth__tilt">
                <div className="hth__float">
                  <img {...cardSrc(showCards[1].face)} sizes="(max-width: 1023px) 70vw, 380px" alt="The theme card: theme reveal soon" loading="lazy" decoding="async" width={1342} height={1803} />
                  <span className="hth__glare" aria-hidden />
                </div>
              </div>
            </div>
          </div>
          <div className="hth__text">
            <p className="eyebrow">{fest.year} · the theme</p>
            <h2 id="hth-title" className="hth__title display">
              The theme
            </h2>
            <p className="hth__bulbs" aria-label="Reveal soon">
              {'Reveal soon'.split('').map((ch, i) => (
                <span key={i} aria-hidden style={{ animationDelay: `${(i * 0.37) % 2.2}s` }}>
                  {ch === ' ' ? '\u00a0' : ch}
                </span>
              ))}
            </p>
            <p className="hth__note">
              The {fest.year} theme is sealed inside this card. When the house lights dim for the reveal, it will be unveiled here first.
            </p>
          </div>
        </div>
      </section>

      {/* ───── nVisionX ───── */}
      <section id="nvisionx" className="hnx" aria-labelledby="hnx-title">
        <p className="hnx__ghost" aria-hidden>
          {`${nvisionx.name} · ${nvisionx.theme} · `.repeat(3)}
        </p>
        <svg className="hnx__orbit" viewBox="0 0 600 600" aria-hidden>
          <g className="hnx__spin">
            <circle cx="300" cy="300" r="270" />
            <circle cx="300" cy="300" r="200" />
            <circle cx="300" cy="300" r="128" />
            <path d="M300 30 L300 172 M570 300 L428 300 M300 570 L300 428 M30 300 L172 300" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => {
              const r = i % 2 ? 200 : 270
              const x = 300 + r * Math.sin((a * Math.PI) / 180)
              const y = 300 - r * Math.cos((a * Math.PI) / 180)
              return <circle key={a} className="hnx__node" cx={x} cy={y} r={i % 2 ? 6 : 9} />
            })}
          </g>
        </svg>
        <div className="wrap hnx__grid">
          <div className="hnx__copy">
            <p className="eyebrow">
              {nvisionx.kind} · {nvisionx.theme}
            </p>
            <h2 id="hnx-title" className="hnx__title display" data-text="What is nVisionX?" aria-label="What is nVisionX?">
              What is nVisionX?
            </h2>
            <p className="hnx__lead">{nvisionx.lead}</p>
            <p className="hnx__body">{nvisionx.body}</p>
            <div className="hnx__ctas">
              <a className="btn" href={nvisionx.url} target="_blank" rel="noreferrer">
                Visit nVisionX ↗
              </a>
              <a className="btn btn--ghost" href={nvisionx.registerUrl} target="_blank" rel="noreferrer">
                Register as a delegate ↗
              </a>
            </div>
          </div>
          <ul className="hnx__tickets">
            {nvisionx.pillars.map((p) => (
              <li key={p.title} className="hnx__ticket">
                <div className="hnx__ticket-inner">
                  <span className="hnx__stub" aria-hidden>
                    nVisionX ’27
                  </span>
                  <div>
                    <h3>{p.title}</h3>
                    <p>{p.text}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}
