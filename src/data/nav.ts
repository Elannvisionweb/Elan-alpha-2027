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
  { path: '/', label: 'Home', title: 'ELAN · The Evil Circus', inNav: false },
  { path: '/about', label: 'About', title: 'About Us · ELAN', inNav: true },
  { path: '/events', label: 'Events', title: 'Events · ELAN', inNav: true },
  { path: '/competitions', label: 'Competitions', title: 'Competitions · ELAN', inNav: true },
  { path: '/workshops', label: 'Workshops', title: 'Workshops · ELAN', inNav: true },
  { path: '/accommodation', label: 'Accommodation', title: 'Accommodation · ELAN', inNav: true },
  { path: '/sponsors', label: 'Sponsors', title: 'Sponsors · ELAN', inNav: true },
  { path: '/contact', label: 'Contact', title: 'Contact Us · ELAN', inNav: true },
]

export const NAV_LINKS = ROUTES.filter((r) => r.inNav)
