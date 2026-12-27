import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import './recovery.css'

/**
 * Never a blank screen. If a page's code fails to load (a dropped connection, or an old file asked for just after
 * a deploy) or a page throws while rendering, the visitor gets this card instead of an empty red or black screen:
 * the boot backdrop is cleared, a stale-file error reloads the page once on its own, and otherwise a button does.
 */

const RELOAD_KEY = 'elan:boot-reload'

/** a failed dynamic import: the file is gone (a new deploy) or the connection dropped */
export function isChunkError(err: unknown) {
  const m = err instanceof Error ? `${err.name} ${err.message}` : String(err)
  return /ChunkLoadError|dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch|Unable to preload CSS/i.test(m)
}

/**
 * Reload, first fetching this page's build files again past the browser cache (index.html's boot script:
 * a copy cached as the wrong thing, HTML kept for a year under a build file's name, otherwise survives every reload).
 */
function reload() {
  const repairing = (window as Window & { __elanReload?: () => void }).__elanReload
  if (repairing) repairing()
  else window.location.reload()
}

/** reload the page, at most once a minute (so a file that is really missing can't loop) */
export function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0
    if (Date.now() - last < 60000) return false
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    return false
  }
  reload()
  return true
}

/** the static boot backdrop in index.html: gone, whatever happened */
export function clearBoot() {
  document.getElementById('boot')?.remove()
}

function Card({ chunk, onRetry }: { chunk: boolean; onRetry: () => void }) {
  useEffect(() => {
    clearBoot()
  }, [])
  return (
    <div className="recovery" role="alert">
      <p className="recovery__kicker">Elan &amp; nVision</p>
      <h1 className="recovery__title">The curtain caught</h1>
      <p className="recovery__text">
        {chunk ? 'Part of the page didn’t arrive, usually a dropped connection or an update that just went live.' : 'Something went wrong while setting the stage.'} A reload
        fixes it.
      </p>
      <button type="button" className="recovery__btn" onClick={onRetry}>
        Tap to reload
      </button>
    </div>
  )
}

interface Props {
  children: ReactNode
  /** a page-level boundary sits inside the site's frame; the root one covers the whole screen */
  page?: boolean
}
interface State {
  error: unknown
}

export class Recovery extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: unknown): State {
    return { error }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('[ELAN] recovered from', error, info.componentStack)
    // a stale or dropped file: one quiet reload usually fixes it before the visitor reads anything
    if (isChunkError(error)) reloadOnce()
  }

  render() {
    if (this.state.error == null) return this.props.children
    return (
      <div className={this.props.page ? 'recovery-page' : 'recovery-root'}>
        <Card chunk={isChunkError(this.state.error)} onRetry={reload} />
      </div>
    )
  }
}
