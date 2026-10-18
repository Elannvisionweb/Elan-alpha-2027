import { useMemo, useRef, useState } from 'react'
import { fest } from '../data/fest'
import { eventCategoryById, events, scheduleExtras } from '../data/pages/events'
import { orTba, timeRange } from '../lib/format'
import { Tba } from './page/Ornament'
import { gsap, revealChars, revealStagger, useGSAP } from '../lib/motion'
import { prefersReducedMotion } from '../lib/device'
import './schedule.css'

type Day = 1 | 2 | 3

interface Slot {
  id: string
  title: string
  start?: string
  end?: string
  venue?: string
  tag: string
  kind: 'event' | 'ceremony' | 'headliner' | 'break'
  placeholder: boolean
}

const KIND_LABEL = { ceremony: 'Ceremony', headliner: 'Headliner', break: 'Interval' } as const

export default function Schedule() {
  const root = useRef<HTMLElement>(null)
  const [day, setDay] = useState<Day>(1)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  const slots = useMemo(() => {
    const byDay: Record<Day, Slot[]> = { 1: [], 2: [], 3: [] }
    // events without a confirmed day are not placed on the running order yet
    for (const e of events) {
      if (e.day) byDay[e.day].push({ id: e.id, title: e.title, start: e.start, end: e.end, venue: e.venue, tag: eventCategoryById[e.category].label, kind: 'event', placeholder: e.placeholder })
    }
    for (const x of scheduleExtras) {
      byDay[x.day].push({ id: x.id, title: x.title, start: x.start, end: x.end, venue: x.venue, tag: KIND_LABEL[x.kind], kind: x.kind, placeholder: x.placeholder })
    }
    // timed slots in order; untimed ones keep their listed order at the end
    for (const d of [1, 2, 3] as Day[]) byDay[d].sort((a, b) => (a.start ?? '99').localeCompare(b.start ?? '99'))
    return byDay
  }, [])

  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      revealChars(q('.schedule__title')[0])
      revealStagger(q('.schedule__tab'), q('.schedule__tabs')[0], { stagger: 0.1 })
    },
    { scope: root },
  )

  // rows deal in like cards whenever the day changes
  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const q = gsap.utils.selector(root)
      gsap.from(q('.slot'), { y: 28, autoAlpha: 0, duration: 0.7, ease: 'expo.out', stagger: 0.06 })
      gsap.from(q('.schedule__daynum'), { yPercent: 30, autoAlpha: 0, duration: 0.9, ease: 'expo.out' })
    },
    { scope: root, dependencies: [day] },
  )

  const onKey = (e: React.KeyboardEvent, i: number) => {
    let next = i
    if (e.key === 'ArrowRight') next = (i + 1) % 3
    else if (e.key === 'ArrowLeft') next = (i + 2) % 3
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = 2
    else return
    e.preventDefault()
    setDay((next + 1) as Day)
    tabs.current[next]?.focus()
  }

  const info = fest.days[day - 1]
  return (
    <section id="schedule" ref={root} className="schedule section" aria-labelledby="schedule-title">
      <div className="wrap">
        <div className="schedule__head">
          <p className="eyebrow">Running Order</p>
          <h2 id="schedule-title" className="schedule__title display">
            The Schedule
          </h2>
          <p className="schedule__note">
            <Tba label="Running order TBA" /> Only fixed points are listed. The full running order will be published here.
          </p>
        </div>

        <div className="schedule__tabs" role="tablist" aria-label="Festival days">
          {fest.days.map((d, i) => (
            <button
              key={d.day}
              ref={(el) => {
                tabs.current[i] = el
              }}
              role="tab"
              id={`tab-day-${d.day}`}
              aria-selected={day === d.day}
              aria-controls={`panel-day-${d.day}`}
              tabIndex={day === d.day ? 0 : -1}
              className="schedule__tab ticket-btn"
              onClick={() => setDay(d.day)}
              onKeyDown={(e) => onKey(e, i)}
            >
              <span className="schedule__tab-label">{d.label}</span>
              <span className="schedule__tab-title">{d.title}</span>
              <span className="schedule__tab-date">{d.date === 'TBA' ? 'Date TBA' : d.date}</span>
            </button>
          ))}
        </div>

        <div className="schedule__body" role="tabpanel" id={`panel-day-${day}`} aria-labelledby={`tab-day-${day}`} tabIndex={0}>
          <div className="schedule__side" aria-hidden>
            <span className="schedule__daynum">{String(day).padStart(2, '0')}</span>
            <span className="schedule__dayname editorial">{info.title}</span>
          </div>
          <ol className="schedule__list">
            {slots[day].map((s) => (
              <li key={s.id} className={`slot is-${s.kind}`}>
                <span className="slot__time">{timeRange(s.start, s.end)}</span>
                <span className="slot__title">{s.title}</span>
                <span className="slot__tag">{s.tag}</span>
                <span className="slot__venue">{orTba(s.venue)}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
