import { Fragment, useRef, type CSSProperties, type MouseEvent } from 'react'
import CategoryIcon from '../components/CategoryIcon'
import { arenas, competitionsIn, competitionsInGroup, competitionsPage as P, lakhs, prizeTotal, rupees, type Arena, type Competition, type CompetitionGroup } from '../data/pages/competitions'
import { scrollToTarget, useGSAP } from '../lib/motion'
import { setupCompetitionsMotion } from './competitionsMotion'
import '../components/page/page.css'
import './competitions.css'

const ROMAN = ['I', 'II', 'III', 'IV']
const pad = (n: number) => String(n).padStart(2, '0')
const arenaId = (a: Arena) => `arena-${a.id}`

/** in-page jumps go through the smooth scroller (and still work as plain anchors) */
function jump(e: MouseEvent<HTMLAnchorElement>, id: string) {
  e.preventDefault()
  scrollToTarget(`#${id}`, -40)
  history.replaceState(null, '', `#${id}`)
}

/**
 * Competitions: a stage, three arenas and every competition in them.
 *
 * Scroll path: the stage-lit title, a manifesto that lights up word by word, the
 * fest in numbers, three arena doors, then each arena. An arena's name inks in
 * as you reach it; on wide screens its competitions then run past sideways on a
 * pinned strip, on phones they stack like a dealt deck. A small dock keeps your
 * place across all three. All motion lives in competitionsMotion.ts.
 */
export default function Competitions() {
  const root = useRef<HTMLDivElement>(null)
  useGSAP(() => setupCompetitionsMotion(root.current!), { scope: root })

  return (
    <div className="page page--competitions" ref={root}>
      <Hero />
      <Story />
      <Numbers />
      <Doors />
      <div className="arenas" id="arenas">
        {arenas.map((a, i) => (
          <ArenaSection key={a.id} arena={a} index={i} next={arenas[i + 1]} />
        ))}
      </div>
      <Closing />
      <Dock />
    </div>
  )
}

/* ───────────── the stage ───────────── */

function Hero() {
  return (
    <section className="chero" aria-labelledby="page-title">
      <div className="chero__lights" aria-hidden>
        <i className="chero__beam chero__beam--l" />
        <i className="chero__beam chero__beam--c" />
        <i className="chero__beam chero__beam--r" />
        <i className="chero__floor" />
      </div>
      <div className="wrap chero__inner">
        <p className="eyebrow chero__eyebrow">{P.eyebrow} · Elan &amp; nVision 2027</p>
        <h1 id="page-title" className="chero__title display">
          {P.title.map((line, i) => (
            <Fragment key={line}>
              {i > 0 && ' '}
              <span className="chero__line">{line}</span>
            </Fragment>
          ))}
        </h1>
        <p className="chero__tag">{P.tagline}</p>
        <nav className="chero__arenas" aria-label="Jump to an arena">
          {arenas.map((a) => {
            const n = competitionsIn(a.id).length
            return (
              <a key={a.id} href={`#${arenaId(a)}`} data-arena={a.id} onClick={(e) => jump(e, arenaId(a))}>
                <CategoryIcon id={a.icon} className="chero__icon" />
                <span>{a.label}</span>
                <small>{n ? `${n} competitions` : 'Line-up soon'}</small>
              </a>
            )
          })}
        </nav>
      </div>
      <p className="chero__cue" aria-hidden>
        <span>Scroll</span>
        <i />
      </p>
    </section>
  )
}

/* ───────────── manifesto: lights up word by word ───────────── */

function Story() {
  const [lead, ...rest] = P.story
  return (
    <section className="cstory" aria-label="About the competitions">
      <div className="wrap cstory__inner">
        <p className="cstory__lead">{lead}</p>
        {rest.map((p) => (
          <p key={p} className="cstory__p">
            {p}
          </p>
        ))}
      </div>
    </section>
  )
}

/* ───────────── numbers ───────────── */

