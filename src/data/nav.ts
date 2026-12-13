/**
 * Site map — one entry per page. Every page has its own route; the order here is
 * the order of the navigation and footer. Titles feed the browser tab.
 */
export interface Route {
  path: string
  label: string
  /** browser tab title */
  title: string
  /** shown in the primary navigation (Home is reached through the logo) */
  inNav: boolean
}

export const ROUTES: Route[] = [
  { path: '/', label: 'Home', title: 'Elan & nVision · The Evil Circus', inNav: false },
  { path: '/about', label: 'About', title: 'About Us · Elan & nVision', inNav: true },
  { path: '/events', label: 'Events', title: 'Events · Elan & nVision', inNav: true },
  { path: '/zonals', label: 'Zonals', title: 'Zonal Eliminations · Elan & nVision', inNav: true },
  { path: '/competitions', label: 'Competitions', title: 'Competitions · Elan & nVision', inNav: true },
  { path: '/workshops', label: 'Workshops', title: 'Workshops · Elan & nVision', inNav: true },
  { path: '/accommodation', label: 'Accommodation', title: 'Accommodation · Elan & nVision', inNav: true },
  { path: '/sponsors', label: 'Sponsors', title: 'Sponsors · Elan & nVision', inNav: true },
  { path: '/contact', label: 'Contact', title: 'Contact Us · Elan & nVision', inNav: true },
  { path: '/campus-map', label: 'Campus Map', title: 'Campus Map · Elan & nVision', inNav: true },
]

export const NAV_LINKS = ROUTES.filter((r) => r.inNav)
