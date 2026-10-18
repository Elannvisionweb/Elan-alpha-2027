import { useEffect, useMemo, useRef, useState } from 'react'
import { categories, categoryById, events, hasRegistration, type CategoryId, type FestEvent } from '../data/fest'
import { dayLabel, timeRange } from '../lib/format'
import { gsap, getLenis, revealChars, revealLines, scrollToTarget, ScrollTrigger, useGSAP } from '../lib/motion'
import CategoryIcon from './CategoryIcon'
import './events.css'

type Filter = 'all' | CategoryId

function tilt(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width
  const y = (e.clientY - r.top) / r.height
  el.style.setProperty('--rx', `${(0.5 - y) * 8}deg`)
  el.style.setProperty('--ry', `${(x - 0.5) * 10}deg`)
  el.style.setProperty('--mx', `${x * 100}%`)
  el.style.setProperty('--my', `${y * 100}%`)
}
function untilt(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget
  el.style.setProperty('--rx', '0deg')
  el.style.setProperty('--ry', '0deg')
}

function Poster({ ev, index, onOpen }: { ev: FestEvent; index: number; onOpen: (ev: FestEvent) => void }) {
  const cat = categoryById[ev.category]
  return (
    <article className={`poster tone-${cat.tone}`} onPointerMove={tilt} onPointerLeave={untilt}>
      <div className="poster__inner">
        <div className="poster__burst" aria-hidden />
        <header className="poster__head">
          <span>
            No. {String(index + 1).padStart(2, '0')} <i aria-hidden>✦</i> {cat.label}
          </span>
        </header>
        <CategoryIcon id={ev.category} className="poster__icon" />
        <h3 className="poster__title">{ev.title}</h3>
        <p className="poster__tag">{ev.tagline}</p>
        <dl className="poster__meta">
          <div>
            <dt>Day</dt>
            <dd>{dayLabel(ev.day)}</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd>{timeRange(ev.start, ev.end)}</dd>
          </div>
          <div>
            <dt>Venue</dt>
            <dd>{ev.venue}</dd>
          </div>
        </dl>
        <footer className="poster__actions">
          <button className="poster__more" onClick={() => onOpen(ev)} aria-haspopup="dialog">
            Details <span aria-hidden>→</span>
            <span className="sr-only"> about {ev.title}</span>
          </button>
          {hasRegistration(ev.registerUrl) ? (
            <a className="poster__reg" href={ev.registerUrl} target="_blank" rel="noreferrer">
              Register
            </a>
          ) : (
            <span className="poster__reg is-soon">Reg. opens soon</span>
          )}
        </footer>
        {ev.provisional && <span className="poster__stamp">Provisional</span>}
      </div>
    </article>
  )
}

