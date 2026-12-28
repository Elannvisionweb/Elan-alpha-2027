import { themed } from './fest'
import { ACCOMMODATION_ENABLED } from './pages/accommodation'
import { CA_PROGRAM_ENABLED } from './pages/caProgram'
import { EVENTS_ENABLED } from './pages/events'
import { SPONSORS_ENABLED } from './pages/sponsors'
/**
 * Site map — one entry per page. Every page has its own route; the order here is
 * the order of the navigation and footer. Titles feed the browser tab.
 */
export interface Route {
  path: string
  label: string
  /** browser tab title */
  title: string
  /** meta description (search results, link previews once rendered). Never the theme before the reveal */
  description: string
  /** shown in the primary navigation (Home is reached through the logo) */
  inNav: boolean
}

export const ROUTES: Route[] = [
  { path: '/', label: 'Home', title: themed('Elan & nVision · Gala of the Grotesque', 'Elan & nVision 2027'), description: 'Elan & nVision 2027, IIT Hyderabad’s 18th techno-cultural fest, Jan 8–10, Kandi, Sangareddy: competitions, workshops, events, pronites, CA Program, accommodation.', inNav: false },
  ...(EVENTS_ENABLED ? [{ path: '/events', label: 'Events', title: 'Events · Elan & nVision', description: 'Events at Elan & nVision 2027, IIT Hyderabad, January 8–10: pronites, workshops, shows, stalls and carnival games across the campus.', inNav: true }] : []),
  { path: '/competitions', label: 'Competitions', title: 'Competitions · Elan & nVision', description: 'Cultural, technical and literary competitions at Elan & nVision 2027, IIT Hyderabad’s techno-cultural fest, January 8–10.', inNav: true },
  { path: '/workshops', label: 'Workshops', title: 'Workshops · Elan & nVision', description: 'Hands-on workshops at Elan & nVision 2027, IIT Hyderabad: Generative and Agentic AI, drones, ROS with IoT and robotics, cyber security and more.', inNav: true },
  ...(ACCOMMODATION_ENABLED ? [{ path: '/accommodation', label: 'Accommodation', title: 'Accommodation · Elan & nVision', description: 'Stay on the IIT Hyderabad campus for Elan & nVision 2027, January 8–10: where to stay and how to book.', inNav: true }] : []),
  ...(SPONSORS_ENABLED ? [{ path: '/sponsors', label: 'Sponsors', title: 'Sponsors · Elan & nVision', description: 'Sponsors and partners of Elan & nVision 2027, the annual techno-cultural fest of IIT Hyderabad.', inNav: true }] : []),
  ...(CA_PROGRAM_ENABLED ? [{ path: '/ca-program', label: 'CA Program', title: 'Campus Ambassador Program · Elan & nVision', description: 'Join the Elan & nVision 2027 Campus Ambassador Program: represent IIT Hyderabad’s techno-cultural fest on your campus, earn points and win rewards.', inNav: true }] : []),
  { path: '/contact', label: 'Contact Us', title: 'Contact Us · Elan & nVision', description: 'Contact the Elan & nVision 2027 team at IIT Hyderabad for events, competitions, workshops, accommodation and sponsorship.', inNav: true },
  { path: '/campus-map', label: 'Campus Map', title: 'Campus Map · Elan & nVision', description: 'Campus map of IIT Hyderabad (Kandi, Sangareddy) for Elan & nVision 2027: find the venues, stages and stalls.', inNav: true },
]

export const NAV_LINKS = ROUTES.filter((r) => r.inNav)
