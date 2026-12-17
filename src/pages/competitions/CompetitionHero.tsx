import { useRef, type MouseEvent } from 'react'
import { competitions, competitionsPage as P, lakhs } from '../../data/pages/competitions'
import { gsap, SplitText, useGSAP } from '../../lib/motion'
import { totalPrize } from './model'
import { MQ, type Conditions } from './motion'

/** the entrance plays once per visit; coming back to the page shows the heading at rest */
let introPlayed = false

// three photos with different energy for the collage: a crew, a voice, a runway
const PICK = ['breakfree', 'campus-idol', 'glitz-and-glamour']
const collage = [...PICK.map((id) => competitions.find((c) => c.id === id && c.image)), ...competitions.filter((c) => c.image && !PICK.includes(c.id))]
  .filter((c) => c !== undefined)
  .slice(0, 3)

const color = (el: Element, name: string) => getComputedStyle(el).getPropertyValue(name).trim() || '#fff'

/**
 * Scene 1. The heading builds letter by letter out of clipped lines, a light
 * passes across its last line, the photo collage opens from below; scrolling
 * lifts the heading away, swells the collage and surfaces the second line.
 */
export default function CompetitionHero({ onJump }: { onJump: (id: 'stages' | 'discover', e: MouseEvent) => void }) {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const sec = root.current!
      const q = (s: string) => [...sec.querySelectorAll<HTMLElement>(s)]
      const mm = gsap.matchMedia()
      mm.add(MQ, (ctx) => {
        const { reduce, fine, desk } = ctx.conditions as Conditions
        if (reduce) return
        const split = SplitText.create(q('.chero__line'), { type: 'words,chars', charsClass: 'chero__ch' })
        const second = SplitText.create(q('.chero__second'), { type: 'words', wordsClass: 'chero__sw' })
        const frames = q('.chero__frame')
        const imgs = q('.chero__frame img')
        const sweep = q('.chero__line--sweep .chero__ch')

        if (!introPlayed) {
          introPlayed = true
          const lit = color(sec, '--light-core')
          const halo = color(sec, '--light-halo')
          const bone = color(sec, '--bone')
          gsap
            .timeline({ delay: 0.12 })
            .from(q('.chero__label'), { y: 14, autoAlpha: 0, duration: 0.8, ease: 'expo.out' }, 0)
            .from(split.chars, { yPercent: 118, duration: 1.05, ease: 'expo.out', stagger: 0.024 }, 0.08)
            .fromTo(frames, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.25, ease: 'power3.inOut', stagger: 0.12, clearProps: 'clipPath' }, 0.2)
            .from(imgs, { scale: 1.3, duration: 1.8, ease: 'expo.out', stagger: 0.12, clearProps: 'scale' }, 0.2)
            .from(q('.chero__sub, .chero__facts, .chero__cta > *, .chero__cue'), { y: 20, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.07 }, 0.7)
            // the light sweep: each letter of the last line catches it in turn
            .to(
              sweep,
              {
                keyframes: [
                  { color: lit, textShadow: `0 0 0.4em ${halo}`, duration: 0.28, ease: 'power2.out' },
                  { color: bone, textShadow: `0 0 0em ${halo}`, duration: 0.6, ease: 'power2.inOut' },
                ],
                stagger: 0.045,
                clearProps: 'color,textShadow',
              },
              1.05,
            )
        }

        // scrolling out: the heading lifts and dims, the collage swells, the second line rises
        const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: sec, start: 'top top', end: 'bottom top', scrub: true } })
        tl.to(q('.chero__inner'), { yPercent: -14, autoAlpha: 0.15 }, 0).to(q('.chero__collage'), { scale: 1.08, yPercent: 6 }, 0)
        if (desk) frames.forEach((f, i) => tl.to(f, { yPercent: [-10, 8, -20][i] ?? 0 }, 0))
        tl.fromTo(second.words, { yPercent: 70, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, stagger: 0.05, duration: 0.3 }, 0.12)

        // the scroll cue stops moving once the hero is gone
        gsap.timeline({ scrollTrigger: { trigger: sec, start: 'bottom 40%', toggleClass: { targets: sec, className: 'is-past' } } })

        let off = () => {}
        if (fine) {
          const box = q('.chero__collage')[0]
          const x = gsap.quickTo(box, 'x', { duration: 1.2, ease: 'power3' })
          const y = gsap.quickTo(box, 'y', { duration: 1.2, ease: 'power3' })
          const move = (e: PointerEvent) => {
            x((e.clientX / innerWidth - 0.5) * -22)
            y((e.clientY / innerHeight - 0.5) * -14)
          }
          sec.addEventListener('pointermove', move)
          off = () => sec.removeEventListener('pointermove', move)
        }
        return () => {
          off()
          split.revert()
          second.revert()
        }
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  const [label, ...lines] = P.hero
  return (
    <section className="chero" ref={root} aria-labelledby="page-title">
      <div className="chero__bg" aria-hidden>
        <div className="chero__glow" />
        <div className="chero__collage">
          {collage.map((c, i) => (
            <figure key={c.id} className={`chero__frame chero__frame--${i}`}>
              <img src={c.image!.src} alt="" width={c.image!.w} height={c.image!.h} style={c.image!.pos ? { objectPosition: c.image!.pos } : undefined} loading="eager" decoding="async" fetchPriority={i === 0 ? 'high' : 'auto'} draggable={false} />
              <figcaption>{c.title}</figcaption>
            </figure>
          ))}
        </div>
      </div>

      <div className="wrap chero__inner">
        <p className="chero__label">
          <span className="chero__pulse" aria-hidden />
          Elan &amp; nVision 2027 · {P.venue}
        </p>
        <h1 id="page-title" className="chero__title">
          <span className="chero__line chero__line--label">{label}</span>{' '}
          {lines.map((l, i) => (
            <span key={l}>
              {i > 0 && ' '}
              <span className={`chero__line${i === lines.length - 1 ? ' chero__line--sweep' : ''}`}>{l}</span>
            </span>
          ))}
        </h1>
        <p className="chero__sub">{P.tagline}</p>
        <p className="chero__facts">
          <span>
            <b>{competitions.length}</b> competitions open
          </span>
          <span>
            <b>₹{lakhs(totalPrize)} lakh</b> in prizes
          </span>
          <span>{P.dates}</span>
        </p>
        <div className="chero__cta">
          <span className="cmag" data-magnetic>
            <a className="btn" href="#stages" onClick={(e) => onJump('stages', e)}>
              Explore categories
            </a>
          </span>
          <span className="cmag" data-magnetic>
            <a className="btn btn--ghost" href="#discover" onClick={(e) => onJump('discover', e)}>
              Search all {competitions.length}
            </a>
          </span>
        </div>
      </div>

      <p className="chero__second wrap">{P.title.join(' ')}</p>
      <div className="chero__cue" aria-hidden>
        <span />
      </div>
    </section>
  )
}
