import type { CSSProperties, Ref } from 'react'
import { competitions } from '../../data/pages/competitions'
import { isArenaStage, NO_FILTER, stages, statuses, statusLabel, type Filter } from './model'

/**
 * Search and filters for the discovery grid. Sticks under the site nav while the
 * grid is on screen, so changing category is always one tap away. Each change
 * goes through `onChange`, which lets the grid record its layout first.
 */
export default function CompetitionFilters({ filter, shown, onChange, searchRef }: { filter: Filter; shown: number; onChange: (f: Filter) => void; searchRef: Ref<HTMLInputElement> }) {
  const active = filter.stage !== 'all' || filter.q !== '' || filter.status !== 'all'
  const set = (patch: Partial<Filter>) => onChange({ ...filter, ...patch })
  return (
    <div className="cfilters" role="search" aria-label="Find a competition">
      <div className="wrap cfilters__in">
        <label className="cfilters__search">
          <span className="sr-only">Search competitions by name</span>
          <svg viewBox="0 0 24 24" aria-hidden>
            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input ref={searchRef} type="search" value={filter.q} placeholder="Search competitions" autoComplete="off" enterKeyHint="search" onChange={(e) => set({ q: e.target.value })} />
          {filter.q && (
            <button type="button" className="cfilters__x" onClick={() => set({ q: '' })} aria-label="Clear search">
              ×
            </button>
          )}
        </label>

        <div className="cfilters__chips" role="group" aria-label="Category" data-spy={(filter.stage === 'all' || isArenaStage(filter.stage)) && !filter.q ? '' : undefined}>
          <span className="cfilters__here" aria-hidden />
          <button type="button" className="cchip" data-stage="all" aria-pressed={filter.stage === 'all'} onClick={() => set({ stage: 'all' })}>
            All <span className="cchip__n">{competitions.length}</span>
          </button>
          {stages.map((s) => (
            <button key={s.id} type="button" className="cchip" data-stage={s.id} aria-pressed={filter.stage === s.id} onClick={() => set({ stage: s.id })} style={{ '--a': s.accent } as CSSProperties}>
              {s.short} <span className="cchip__n">{s.soon ? 'soon' : s.items.length}</span>
            </button>
          ))}
        </div>

        {statuses.length > 0 && (
          <label className="cfilters__status">
            <span className="sr-only">Registration status</span>
            <select value={filter.status} onChange={(e) => set({ status: e.target.value as Filter['status'] })}>
              <option value="all">Any status</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {statusLabel[s]}
                </option>
              ))}
            </select>
          </label>
        )}

        <p className="cfilters__count" aria-live="polite">
          {shown === competitions.length ? `${shown} competitions` : `${shown} of ${competitions.length}`}
        </p>
        {active && (
          <button type="button" className="cfilters__clear" onClick={() => onChange(NO_FILTER)}>
            Clear filters
          </button>
        )}
      </div>
    </div>
  )
}
