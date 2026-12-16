import type { CSSProperties, MouseEvent } from 'react'
import { rupees } from '../../data/pages/competitions'
import { pad, type Stage } from './model'
import Poster from './Poster'

export const Arrow = () => (
  <svg className="carrow" viewBox="0 0 24 24" aria-hidden>
    <path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

/**
 * One category as an editorial cover: its number, its picture, its name.
 * A real link (?category=…) so it also works in a new tab; a plain click plays
 * the chapter transition into its competitions instead.
 */
export default function CategoryPanel({ stage, index, no, lineup, href, flipId, onChoose }: { stage: Stage; index: number; no?: string; lineup?: string[]; href?: string; flipId?: string; onChoose: (s: Stage, from: HTMLElement) => void }) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    onChoose(stage, e.currentTarget)
  }
  const n = stage.items.length
  return (
    <a className={`cpanel${stage.soon ? ' is-soon' : ''}`} href={href ?? `?category=${stage.id}`} onClick={go} data-stage={stage.id} data-flip-id={flipId} style={{ '--a': stage.accent, '--pos': `${30 + ((index * 23) % 50)}%` } as CSSProperties}>
      <span className="cpanel__top">
        <span className="cpanel__no">{no ?? pad(index + 1)}</span>
        <span className="cpanel__arena">{stage.arena.label}</span>
      </span>
      <span className="cpanel__visual">
        <span className="cpanel__mask">
          <span className="cpanel__shift">
            <span className="cpanel__img">
              <Poster stage={stage} sizes="(min-width: 1024px) 30vw, 80vw" />
            </span>
          </span>
        </span>
      </span>
      <span className="cpanel__body">
        <h3 className="cpanel__title">{stage.title}</h3>
        <span className="cpanel__headline">{stage.headline}</span>
        {lineup && lineup.length > 0 && <span className="cpanel__lineup">{lineup.join(' · ')}</span>}
        <span className="cpanel__foot">
          <span className="cpanel__meta">{stage.soon ? 'Line-up announced soon' : `${n} competition${n === 1 ? '' : 's'} · ₹${rupees(stage.prize)}`}</span>
          <span className="cpanel__go">
            {stage.soon ? 'Read more' : 'Explore'} <Arrow />
          </span>
        </span>
      </span>
    </a>
  )
}
