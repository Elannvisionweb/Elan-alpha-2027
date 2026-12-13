import { useCallback, useMemo, useRef, useState } from 'react'
import CategoryIcon from '../components/CategoryIcon'
import DetailDialog from '../components/page/DetailDialog'
import { SectionHead, Tba } from '../components/page/Ornament'
import PageBody from '../components/page/PageBody'
import BoothHero from '../components/page/BoothHero'
import { hasRegistration } from '../data/fest'
import { competitionCategories, competitions, competitionsIntro, participationSteps, type Competition, type CompetitionCategoryId } from '../data/pages/competitions'
import { prefersReducedMotion } from '../lib/device'
import { orTba } from '../lib/format'
import { gsap, scrollToTarget, useGSAP } from '../lib/motion'
import './competitions.css'

type Filter = 'all' | CompetitionCategoryId
type Category = (typeof competitionCategories)[number]
const catById = Object.fromEntries(competitionCategories.map((c) => [c.id, c])) as Record<CompetitionCategoryId, Category>
const countOf = (id: CompetitionCategoryId) => competitions.filter((c) => c.category === id).length
const ROMAN = ['I', 'II', 'III', 'IV']

const Value = ({ v }: { v?: string }) => (v ? <>{v}</> : <Tba label="TBA" />)

/**
 * Competitions is the entry board: three ring tokens that filter a board of
 * ticket stubs pinned to dark felt (prize, team, deadline on each stub), a
 * rulebook sheet per competition, and the steps to take part chalked beneath.
 */
