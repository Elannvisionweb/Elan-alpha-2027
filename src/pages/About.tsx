import Gallery from '../components/Gallery'
import ArtistMarquee from '../components/page/ArtistMarquee'
import BoothHero from '../components/page/BoothHero'
import Domains from '../components/page/Domains'
import PageBody from '../components/page/PageBody'
import Stats from '../components/page/Stats'
import { festHighlights } from '../data/fest'
import { aboutIntro, aboutText, socialCause, themeNote } from '../data/pages/about'
import './about.css'

/** Little line-drawn emblems for the three major cards. */
function Emblem({ kind }: { kind: 'star' | 'moon' | 'flame' }) {
  return (
    <svg className="tarot__emblem" viewBox="0 0 120 120" aria-hidden>
      <circle cx="60" cy="60" r="54" className="tarot__halo" />
      {kind === 'star' && (
        <>
          {Array.from({ length: 16 }, (_, i) => (
            <line key={i} x1="60" y1="60" x2={60 + Math.cos((i * Math.PI) / 8) * (i % 2 ? 30 : 46)} y2={60 + Math.sin((i * Math.PI) / 8) * (i % 2 ? 30 : 46)} />
          ))}
          <circle cx="60" cy="60" r="14" className="tarot__fill" />
        </>
      )}
      {kind === 'moon' && (
        <>
          <path d="M72 22 A40 40 0 1 0 72 98 A30 30 0 1 1 72 22Z" className="tarot__fill" />
          <path d="M86 40 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" />
        </>
      )}
      {kind === 'flame' && (
        <>
          <path d="M60 24 C74 44 80 54 72 70 C68 78 52 78 48 70 C42 58 50 50 54 40 C56 50 60 52 62 48 C64 42 62 34 60 24Z" className="tarot__fill" />
          <rect x="50" y="78" width="20" height="24" />
          <line x1="44" y1="102" x2="76" y2="102" />
        </>
      )}
    </svg>
  )
}

/**
 * About is the Seer's booth: the fest read as a fortune, three major cards turned
 * face-up on a dark cloth, the figures laid out beneath them as minor arcana,
 * then the company dealt as a hand.
 */
export default function About() {
  const cards = [
    { no: 'I', name: 'The Festival', kind: 'star' as const, title: 'Elan & nVision', body: [aboutText] },
    { no: 'II', name: 'The Theme', kind: 'moon' as const, title: themeNote.title, body: [themeNote.text] },
    { no: 'III', name: 'The Cause', kind: 'flame' as const, title: socialCause.title, body: socialCause.text },
  ]
  return (
    <div className="page page--about">
      <BoothHero intro={aboutIntro} banner={{ art: { src: '/assets/booths/magician.webp', w: 534, h: 900 }, top: 'The Seer', foot: 'Sees all · tells some', tone: 'uv' }} />
      <PageBody>
        <section className="cloth" aria-labelledby="spread-title">
          <div className="cloth__candle" aria-hidden />
          <div className="wrap">
            <header className="cloth__head">
              <p className="eyebrow" data-reveal="up">
                The Reading
              </p>
              <h2 id="spread-title" className="cloth__title display" data-reveal="chars">
                Three Cards, Face Up
              </h2>
              <p className="cloth__lede" data-reveal="up">
                What the fest was, what it has become this year, and what it keeps alight.
              </p>
            </header>
            <ol className="spread" data-reveal="stagger">
              {cards.map((c) => (
                <li key={c.no} className={`tarot tarot--${c.kind}`}>
                  <article className="tarot__face" aria-labelledby={`tarot-${c.no}`}>
                    <p className="tarot__no" aria-hidden>
                      {c.no}
                    </p>
                    <Emblem kind={c.kind} />
                    <h3 id={`tarot-${c.no}`} className="tarot__title">
                      {c.title}
                    </h3>
                    <div className="tarot__text">
                      {c.body.map((p) => (
                        <p key={p}>{p}</p>
                      ))}
                    </div>
                    <p className="tarot__name" aria-hidden>
                      {c.name}
                    </p>
                  </article>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="arcana" aria-labelledby="arcana-title">
          <div className="wrap">
            <header className="cloth__head">
              <p className="eyebrow" data-reveal="up">
                The Minor Arcana
              </p>
              <h2 id="arcana-title" className="cloth__title display" data-reveal="chars">
                The Fest in Figures
              </h2>
            </header>
            <Stats items={festHighlights} />
          </div>
        </section>

        <div className="about-deal">
          <Domains />
        </div>

        <ArtistMarquee />
        <Gallery />
      </PageBody>
    </div>
  )
}
