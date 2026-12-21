import { useRef, type CSSProperties, type MouseEvent } from 'react'
import { fest } from '../data/fest'
import { carnivalGrounds, headliners, lineupSoon, mainStage, moreEvents, programmeIntro, type ProgrammeEvent } from '../data/pages/events'
import { scrollToTarget, useGSAP } from '../lib/motion'
import { Link } from '../lib/router'
import EventIcon from './events/EventIcon'
import { setupEventsMotion } from './events/eventsMotion'
import './events.css'

const PIPS = ['♠', '♥', '♣', '♦']

function jump(e: MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault()
  scrollToTarget(`#${id}`, -40)
  history.replaceState(null, '', `#${id}`)
}

/**
 * Events: the Programme, a fairground at night.
 *
 * A velvet curtain rises on a fireworks sky; a marquee band runs the names; the
 * Main Stage is a reel of acts that slides past a spotlight as you scroll (pinned on
 * wide screens); the Carnival Grounds are striped stalls round a turning Ferris
 * wheel; two quieter tents; the Pronite headliners still under wraps; and a last
 * marquee. Motion is in events/eventsMotion.ts, the fireworks in events/fireworks.ts.
 */
export default function EventsPage() {
  const root = useRef<HTMLDivElement>(null)
  useGSAP(() => setupEventsMotion(root.current!), { scope: root })

  return (
    <div className="page page--events" ref={root}>
      <div className="evsky" aria-hidden>
        <div className="evsky__glow" />
        <div className="evsky__lights">
          {Array.from({ length: 28 }, (_, i) => (
            <i key={i} style={{ '--x': `${(i * 37) % 100}%`, '--y': `${(i * 53) % 70}%`, '--d': `${2.4 + (i % 5) * 0.7}s`, '--w': `-${(i * 0.37) % 3}s` } as CSSProperties} />
          ))}
        </div>
      </div>
      <Hero />
      <Band />
      <Stage />
      <Grounds />
      <More />
      <Headliners />
      <Soon />
    </div>
  )
}

/* ───────────── the curtain rises on a fireworks sky ───────────── */

function Hero() {
  return (
    <section className="evhero" aria-labelledby="page-title">
      <canvas className="evhero__fireworks" aria-hidden />
      <div className="wrap evhero__inner">
        <p className="evhero__eyebrow">Elan &amp; nVision {fest.year} · Events</p>
        <h1 id="page-title" className="evhero__title display">
          {programmeIntro.title}
        </h1>
        <p className="evhero__script">{programmeIntro.script}</p>
        <p className="evhero__text">{programmeIntro.text}</p>
        <ol className="evhero__days" aria-label="The three days">
          {fest.days.map((d) => (
            <li key={d.day}>
              <span>{d.label}</span>
              <b>{d.date}</b>
              <em>{d.title}</em>
            </li>
          ))}
        </ol>
        <nav className="evhero__jumps" aria-label="On this page">
          <a href="#stage" onClick={(e) => jump(e, 'stage')}>
            The Main Stage <span aria-hidden>↓</span>
          </a>
          <a href="#grounds" onClick={(e) => jump(e, 'grounds')}>
            The Carnival Grounds <span aria-hidden>↓</span>
          </a>
          <a href="#acts" onClick={(e) => jump(e, 'acts')}>
            Headliners <span aria-hidden>↓</span>
          </a>
        </nav>
      </div>
      {/* the curtain that rises when the page opens */}
      <div className="evcurtain" aria-hidden>
        <div className="evcurtain__half evcurtain__half--l" />
        <div className="evcurtain__half evcurtain__half--r" />
        <div className="evcurtain__valance" />
      </div>
      <p className="evhero__cue" aria-hidden>
        <span /> scroll
      </p>
    </section>
  )
}

function Band() {
  const names = [...mainStage.events, ...carnivalGrounds.events].filter((e) => e.highlight).map((e) => e.title)
  const words = ['Pronites', ...names, 'Silent Disco', 'Fireworks Show']
  const run = (
    <span className="evband__run">
      {words.map((w, i) => (
        <span key={w}>
          {w} <b aria-hidden>{PIPS[i % 4]}</b>{' '}
        </span>
      ))}
    </span>
  )
  return (
    <div className="evband" aria-hidden>
      <div className="evband__track">
        {run}
        {run}
      </div>
    </div>
  )
}

function Head({ id, kicker, title, lede, center }: { id: string; kicker: string; title: string; lede?: string; center?: boolean }) {
  return (
    <header className={`evhead ${center ? 'is-center' : ''}`}>
      <p className="evhead__kicker">{kicker}</p>
      <h2 id={id} className="evhead__title display">
        {title}
      </h2>
      {lede && <p className="evhead__lede">{lede}</p>}
    </header>
  )
}

/* ───────────── the Main Stage: a reel of acts past a spotlight ───────────── */

function Act({ e, i }: { e: ProgrammeEvent; i: number }) {
  return (
    <li className={`evact ${e.highlight ? 'is-headline' : ''}`} style={{ '--i': i } as CSSProperties}>
      <article className="evact__card" aria-labelledby={`act-${e.id}`}>
        {e.highlight && <span className="evact__ribbon">Headline act</span>}
        <span className="evact__pip" aria-hidden>
          {PIPS[i % 4]}
        </span>
        <EventIcon id={e.icon} className="evact__icon" />
        <h3 id={`act-${e.id}`} className="evact__title display">
          {e.title}
        </h3>
        <p className="evact__text">{e.text}</p>
        {e.note && <p className="evact__note">{e.note}</p>}
      </article>
    </li>
  )
}