function Numbers() {
  return (
    <section className="cnums" aria-labelledby="nums-title">
      <div className="wrap">
        <h2 id="nums-title" className="cnums__title eyebrow">
          {P.numbersTitle}
        </h2>
        <dl className="cnums__grid">
          {P.numbers.map((s) => (
            <div key={s.label} className="cnum">
              <dt>{s.label}</dt>
              <dd className="cnum__v display" data-roll={s.value}>
                {s.value}
              </dd>
              <i className="cnum__rule" aria-hidden />
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

/* ───────────── three doors ───────────── */

function Doors() {
  return (
    <section className="cdoors" aria-labelledby="doors-title">
      <div className="wrap">
        <header className="cdoors__head">
          <p className="eyebrow">Three arenas</p>
          <h2 id="doors-title" className="cdoors__title display">
            {P.arenasTitle}
          </h2>
        </header>
        <ul className="cdoors__list">
          {arenas.map((a, i) => {
            const n = competitionsIn(a.id).length
            return (
              <li key={a.id} className="cdoor" data-arena={a.id}>
                <a href={`#${arenaId(a)}`} onClick={(e) => jump(e, arenaId(a))}>
                  <span className="cdoor__no">{ROMAN[i]}</span>
                  <CategoryIcon id={a.icon} className="cdoor__icon" />
                  <span className="cdoor__body">
                    <span className="cdoor__name display">{a.label}</span>
                    <span className="cdoor__tag">{a.tagline}</span>
                    <span className="cdoor__text">{a.pitch}</span>
                    <span className="cdoor__count">
                      {n ? `${n} competitions` : 'Line-up announced soon'} <span aria-hidden>↓</span>
                    </span>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/* ───────────── an arena ───────────── */

function ArenaSection({ arena: a, index, next }: { arena: Arena; index: number; next?: Arena }) {
  const list = competitionsIn(a.id)
  const groups = a.groups.filter((g) => competitionsInGroup(a.id, g.id).length)
  const total = prizeTotal(list)
  const titleId = `${arenaId(a)}-title`
  // cards are numbered across the whole arena, in the order they're shown
  const numberOf = new Map(groups.flatMap((g) => competitionsInGroup(a.id, g.id)).map((c, i) => [c.id, i + 1]))

  return (
    <section className="arena" id={arenaId(a)} data-arena={a.id} aria-labelledby={titleId} data-count={list.length}>
      <header className="arena__head wrap">
        <p className="arena__no">
          Arena {ROMAN[index]} <span aria-hidden>·</span> {a.label}
        </p>
        <h2 id={titleId} className="arena__word display">
          <span className="sr-only">{a.label} competitions</span>
          <span className="arena__ghost" aria-hidden>
            {a.label}
          </span>
          <span className="arena__ink" aria-hidden>
            <span className="arena__inktext">{a.label}</span>
          </span>
        </h2>
        <div className="arena__intro">
          <div className="arena__lead">
            <p className="arena__headline">{a.headline ?? a.tagline}</p>
            {list.length > 0 && (
              <ul className="arena__facts">
                <li>
                  <b className="display" data-roll={String(list.length)}>
                    {list.length}
                  </b>
                  Competitions
                </li>
                <li>
                  <b className="display" data-roll={String(groups.length)}>
                    {groups.length}
                  </b>
                  Categories
                </li>
                {total > 0 && (
                  <li>
                    <b className="display">
                      <span className="rupee">₹</span>
                      <span data-roll={lakhs(total)}>{lakhs(total)}</span>
                    </b>
                    Lakhs in prizes
                  </li>
                )}
              </ul>
            )}
          </div>
          <div className="arena__story">
            {(a.story ?? [a.pitch]).map((p) => (
              <p key={p}>{p}</p>
            ))}
            <p className="arena__when">
              {P.dates} <span aria-hidden>·</span> {P.venue}
            </p>
          </div>
        </div>
      </header>

      {list.length ? (
        <div className="arena__stage">
          <div className="arena__back display" aria-hidden>
            {a.label}
          </div>
          <div className="arena__track">
            {groups.map((g, gi) => {
              const items = competitionsInGroup(a.id, g.id)
              return (
                <div key={g.id} className="arena__group">
                  <Plate group={g} number={gi + 1} items={items} />
                  {items.map((c, ci) => [
                    <i key={`${c.id}-mark`} className="comp__mark" aria-hidden />,
                    <Card key={c.id} c={c} group={g} n={numberOf.get(c.id) ?? ci + 1} of={list.length} depth={ci} />,
                  ])}
                </div>
              )
            })}
            <div className="arena__end">
              <p className="arena__endline">That's the {a.label.toLowerCase()} line-up.</p>
              {next ? (
                <a className="btn btn--ghost" href={`#${arenaId(next)}`} onClick={(e) => jump(e, arenaId(next))}>
                  Next arena: {next.label} <span aria-hidden>↓</span>
                </a>
              ) : (
                <a className="btn btn--ghost" href="#competitions-close" onClick={(e) => jump(e, 'competitions-close')}>
                  See you there <span aria-hidden>↓</span>
                </a>
              )}
            </div>
          </div>
          <div className="arena__rail" aria-hidden>
            <i className="arena__fill" />
            {groups.map((g) => (
              <span key={g.id} className="arena__tick">
                {g.short}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="arena__soon wrap">
          <div className="arena__sealed" aria-hidden>
            {[0, 1, 2].map((i) => (
              <i key={i}>
                <CategoryIcon id={a.icon} />
              </i>
            ))}
          </div>
          <div className="arena__soontext">
            <p className="arena__soonlabel">Line-up · Coming soon</p>
            <p>The {a.label.toLowerCase()} competitions are being finalised and will be announced here, with prizes and registration links for each one.</p>
          </div>
        </div>
      )}
    </section>
  )
}

function Plate({ group: g, number, items }: { group: CompetitionGroup; number: number; items: Competition[] }) {
  const prize = prizeTotal(items)
  return (
    <article className="plate" aria-labelledby={`grp-${g.id}`}>
      <div className="plate__in">
        <span className="plate__num display" aria-hidden>
          {pad(number)}
        </span>
        <p className="plate__kicker">
          <CategoryIcon id={g.icon} className="plate__icon" />
          Category {pad(number)}
        </p>
        <h3 id={`grp-${g.id}`} className="plate__title display">
          {g.title}
        </h3>
        <p className="plate__headline">{g.headline}</p>
        <p className="plate__text">{g.text}</p>
        {g.kicker && <p className="plate__sign">{g.kicker}</p>}
        <p className="plate__meta">
          {items.length} competitions{prize > 0 && <> · ₹{rupees(prize)} in prizes</>}
        </p>
      </div>
    </article>
  )
}

function Card({ c, group, n, of, depth }: { c: Competition; group: CompetitionGroup; n: number; of: number; depth: number }) {
  return (
    <article className="comp" style={{ '--d': depth } as CSSProperties} data-n={n} data-group={group.short} aria-labelledby={`comp-${c.id}`}>
      <div className="comp__in">
        <i className="comp__glow" aria-hidden />
        <span className="comp__ghost display" aria-hidden>
          {pad(n)}
        </span>
        <header className="comp__top">
          <span className="comp__index">
            {pad(n)}
            <small>/{pad(of)}</small>
          </span>
          <span className="comp__group">
            <CategoryIcon id={group.icon} className="comp__icon" />
            {group.short}
          </span>
        </header>
        <h4 id={`comp-${c.id}`} className="comp__title display">
          {c.title}
        </h4>
        <p className="comp__type">{c.type}</p>
        <p className="comp__desc">{c.description}</p>
        <footer className="comp__foot">
          {c.prize ? (
            <p className="comp__prize">
              <span className="comp__plabel">Prize pool</span>
              <span className="comp__pval display">
                <span className="rupee">₹</span>
                <span data-roll={rupees(c.prize)}>{rupees(c.prize)}</span>
              </span>
            </p>
          ) : null}
          {c.registerUrl ? (
            <a className="btn comp__cta" href={c.registerUrl} target="_blank" rel="noreferrer">
              Register
              <span className="sr-only"> for {c.title} on Unstop (opens in a new tab)</span>
              <span aria-hidden>↗</span>
            </a>
          ) : (
            <span className="tba">Registration soon</span>
          )}
        </footer>
        <i className="comp__shade" aria-hidden />
      </div>
    </article>
  )
}

/* ───────────── more than a competition ───────────── */

function Closing() {
  const { closing } = P
  const row = [...closing.perks, ...closing.perks]
  return (
    <section className="cclose" id="competitions-close" aria-labelledby="close-title">
      <div className="cclose__rows" aria-hidden>
        <div className="cclose__row">
          {row.map((p, i) => (
            <span key={i} className={i % 2 ? 'is-outline' : ''}>
              {p}
              <i>✦</i>
            </span>
          ))}
        </div>
        <div className="cclose__row cclose__row--rev">
          {[...row].reverse().map((p, i) => (
            <span key={i} className={i % 2 ? '' : 'is-outline'}>
              {p}
              <i>✦</i>
            </span>
          ))}
        </div>
      </div>
      <div className="wrap cclose__inner">
        <p className="eyebrow">{closing.eyebrow}</p>
        <p className="cclose__text">{closing.text}</p>
        <h2 id="close-title" className="cclose__title display">
          {closing.signoff}
        </h2>
        <p className="cclose__dates">
          {P.dates} <span aria-hidden>·</span> {P.venue}
        </p>
        <a className="btn" href="#arenas" onClick={(e) => jump(e, 'arenas')}>
          Pick your arena
        </a>
      </div>
    </section>
  )
}

/* ───────────── the dock: where you are among the arenas ───────────── */

function Dock() {
  return (
    <nav className="cdock" aria-label="Competition arenas">
      <div className="cdock__tabs">
        {arenas.map((a) => (
          <a key={a.id} href={`#${arenaId(a)}`} data-arena={a.id} onClick={(e) => jump(e, arenaId(a))}>
            {a.label}
          </a>
        ))}
      </div>
      <p className="cdock__where" aria-hidden>
        <b className="cdock__i">00</b>
        <span className="cdock__of">/00</span>
        <span className="cdock__group" />
      </p>
      <i className="cdock__bar" aria-hidden>
        <i className="cdock__fill" />
      </i>
    </nav>
  )
}