export default function Events() {
  const root = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<FestEvent | null>(null)
  const list = useMemo(() => (filter === 'all' ? events : events.filter((e) => e.category === filter)), [filter])
  const usedCats = useMemo(() => categories.filter((c) => events.some((e) => e.category === c.id)), [])

  // heading reveals run once
  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealChars(q('.events__title-main')[0])
      revealLines(q('.events__intro')[0], { delay: 0.2 })
    },
    { scope: root },
  )

  // horizontal poster wall — pinned on desktop, swipeable on touch / small screens
  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      const track = q('.events__track')[0] as HTMLElement
      const mm = gsap.matchMedia()
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const distance = () => Math.max(0, track.scrollWidth - window.innerWidth + 80)
        const tween = gsap.to(track, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: q('.events__pin')[0],
            start: 'top top',
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.8,
            invalidateOnRefresh: true,
            onUpdate: (self) => q('.events__progress i')[0]?.style.setProperty('transform', `scaleX(${self.progress})`),
          },
        })
        // posters swing slightly as they travel, like cards on a line
        q('.poster').forEach((p) => {
          gsap.fromTo(
            p,
            { rotate: 2.5 },
            { rotate: -2.5, ease: 'none', scrollTrigger: { trigger: p, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } },
          )
        })
      })
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from(q('.events__track > li'), { y: 60, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.06, scrollTrigger: { trigger: track, start: 'top 85%', once: true } })
      })
      requestAnimationFrame(() => ScrollTrigger.refresh())
    },
    { scope: root, dependencies: [filter], revertOnUpdate: true },
  )

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      getLenis()?.stop()
    }
    const onClose = () => {
      setOpen(null)
      getLenis()?.start()
    }
    d.addEventListener('close', onClose)
    return () => d.removeEventListener('close', onClose)
  }, [open])

  const cat = open ? categoryById[open.category] : null
  return (
    <section id="events" ref={root} className="events" aria-labelledby="events-title">
      <div className="events__pin">
        <div className="wrap events__head">
          <div className="events__heading">
            <p className="eyebrow">The Acts · {events.length} on the bill</p>
            <h2 id="events-title" className="events__title">
              <span className="events__title-main display">The Bill</span>
              <span className="events__title-sub script">of curiosities</span>
            </h2>
          </div>
          <div className="events__aside">
            <p className="events__intro">Competitions, showcases and spectacles across every ring of the big top. Pick your poison — or try them all.</p>
            <div className="events__filters" role="group" aria-label="Filter events by category">
              <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
                All
              </button>
              {usedCats.map((c) => (
                <button key={c.id} aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
            <p className="events__note">
              <span className="provisional">Provisional</span> Draft line-up — dates, times and venues are subject to confirmation.
            </p>
          </div>
        </div>
        <div className="events__viewport">
          <ul className="events__track" aria-live="polite">
            {list.map((ev) => (
              <li key={ev.id}>
                <Poster ev={ev} index={events.indexOf(ev)} onOpen={setOpen} />
              </li>
            ))}
            <li className="events__more">
              <div className="events__more-inner">
                <span className="script">and more</span>
                <p>Further acts will be added to the bill as they are confirmed.</p>
                <a
                  href="#schedule"
                  className="btn btn--ghost"
                  onClick={(e) => {
                    e.preventDefault()
                    scrollToTarget('#schedule')
                  }}
                >
                  See the schedule
                </a>
              </div>
            </li>
          </ul>
        </div>
        <div className="wrap events__progress" aria-hidden>
          <i />
        </div>
      </div>

      <dialog ref={dialog} className="playbill" aria-labelledby="playbill-title" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        {open && cat && (
          <div className={`playbill__card tone-${cat.tone}`}>
            <button className="playbill__close" onClick={() => dialog.current?.close()} aria-label="Close details">
              ×
            </button>
            <p className="playbill__cat">
              <CategoryIcon id={open.category} className="playbill__icon" /> {cat.label}
            </p>
            <h3 id="playbill-title" className="playbill__title">
              {open.title}
            </h3>
            <p className="playbill__tag">{open.tagline}</p>
            <p className="playbill__desc">{open.description}</p>
            <dl className="playbill__meta">
              <div>
                <dt>Day</dt>
                <dd>{dayLabel(open.day)}</dd>
              </div>
              <div>
                <dt>Time</dt>
                <dd>{timeRange(open.start, open.end)}</dd>
              </div>
              <div>
                <dt>Venue</dt>
                <dd>{open.venue}</dd>
              </div>
            </dl>
            {open.provisional && <p className="playbill__prov">Provisional details — to be confirmed by the organising team.</p>}
            <div className="playbill__actions">
              {hasRegistration(open.registerUrl) ? (
                <a className="btn" href={open.registerUrl} target="_blank" rel="noreferrer">
                  Register for this act
                </a>
              ) : (
                <a
                  className="btn"
                  href="#tickets"
                  onClick={(e) => {
                    e.preventDefault()
                    dialog.current?.close()
                    scrollToTarget('#tickets')
                  }}
                >
                  Registration opens soon
                </a>
              )}
            </div>
          </div>
        )}
      </dialog>
    </section>
  )
}
