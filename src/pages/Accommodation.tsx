import { useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import Faq from '../components/page/Faq'
import {
  atTheGate,
  bookingNotes,
  bookingUrl,
  closing,
  contacts,
  details,
  faqs,
  groupOffer,
  guides,
  hero,
  mapEmbed,
  mealsFor,
  nights,
  nightsIn,
  perks,
  placeLinks,
  prohibited,
  provided,
  routes,
  rules,
  rupees,
  shuttles,
  stayOptions,
  tel,
  toBring,
  transportContacts,
  travelTips,
  welcome,
  type StayOption,
} from '../data/pages/accommodation'
import { gsap, scrollToTarget, useGSAP } from '../lib/motion'
import { prefersReducedMotion } from '../lib/device'
import { setupAccommodationMotion } from './accommodationMotion'
import '../components/page/page.css'
import './accommodation.css'
import { setText } from '../lib/format'

const pad = (n: number) => String(n).padStart(2, '0')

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
 * picker (pick your nights, see the price), the booking terms stacked like cards,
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
      <Picker />
      <Terms />
      <Pack />
      <Road />
      <Guides />
      <section className="afaq" id="faq" aria-labelledby="afaq-title">
        <div className="wrap faq-wrap">
          <Head id="afaq-title" no="VI" kicker="Questions" title="Before You Book" />
          <Faq items={faqs} />
        </div>
      </section>
      <Contacts />
      <Closing />
      <a className="afloat" href={bookingUrl} target="_blank" rel="noreferrer" aria-label="Book your stay on Unstop">
        <span className="afloat__dot" aria-hidden /> Book your stay <span aria-hidden>↗</span>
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
          <span className="ahero__live" aria-hidden />
          {hero.tag}
        </p>
        <h1 id="page-title" className="ahero__title display">
          {hero.title}
        </h1>
        <p className="ahero__dates">{hero.dates}</p>
        <p className="ahero__lede">{hero.lede}</p>
        <div className="ahero__cta">
          <Book className="btn--gold" children="Book now" />
          <a className="ahero__alt" href="#nights" onClick={(e) => jump(e, 'nights')}>
            Pick your nights <span aria-hidden>↓</span>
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
          {perks.map((p, i) => (
            <article key={p.title} className="aperk">
              <span className="aperk__no">{pad(i + 1)}</span>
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

/* ───────────── pick your nights ───────────── */

type Night = 1 | 2 | 3

/** tapping a night grows the stay to reach it, or shrinks it from that end */
function nextRange([from, to]: [Night, Night], n: Night): [Night, Night] {
  if (n < from) return [n, to]
  if (n > to) return [from, n]
  if (from === to) return [from, to] // at least one night
  if (n === from) return [(from + 1) as Night, to]
  if (n === to) return [from, (to - 1) as Night]
  return [n, n] // the middle night of three: just that night
}

function Picker() {
  const [range, setRange] = useState<[Night, Night]>([1, 3])
  const option = useMemo(() => stayOptions.find((o) => o.from === range[0] && o.to === range[1])!, [range])
  const tag = useRef<HTMLDivElement>(null)
  const price = useRef<HTMLSpanElement>(null)
  const group = useRef<HTMLSpanElement>(null)
  const shown = useRef({ price: option.price, group: option.group })

  const choose = (r: [Night, Night]) => {
    const next = stayOptions.find((o) => o.from === r[0] && o.to === r[1])!
    setRange(r)
    if (prefersReducedMotion()) {
      shown.current = { price: next.price, group: next.group }
      return
    }
    // the tag swings on its ring and the figures roll to the new price
    gsap.fromTo(tag.current, { rotate: -4 }, { rotate: 0, duration: 1.4, ease: 'elastic.out(1, 0.35)', overwrite: 'auto' })
    gsap.to(shown.current, {
      price: next.price,
      group: next.group,
      duration: 0.7,
      ease: 'power3.out',
      overwrite: 'auto',
      onUpdate: () => {
        if (price.current) setText(price.current, rupees(Math.round(shown.current.price)))
        if (group.current) setText(group.current, rupees(Math.round(shown.current.group)))
      },
      onComplete: () => {
        if (price.current) setText(price.current, rupees(next.price))
        if (group.current) setText(group.current, rupees(next.group))
      },
    })
  }

  const n = nightsIn(option)
  return (
    <section className="apick" id="nights" aria-labelledby="apick-title">
      <div className="wrap">
        <Head id="apick-title" no="I" kicker="Stay options" title="Pick Your Nights" lede="Tap the nights you’ll stay. Any one, two or three nights in a row." />
        <div className="apick__grid">
          <div className="apick__board">
            <div className="apick__nights" role="group" aria-label="Nights of your stay">
              {nights.map((nt) => {
                const on = nt.day >= range[0] && nt.day <= range[1]
                return (
                  <button
                    key={nt.day}
                    type="button"
                    className={`anight ${on ? 'is-on' : ''}`}
                    aria-pressed={on}
                    onClick={() => choose(nextRange(range, nt.day))}
                  >
                    <span className="anight__day">Night {nt.day}</span>
                    <span className="anight__date">{nt.date.split(' ')[1]}</span>
                    <span className="anight__month">
                      Jan · {nt.weekday}
                    </span>
                    <span className="anight__moon" aria-hidden />
                  </button>
                )
              })}
              <span className="apick__span" aria-hidden style={{ '--from': range[0] - 1, '--len': range[1] - range[0] + 1 } as CSSProperties} />
            </div>

            <ol className="arates" aria-label="All stay options">
              {stayOptions.map((o) => (
                <Rate key={o.name} o={o} on={o === option} onPick={() => choose([o.from, o.to])} />
              ))}
            </ol>
            <p className="arates__note">
              <strong>Group offer.</strong> {groupOffer}
            </p>
          </div>

          <div className="akey" ref={tag} aria-live="polite">
            <span className="akey__ring" aria-hidden />
            <div className="akey__body">
              <p className="akey__kicker">Your stay</p>
              <h3 className="akey__name">{option.name}</h3>
              <p className="akey__dates">
                {option.dates}, 2027 · {n} night{n > 1 ? 's' : ''}
              </p>
              <div className="akey__prices">
                <p className="akey__price">
                  <span ref={price}>{rupees(option.price)}</span>
                  <small>per person</small>
                </p>
                <p className="akey__group">
                  <span ref={group}>{rupees(option.group)}</span>
                  <small>each, in a group of 5+</small>
                </p>
              </div>
              <p className="akey__meals">
                <strong>Breakfast:</strong> {mealsFor(option)}
              </p>
              <Book className="btn--gold akey__cta" />
              <p className="akey__fine">Booking is on Unstop. Payments are non-refundable.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Rate({ o, on, onPick }: { o: StayOption; on: boolean; onPick: () => void }) {
  const n = nightsIn(o)
  return (
    <li>
      <button type="button" className={`arate ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={onPick}>
        <span className="arate__name">
          {o.name}
          <small>
            {o.dates} · {n} night{n > 1 ? 's' : ''}
          </small>
        </span>
        <span className="arate__dots" aria-hidden />
        <span className="arate__price">
          {rupees(o.price)}
          <small>({rupees(o.group)})</small>
        </span>
      </button>
    </li>
  )
}

/* ───────────── booking terms, stacked ───────────── */

function Terms() {
  return (
    <section className="aterms" aria-labelledby="aterms-title">
      <div className="wrap aterms__grid">
        <div className="aterms__side">
          <Head id="aterms-title" no="II" kicker="Booking & important information" title="Read Before You Pay" />
          <Book className="aterms__cta" children="Book on Unstop" />
        </div>
        <ol className="aterms__stack">
          {bookingNotes.map((b, i) => (
            <li key={b.title} className="aterm" style={{ '--i': i } as CSSProperties}>
              <div className="aterm__card">
                <span className="aterm__no">{pad(i + 1)}</span>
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
        <Head id="apack-title" no="III" kicker="Hostel life" title="Pack Your Trunk" lede="The room has the basics. Bring the rest." />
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
          {rules.map((r, i) => (
            <li key={r}>
              <span className="arules__no">{pad(i + 1)}</span>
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
        <Head id="aroad-title" no="IV" kicker="Getting here" title="The Road to Campus" lede="Every road runs through Patancheru. Pick where you’re starting from." />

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
        <Head id="aguides-title" no="V" kicker="The fine print" title="Two Guides, Everything Else" lede="Timings, hostel rules, safety and every route are in the official guides." />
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
        <Head id="acall-title" no="VII" kicker="Contact us" title="Ring the Front Desk" />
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
