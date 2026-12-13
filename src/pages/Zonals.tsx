import { useCallback, useRef, useState } from 'react'
import DetailDialog from '../components/page/DetailDialog'
import ArtistMarquee from '../components/page/ArtistMarquee'
import { SectionHead } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import BoothHero from '../components/page/BoothHero'
import Stats, { countUp } from '../components/page/Stats'
import { festHighlights } from '../data/fest'
import { northZone, zonalContacts, zonalEvents, zonalsEmail, zonalsIntro, zonalsMeta, zonalsPortalNote, zonalSpecs, type ZonalEvent } from '../data/pages/zonals'
import { getLenis, gsap, ScrollTrigger, scrollToTarget, useGSAP } from '../lib/motion'
import { useMedia } from '../lib/useMedia'
import './zonals.css'

const N = zonalEvents.length
const STEP = 360 / N
const PINNED = '(min-width: 1024px) and (prefers-reduced-motion: no-preference)'
// wedges from the palette roles (styles/tokens.css): [ground, label], every label AA on its ground
const COLOURS = [
  ['var(--p-canvas-a)', 'var(--p-text)'],
  ['var(--p-text)', 'color-mix(in srgb, var(--p-curtain) 64%, var(--p-bg))'],
  ['var(--p-surface)', 'var(--p-fill)'],
  ['var(--p-curtain)', 'var(--p-text)'],
  ['color-mix(in srgb, var(--p-signal) 45%, var(--p-bg))', 'var(--p-text)'],
]

const point = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180
  return `${500 + Math.cos(a) * r} ${500 + Math.sin(a) * r}`
}

/** The carnival wheel: one wedge per competition, a real bulb rim, turned by the scroll. */
function WheelArt() {
  return (
    <svg viewBox="0 0 1000 1000" aria-hidden>
      <circle cx="500" cy="500" r="496" style={{ fill: 'var(--p-bg)' }} />
      {zonalEvents.map((ev, i) => {
        const a0 = (i - 0.5) * STEP
        const a1 = (i + 0.5) * STEP
        const [bg, fg] = COLOURS[i % COLOURS.length]
        return (
          <g key={ev.id}>
            <path d={`M500 500 L${point(a0, 462)} A462 462 0 0 1 ${point(a1, 462)} Z`} style={{ fill: bg, stroke: 'var(--p-bg)' }} strokeWidth="4" />
            <g transform={`rotate(${i * STEP} 500 500)`} style={{ fill: fg }}>
              <text x="925" y="500" textAnchor="end" fontFamily="var(--f-gothic)" fontSize="58">
                {ev.name}
              </text>
              <text x="925" y="546" textAnchor="end" fontFamily="var(--f-gothic)" fontSize="34" opacity=".82">
                {ev.prizePool}
              </text>
            </g>
          </g>
        )
      })}
      <circle cx="500" cy="500" r="472" fill="none" style={{ stroke: 'color-mix(in srgb, var(--p-surface) 80%, var(--p-text))' }} strokeWidth="20" />
      {Array.from({ length: 40 }, (_, i) => {
        const [x, y] = point(i * 9, 472).split(' ')
        return <circle key={i} cx={x} cy={y} r="8" style={{ fill: i % 2 ? 'var(--p-light-halo)' : 'var(--p-interact)' }} />
      })}
      <circle cx="500" cy="500" r="128" style={{ fill: 'var(--p-surface)', stroke: 'var(--p-metal)' }} strokeWidth="8" />
      <circle cx="500" cy="500" r="104" fill="none" style={{ stroke: 'var(--p-signal)' }} strokeWidth="6" />
      <path d="M500 410 L520 480 L590 500 L520 520 L500 590 L480 520 L410 500 L480 480 Z" style={{ fill: 'var(--p-text)' }} />
      <circle cx="500" cy="500" r="20" style={{ fill: 'var(--p-hot)' }} />
    </svg>
  )
}

