import { fest, festHighlights, pastArtists } from '../data/fest'
import { generalInfo, inclusions } from '../data/pages/accommodation'
import { competitionCategories, competitionsIntro } from '../data/pages/competitions'
import { eventKinds } from '../data/pages/events'
import { sponsorsIntro } from '../data/pages/sponsors'
import { workshops } from '../data/pages/workshops'
import { zonalEvents, zonalsIntro, zonalsMeta } from '../data/pages/zonals'
import { GROUND } from './world'

/**
 * The TV kiosks standing in the carnival. Only WHERE a kiosk stands, how its marquee reads and what its screen
 * loops lives here; the screen's slides and the panel's text are read from the site's own data modules
 * (src/data/**), so changing a date, a prize or a poster updates the kiosk with no remodelling.
 */
export type StationId = 'events' | 'competitions' | 'workshops' | 'zonals' | 'stay' | 'sponsors'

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

const zonals: Slide[] = [
  { kicker: 'North Zonal · 1 Nov', title: `${zonalsMeta.totalPrizeLabel} prize pool`, sub: clip(zonalsMeta.prizeNote, 110), img: zonalsIntro.art.src },
  ...zonalEvents.map((z) => ({ kicker: `${z.category} · ${z.prizePool}`, title: z.name, sub: clip(z.description, 110), img: z.image })),
]

const stay: Slide[] = [
  { kicker: 'Campus stay', title: `${generalInfo.charges.price} a night`, sub: clip(generalInfo.charges.text, 130) },
  ...inclusions.map((i) => ({ kicker: 'Included', title: i.title, sub: clip(i.text, 110) })),
]

const sponsors: Slide[] = [
  { kicker: 'Patrons of the Circus', title: 'Partner with us', sub: clip(sponsorsIntro.intro, 120), img: sponsorsIntro.art.src },
  ...festHighlights.map((h) => ({ kicker: h.label, title: h.value, sub: clip(h.detail, 100) })),
]

/*
 * Placed round the plaza so each reads as its own stall: the left (-x) towards the Pronite stage, the right (+x)
 * towards the wheel. Each spot was checked against the collision grid (world.ts), so none stands inside a prop.
 */
export const BOARDS: Board[] = [
  { id: 'competitions', x: 22.2, z: 130.7, yaw: -0.3, sign: 'Competitions', prompt: 'View competitions', accent: '#ffb35c', slides: competitions },
  { id: 'events', x: -39, z: 118, yaw: 0.6, sign: 'Events', prompt: 'See the events', accent: '#ff5d7a', slides: events },
  { id: 'workshops', x: 34, z: 118, yaw: -0.55, sign: 'Workshops', prompt: 'See the workshops', accent: '#6fe3d0', slides: workshopSlides },
  { id: 'zonals', x: 46, z: 160, yaw: -0.7, sign: 'Zonals', prompt: 'See the zonals', accent: '#c8a8ff', slides: zonals },
  { id: 'stay', x: -50, z: 166, yaw: 0.7, sign: 'Stay', prompt: 'Plan your stay', accent: '#ffd36a', slides: stay },
  { id: 'sponsors', x: 62, z: 104, yaw: -0.85, sign: 'Sponsors', prompt: 'Meet the patrons', accent: '#8fb8ff', slides: sponsors },
]

export const BOARD_Y = GROUND
/** how close the visitor must be to a kiosk for its prompt to show (world metres) */
export const REACH = 8.5
/** the line under the marquee on every screen */
export const TICKER = `${fest.name.toUpperCase()} ${fest.year}  ·  ${fest.datesLabel.toUpperCase()}  ·  ${fest.institute.toUpperCase()}  ·  `
