import { useCallback, useMemo, useRef, useState } from 'react'
import { hasRegistration } from '../data/fest'
import { eventCategories, eventCategoryById, events, type EventCategoryId, type FestEvent } from '../data/pages/events'
import { dayLabel, orTba, timeRange } from '../lib/format'
import { gsap, revealChars, revealLines, scrollToTarget, ScrollTrigger, useGSAP } from '../lib/motion'
import CategoryIcon from './CategoryIcon'
import DetailDialog from './page/DetailDialog'
import { Tba } from './page/Ornament'
import './events.css'

type Filter = 'all' | EventCategoryId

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
  const cat = eventCategoryById[ev.category]
  return (
    <article className={`poster tone-${cat.tone}`} onPointerMove={tilt} onPointerLeave={untilt}>
      <div className="poster__inner">
        <div className="poster__burst" aria-hidden />
        <header className="poster__head">
          <span>
            No. {String(index + 1).padStart(2, '0')} <i aria-hidden>✦</i> {cat.label}
          </span>
        </header>
        <CategoryIcon id={cat.icon} className="poster__icon" />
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
            <dd>{orTba(ev.venue)}</dd>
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
            <span className="poster__reg is-soon">Registration TBA</span>
          )}
        </footer>
        {ev.placeholder && <span className="poster__stamp">Placeholder</span>}
      </div>
    </article>
  )
}

/** The fest programme as a wall of posters — pinned and scrolled sideways on desktop. */
export default function Events() {
  const root = useRef<HTMLElement>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<FestEvent | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const list = useMemo(() => (filter === 'all' ? events : events.filter((e) => e.category === filter)), [filter])
  const usedCats = useMemo(() => eventCategories.filter((c) => events.some((e) => e.category === c.id)), [])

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
            anticipatePin: 1,
            scrub: 0.8,
            invalidateOnRefresh: true,
            onUpdate: (self) => q('.events__progress i')[0]?.style.setProperty('transform', `scaleX(${self.progress})`),
          },
        })
        q('.poster').forEach((p) => {
          gsap.fromTo(p, { rotate: 2.5 }, { rotate: -2.5, ease: 'none', scrollTrigger: { trigger: p, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } })
        })
      })
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from(q('.events__track > li'), { y: 60, autoAlpha: 0, duration: 1, ease: 'expo.out', stagger: 0.06, scrollTrigger: { trigger: track, start: 'top 85%', once: true } })
      })
      requestAnimationFrame(() => ScrollTrigger.refresh())
    },
    { scope: root, dependencies: [filter], revertOnUpdate: true },
  )

  const cat = open ? eventCategoryById[open.category] : null
  return (
    <section id="programme" ref={root} className="events" aria-labelledby="events-title">
      <div className="events__pin">
        <div className="wrap events__head">
          <div className="events__heading">
            <p className="eyebrow">The Bill · {events.length} slots</p>
            <h2 id="events-title" className="events__title">
              <span className="events__title-main display">The Bill</span>
              <span className="events__title-sub script">of curiosities</span>
            </h2>
          </div>
          <div className="events__aside">
            <p className="events__intro">Pro shows, performances, attractions and activities across every ring of the big top.</p>
            <div className="events__filters" role="group" aria-label="Filter events by type">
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
              <Tba label="Placeholder line-up" /> Titles, dates and venues will replace these slots.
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

      <DetailDialog open={!!open} onClose={close} labelledBy="event-sheet-title" tone={cat?.tone}>
        {open && cat && (
          <>
            <p className="playbill__cat">
              <CategoryIcon id={cat.icon} className="playbill__icon" /> {cat.label}
            </p>
            <h3 id="event-sheet-title" className="playbill__title">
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
                <dd>{orTba(open.venue)}</dd>
              </div>
            </dl>
            {open.placeholder && <p className="playbill__prov">Placeholder — details to be confirmed by the organising team.</p>}
            {hasRegistration(open.registerUrl) && (
              <div className="playbill__actions">
                <a className="btn" href={open.registerUrl} target="_blank" rel="noreferrer">
                  Register
                </a>
              </div>
            )}
          </>
        )}
      </DetailDialog>
    </section>
  )
}