function Act({ ev, index, on, pinned, onQr }: { ev: ZonalEvent; index: number; on: boolean; pinned: boolean; onQr: (e: ZonalEvent) => void }) {
  return (
    <article className={`zact ${on ? 'is-on' : ''}`} inert={pinned && !on}>
      <figure className="zact__art">
        <img src={ev.image} alt={`${ev.name}: ${ev.category.toLowerCase()}`} width={620} height={660} loading="lazy" />
      </figure>
      <div className="zact__copy">
        <p className="zact__no">
          Act {index + 1} of {N} <i aria-hidden>✦</i> {ev.badge}
        </p>
        <h3 className="zact__name">{ev.name}</h3>
        <p className="zact__meta">
          {ev.category} · {ev.date}
        </p>
        <p className="zact__desc">{ev.description}</p>
        <dl className="zact__facts">
          <div>
            <dt>Prize pool</dt>
            <dd className="zact__prize">{ev.prizePool}</dd>
          </div>
          <div>
            <dt>Coordinator</dt>
            <dd>
              {ev.contact.name} · <a href={`tel:${ev.contact.tel}`}>{ev.contact.phone}</a>
            </dd>
          </div>
        </dl>
        <div className="zact__actions">
          <a className="btn" href={ev.unstopUrl} target="_blank" rel="noreferrer">
            Register on Unstop<span className="sr-only"> for {ev.name}</span>
          </a>
          <button className="zact__qr" onClick={() => onQr(ev)} aria-haspopup="dialog">
            Scan QR<span className="sr-only"> for {ev.name}</span>
          </button>
        </div>
      </div>
    </article>
  )
}

/** Scroll turns the wheel, and each wedge that reaches the pointer brings its act on stage. */
function Wheel() {
  const pinned = useMedia(PINNED)
  const root = useRef<HTMLElement>(null)
  const wheel = useRef<HTMLDivElement>(null)
  const pointer = useRef<HTMLSpanElement>(null)
  const trigger = useRef<ScrollTrigger | null>(null)
  const [active, setActive] = useState(0)
  const [qr, setQr] = useState<ZonalEvent | null>(null)
  const closeQr = useCallback(() => setQr(null), [])

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      const mm = gsap.matchMedia()
      mm.add(PINNED, () => {
        let current = 0
        const tween = gsap.to(wheel.current, {
          rotate: -(N - 1) * STEP,
          ease: 'none',
          scrollTrigger: {
            trigger: q('.zwheel__pin')[0],
            start: 'top top',
            end: () => `+=${(N - 1) * window.innerHeight * 0.9}`,
            pin: true,
            anticipatePin: 1,
            scrub: 0.5,
            onUpdate: (self) => {
              const i = Math.round(self.progress * (N - 1))
              if (i === current) return
              current = i
              setActive(i)
              gsap.fromTo(pointer.current, { rotate: i > 0 ? -22 : 22 }, { rotate: 0, duration: 0.9, ease: 'elastic.out(1, .35)', overwrite: true })
            },
          },
        })
        trigger.current = tween.scrollTrigger ?? null
        return () => {
          trigger.current = null
        }
      })
      mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
        gsap.to(wheel.current, { rotate: -360, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: 0.6 } })
        q('.zact').forEach((card) => gsap.from(card, { y: 70, autoAlpha: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: card, start: 'top 88%', once: true } }))
      })
    },
    { scope: root, dependencies: [pinned], revertOnUpdate: true },
  )

  const goTo = (i: number) => {
    const st = trigger.current
    if (!st) return
    const y = st.start + (i / (N - 1)) * (st.end - st.start)
    const lenis = getLenis()
    if (lenis) lenis.scrollTo(y, { duration: 1.4 })
    else window.scrollTo({ top: y, behavior: 'smooth' })
  }

  return (
    <section id="acts" ref={root} className={`zwheel ${pinned ? 'is-pinned' : ''}`} aria-labelledby="wheel-title">
      <div className="zwheel__pin">
        <div className="wrap zwheel__head">
          <p className="eyebrow">{zonalsMeta.prizePerks[0]}</p>
          <h2 id="wheel-title" className="zwheel__title">
            Spin for Your Stage
          </h2>
        </div>
        <div className="zwheel__wheel" aria-hidden>
          <span className="zwheel__stand" />
          <div className="zwheel__disc" ref={wheel}>
            <WheelArt />
          </div>
          <span className="zwheel__pointer" ref={pointer} />
        </div>
        <div className="zwheel__stage">
          {zonalEvents.map((ev, i) => (
            <Act key={ev.id} ev={ev} index={i} on={i === active} pinned={pinned} onQr={setQr} />
          ))}
        </div>
        {pinned && (
          <div className="zwheel__dots" role="group" aria-label="Jump to a competition">
            {zonalEvents.map((ev, i) => (
              <button key={ev.id} aria-pressed={i === active} aria-label={ev.name} onClick={() => goTo(i)} />
            ))}
          </div>
        )}
      </div>

      <DetailDialog open={!!qr} onClose={closeQr} labelledBy="qr-title">
        {qr && (
          <>
            <p className="playbill__cat">{northZone.name}</p>
            <h3 id="qr-title" className="playbill__title">
              {qr.name}
            </h3>
            <img className="zqr" src={qr.qr} alt={`QR code to apply for ${qr.name}`} width={305} height={305} />
            <p className="playbill__desc">Scan using Google Lens, Paytm, or any QR scanner on your phone to submit your application for {northZone.name}.</p>
            <p className="playbill__prov">
              Regional Coordinator: {qr.contact.name}, {qr.contact.phone}
            </p>
            <div className="playbill__actions">
              <a className="btn" href={qr.unstopUrl} target="_blank" rel="noreferrer">
                Register on Unstop
              </a>
            </div>
          </>
        )}
      </DetailDialog>
    </section>
  )
}

