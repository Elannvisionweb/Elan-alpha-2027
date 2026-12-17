import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../lib/router'
import { BOARDS, type StationId } from './boards'
import { panelFor } from './panels'
import { STICK, useExplore, walk } from './store'
import './explore.css'

/** every device can walk: keyboard and mouse, or the touch controls below */
export const canExplore = () => typeof window !== 'undefined'

/** touch first? Starts from the primary pointer, then follows whatever the visitor actually touches with */
function useTouchFirst() {
  const [touch, setTouch] = useState(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches)
  useEffect(() => {
    const on = (e: PointerEvent) => {
      if (e.pointerType === 'touch') setTouch(true)
      else if (e.pointerType === 'mouse') setTouch(false)
    }
    window.addEventListener('pointerdown', on, { passive: true })
    return () => window.removeEventListener('pointerdown', on)
  }, [])
  return touch
}

/**
 * Touch screens: a thumbstick wherever the left thumb lands (it rests bottom left so it can be found, follows the
 * thumb past its rim, and runs when pushed to the rim) and a jump button under the right thumb. A drag anywhere
 * else turns the camera and two fingers pinch to zoom, in ExploreMode's look handler (this layer is outside it).
 * Moves go straight to `walk` and the knob's style, so nothing here renders while walking.
 */
function TouchControls() {
  const zone = useRef<HTMLDivElement>(null)
  const base = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = zone.current
    const b = base.current
    const k = knob.current
    if (!el || !b || !k) return
    const R = 50
    let id = -1
    let ox = 0
    let oy = 0
    const rest = () => {
      ox = Math.max(84, window.innerWidth * 0.16)
      oy = window.innerHeight - Math.max(110, window.innerHeight * 0.17)
      b.style.transform = `translate(${ox}px, ${oy}px)`
    }
    const set = (dx: number, dy: number) => {
      k.style.transform = `translate(${dx}px, ${dy}px)`
      const d = Math.hypot(dx, dy)
      const m = Math.min(d, R) / R
      const live = m < STICK.dead ? 0 : (m - STICK.dead) / (1 - STICK.dead)
      walk.stick.x = live ? (dx / d) * live : 0
      walk.stick.y = live ? (-dy / d) * live : 0
      b.classList.toggle('is-run', live > STICK.run)
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      let dx = e.clientX - ox
      let dy = e.clientY - oy
      const d = Math.hypot(dx, dy)
      if (d > R) {
        // the stick comes along with the thumb, so turning round never runs out of travel
        ox += (dx / d) * (d - R)
        oy += (dy / d) * (d - R)
        dx = (dx / d) * R
        dy = (dy / d) * R
        b.style.transform = `translate(${ox}px, ${oy}px)`
      }
      set(dx, dy)
    }
    const down = (e: PointerEvent) => {
      if (id !== -1) return
      id = e.pointerId
      el.setPointerCapture(id)
      ox = e.clientX
      oy = e.clientY
      b.style.transform = `translate(${ox}px, ${oy}px)`
      b.classList.add('is-on')
      set(0, 0)
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = -1
      set(0, 0)
      b.classList.remove('is-on', 'is-run')
      rest()
    }
    rest()
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    window.addEventListener('resize', rest)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      window.removeEventListener('resize', rest)
      walk.stick.x = walk.stick.y = 0
    }
  }, [])
  const jump = (on: boolean) => {
    if (on) {
      walk.keys.add('Space')
      walk.jumpAsk = 0
    } else walk.keys.delete('Space')
  }
  return (
    <>
      <div ref={zone} className="explore-touch__zone" />
      <div ref={base} className="explore-touch__stick" aria-hidden>
        <div ref={knob} className="explore-touch__knob" />
      </div>
      <button
        className="explore-touch__jump"
        aria-label="Jump"
        onPointerDown={() => jump(true)}
        onPointerUp={() => jump(false)}
        onPointerCancel={() => jump(false)}
        onPointerLeave={() => jump(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        Jump
      </button>
    </>
  )
}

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
  const touch = useTouchFirst()
  const board = BOARDS.find((b) => b.id === near)
  const content = useMemo(() => (panel ? panelFor(panel as StationId) : null), [panel])

  useEffect(() => {
    if (panel) closeBtn.current?.focus()
  }, [panel])

  if (mode === 'off') return null
  return (
    <div className={`explore ${mode === 'leaving' ? 'is-leaving' : ''} ${touch ? 'is-touch' : ''}`} data-no-drag>
      {touch && !panel && mode === 'on' && <TouchControls />}

      <button className="explore__back" onClick={exit}>
        <span aria-hidden>←</span> Back to the show <kbd>Esc</kbd>
      </button>

      {loading && <p className="explore__loading">Opening the gates…</p>}

      {!panel && touch && (
        <p className="explore__hint" aria-label="Controls">
          <span>Left thumb walks, push to the rim to run</span>
          <span>Drag to look, pinch to zoom</span>
        </p>
      )}

      {!panel && !touch && (
        <ul className="explore__keys" aria-label="Controls">
          <li>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> run
          </li>
          <li>
            <kbd>Shift</kbd> sprint
          </li>
          <li>
            <kbd>Space</kbd> jump
          </li>
          <li>
            <kbd>←</kbd>
            <kbd>→</kbd> / <kbd>drag</kbd> look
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

      {content && (
        // data-lenis-prevent: the page's smooth scroller is stopped while walking and would swallow the panel's scroll
        <div className="explore__veil" data-lenis-prevent onPointerDown={(e) => e.target === e.currentTarget && closePanel()}>
          <article className="explore-panel" role="dialog" aria-modal="true" aria-labelledby="ex-title">
            <header className="explore-panel__head">
              <p className="explore-panel__kicker">{content.kicker}</p>
              <h2 id="ex-title" className="explore-panel__title">
                {content.title}
              </h2>
              <p className="explore-panel__script">{content.script}</p>
            </header>
            <p className="explore-panel__lede">{content.lede}</p>
            <div className="explore-panel__cats">
              {content.cards.map((c) => (
                <section key={c.title} className="explore-panel__cat">
                  <h3>{c.title}</h3>
                  {c.sub && <p className="explore-panel__sub">{c.sub}</p>}
                  {c.body && <p className="explore-panel__body">{c.body}</p>}
                  {c.items && (
                    <ul>
                      {c.items.map((x) => (
                        <li key={x.text}>
                          <span>{x.text}</span>
                          {x.href ? (
                            <a href={x.href} target="_blank" rel="noreferrer">
                              {x.hrefLabel ?? 'Open ↗'}
                            </a>
                          ) : (
                            x.note && <em>{x.note}</em>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
            <footer className="explore-panel__foot">
              <Link
                to={content.page.to}
                className="explore-panel__link"
                onClick={() => {
                  closePanel()
                  useExplore.getState().exit()
                }}
              >
                {content.page.label} →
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
