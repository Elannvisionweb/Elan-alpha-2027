import CategoryIcon from '../components/CategoryIcon'
import Gallery from '../components/Gallery'
import { Ornament, SectionHead, Tba } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import { isTba } from '../data/fest'
import { aboutIntro, aboutStatement, history, pillars, stats, themeNote, vision } from '../data/pages/about'

export default function About() {
  return (
    <div className="page page--about">
      <PageHero intro={aboutIntro} />
      <PageBody>
        {/* statement: oversized editorial lines */}
        <section className="page-section statement" aria-label={aboutStatement.kicker}>
          <div className="wrap statement__grid">
            <p className="eyebrow" data-reveal="up">
              {aboutStatement.kicker}
            </p>
            <div className="statement__lines">
              {aboutStatement.lines.map((l, i) => (
                <p key={i} className={`statement__line ${i === aboutStatement.lines.length - 1 ? 'is-last' : ''}`} data-reveal="lines">
                  {l}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* the four rings */}
        <section className="page-section page-section--paper" aria-labelledby="pillars-title">
          <div className="wrap">
            <SectionHead id="pillars-title" eyebrow="Four Rings" title="One Big Top" lede="A techno-cultural fest: the stage and the lab share one tent." />
            <ul className="pillars" data-reveal="stagger">
              {pillars.map((p) => (
                <li key={p.title} className="pillar">
                  <span className="pillar__no">{p.no}</span>
                  <CategoryIcon id={p.icon} className="pillar__icon" />
                  <h3 className="pillar__title">{p.title}</h3>
                  <p className="pillar__text">{p.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* this edition's theme */}
        <section className="page-section theme" aria-labelledby="theme-title">
          <div className="wrap theme__grid">
            <figure className="theme__art" data-reveal="mask">
              <img src="/assets/stage-collage.webp" alt="Vintage collage: red velvet curtains, a sunburst, a crescent moon and “time to shine”" width={1488} height={832} loading="lazy" />
            </figure>
            <div className="theme__copy">
              <p className="eyebrow" data-reveal="up">
                The Theme
              </p>
              <h2 id="theme-title" className="shead__title display" data-reveal="chars">
                {themeNote.title}
              </h2>
              <Ornament className="theme__orn" />
              <p className="theme__text" data-reveal="lines">
                {themeNote.text}
              </p>
            </div>
            <img className="theme__float" src="/assets/collage-birds.webp" alt="" aria-hidden width={480} height={380} loading="lazy" data-parallax="30" />
          </div>
        </section>

        {/* headline numbers */}
        <section className="page-section page-section--paper" aria-labelledby="stats-title">
          <div className="wrap">
            <SectionHead id="stats-title" eyebrow="By the Numbers" title="The Fest in Figures" align="center" />
            <dl className="stats" data-reveal="stagger">
              {stats.map((s) => (
                <div key={s.label} className="stat">
                  <dt>{s.label}</dt>
                  <dd>{isTba(s.value) ? <Tba /> : <span className="stat__value display">{s.value}</span>}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* past editions */}
        <section className="page-section" aria-labelledby="history-title">
          <div className="wrap">
            <SectionHead id="history-title" eyebrow="Past Editions" title="The Show So Far" lede="Previous themes and highlights will be added here." />
            <ol className="timeline">
              <i className="timeline__rule" aria-hidden data-reveal="draw" />
              {history.map((h, i) => (
                <li key={i} className="timeline__item" data-reveal="up">
                  <span className="timeline__year">{isTba(h.year) ? <Tba label="Year TBA" /> : h.year}</span>
                  <h3 className="timeline__title">{h.title}</h3>
                  <p className="timeline__text">{h.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* vision */}
        <section className="page-section vision" aria-label="Our vision">
          <div className="wrap vision__inner">
            <span className="vision__mark display" aria-hidden>
              “
            </span>
            <blockquote>
              <p className="vision__quote" data-reveal="lines">
                {vision.quote}
              </p>
              <footer className="vision__by script">— {vision.by}</footer>
            </blockquote>
            <Tba label="Vision statement to be added" />
          </div>
        </section>

        <Gallery />
      </PageBody>
    </div>
  )
}