/** The prize pool, counted up behind a row of lit bulbs. */
function PrizeBand() {
  const root = useRef<HTMLElement>(null)
  useGSAP(
    () => {
      const el = root.current?.querySelector<HTMLElement>('.zprize__amount')
      if (el) countUp(el, '2,00,000', 'en-IN', '₹')
    },
    { scope: root },
  )
  return (
    <section ref={root} className="zprize" aria-label="Prize pool">
      <div className="wrap zprize__inner">
        <p className="eyebrow" data-reveal="up">
          Grand Zonal Rewards
        </p>
        <p className="zprize__amount">{zonalsMeta.totalPrizeLabel}</p>
        <p className="zprize__label" data-reveal="up">
          Prize Pool
        </p>
        <p className="zprize__note" data-reveal="lines">
          {zonalsMeta.prizeNote}
        </p>
        <ul className="zprize__perks" data-reveal="stagger">
          {zonalsMeta.prizePerks.map((p) => (
            <li key={p}>
              <i aria-hidden>✦</i> {p}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** Zonal Eliminations: the prize, the five competitions on the wheel, how it works, who to call. */
export default function Zonals() {
  return (
    <div className="page page--zonals">
      <BoothHero intro={zonalsIntro} banner={{ art: { src: '/assets/booths/jester.webp', w: 554, h: 900 }, top: 'Wheel of Chance', foot: 'Five acts · one wheel', tone: 'uv' }}>
        <ul className="phero__chips" aria-label="Status">
          <li>North Zone</li>
          <li>{northZone.shortDate}</li>
          <li>{northZone.status}</li>
        </ul>
        <button className="btn" onClick={() => scrollToTarget('#acts')}>
          See the five acts
        </button>
      </BoothHero>
      <PageBody>
        <PrizeBand />
        <Wheel />

        <section className="page-section page-section--paper" aria-labelledby="how-title">
          <div className="wrap zhow">
            <div>
              <SectionHead id="how-title" eyebrow="Competition Format & Advancement" title="How the Zonals Work" />
              <p className="zhow__text" data-reveal="lines">
                {northZone.notice}
              </p>
              <p className="zhow__text" data-reveal="lines">
                {zonalsMeta.format}
              </p>
            </div>
            <dl className="zspecs" data-reveal="stagger">
              {zonalSpecs.map((s) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="page-section" aria-labelledby="perks-title">
          <div className="wrap">
            <SectionHead id="perks-title" eyebrow="What You Win" title="More Than a Trophy" align="center" />
            <ul className="zperks" data-reveal="stagger">
              {zonalsMeta.perks.map((p, i) => (
                <li key={p.title}>
                  <span className="zperks__no">{String(i + 1).padStart(2, '0')}</span>
                  <h3>{p.title}</h3>
                  <p>{p.desc}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="page-section page-section--paper" aria-labelledby="zstats-title">
          <div className="wrap">
            <SectionHead id="zstats-title" eyebrow="The Stage You Are Playing For" title="Elan & nVision in Numbers" align="center" />
            <Stats items={festHighlights} />
          </div>
        </section>

        <ArtistMarquee />

        <section className="page-section page-section--paper" aria-labelledby="zcontact-title">
          <div className="wrap">
            <SectionHead id="zcontact-title" eyebrow="Get in Touch" title="Questions Before You Enter?" lede={`For queries regarding ${northZone.name} applications or event logistics, reach out to our regional leadership below.`} />
            <div className="zcontact">
              <ul className="zcontact__people" data-reveal="stagger">
                {zonalContacts.map((c) => (
                  <li key={c.tel}>
                    <span>{c.name}</span>
                    <a href={`tel:${c.tel}`}>{c.phone}</a>
                  </li>
                ))}
              </ul>
              <div className="zcontact__side" data-reveal="up">
                <p className="eyebrow">Official Email</p>
                <a className="zcontact__mail" href={`mailto:${zonalsEmail}`}>
                  {zonalsEmail}
                </a>
                <p className="zcontact__note">Official regional responses typically within 24 hours</p>
                <p className="zcontact__note">{zonalsPortalNote}</p>
              </div>
            </div>
          </div>
        </section>
      </PageBody>
    </div>
  )
}
