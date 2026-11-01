import { artistsIntro, pastArtists } from '../../data/fest'
import { SectionHead } from './Ornament'

const half = Math.ceil(pastArtists.length / 2)
const ROWS = [pastArtists.slice(0, half), pastArtists.slice(half)]

/** Everyone who has played the fest, sliding past on two opposed rows like a lit marquee. */
export default function ArtistMarquee() {
  return (
    <section className="page-section amq" aria-labelledby="artists-title">
      <div className="wrap">
        <SectionHead id="artists-title" eyebrow="Stage Legacy" title="Artists Who Have Graced Our Stage" lede={artistsIntro} align="center" />
      </div>
      <ul className="sr-only">
        {pastArtists.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
      <div className="amq__rows" aria-hidden>
        {ROWS.map((row, r) => (
          <div key={r} className={`amq__row ${r ? 'is-back' : ''}`}>
            {[0, 1].map((copy) => (
              <div key={copy} className="amq__set">
                {row.map((a) => (
                  <span key={a}>
                    {a} <i>✦</i>
                  </span>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
