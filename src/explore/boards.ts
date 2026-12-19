import { fest, festHighlights, pastArtists, themed } from '../data/fest'
import { generalInfo, inclusions } from '../data/pages/accommodation'
import { competitionCategories, competitionsIntro } from '../data/pages/competitions'
import { eventKinds } from '../data/pages/events'
import { sponsorsIntro } from '../data/pages/sponsors'
import { workshops } from '../data/pages/workshops'
import { GROUND } from './world'

/**
 * The TV kiosks standing in the carnival. Only WHERE a kiosk stands, how its marquee reads and what its screen
 * loops lives here; the screen's slides and the panel's text are read from the site's own data modules
 * (src/data/**), so changing a date, a prize or a poster updates the kiosk with no remodelling.
 */
export type StationId = 'events' | 'competitions' | 'workshops' | 'stay' | 'sponsors'

/** one screen of a kiosk's loop */
export interface Slide {
  kicker: string
  title: string
  sub?: string
  /** a poster or illustration (a path under /public) */
  img?: string
}

export interface Board {
  id: StationId
  x: number
  z: number
  /** rotation about y; 0 faces +z (towards where the visitor starts) */
  yaw: number
  /** the marquee above the screen */
  sign: string
  /** the prompt, after "[E]" */
  prompt: string
  /** the kiosk's colour: its marquee, glow and marker */
  accent: string
  slides: Slide[]
}

const clip = (s: string, n: number) => {
  if (s.length <= n) return s
  const cut = s.lastIndexOf(' ', n)
  return `${s.slice(0, cut > 0 ? cut : n).replace(/[,.;:\s]+$/, '')}…`
}

const events: Slide[] = [
  { kicker: 'Three nights', title: 'Pronites', sub: 'Singers, bands, stand-up and DJs under the big lights. Headliners revealed soon.', img: eventKinds[0].art.src },
  { kicker: 'Learn by doing', title: 'Workshops', sub: clip(eventKinds[1].text, 120), img: eventKinds[1].art.src },
  { kicker: 'Pure fun', title: 'Informals', sub: clip(eventKinds[2].text, 120), img: eventKinds[2].art.src },
  { kicker: 'Past headliners', title: pastArtists.slice(0, 3).join(' · '), sub: pastArtists.slice(3, 9).join(' · '), img: '/assets/harlequin-rose.webp' },
]

const competitions: Slide[] = [
  { kicker: '30+ competitions', title: competitionsIntro.title, sub: clip(competitionsIntro.intro, 130), img: competitionsIntro.art.src },
  ...competitionCategories.map((c) => ({ kicker: 'Category', title: c.label, sub: c.blurb })),
]

const workshopSlides: Slide[] = workshops.map((w) => ({ kicker: w.domain, title: w.title, sub: `${w.dates} · ${w.venue}`, img: w.poster.src }))

const stay: Slide[] = [
  { kicker: 'Campus stay', title: 'One to three nights', sub: clip(generalInfo.charges.text, 130) },
  ...inclusions.map((i) => ({ kicker: 'Included', title: i.title, sub: clip(i.text, 110) })),
]

const sponsors: Slide[] = [
  { kicker: themed('Patrons of the Gala', 'Patrons of the Fest'), title: 'Partner with us', sub: clip(sponsorsIntro.intro, 120), img: sponsorsIntro.art.src },
  ...festHighlights.map((h) => ({ kicker: h.label, title: h.value, sub: clip(h.detail, 100) })),
]

/*
 * Placed along the walk as the designer set them in elan-world.blend (2026-12-19). Each spot was checked against
 * the collision grid (world.ts), so none stands inside a prop.
 */
export const BOARDS: Board[] = [
  { id: 'competitions', x: 8.25, z: 131.62, yaw: -0.3, sign: 'Competitions', prompt: 'View competitions', accent: '#ffb35c', slides: competitions },
  { id: 'events', x: -6.46, z: 107.6, yaw: 0.6, sign: 'Events', prompt: 'See the events', accent: '#ff5d7a', slides: events },
  { id: 'workshops', x: 7.79, z: 117.34, yaw: -0.55, sign: 'Workshops', prompt: 'See the workshops', accent: '#6fe3d0', slides: workshopSlides },
  { id: 'stay', x: -9.61, z: 144.82, yaw: 0.078, sign: 'Stay', prompt: 'Plan your stay', accent: '#ffd36a', slides: stay },
  { id: 'sponsors', x: 62, z: 104, yaw: -0.85, sign: 'Sponsors', prompt: 'Meet the patrons', accent: '#8fb8ff', slides: sponsors },
]

export const BOARD_Y = GROUND
/** how close the visitor must be to a kiosk for its prompt to show (world metres) */
export const REACH = 8.5
/** the line under the marquee on every screen */
export const TICKER = `${fest.name.toUpperCase()} ${fest.year}  ·  ${fest.theme.toUpperCase()}  ·  ${fest.datesLabel.toUpperCase()}  ·  ${fest.institute.toUpperCase()}  ·  `
