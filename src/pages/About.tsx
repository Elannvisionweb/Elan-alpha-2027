import Gallery from '../components/Gallery'
import ArtistMarquee from '../components/page/ArtistMarquee'
import Domains from '../components/page/Domains'
import { Ornament, SectionHead } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import PageHero from '../components/page/PageHero'
import Stats from '../components/page/Stats'
import WordReveal from '../components/page/WordReveal'
import { festHighlights } from '../data/fest'
import { aboutIntro, aboutText, socialCause, themeNote } from '../data/pages/about'

export default function About() {
  return (
    <div className="page page--about">
      <PageHero intro={aboutIntro} />
      <PageBody>
        {/* the fest in one paragraph, lit word by word */}
        <section className="page-section statement" aria-label="About the fest">
          <div className="wrap">
            <WordReveal text={aboutText} className="statement__text" />
          </div>
        </section>

        <section className="page-section page-section--paper" aria-labelledby="stats-title">
          <div className="wrap">
            <SectionHead id="stats-title" eyebrow="By the Numbers" title="The Fest in Figures" align="center" />
            <Stats items={festHighlights} />
          </div>
        </section>

        <Domains />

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

        <ArtistMarquee />

        {/* told plainly: this one is not part of the act */}
        <section className="page-section page-section--paper cause" aria-labelledby="cause-title">
          <div className="wrap cause__grid">
            <SectionHead id="cause-title" eyebrow="Beyond the Stage" title={socialCause.title} />
            <div className="cause__text">
              {socialCause.text.map((p) => (
                <p key={p} data-reveal="lines">
                  {p}
                </p>
              ))}
            </div>
          </div>
        </section>

        <Gallery />
      </PageBody>
    </div>
  )
}
