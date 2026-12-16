import { useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { fest } from '../data/fest'
import { domains, type Domain, type Head } from '../data/pages/about'
import { contactIntro, inboxes, zonalDesk } from '../data/pages/contact'
import { prefersReducedMotion } from '../lib/device'
import { gsap, scrollToTarget, useGSAP } from '../lib/motion'
import { setupContactMotion } from './contactMotion'
import './contact.css'

const HEADS = '/assets/contact/heads'
const BANNERS = '/assets/contact/banners'
const headCount = domains.reduce((n, d) => n + d.heads.length, 0)
const pad = (n: number) => String(n).padStart(2, '0')
const coordinators = domains.find((d) => d.id === 'overall')?.heads ?? []

function jump(e: MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault()
  scrollToTarget(`#${id}`, -40)
  history.replaceState(null, '', `#${id}`)
}

/** warm the browser cache for a domain's cards (on hover/focus of its tab) */
const preloaded = new Set<string>()
function preload(d: Domain) {
  d.heads.forEach((h) => {
    if (!h.card || preloaded.has(h.card)) return
    preloaded.add(h.card)
    const img = new Image()
    img.srcset = `${HEADS}/${h.card}-360.webp 360w, ${HEADS}/${h.card}-640.webp 640w`
    img.sizes = CARD_SIZES
  })
}
const CARD_SIZES = '(max-width: 720px) 42vw, 260px'

/**
 * About & Contact: the card room. The page is a purple suited felt; the people
 * who run the fest are a deck of playing cards.
 *
 * The opening deals the three overall coordinators off a face-down deck. Then the
 * lines to write or call, the company (pick a domain and its heads are dealt and
 * turned face up; or spread the whole deck), where the tent stands, and a last
 * call. Scroll motion is in contactMotion.ts; the deal itself lives with the
 * component that owns the cards.
 */
export default function Contact() {
  const root = useRef<HTMLDivElement>(null)
  useGSAP(() => setupContactMotion(root.current!), { scope: root })

  return (
    <div className="page page--contact" ref={root}>
      <div className="ctveil" aria-hidden>
        <div className="ctveil__felt" />
        <div className="ctveil__shade" />
      </div>
      <Hero />
      <Lines />
      <Company />
      <Place />
      <Closing />
    </div>
  )
}

/* ───────────── a card: face and back, with live hotspots over the printed icons ───────────── */

function Card({ head, eager = false, back = false }: { head?: Head; eager?: boolean; back?: boolean }) {
  const links = head?.links
  return (
    <div className="ccard">
      <div className="ccard__tilt">
        <div className="ccard__flip">
          {head?.card && !back ? (
            <img
              className="ccard__face"
              src={`${HEADS}/${head.card}-640.webp`}
              srcSet={`${HEADS}/${head.card}-360.webp 360w, ${HEADS}/${head.card}-640.webp 640w`}
              sizes={CARD_SIZES}
              width={640}
              height={860}
              alt={`${head.name}, ${head.role}`}
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
            />
          ) : (
            <span className="ccard__face ccard__face--blank" />
          )}
          <img className="ccard__back" src={`${HEADS}/back-360.webp`} srcSet={`${HEADS}/back-360.webp 360w, ${HEADS}/back-640.webp 640w`} sizes={CARD_SIZES} width={640} height={860} alt="" draggable={false} />
        </div>
        {links && (
          <div className="ccard__links">
            {links.linkedin && <a className="ccard__hot ccard__hot--in" href={links.linkedin} target="_blank" rel="noreferrer" aria-label={`${head!.name} on LinkedIn`} />}
            {links.instagram && <a className="ccard__hot ccard__hot--ig" href={links.instagram} target="_blank" rel="noreferrer" aria-label={`${head!.name} on Instagram`} />}
            {links.phone && <a className="ccard__hot ccard__hot--tel" href={`tel:${links.phone.replace(/\s+/g, '')}`} aria-label={`Call ${head!.name}`} />}
          </div>
        )}
      </div>
    </div>
  )
}

/* ───────────── the opening deal ───────────── */

function Hero() {
  return (
    <section className="cthero" aria-labelledby="page-title">
      <div className="cthero__glow" aria-hidden />
      <div className="wrap cthero__grid">
        <div className="cthero__text">
          <p className="cthero__eyebrow">
            <span aria-hidden>♠</span> About &amp; Contact <span aria-hidden>♥</span>
          </p>
          <h1 id="page-title" className="cthero__title display">
            {contactIntro.title}
          </h1>
          <p className="cthero__script">{contactIntro.script}</p>
          <p className="cthero__lede">
            Elan &amp; nVision is IIT Hyderabad&rsquo;s techno-cultural fest, run by {domains.length} domains and {headCount} heads. Every one of them is a card in this deck. Write, call, or find the person who runs what you need.
          </p>
          <div className="cthero__cta">
            <a className="btn btn--gold" href={`mailto:${fest.contactEmail}`}>
              Write to us <span aria-hidden>→</span>
            </a>
            <a className="cthero__alt" href="#domains" onClick={(e) => jump(e, 'domains')}>
              Meet the company <span aria-hidden>↓</span>
            </a>
          </div>
        </div>
        <div className="cthero__hand" aria-label="The overall coordinators">
          {coordinators.map((h, i) => (
            <div key={h.name} className="cthero__slot" style={{ '--i': i - (coordinators.length - 1) / 2 } as CSSProperties}>
              <Card head={h} eager />
            </div>
          ))}
        </div>
      </div>
      <p className="cthero__cue" aria-hidden>
        <span /> scroll
      </p>
    </section>
  )
}

/* ───────────── the lines ───────────── */

function Lines() {
  const pips = ['♠', '♥', '♣']
  return (
    <section className="ctlines" aria-labelledby="ctlines-title">
      <div className="wrap">
        <Head id="ctlines-title" kicker="Reach us" title="Write or Call" lede="One inbox for everything, one for zonals, and a desk that picks up the phone." />
        <ul className="ctlines__grid">
          {inboxes.map((q, i) => (
            <li key={q.email} className="ctline" data-pip={pips[i]}>
              <span className="ctline__pip" aria-hidden>
                {pips[i]}
              </span>
              <p className="ctline__label">{q.label}</p>
              <a className="ctline__value" href={`mailto:${q.email}`}>
                <small>Write ↗</small>
                {q.email}
              </a>
            </li>
          ))}
          <li className="ctline ctline--desk" data-pip={pips[2]}>
            <span className="ctline__pip" aria-hidden>
              {pips[2]}
            </span>
            <p className="ctline__label">{zonalDesk.title}</p>
            <ul className="ctline__people">
              {zonalDesk.people.map((p) => (
                <li key={p.tel}>
                  <a href={`tel:${p.tel}`}>
                    <span>{p.name}</span>
                    <b>{p.phone}</b>
                  </a>
                </li>
              ))}
            </ul>
          </li>
        </ul>
      </div>
    </section>
  )
}

function Head({ id, kicker, title, lede }: { id: string; kicker: string; title: string; lede?: string }) {
  return (
    <header className="cthead">
      <p className="cthead__kicker">{kicker}</p>
      <h2 id={id} className="cthead__title display">
        {title}
      </h2>
      {lede && <p className="cthead__lede">{lede}</p>}
    </header>
  )
}

/* ───────────── the company ───────────── */

function Company() {
  const [view, setView] = useState<'hand' | 'deck'>('hand')
  return (
    <section className="cteam" id="domains" aria-labelledby="cteam-title">
      <div className="wrap">
        <div className="cteam__top">
          <Head id="cteam-title" kicker={`${domains.length} fest verticals · ${headCount} heads`} title="Domains & Leadership" lede="The company behind the show. Pick a domain and its heads are dealt to you." />
          <div className="cteam__views" role="group" aria-label="How to show the team">
            <button type="button" aria-pressed={view === 'hand'} onClick={() => setView('hand')}>
              One domain
            </button>
            <button type="button" aria-pressed={view === 'deck'} onClick={() => setView('deck')}>
              Whole deck
            </button>
          </div>
        </div>
        {view === 'hand' ? <Table /> : <Deck />}
      </div>
    </section>
  )
}

/** one domain at a time: its banner is lit, and its heads are dealt off the deck */
function Table() {
  const [active, setActive] = useState(0)
  const [shown, setShown] = useState(0)
  const want = useRef(0) // the latest pick
  const now = useRef(0) // the hand on the table
  const busy = useRef(false)
  const hand = useRef<HTMLUListElement>(null)
  const deck = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  const d = domains[shown]

  // the cards on the table turn over and slide back onto the deck, then the new hand is dealt
  const sweep = (i: number) => {
    const cards = hand.current ? [...hand.current.querySelectorAll<HTMLElement>('.ccard')] : []
    if (prefersReducedMotion() || !cards.length || !deck.current) {
      now.current = i
      setShown(i)
      return
    }
    busy.current = true
    const to = deck.current.getBoundingClientRect()
    gsap
      .timeline({
        onComplete: () => {
          now.current = i
          setShown(i)
        },
      })
      .to(
        cards.map((c) => c.querySelector('.ccard__flip')),
        { rotationY: 180, duration: 0.35, ease: 'power2.in', stagger: 0.05 },
        0,
      )
      .to(
        cards,
        {
          x: (_k, c: HTMLElement) => to.left + to.width / 2 - (c.getBoundingClientRect().left + c.offsetWidth / 2),
          y: (_k, c: HTMLElement) => to.top + to.height / 2 - (c.getBoundingClientRect().top + c.offsetHeight / 2),
          rotate: -8,
          scale: 0.6,
          autoAlpha: 0,
          duration: 0.45,
          ease: 'power3.in',
          stagger: 0.05,
        },
        0.15,
      )
  }
  const pick = (i: number) => {
    want.current = i
    setActive(i)
    if (!busy.current && i !== now.current) sweep(i)
  }
  /** once a deal finishes: if another domain was picked meanwhile, go again */
  const settled = () => {
    busy.current = false
    if (want.current !== now.current) sweep(want.current)
  }

  // deal: each card leaves the deck face down, arcs into its place in the fan and turns face up
  useLayoutEffect(() => {
    const ul = hand.current
    if (!ul) return
    const cards = [...ul.querySelectorAll<HTMLElement>('.ccard')]
    const flips = cards.map((c) => c.querySelector<HTMLElement>('.ccard__flip')!)
    const isFirst = first.current
    first.current = false
    busy.current = true
    if (prefersReducedMotion() || !deck.current) {
      gsap.set(flips, { rotationY: 0 })
      settled()
      return
    }
    const from = deck.current.getBoundingClientRect()
    gsap.set(flips, { rotationY: 180 })
    gsap.set(cards, {
      x: (_k, c: HTMLElement) => from.left + from.width / 2 - (c.getBoundingClientRect().left + c.offsetWidth / 2),
      y: (_k, c: HTMLElement) => from.top + from.height / 2 - (c.getBoundingClientRect().top + c.offsetHeight / 2),
      rotate: -8,
      scale: 0.6,
      autoAlpha: 0,
    })
    const imgs = [...ul.querySelectorAll<HTMLImageElement>('img.ccard__face')]
    // wait (briefly) for the faces to decode, so they never turn over blank
    const ready = Promise.race([Promise.all(imgs.map((im) => im.decode().catch(() => undefined))), new Promise((r) => setTimeout(r, 700))])
    let tl: gsap.core.Timeline | undefined
    let cancelled = false
    ready.then(() => {
      if (cancelled) return
      tl = gsap
        .timeline({ delay: isFirst ? 0 : 0.05, onComplete: settled })
        .to(cards, { x: 0, y: 0, rotate: 0, scale: 1, autoAlpha: 1, duration: 0.75, ease: 'expo.out', stagger: 0.12 }, 0)
        .to(flips, { rotationY: 0, duration: 0.8, ease: 'back.out(1.3)', stagger: 0.12 }, 0.25)
      gsap.from(ul.parentElement!.querySelectorAll('.cteam__line'), { y: 16, autoAlpha: 0, duration: 0.6, ease: 'expo.out', stagger: 0.05 })
    })
    return () => {
      cancelled = true
      tl?.progress(1).kill()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])

  const n = d.heads.length
  return (
    <div className="cteam__table">
      <div className="cteam__tabs" role="group" aria-label="Fest domains">
        {domains.map((x, i) => (
          <button
            key={x.id}
            type="button"
            className="cteam__tab"
            aria-pressed={i === active}
            onClick={() => pick(i)}
            onPointerEnter={() => preload(x)}
            onFocus={() => preload(x)}
          >
            <span className="sr-only">{x.name}</span>
            {/* gold at rest; red under the cursor and for the domain on the table */}
            <img className="cteam__banner cteam__banner--gold" src={`${BANNERS}/${x.id}-gold.webp`} alt="" width={515} height={51} />
            <img className="cteam__banner cteam__banner--red" src={`${BANNERS}/${x.id}-red.webp`} alt="" width={515} height={51} />
          </button>
        ))}
      </div>

      <div className="cteam__panel" aria-live="polite">
        <p className="cteam__no cteam__line">
          {pad(shown + 1)} <span>/ {pad(domains.length)}</span>
        </p>
        <h3 className="cteam__name cteam__line">{d.name}</h3>
        <p className="cteam__tagline cteam__line">{d.tagline}</p>
        <p className="cteam__desc cteam__line">{d.description}</p>
        <div className="cteam__felt">
          <div className="cteam__deck" ref={deck} aria-hidden>
            <i />
            <i />
            <i />
          </div>
          <ul className="cteam__hand" ref={hand} data-n={Math.max(n, 1)}>
            {n ? (
              d.heads.map((h, i) => (
                <li key={h.name} className="cteam__slot" style={{ '--i': i - (n - 1) / 2, zIndex: 10 - Math.round(Math.abs(i - (n - 1) / 2) * 2) } as CSSProperties}>
                  <Card head={h} />
                </li>
              ))
            ) : (
              <li className="cteam__slot cteam__slot--soon" style={{ '--i': 0 } as CSSProperties}>
                <Card back />
                <p>The card is still being drawn</p>
              </li>
            )}
          </ul>
        </div>
      </div>
    </div>
  )
}

/** every domain at once, face up, turned over as you scroll to them */
function Deck() {
  const root = useRef<HTMLDivElement>(null)
  useGSAP(
    () => {
      const el = root.current!
      gsap.set(el.querySelectorAll('.ccard__flip'), { rotationY: 0 })
      if (prefersReducedMotion()) return
      el.querySelectorAll<HTMLElement>('.ctdeck__row').forEach((row) => {
        const flips = row.querySelectorAll('.ccard__flip')
        const cards = row.querySelectorAll('.ccard')
        const tl = gsap.timeline({ scrollTrigger: { trigger: row, start: 'top 85%', once: true } })
        tl.from(row.querySelector('.ctdeck__head'), { y: 24, autoAlpha: 0, duration: 0.7, ease: 'expo.out' }, 0)
        tl.from(cards, { y: 60, autoAlpha: 0, duration: 0.8, ease: 'expo.out', stagger: 0.08 }, 0.05)
        tl.from(flips, { rotationY: 180, duration: 0.8, ease: 'back.out(1.3)', stagger: 0.08 }, 0.2)
      })
    },
    { scope: root },
  )
  return (
    <div className="ctdeck" ref={root}>
      {domains.map((d) => (
        <section key={d.id} className="ctdeck__row" aria-label={d.name}>
          <header className="ctdeck__head">
            <img src={`${BANNERS}/${d.id}-gold.webp`} alt="" width={515} height={51} loading="lazy" />
            <h3 className="sr-only">{d.name}</h3>
            <p>{d.tagline}</p>
          </header>
          <ul className="ctdeck__cards">
            {d.heads.length ? (
              d.heads.map((h) => (
                <li key={h.name}>
                  <Card head={h} />
                </li>
              ))
            ) : (
              <li className="ctdeck__soon">
                <Card back />
                <p>The card is still being drawn</p>
              </li>
            )}
          </ul>
        </section>
      ))}
    </div>
  )
}

/* ───────────── where the tent stands ───────────── */

function Place() {
  return (
    <section className="ctplace" aria-labelledby="ctplace-title">
      <div className="wrap ctplace__grid">
        <div>
          <Head id="ctplace-title" kicker="Find us" title="Where the Tent Stands" />
          <address className="ctplace__address">
            {fest.address.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </address>
          <a className="link-arrow" href={fest.mapUrl} target="_blank" rel="noreferrer">
            Open in Google Maps <span aria-hidden>↗</span>
          </a>
        </div>
        <div className="ctplace__social">
          <p className="cthead__kicker">Follow the fest</p>
          <ul className="ctsocials">
            {fest.socials.map((s, i) => (
              <li key={s.label}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  <span className="ctsocials__pip" aria-hidden>
                    {['♠', '♥', '♣', '♦'][i % 4]}
                  </span>
                  <span className="ctsocials__label">{s.label}</span>
                  <span className="ctsocials__go" aria-hidden>
                    ↗
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

/* ───────────── last call ───────────── */

function Closing() {
  return (
    <section className="ctclose" aria-labelledby="ctclose-title">
      <div className="wrap ctclose__inner">
        <div className="ctclose__fan" aria-hidden>
          <Card back />
          <Card back />
          <Card back />
        </div>
        <h2 id="ctclose-title" className="ctclose__title display">
          Your Move
        </h2>
        <p className="ctclose__text">Questions, collaborations, sponsorships, or just a hello. Someone is always awake.</p>
        <a className="btn btn--gold" href={`mailto:${fest.contactEmail}`}>
          {fest.contactEmail}
        </a>
      </div>
    </section>
  )
}
