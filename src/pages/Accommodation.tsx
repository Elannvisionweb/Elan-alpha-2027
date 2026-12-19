import { useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import Faq from '../components/page/Faq'
import {
  atTheGate,
  bookingNotes,
  bookingUrl,
  closing,
  contacts,
  details,
  faqs,
  guides,
  hero,
  mapEmbed,
  perks,
  placeLinks,
  prohibited,
  provided,
  routes,
  rules,
  shuttles,
  tel,
  toBring,
  transportContacts,
  travelTips,
  welcome,
} from '../data/pages/accommodation'
import { scrollToTarget, useGSAP } from '../lib/motion'
import { setupAccommodationMotion } from './accommodationMotion'
import '../components/page/page.css'
import './accommodation.css'


function jump(e: MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault()
  scrollToTarget(`#${id}`, -40)
  history.replaceState(null, '', `#${id}`)
}

function Book({ className = '', children = 'Book your stay' }: { className?: string; children?: string }) {
  return (
    <a className={`btn ${className}`} href={bookingUrl} target="_blank" rel="noreferrer">
      {children} <span aria-hidden>↗</span>
    </a>
  )
}

/**
 * Accommodation: a masquerade night on crimson velvet.
 *
 * The velvet hangs behind the whole page and drifts slower than you scroll. Down
 * the page: a curtained title, a welcome that lights up word by word, the stay
 * the booking terms stacked like cards,
 * what to pack, the road to campus drawn as you reach it, the guides, questions,
 * the people to call and a last call to book. All motion is in accommodationMotion.ts.
 */
export default function Accommodation() {
  const root = useRef<HTMLDivElement>(null)
  useGSAP(() => setupAccommodationMotion(root.current!), { scope: root })

  return (
    <div className="page page--accommodation" ref={root}>
      <div className="aveil" aria-hidden>
        <div className="aveil__velvet" />
        <div className="aveil__shade" />
      </div>
      <Hero />
      <Welcome />
      <Terms />
      <Pack />
      <Road />
      <Guides />
      <section className="afaq" id="faq" aria-labelledby="afaq-title">
        <div className="wrap faq-wrap">
          <Head id="afaq-title" no="V" kicker="Questions" title="Before You Book" />
          <Faq items={faqs} />
        </div>
      </section>
      <Contacts />
      <Closing />
      <a className="afloat" href={bookingUrl} target="_blank" rel="noreferrer" aria-label="Book your stay on Unstop">
        Book your stay <span aria-hidden>↗</span>
      </a>
    </div>
  )
}

/** a section heading: a roman numeral, a kicker and a title that rises in */
function Head({ id, no, kicker, title, lede }: { id: string; no: string; kicker: string; title: string; lede?: string }) {
  return (
    <header className="ahead">
      <p className="ahead__kicker">
        <span className="ahead__no">{no}</span>
        {kicker}
      </p>
      <h2 id={id} className="ahead__title display">
        {title}
      </h2>
      {lede && <p className="ahead__lede">{lede}</p>}
    </header>
  )
}

/* ───────────── the curtained title ───────────── */

function Hero() {
  return (
    <section className="ahero" aria-labelledby="page-title">
      <div className="ahero__masks" aria-hidden>
        <img className="ahero__mask ahero__mask--a" src="/assets/accommodation/mask-feather.webp" alt="" width={260} height={360} />
        <img className="ahero__mask ahero__mask--b" src="/assets/accommodation/mask-swan.webp" alt="" width={202} height={250} />
        <img className="ahero__mask ahero__mask--c" src="/assets/accommodation/mask-jester.webp" alt="" width={427} height={560} />
      </div>
      <div className="ahero__glow" aria-hidden />
      <div className="ahero__drape ahero__drape--l" aria-hidden />
      <div className="ahero__drape ahero__drape--r" aria-hidden />

      <div className="wrap ahero__inner">
        <p className="ahero__tag">
          {hero.tag}
        </p>
        <h1 id="page-title" className="ahero__title display">
          {hero.title}
        </h1>
        <p className="ahero__dates">{hero.dates}</p>
        <p className="ahero__lede">{hero.lede}</p>
        <div className="ahero__cta">
          <Book className="btn--gold" children="Book now" />
          <a className="ahero__alt" href="#terms" onClick={(e) => jump(e, 'terms')}>
            Before you book <span aria-hidden>↓</span>
          </a>
        </div>
      </div>

      <div className="ahero__badge" aria-hidden>
        <svg viewBox="0 0 200 200">
          <polygon points={starburst(100, 100, 98, 80, 24)} />
        </svg>
        <span>
          {hero.badge[0]}
          <br />
          {hero.badge[1]}!
        </span>
      </div>

      <div className="aribbon" aria-hidden>
        <div className="aribbon__track">
          {Array.from({ length: 2 }, (_, k) => (
            <span key={k} className="aribbon__run">
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i}>
                  {hero.ribbon} <i>✦</i>{' '}
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>
      <p className="sr-only">{hero.ribbon}.</p>
    </section>
  )
}

function starburst(cx: number, cy: number, r1: number, r2: number, points: number) {
  const out: string[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? r2 : r1
    const a = (i * Math.PI) / points - Math.PI / 2
    out.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`)
  }
  return out.join(' ')
}

/* ───────────── welcome ───────────── */

function Welcome() {
  return (
    <section className="awelcome" aria-labelledby="awelcome-title">
      <div className="wrap">
        <p className="awelcome__kicker" id="awelcome-title">
          {welcome.kicker}
        </p>
        <p className="awelcome__text">{welcome.text}</p>
        <div className="awelcome__perks">
          {perks.map((p) => (
            <article key={p.title} className="aperk">
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </article>
          ))}
        </div>
        <dl className="adetails">
          {details.map((d) => (
            <div key={d.label} className="adetail">
              <dt>{d.label}</dt>
              <dd>
                <strong>{d.value}</strong>
                <span>{d.sub}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

/* ───────────── booking terms, stacked ───────────── */

function Terms() {
  return (
    <section className="aterms" id="terms" aria-labelledby="aterms-title">
      <div className="wrap aterms__grid">
        <div className="aterms__side">
          <Head id="aterms-title" no="I" kicker="Booking & important information" title="Read Before You Pay" />
          <Book className="aterms__cta" children="Book on Unstop" />
        </div>
        <ol className="aterms__stack">
          {bookingNotes.map((b, i) => (
            <li key={b.title} className="aterm" style={{ '--i': i } as CSSProperties}>
              <div className="aterm__card">
                <h3>{b.title}</h3>
                <p>{b.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/* ───────────── what's in the room, what's in your bag ───────────── */

function Pack() {
  return (
    <section className="apack" aria-labelledby="apack-title">
      <div className="wrap">
        <Head id="apack-title" no="II" kicker="Hostel life" title="Pack Your Trunk" lede="The room has the basics. Bring the rest." />
        <div className="apack__grid">
          <article className="atrunk atrunk--room">
            <h3 className="atrunk__title">Waiting in your room</h3>
            <ul>
              {provided.map((t) => (
                <li key={t}>
                  <span className="atick" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </article>
          <article className="atrunk atrunk--bag">
            <h3 className="atrunk__title">Pack in your bag</h3>
            <ul>
              {toBring.map((t) => (
                <li key={t}>
                  <span className="atick" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </article>
        </div>

        <div className="aban">
          <p className="aban__stamp">Not allowed</p>
          <ul className="aban__list">
            {prohibited.map((p) => (
              <li key={p}>
                <span className="aban__word">{p}</span>
                <span className="aban__strike" aria-hidden />
              </li>
            ))}
          </ul>
        </div>

        <ol className="arules">
          {rules.map((r) => (
            <li key={r}>
              <p>{r}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/* ───────────── the road to campus ───────────── */

/** where each origin sits on the route map, and the way it takes into Patancheru */
const ORIGINS: Record<string, { x: number; y: number; d: string; anchor: 'start' | 'end' }> = {
  airport: { x: 760, y: 470, d: 'M760 470 C 700 400, 640 330, 560 300 S 420 250, 360 240', anchor: 'end' },
  miyapur: { x: 700, y: 120, d: 'M700 120 C 620 140, 540 170, 470 200 S 400 230, 360 240', anchor: 'end' },
  lingampalli: { x: 600, y: 380, d: 'M600 380 C 540 350, 470 300, 420 270 S 380 248, 360 240', anchor: 'end' },
  cherlapalli: { x: 780, y: 290, d: 'M780 290 C 700 280, 610 262, 520 252 S 400 242, 360 240', anchor: 'end' },
}
const TRUNK = 'M360 240 C 300 236, 250 222, 205 210 S 140 196, 110 192'

function Road() {
  const [pick, setPick] = useState(routes[1].id)
  const [mapOn, setMapOn] = useState(false)
  const route = routes.find((r) => r.id === pick)!
  return (
    <section className="aroad" id="getting-here" aria-labelledby="aroad-title">
      <div className="wrap">
        <Head id="aroad-title" no="III" kicker="Getting here" title="The Road to Campus" lede="Every road runs through Patancheru. Pick where you’re starting from." />

        <div className="aroad__grid">
          <figure className="amap" data-route={pick}>
            {/* the gate's glow is HTML, not SVG: a looping animation on an SVG shape forces a layout every frame */}
            <span className="amap__pulse" aria-hidden />
            <svg viewBox="0 0 820 520" role="img" aria-label={`Route map: ${route.from} to Patancheru to the IIT Hyderabad main gate`}>
              <g className="amap__grid" aria-hidden>
                {Array.from({ length: 9 }, (_, i) => (
                  <line key={`v${i}`} x1={i * 100 + 10} y1="0" x2={i * 100 + 10} y2="520" />
                ))}
                {Array.from({ length: 6 }, (_, i) => (
                  <line key={`h${i}`} x1="0" y1={i * 100 + 20} x2="820" y2={i * 100 + 20} />
                ))}
              </g>
              {routes.map((r) => (
                <path key={r.id} className={`amap__way ${r.id === pick ? 'is-on' : ''}`} d={ORIGINS[r.id].d} pathLength={1} />
              ))}
              <path className="amap__trunk" d={TRUNK} pathLength={1} />
              {routes.map((r) => {
                const o = ORIGINS[r.id]
                return (
                  <g key={r.id} className={`amap__stop ${r.id === pick ? 'is-on' : ''}`} transform={`translate(${o.x} ${o.y})`}>
                    <circle r="7" />
                    <text x={o.anchor === 'end' ? -14 : 14} y="-14" textAnchor={o.anchor}>
                      {r.from}
                    </text>
                  </g>
                )
              })}
              <g className="amap__hub" transform="translate(360 240)">
                <circle r="11" />
                <text y="34" textAnchor="middle">
                  Patancheru
                </text>
              </g>
              <g className="amap__home" transform="translate(110 192)">
                <circle r="13" />
                <text y="-26" textAnchor="middle">
                  IITH Main Gate
                </text>
                <text className="amap__sub" y="40" textAnchor="middle">
                  Kandi, Sangareddy
                </text>
              </g>
            </svg>
          </figure>

          <div className="aroad__side">
            <div className="aroutes" role="tablist" aria-label="Starting point">
              {routes.map((r) => (
                <button key={r.id} type="button" role="tab" aria-selected={r.id === pick} className={`aroute ${r.id === pick ? 'is-on' : ''}`} onClick={() => setPick(r.id)}>
                  {r.from}
                </button>
              ))}
            </div>
            <div className="aroute__panel" role="tabpanel" aria-label={route.from}>
              <p className="aroute__note">{route.note}</p>
              <ol className="aroute__steps" key={route.id}>
                {route.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
                <li>IITH main gate</li>
              </ol>
            </div>
            <ul className="atips">
              {travelTips.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="agate">
          <h3 className="agate__title">At the gate</h3>
          <ol className="agate__steps">
            {atTheGate.map((s, i) => (
              <li key={s}>
                <span>{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </div>

        <div className="ashuttles">
          {shuttles.map((s) => (
            <article key={s.name} className="ashuttle">
              <p className="ashuttle__kicker">Campus bus</p>
              <h3>{s.name}</h3>
              <ul>
                {s.times.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <p className="ashuttle__note">{s.note}</p>
              <a className="link-arrow" href={s.track} target="_blank" rel="noreferrer">
                Live tracking <span aria-hidden>↗</span>
              </a>
            </article>
          ))}
        </div>

        <div className="aplaces">
          {/* Google's embed loads a lot of script; it waits for a tap so scrolling past costs nothing */}
          <figure className="aplaces__map">
            {mapOn ? (
              <iframe src={mapEmbed} title="Map of IIT Hyderabad" referrerPolicy="no-referrer-when-downgrade" />
            ) : (
              <button type="button" className="aplaces__load" onClick={() => setMapOn(true)}>
                <span className="aplaces__pin" aria-hidden />
                <strong>Show the campus map</strong>
                <small>Loads Google Maps</small>
              </button>
            )}
          </figure>
          <div>
            <h3 className="aplaces__title">Find your way on campus</h3>
            <ul className="aplaces__list">
              {placeLinks.map((p) => (
                <li key={p.label}>
                  <a href={p.href} target="_blank" rel="noreferrer">
                    {p.label} <span aria-hidden>↗</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ───────────── guides ───────────── */

function Guides() {
  return (
    <section className="aguides" aria-labelledby="aguides-title">
      <div className="wrap">
        <Head id="aguides-title" no="IV" kicker="The fine print" title="Two Guides, Everything Else" lede="Timings, hostel rules, safety and every route are in the official guides." />
        <div className="aguides__grid">
          {guides.map((g, i) => (
            <a key={g.title} className="aguide" href={g.href} target="_blank" rel="noreferrer">
              <span className="aguide__seal" aria-hidden>
                {i ? 'T' : 'A'}
              </span>
              <span className="aguide__body">
                <strong>{g.title}</strong>
                <span>{g.text}</span>
              </span>
              <span className="aguide__go" aria-hidden>
                ↗
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ───────────── people to call ───────────── */

function Contacts() {
  return (
    <section className="acall" aria-labelledby="acall-title">
      <div className="wrap">
        <Head id="acall-title" no="VI" kicker="Contact us" title="Ring the Front Desk" />
        <ul className="acall__grid">
          {contacts.map((c) => (
            <Card key={c.name} {...c} role="Accommodation" />
          ))}
          {transportContacts.map((c) => (
            <Card key={c.name} {...c} role="Transport" />
          ))}
        </ul>
      </div>
    </section>
  )
}

function Card({ name, phone, role }: { name: string; phone: string; role: string }) {
  return (
    <li className="acard" data-role={role.toLowerCase()}>
      <a href={tel(phone)}>
        <span className="acard__role">{role}</span>
        <strong className="acard__name">{name}</strong>
        <span className="acard__phone">{phone}</span>
      </a>
    </li>
  )
}

/* ───────────── last call ───────────── */

function Closing() {
  return (
    <section className="aclose" aria-labelledby="aclose-title">
      <div className="wrap aclose__inner">
        <h2 id="aclose-title" className="aclose__title display">
          {closing.title}
        </h2>
        <p className="aclose__text">{closing.text}</p>
        <Book className="btn--gold" children="Book now" />
      </div>
    </section>
  )
}
