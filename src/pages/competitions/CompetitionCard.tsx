import { memo, type CSSProperties } from 'react'
import { rupees, type Competition } from '../../data/pages/competitions'
import { Arrow } from './CategoryPanel'
import { stageOf, statusLabel } from './model'
import Poster from './Poster'

export type CardSize = 'feature' | 'tall' | 'compact' | 'half' | 'wide'

/**
 * A competition in the discovery grid. The whole card opens its details (a
 * stretched button), Register stays its own link. Sizes come from the grid's
 * editorial rhythm, not from the card.
 */
function CompetitionCard({ c, size, shown, onOpen }: { c: Competition; size: CardSize; shown: boolean; onOpen: (id: string, from: HTMLElement) => void }) {
  const s = stageOf(c)
  return (
    <article className={`ccard ccard--${size}`} data-flip-id={c.id} data-id={c.id} hidden={!shown} style={{ '--a': s.accent } as CSSProperties}>
      <div className="ccard__visual">
        <div className="ccard__img">
          <Poster c={c} stage={s} sizes={size === 'feature' || size === 'wide' ? '(min-width: 1024px) 56vw, 92vw' : '(min-width: 1024px) 32vw, 92vw'} />
        </div>
        <span className="ccard__tag">{s.short}</span>
        <span className="ccard__peek" aria-hidden>
          <span>{c.type}</span>
          {c.prize ? <span>₹{rupees(c.prize)} prize pool</span> : null}
          <span className="ccard__peekgo">
            View details <Arrow />
          </span>
        </span>
      </div>
      <div className="ccard__body">
        <p className="ccard__type">
          {c.type}
          {c.status && <span className={`ccard__status is-${c.status}`}>{statusLabel[c.status]}</span>}
        </p>
        <h5 className="ccard__title">
          <button type="button" className="ccard__open" onClick={(e) => onOpen(c.id, e.currentTarget.closest('article')!)} aria-haspopup="dialog">
            {c.title}
            <span className="sr-only">, view details</span>
          </button>
        </h5>
        <span className="ccard__line" aria-hidden />
        <p className="ccard__desc">{c.description}</p>
        <div className="ccard__foot">
          {c.prize ? (
            <p className="ccard__prize">
              <small>Prize pool</small>₹{rupees(c.prize)}
            </p>
          ) : null}
          {c.registerUrl ? (
            <a className="ccard__reg" href={c.registerUrl} target="_blank" rel="noopener noreferrer">
              Register<span className="sr-only"> for {c.title} on Unstop (opens in a new tab)</span>
              <svg viewBox="0 0 24 24" aria-hidden>
                <path d="M7 17L17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
          ) : (
            <span className="ccard__reg is-soon">Registration soon</span>
          )}
        </div>
      </div>
    </article>
  )
}

export default memo(CompetitionCard)
