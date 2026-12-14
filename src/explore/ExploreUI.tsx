import { useEffect, useRef } from 'react'
import { fest } from '../data/fest'
import { competitionCategories, competitions, competitionsIntro } from '../data/pages/competitions'
import { Link } from '../lib/router'
import { BOARDS } from './boards'
import { useExplore } from './store'
import './explore.css'

/** touch-only devices have no keyboard for the walk yet: they keep the cinematic page */
export const canExplore = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches

/** the landing's second button: leave the cinematic view and walk the midway */
export function ExploreButton({ onWarm }: { onWarm: () => void }) {
  const enter = useExplore((s) => s.enter)
  if (!canExplore()) return null
  return (
    <button className="btn explore-btn" onPointerEnter={onWarm} onFocus={onWarm} onClick={enter}>
      Explore the Carnival
    </button>
  )
}

/** the heads-up layer while exploring: controls, the way back, the board prompt and the board's panel */
export default function ExploreUI() {
  const mode = useExplore((s) => s.mode)
  const near = useExplore((s) => s.near)
  const panel = useExplore((s) => s.panel)
  const loading = useExplore((s) => s.loading)
  const exit = useExplore((s) => s.exit)
  const closePanel = useExplore((s) => s.closePanel)
  const openPanel = useExplore((s) => s.openPanel)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const board = BOARDS.find((b) => b.id === near)

  useEffect(() => {
    if (panel) closeBtn.current?.focus()
  }, [panel])

  if (mode === 'off') return null
  return (
    <div className={`explore ${mode === 'leaving' ? 'is-leaving' : ''}`} data-no-drag>
      <button className="explore__back" onClick={exit}>
        <span aria-hidden>←</span> Back to the show <kbd>Esc</kbd>
      </button>

      {loading && <p className="explore__loading">Opening the gates…</p>}

      {!panel && (
        <ul className="explore__keys" aria-label="Controls">
          <li>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> walk
          </li>
          <li>
            <kbd>Shift</kbd> run
          </li>
          <li>
            <kbd>drag</kbd> look
          </li>
          <li>
            <kbd>E</kbd> read
          </li>
        </ul>
      )}

      {board && !panel && (
        <button className="explore__prompt" onClick={() => openPanel(board.id)}>
          <kbd>E</kbd> {board.prompt}
        </button>
      )}

      {panel === 'competitions' && (
        <div className="explore__veil" onPointerDown={(e) => e.target === e.currentTarget && closePanel()}>
          <article className="explore-panel" role="dialog" aria-modal="true" aria-labelledby="ex-title">
            <header className="explore-panel__head">
              <p className="explore-panel__kicker">The Midway Notice · {fest.datesLabel}</p>
              <h2 id="ex-title" className="explore-panel__title">
                {competitionsIntro.title}
              </h2>
              <p className="explore-panel__script">{competitionsIntro.script}</p>
            </header>
            <p className="explore-panel__lede">{competitionsIntro.intro}</p>
            <div className="explore-panel__cats">
              {competitionCategories.map((c) => (
                <section key={c.id} className="explore-panel__cat">
                  <h3>{c.label}</h3>
                  <p>{c.blurb}</p>
                  <ul>
                    {competitions
                      .filter((x) => x.category === c.id)
                      .map((x) => (
                        <li key={x.id}>
                          <span>{x.placeholder ? 'To be announced' : x.title}</span>
                          {x.registerUrl ? (
                            <a href={x.registerUrl} target="_blank" rel="noreferrer">
                              Register ↗
                            </a>
                          ) : (
                            <em>Soon</em>
                          )}
                        </li>
                      ))}
                  </ul>
                </section>
              ))}
            </div>
            <footer className="explore-panel__foot">
              <Link
                to="/competitions"
                className="explore-panel__link"
                onClick={() => {
                  closePanel()
                  useExplore.getState().exit()
                }}
              >
                Open the full competitions page →
              </Link>
              <button ref={closeBtn} className="explore-panel__close" onClick={closePanel}>
                Back to the midway <kbd>E</kbd>
              </button>
            </footer>
          </article>
        </div>
      )}
    </div>
  )
}