function Stage() {
  return (
    <section className="evstage" id="stage" aria-labelledby="evstage-title">
      <div className="evstage__pin">
        <div className="wrap evstage__head">
          <Head id="evstage-title" kicker="Act one" title={mainStage.title} lede={mainStage.lede} />
          <p className="evstage__hint" aria-hidden>
            Scroll to bring on the acts <span>→</span>
          </p>
        </div>
        <div className="evstage__spot" aria-hidden />
        <div className="evstage__viewport">
          <ol className="evstage__reel">
            {mainStage.events.map((e, i) => (
              <Act key={e.id} e={e} i={i} />
            ))}
          </ol>
        </div>
        <div className="evstage__progress" aria-hidden>
          <span />
        </div>
      </div>
    </section>
  )
}

/* ───────────── the Carnival Grounds: striped stalls round a Ferris wheel ───────────── */

function Wheel() {
  const spokes = 12
  const at = (i: number, r: number) => {
    const a = (i / spokes) * Math.PI * 2
    return [200 + Math.cos(a) * r, 200 + Math.sin(a) * r]
  }
  // the turning part is an HTML box (CSS transform), the stand a separate still drawing
  return (
    <div className="evwheel" aria-hidden>
      <svg viewBox="0 0 400 460">
        <path d="M200 200L110 450M200 200L290 450M90 450h220" />
      </svg>
      <div className="evwheel__spin">
        <svg viewBox="0 0 400 400">
          <circle cx="200" cy="200" r="170" />
          <circle cx="200" cy="200" r="150" />
          <circle cx="200" cy="200" r="22" />
          {Array.from({ length: spokes }, (_, i) => {
            const [x, y] = at(i, 170)
            return <line key={i} x1="200" y1="200" x2={x} y2={y} />
          })}
          <g className="evwheel__bulbs">
            {Array.from({ length: spokes }, (_, i) => {
              const [x, y] = at(i, 170)
              return <circle key={i} cx={x} cy={y} r="6" />
            })}
          </g>
        </svg>
      </div>
    </div>
  )
}

function Stall({ e, i }: { e: ProgrammeEvent; i: number }) {
  return (
    <li className={`evstall ${e.highlight ? 'is-lit' : ''}`} style={{ '--i': i } as CSSProperties}>
      <div className="evstall__booth">
        <div className="evstall__awning" aria-hidden>
          <span className="evstall__bulbs" />
        </div>
        <div className="evstall__body">
          <EventIcon id={e.icon} className="evstall__icon" />
          <h3 className="evstall__title display">{e.title}</h3>
          <p className="evstall__text">{e.text}</p>
          {e.highlight && <span className="evstall__tag">Crowd favourite</span>}
        </div>
      </div>
    </li>
  )
}

function Grounds() {
  return (
    <section className="evgrounds" id="grounds" aria-labelledby="evgrounds-title">
      <Wheel />
      <div className="wrap">
        <Head id="evgrounds-title" kicker="Act two" title={carnivalGrounds.title} lede={carnivalGrounds.lede} center />
        <ul className="evgrounds__grid">
          {carnivalGrounds.events.map((e, i) => (
            <Stall key={e.id} e={e} i={i} />
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ───────────── two quieter tents ───────────── */

function More() {
  return (
    <section className="evmore" aria-label="Also at the fest">
      <div className="wrap evmore__grid">
        {moreEvents.map((e) => (
          <article key={e.id} className="evtent" aria-labelledby={`tent-${e.id}`}>
            <div className="evtent__flap" aria-hidden />
            <EventIcon id={e.icon} className="evtent__icon" />
            <h2 id={`tent-${e.id}`} className="evtent__title display">
              {e.title}
            </h2>
            <p className="evtent__text">{e.text}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

/* ───────────── the Pronite headliners, still under wraps ───────────── */

function Headliners() {
  return (
    <section className="evacts" id="acts" aria-labelledby="evacts-title">
      <div className="wrap">
        <Head id="evacts-title" kicker="Pronites" title="The Headliners" lede="Three nights, three names. Still under wraps until the reveal." center />
        <ul className="evacts__grid">
          {headliners.map((h) => (
            <li key={h.id} className="evveil">
              <article className="evveil__frame" aria-label={`${h.slot}, ${h.night}: ${h.confirmed && h.name ? h.name : 'to be unveiled'}`}>
                <img className="evveil__art" src={h.art} alt="" loading="lazy" decoding="async" />
                <div className="evveil__cloth" aria-hidden />
                <p className="evveil__slot">{h.slot}</p>
                <p className="evveil__name display">{h.confirmed && h.name ? h.name : 'To Be Unveiled'}</p>
                <p className="evveil__night">{h.night}</p>
              </article>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ───────────── the last marquee ───────────── */

function Soon() {
  return (
    <section className="evsoon" aria-labelledby="evsoon-title">
      <div className="wrap">
        <div className="evmarquee">
          <span className="evmarquee__bulbs" aria-hidden />
          <p className="evmarquee__kicker">The programme so far</p>
          <h2 id="evsoon-title" className="evmarquee__title display">
            {lineupSoon}
          </h2>
          <div className="evmarquee__links">
            <Link className="btn btn--gold ticket-btn" to="/competitions">
              Enter a competition
            </Link>
            <Link className="btn btn--ghost" to="/workshops">
              See the workshops
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
