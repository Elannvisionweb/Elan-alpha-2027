import { useRef } from 'react'
import { fest } from '../data/fest'
import { nvisionx } from '../data/pages/nvisionx'
import { gsap, revealLines, revealStagger, useGSAP } from '../lib/motion'
import './homeinfo.css'

const STATS = [
  { value: '18th', label: 'edition' },
  { value: '40+', label: 'competitions' },
  { value: '50,000+', label: 'participants' },
  { value: '3', label: 'days' },
]

/**
 * Below the stage, what the four cards said, in full: about the fest, the theme (still sealed) and the fest's tech
 * summit, nVisionX. Type only, no pictures: the parchment panels echo the printed cards.
 */
export default function HomeInfo() {
  const root = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      q('.hinfo__title').forEach((el) => revealLines(el))
      revealStagger(q('.hinfo__about .hinfo__copy p'), q('.hinfo__about .hinfo__copy')[0], { y: 24 })
      revealStagger(q('.hinfo__stat'), q('.hinfo__stats')[0], { y: 30, stagger: 0.1 })
      revealStagger(q('.hinfo__seal-card'), q('.hinfo__theme')[0], { y: 50 })
      revealStagger(q('.hinfo__pillar'), q('.hinfo__pillars')[0], { y: 36, stagger: 0.12 })
      revealStagger(q('.hinfo__nvx-copy > *'), q('.hinfo__nvx-copy')[0], { y: 24 })
    },
    { scope: root },
  )

  return (
    <div ref={root} className="hinfo">
      <section id="about" className="hinfo__about" aria-labelledby="hinfo-about-title">
        <div className="wrap hinfo__about-grid">
          <article className="hinfo__paper">
            <p className="hinfo__kicker">About</p>
            <h2 id="hinfo-about-title" className="hinfo__title display">
              {fest.name}
            </h2>
            <div className="hinfo__copy">
              <p>
                {fest.name} is the annual techno-cultural festival of the Indian Institute of Technology Hyderabad, celebrating its 18th edition. It brings
                together technology, creativity and culture on one stage, offering students from across the country an opportunity to experience the best of
                college life.
              </p>
              <p>
                With over 40 technical and cultural competitions, exciting workshops and electrifying Pronites featuring acclaimed artists, the festival offers
                something for everyone. Drawing over 50,000 participants from across the country, {fest.name} celebrates technical excellence, artistic
                expression and the spirit of student life, all packed into three unforgettable days.
              </p>
            </div>
          </article>
          <ul className="hinfo__stats" aria-label="The fest in numbers">
            {STATS.map((s) => (
              <li key={s.label} className="hinfo__stat">
                <span className="hinfo__stat-value">{s.value}</span>
                <span className="hinfo__stat-label">{s.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="theme" className="hinfo__theme" aria-labelledby="hinfo-theme-title">
        <div className="wrap hinfo__theme-inner">
          <p className="eyebrow">{fest.year} · the theme</p>
          <h2 id="hinfo-theme-title" className="hinfo__title display">
            Theme
          </h2>
          <div className="hinfo__seal-card">
            <span className="hinfo__glint" aria-hidden />
            <span className="hinfo__seal" aria-hidden>
              <span>E&amp;N</span>
            </span>
            <p className="hinfo__seal-text">Reveal soon</p>
            <p className="hinfo__seal-note">The {fest.year} theme is still under wraps. Keep your eyes on the big top: it will be unveiled here first.</p>
          </div>
        </div>
      </section>

      <section id="nvisionx" className="hinfo__nvx" aria-labelledby="hinfo-nvx-title">
        <div className="wrap hinfo__nvx-grid">
          <div className="hinfo__nvx-copy">
            <p className="eyebrow">
              {nvisionx.kind} · {nvisionx.theme}
            </p>
            <h2 id="hinfo-nvx-title" className="hinfo__title display">
              What is nVisionX?
            </h2>
            <p className="hinfo__lead">{nvisionx.lead}</p>
            <p className="hinfo__body">{nvisionx.body}</p>
            <div className="hinfo__ctas">
              <a className="btn" href={nvisionx.url} target="_blank" rel="noreferrer">
                Visit nVisionX ↗
              </a>
              <a className="btn btn--ghost" href={nvisionx.registerUrl} target="_blank" rel="noreferrer">
                Register as a delegate ↗
              </a>
            </div>
          </div>
          <ul className="hinfo__pillars">
            {nvisionx.pillars.map((p) => (
              <li key={p.title} className="hinfo__pillar">
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  )
}
