import { useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import Faq from '../components/page/Faq'
import { caApplyUrl, caCall, caContactNote, caContacts, caFaqs, caHero, caRewards, caRoles, caRules, caSteps, caTel, caWhy, type RewardIcon } from '../data/pages/caProgram'
import { scrollToTarget, useGSAP } from '../lib/motion'
import { setupCaMotion } from './caProgramMotion'
import '../components/page/page.css'
import './caProgram.css'

const PIPS = ['♠', '♥', '♣', '♦']

function jump(e: MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault()
  scrollToTarget(`#${id}`, -40)
  history.replaceState(null, '', `#${id}`)
}

/** "Claim your act": the form when the team has shared it, otherwise a ticket that says it opens soon */
function Claim({ className = '' }: { className?: string }) {
  if (caApplyUrl)
    return (
      <a className={`btn btn--gold ticket-btn ${className}`} href={caApplyUrl} target="_blank" rel="noreferrer">
        {caHero.cta} <span aria-hidden>↗</span>
      </a>
    )
  return (
    <span className={`btn btn--gold ticket-btn is-soon ${className}`} aria-disabled="true">
      {caHero.cta} <small>· form opens soon</small>
    </span>
  )
}

/**
 * The Campus Ambassador Program: the Ringmaster's call.
 *
 * A dark tent lit by one spotlight. Down the page: the Ringmaster on a turning
 * sunburst, the call (lit word by word), why join (four admit-one tickets), your
 * script, how the game works (a gold track a spotlight runs along), the spoils
 * (gilded medallions), the rules of the ring (a house-rules board), questions,
 * the people to call and a last call. Motion is in caProgramMotion.ts.
 */
export default function CaProgram() {
  const root = useRef<HTMLDivElement>(null)
  useGSAP(() => setupCaMotion(root.current!), { scope: root })

  return (
    <div className="page page--ca" ref={root}>
      <Veil />
      <Hero />
      <Band />
      <Call />
      <Why />
      <Divider pip={1} />
      <Script />
      <Game />
      <Divider pip={3} />
      <Spoils />
      <Rules />
      <section className="cafaq" id="faq" aria-labelledby="cafaq-title">
        <div className="wrap faq-wrap">
          <Head id="cafaq-title" kicker="Questions" title="Before You Audition" />
          <Faq items={caFaqs} />
        </div>
      </section>
      <Contacts />
      <Closing />
    </div>
  )
}

function Head({ id, kicker, title, lede, center }: { id: string; kicker: string; title: string; lede?: string; center?: boolean }) {
  return (
    <header className={`cahead ${center ? 'is-center' : ''}`}>
      <p className="cahead__kicker">{kicker}</p>
      <h2 id={id} className="cahead__title display">
        {title}
      </h2>
      {lede && <p className="cahead__lede">{lede}</p>}
    </header>
  )
}

/* ───────────── the living tent behind the page ───────────── */

/** cards drifting down through the dark: [left %, size px, seconds, delay s, suit] — fixed, so no shuffle on re-render */
const FALL: [number, number, number, number, number][] = [
  [4, 34, 26, 0, 0],
  [13, 24, 34, 9, 1],
  [22, 40, 30, 17, 2],
  [31, 22, 38, 4, 3],
  [44, 30, 28, 21, 0],
  [53, 26, 36, 12, 1],
  [62, 38, 31, 2, 2],
  [71, 22, 40, 25, 3],
  [79, 32, 27, 14, 0],
  [88, 26, 35, 6, 1],
  [95, 36, 29, 19, 2],
  [38, 20, 42, 30, 3],
]

function Veil() {
  return (
    <div className="caveil" aria-hidden>
      <div className="caveil__light" />
      <div className="caveil__beam caveil__beam--l" />
      <div className="caveil__beam caveil__beam--r" />
      <div className="caveil__cards">
        {FALL.map(([x, size, dur, delay, suit], i) => (
          <span key={i} className={`cafall ${suit % 2 ? 'is-red' : ''}`} style={{ '--x': `${x}%`, '--s': `${size}px`, '--d': `${dur}s`, '--w': `-${delay}s` } as CSSProperties}>
            <i>{PIPS[suit]}</i>
          </span>
        ))}
      </div>
      {/* a soft spotlight that follows the cursor (fine pointers, caProgramMotion.ts) */}
      <div className="caveil__follow" />
    </div>
  )
}

/** a marquee band across the page: the call, over and over */
function Band() {
  const words = ['Step right up', 'Claim your act', 'Become the ringmaster', 'Rule the leaderboard', 'Bring your campus']
  const run = (
    <span className="caband__run">
      {words.map((w, i) => (
        <span key={w}>
          {w} <b aria-hidden>{PIPS[i % 4]}</b>{' '}
        </span>
      ))}
    </span>
  )
  return (
    <div className="caband" aria-hidden>
      <div className="caband__track">
        {run}
        {run}
      </div>
    </div>
  )
}

/** a gilt rule with a suit at its heart, drawn in as it scrolls into view */
function Divider({ pip = 0 }: { pip?: number }) {
  return (
    <div className="cadivider" aria-hidden>
      <span className="cadivider__line" />
      <span className="cadivider__pip">{PIPS[pip]}</span>
      <span className="cadivider__line" />
    </div>
  )
}

/* ───────────── the Ringmaster on a turning sunburst ───────────── */

function Hero() {
  return (
    <section className="cahero" aria-labelledby="page-title">
      <div className="wrap cahero__grid">
        <div className="cahero__text">
          <p className="cahero__eyebrow">{caHero.eyebrow}</p>
          <h1 id="page-title" className="cahero__title display">
            {caHero.title}
          </h1>
          <p className="cahero__script">{caHero.script}</p>
          <div className="cahero__cta">
            <Claim />
            <a className="cahero__alt" href="#game" onClick={(e) => jump(e, 'game')}>
              How it works <span aria-hidden>↓</span>
            </a>
          </div>
        </div>
        <figure className="cahero__stage" aria-hidden>
          <div className="cahero__burstwrap">
            <div className="cahero__burst" />
          </div>
          <div className="cahero__spot" />
          <div className="cahero__motes">
            {Array.from({ length: 14 }, (_, i) => (
              <i key={i} style={{ '--x': `${8 + ((i * 37) % 84)}%`, '--d': `${7 + (i % 5) * 1.6}s`, '--w': `-${(i * 1.3) % 9}s`, '--z': `${2 + (i % 3)}px` } as CSSProperties} />
            ))}
          </div>
          <div className="cahero__figure">
            <img className="cahero__ringmaster" src="/assets/booths/ringmaster.webp" alt="" width={487} height={900} decoding="async" fetchPriority="high" />
          </div>
          {/* the cards he throws when the lights come up */}
          <div className="cahero__fling">
            {PIPS.concat(PIPS.slice(0, 2)).map((p, i) => (
              <span key={i} className={`caflung ${i % 2 ? 'is-red' : ''}`}>
                <i>{p}</i>
              </span>
            ))}
          </div>
          <div className="cahero__floor" />
        </figure>
      </div>
      <p className="cahero__cue" aria-hidden>
        <span /> scroll
      </p>
    </section>
  )
}

/* ───────────── the call, lit as you read ───────────── */

function Call() {
  return (
    <section className="cacall" aria-labelledby="cacall-title">
      <div className="wrap cacall__inner">
        <p className="cahead__kicker" id="cacall-title">
          What is the Campus Ambassador Program?
        </p>
        <p className="cacall__text">
          {caCall.split(' ').map((w, i) => (
            <span key={i} className="cacall__word">
              {w}{' '}
            </span>
          ))}
        </p>
      </div>
    </section>
  )
}

/* ───────────── why join: four admit-one tickets ───────────── */

function Why() {
  return (
    <section className="cawhy" aria-labelledby="cawhy-title">
      <div className="wrap">
        <Head id="cawhy-title" kicker="Why join the show" title="Four Reasons to Take the Ring" />
        <ul className="cawhy__grid">
          {caWhy.map((w, i) => (
            <li key={w.title} className="caticket" style={{ '--r': `${[-2, 1.5, -1, 2][i]}deg` } as CSSProperties}>
              <div className="caticket__card">
                <span className="caticket__stub" aria-hidden>
                  Admit one
                </span>
                <span className="caticket__pip" aria-hidden>
                  {PIPS[i]}
                </span>
                <h3 className="caticket__title display">{w.title}</h3>
                <p className="caticket__text">{w.text}</p>
                <span className="caticket__shine" aria-hidden />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ───────────── your script: the roles on a playbill ───────────── */

function Script() {
  return (
    <section className="cascript" aria-labelledby="cascript-title">
      <div className="wrap cascript__grid">
        <Head id="cascript-title" kicker="Roles and responsibilities" title="Your Script" lede="What a ringmaster does between now and the fest." />
        <div className="caplaybill">
          <p className="caplaybill__top" aria-hidden>
            Tonight’s performance
          </p>
          <ul className="caplaybill__list">
            {caRoles.map((r, i) => (
              <li key={r}>
                <span className="caplaybill__pip" aria-hidden>
                  {PIPS[i % 4]}
                </span>
                {r}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

/* ───────────── how the game works: a spotlight runs the track ───────────── */

function Game() {
  return (
    <section className="cagame" id="game" aria-labelledby="cagame-title">
      <div className="wrap">
        <Head id="cagame-title" kicker="How the game works" title="From Audition to the Big Top" center />
        <div className="catrack">
          <div className="catrack__rail" aria-hidden>
            <span className="catrack__fill" />
            <span className="catrack__spot" />
          </div>
          <ol className="catrack__steps">
            {caSteps.map((s, i) => (
              <li key={s.title} className="castep">
                <span className="castep__no" aria-hidden>
                  {['I', 'II', 'III', 'IV', 'V'][i]}
                </span>
                <h3 className="castep__title display">{s.title}</h3>
                <p className="castep__text">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}

/* ───────────── the spoils: gilded medallions ───────────── */

const ICONS: Record<RewardIcon, ReactNode> = {
  certificate: (
    <>
      <path d="M14 12h36v30H14z" />
      <path d="M20 20h24M20 26h24M20 32h14" />
      <circle cx="44" cy="42" r="7" />
      <path d="M40 48l-2 8 6-3 6 3-2-8" />
    </>
  ),
  merch: <path d="M24 12l-12 7 5 9 5-3v27h20V25l5 3 5-9-12-7c-1 4-4 7-8 7s-7-3-8-7z" />,
  goodies: (
    <>
      <path d="M12 26h40v8H12zM16 34h32v20H16zM32 26v28" />
      <path d="M32 26c-4-10-14-12-14-5 0 4 8 5 14 5zM32 26c4-10 14-12 14-5 0 4-8 5-14 5z" />
    </>
  ),
  stay: (
    <>
      <path d="M10 46V20M10 34h44v12M54 46v-8" />
      <path d="M16 34v-6c0-2 2-4 4-4h8c2 0 4 2 4 4v6" />
    </>
  ),
}

function Spoils() {
  return (
    <section className="caspoils" aria-labelledby="caspoils-title">
      <div className="wrap">
        <Head id="caspoils-title" kicker="Rewards and benefits" title="Claim the Spoils" center />
        <ul className="caspoils__grid">
          {caRewards.map((r) => (
            <li key={r.title} className="camedal">
              <div className="camedal__coin">
                <span className="camedal__face">
                  <svg viewBox="0 0 64 64" aria-hidden>
                    {ICONS[r.icon]}
                  </svg>
                </span>
                <span className="camedal__glint" aria-hidden />
              </div>
              <h3 className="camedal__title display">{r.title}</h3>
              <p className="camedal__text">{r.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ───────────── rules of the ring: the house-rules board ───────────── */

function Rules() {
  return (
    <section className="carules" aria-labelledby="carules-title">
      <div className="wrap">
        <div className="caboard__hang">
          <span className="caboard__rope caboard__rope--l" aria-hidden />
          <span className="caboard__rope caboard__rope--r" aria-hidden />
        <div className="caboard">
          <p className="caboard__kicker">Code of conduct</p>
          <h2 id="carules-title" className="caboard__title display">
            Rules of the Ring
          </h2>
          <ul className="caboard__list">
            {caRules.map((r) => (
              <li key={r.title}>
                <strong>{r.title}.</strong> {r.text}
              </li>
            ))}
          </ul>
          <p className="caboard__seal" aria-hidden>
            By order of the management
          </p>
        </div>
        </div>
      </div>
    </section>
  )
}

/* ───────────── the people to call ───────────── */

function Contacts() {
  return (
    <section className="cacontacts" aria-labelledby="cacontacts-title">
      <div className="wrap">
        <Head id="cacontacts-title" kicker="Contact us" title="Call the Ringmasters" lede={caContactNote} />
        <ul className="cacontacts__grid">
          {caContacts.map((c) => (
            <li key={c.phone}>
              <a className="cacard" href={caTel(c.phone)}>
                <span className="cacard__role">{c.role}</span>
                <span className="cacard__name display">{c.name}</span>
                <span className="cacard__phone">+91 {c.phone}</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ───────────── last call ───────────── */

function Closing() {
  return (
    <section className="caclose" aria-labelledby="caclose-title">
      <div className="caclose__burst" aria-hidden>
        {Array.from({ length: 26 }, (_, i) => (
          <span key={i} className={i % 2 ? 'is-red' : ''}>
            {PIPS[i % 4]}
          </span>
        ))}
      </div>
      <div className="wrap caclose__inner">
        <p className="cahead__kicker">The spotlight is waiting</p>
        <h2 id="caclose-title" className="caclose__title display">
          The Ring Is Yours
        </h2>
        <p className="caclose__text">Bring your campus under the big top.</p>
        <Claim />
      </div>
    </section>
  )
}
