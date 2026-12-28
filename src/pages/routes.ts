import { lazy, type ComponentType } from 'react'
import { ACCOMMODATION_ENABLED } from '../data/pages/accommodation'
import { CA_PROGRAM_ENABLED } from '../data/pages/caProgram'
import { EVENTS_ENABLED } from '../data/pages/events'
import { SPONSORS_ENABLED } from '../data/pages/sponsors'

/**
 * One lazily loaded chunk per page, so a visitor only downloads the page they
 * open — and the 3D stage (inside Home) only ever loads on the home page.
 * Paths must match src/data/nav.ts.
 */
const loaders: Record<string, () => Promise<{ default: ComponentType }>> = {
  '/': () => import('./Home'),
  ...(EVENTS_ENABLED ? { '/events': () => import('./EventsPage') } : {}),
  '/competitions': () => import('./Competitions'),
  '/workshops': () => import('./Workshops'),
  ...(ACCOMMODATION_ENABLED ? { '/accommodation': () => import('./Accommodation') } : {}),
  ...(SPONSORS_ENABLED ? { '/sponsors': () => import('./SponsorsPage') } : {}),
  ...(CA_PROGRAM_ENABLED ? { '/ca-program': () => import('./CaProgram') } : {}),
  '/contact': () => import('./Contact'),
  '/campus-map': () => import('./CampusMap'),
}
const notFound = () => import('./NotFound')

/** Page components by path; anything else renders NotFound. */
export const PAGES: Record<string, ComponentType> = Object.fromEntries(Object.entries(loaders).map(([path, load]) => [path, lazy(load)]))
export const NotFoundPage = lazy(notFound)

/** Fetch a page's chunk ahead of time (while the transition curtain closes). */
export const preloadPage = (path: string) => (loaders[path] ?? notFound)().catch(() => undefined)