export default function Competitions() {
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState<Competition | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const list = useMemo(() => (filter === 'all' ? competitions : competitions.filter((c) => c.category === filter)), [filter])
  const board = useRef<HTMLDivElement>(null)

  // tickets deal in whenever the ring changes
  useGSAP(
    () => {
      if (prefersReducedMotion() || !board.current) return
      gsap.from(board.current.querySelectorAll('.cticket'), {
        y: 40,
        autoAlpha: 0,
        duration: 0.8,
        ease: 'expo.out',
        stagger: 0.05,
        scrollTrigger: { trigger: board.current, start: 'top 85%', once: true },
      })
    },
    { scope: board, dependencies: [filter], revertOnUpdate: true },
  )

  const pick = (f: Filter) => {
    setFilter(f)
    const el = board.current
    if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) scrollToTarget(el, -110)
  }

  const cat = open ? catById[open.category] : null
  return (
    <div className="page page--competitions">
      <BoothHero intro={competitionsIntro} banner={{ art: { src: '/assets/booths/clown.webp', w: 450, h: 900 }, top: 'Challengers', foot: 'Step up · if you dare', tone: 'night' }}>
        <ul className="phero__chips" aria-label="Competition categories">
          {competitionCategories.map((c) => (
            <li key={c.id}>
              {c.label} · {countOf(c.id)}
            </li>
          ))}
        </ul>
      </BoothHero>
      <PageBody>
        {/* the three rings double as the filter */}
        <section className="ringside" aria-labelledby="rings-title">
          <div className="wrap">
            <SectionHead id="rings-title" eyebrow="Choose Your Ring" title="Three Rings, One Crown" lede="Pick a category to see its competitions. Titles, rules and prizes will be announced for each one." />
            <div className="rings" role="group" aria-label="Filter competitions by category" data-reveal="stagger">
              {competitionCategories.map((c, i) => {
                const n = countOf(c.id)
                return (
                  <button key={c.id} className={`ring tone-${c.tone}`} aria-pressed={filter === c.id} onClick={() => pick(filter === c.id ? 'all' : c.id)}>
                    <span className="ring__no">Ring {ROMAN[i]}</span>
                    <CategoryIcon id={c.icon} className="ring__icon" />
                    <span className="ring__label display">{c.label}</span>
                    <span className="ring__blurb">{c.blurb}</span>
                    <span className="ring__count">
                      {n} {n === 1 ? 'slot' : 'slots'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        {/* the board: one entry ticket per competition */}
        <section className="entry" aria-labelledby="board-title">
          <div className="wrap" ref={board}>
            <div className="board__head">
              <h2 id="board-title" className="board__title display">
                {filter === 'all' ? 'All Competitions' : `${catById[filter].label} Competitions`}
              </h2>
              <div className="board__filters" role="group" aria-label="Filter by category">
                {(['all', ...competitionCategories.map((c) => c.id)] as Filter[]).map((f) => (
                  <button key={f} aria-pressed={filter === f} onClick={() => pick(f)}>
                    {f === 'all' ? 'All' : catById[f].label}
                  </button>
                ))}
              </div>
            </div>
            <ul className="board" aria-live="polite">
              {list.map((c) => {
                const k = catById[c.category]
                const serial = String(competitions.indexOf(c) + 1).padStart(4, '0')
                return (
                  <li key={c.id} className={`cticket cat-${c.category}`}>
                    <div className="cticket__stub" aria-hidden>
                      <span className="cticket__admit">Admit one</span>
                      <CategoryIcon id={k.icon} className="cticket__icon" />
                      <span className="cticket__cat">{k.label}</span>
                      <span className="cticket__serial">No. {serial}</span>
                    </div>
                    <div className="cticket__main">
                      <h3 className="cticket__title">{c.title}</h3>
                      <p className="cticket__summary">{c.summary}</p>
                      <dl className="cticket__meta">
                        <div>
                          <dt>Prize pool</dt>
                          <dd>
                            <Value v={c.prizePool} />
                          </dd>
                        </div>
                        <div>
                          <dt>Team</dt>
                          <dd>
                            <Value v={c.teamSize} />
                          </dd>
                        </div>
                        <div>
                          <dt>Deadline</dt>
                          <dd>
                            <Value v={c.deadline} />
                          </dd>
                        </div>
                      </dl>
                    </div>
                    <div className="cticket__actions">
                      <button className="btn btn--ghost" onClick={() => setOpen(c)} aria-haspopup="dialog">
                        Rules &amp; details<span className="sr-only"> for {c.title}</span>
                      </button>
                      {hasRegistration(c.registerUrl) ? (
                        <a className="btn" href={c.registerUrl} target="_blank" rel="noreferrer">
                          Register<span className="sr-only"> for {c.title}</span>
                        </a>
                      ) : (
                        <Tba label="Registration TBA" />
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        {/* how to take part */}
        <section className="chalk" aria-labelledby="steps-title">
          <div className="wrap">
            <SectionHead id="steps-title" eyebrow="How to Take Part" title="From the Stands to the Ring" />
            <ol className="steps" data-reveal="stagger">
              {participationSteps.map((s, i) => (
                <li key={s.title} className="step">
                  <span className="step__no display">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="step__title">{s.title}</h3>
                  <p className="step__text">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </PageBody>

      <DetailDialog open={!!open} onClose={close} labelledBy="comp-sheet-title" tone={cat?.tone}>
        {open && cat && (
          <>
            <p className="playbill__cat">
              <CategoryIcon id={cat.icon} className="playbill__icon" /> {cat.label} competition
            </p>
            <h3 id="comp-sheet-title" className="playbill__title">
              {open.title}
            </h3>
            <p className="playbill__desc">{open.description}</p>
            <dl className="playbill__meta playbill__meta--wide">
              <div>
                <dt>Prize pool</dt>
                <dd>{orTba(open.prizePool)}</dd>
              </div>
              <div>
                <dt>Team size</dt>
                <dd>{orTba(open.teamSize)}</dd>
              </div>
              <div>
                <dt>Deadline</dt>
                <dd>{orTba(open.deadline)}</dd>
              </div>
              <div>
                <dt>Rounds</dt>
                <dd>{orTba(open.rounds)}</dd>
              </div>
              <div>
                <dt>Venue</dt>
                <dd>{orTba(open.venue)}</dd>
              </div>
              <div>
                <dt>Point of contact</dt>
                <dd>{open.contact ? [open.contact.name, open.contact.phone].filter(Boolean).join(' · ') : orTba()}</dd>
              </div>
            </dl>
            {open.placeholder && <p className="playbill__prov">Placeholder — details to be confirmed by the organising team.</p>}
            {(hasRegistration(open.rulebookUrl) || hasRegistration(open.registerUrl)) && (
              <div className="playbill__actions">
                {hasRegistration(open.rulebookUrl) && (
                  <a className="btn btn--ghost" href={open.rulebookUrl} target="_blank" rel="noreferrer">
                    Rulebook
                  </a>
                )}
                {hasRegistration(open.registerUrl) && (
                  <a className="btn" href={open.registerUrl} target="_blank" rel="noreferrer">
                    Register
                  </a>
                )}
              </div>
            )}
          </>
        )}
      </DetailDialog>
    </div>
  )
}
