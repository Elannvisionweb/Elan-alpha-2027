import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'

/**
 * A deliberately tiny History-API router: the site has a handful of flat pages,
 * so a dependency would add more than it gives. Paths are real URLs (/events),
 * which needs the host to serve index.html for unknown paths — Vite does this
 * in dev and preview; see README for production hosting.
 */

type Listener = () => void
const listeners = new Set<Listener>()
const notify = () => listeners.forEach((l) => l())

/** Called by the page-transition curtain; returns a promise that resolves once it is closed. */
let beforeNavigate: ((to: string) => Promise<void>) | null = null
export function setNavigationGuard(fn: ((to: string) => Promise<void>) | null) {
  beforeNavigate = fn
}

const normalise = (p: string) => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p) || '/'

/** pages that were folded into another: old links land on the new one (About lives on Contact now) */
const MOVED: Record<string, string> = { '/about': '/contact', '/zonals': '/competitions' }
const resolve = (p: string) => MOVED[p] ?? p
/** rewrite a moved page's URL in place, so the address bar and history show where you really are */
function fixMovedUrl() {
  const p = normalise(window.location.pathname)
  if (MOVED[p]) history.replaceState(history.state, '', MOVED[p] + window.location.search + window.location.hash)
}
fixMovedUrl()

export const currentPath = () => normalise(window.location.pathname)

let pending = false
export async function navigate(href: string, opts: { replace?: boolean } = {}) {
  const url = new URL(href, window.location.href)
  const to = resolve(normalise(url.pathname))
  if (to === currentPath()) {
    // same page: just follow the hash (or go to the top)
    if (url.hash) document.querySelector(url.hash)?.scrollIntoView({ behavior: 'smooth' })
    else window.dispatchEvent(new CustomEvent('elan:top'))
    return
  }
  if (pending) return
  pending = true
  try {
    if (beforeNavigate) await beforeNavigate(to)
    history[opts.replace ? 'replaceState' : 'pushState'](null, '', to + url.hash)
    notify()
  } finally {
    pending = false
  }
}

window.addEventListener('popstate', () => {
  fixMovedUrl()
  notify()
})

function subscribe(l: Listener) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function usePath() {
  return useSyncExternalStore(subscribe, currentPath)
}

/** An <a> that navigates in-app for plain left clicks and behaves normally otherwise. */
export function Link({ to, onClick, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(to)
  }
  return <a href={to} onClick={handle} {...rest} />
}
