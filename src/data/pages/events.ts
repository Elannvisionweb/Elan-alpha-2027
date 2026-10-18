import type { IconId, PageIntro, Tone } from './types'

/**
 * EVENTS — the fest programme that is NOT a competition: pro shows,
 * performances, attractions and activities. Competitions live in competitions.ts.
 * Every entry below is a PLACEHOLDER slot: replace titles and details in place.
 */
export const eventsIntro: PageIntro = {
  act: 'Act II',
  eyebrow: 'Events',
  title: 'The Programme',
  script: 'what happens under the big top',
  intro: 'Pro shows, performances, attractions and late-night spectacles across three days. The full line-up will be announced here.',
  art: { src: '/assets/screamer.webp', alt: 'A painted clown screaming, her mouth trailing red ribbons, against a black, star-flecked sky', w: 961, h: 956 },
}

export type EventCategoryId = 'proshow' | 'performance' | 'attraction' | 'activity'

export interface EventCategory {
  id: EventCategoryId
  label: string
  icon: IconId
  tone: Tone
}

export const eventCategories: EventCategory[] = [
  { id: 'proshow', label: 'Pro Shows', icon: 'music', tone: 'velvet' },
  { id: 'performance', label: 'Performances', icon: 'theatre', tone: 'ink' },
  { id: 'attraction', label: 'Attractions', icon: 'art', tone: 'teal' },
  { id: 'activity', label: 'Activities', icon: 'gaming', tone: 'cream' },
]
export const eventCategoryById = Object.fromEntries(eventCategories.map((c) => [c.id, c])) as Record<EventCategoryId, EventCategory>

export interface FestEvent {
  id: string
  title: string
  tagline: string
  description: string
  category: EventCategoryId
  /** leave empty while not announced — the UI shows "To be announced" */
  day?: 1 | 2 | 3
  /** 24h "HH:MM" */
  start?: string
  end?: string
  venue?: string
  registerUrl: string
  /** true until the organising team confirms the entry */
  placeholder: boolean
}

const slot = (category: EventCategoryId, n: number, title: string): FestEvent => ({
  id: `${category}-${n}`,
  title,
  tagline: 'Details to be announced',
  description: 'Description, timings and venue for this event will be published here.',
  category,
  registerUrl: '',
  placeholder: true,
})

export const events: FestEvent[] = [
  slot('proshow', 1, 'Pro Show · Night I'),
  slot('proshow', 2, 'Pro Show · Night II'),
  slot('performance', 1, 'Performance 01'),
  slot('performance', 2, 'Performance 02'),
  slot('performance', 3, 'Performance 03'),
  slot('attraction', 1, 'Attraction 01'),
  slot('attraction', 2, 'Attraction 02'),
  slot('activity', 1, 'Activity 01'),
  slot('activity', 2, 'Activity 02'),
]

/** Headliners — revealed one by one. Set `name` and `confirmed: true` to unveil. */
export interface Headliner {
  id: string
  slot: string
  name: string | null
  night: string
  revealNote: string
  art: string
  confirmed: boolean
}
export const headliners: Headliner[] = [
  { id: 'act-1', slot: 'Act I', name: null, night: 'Pro Show · Night I', revealNote: 'Reveal date to be announced', art: '/assets/harlequin-rose.webp', confirmed: false },
  { id: 'act-2', slot: 'Act II', name: null, night: 'Pro Show · Night II', revealNote: 'Reveal date to be announced', art: '/assets/harlequin-azure.webp', confirmed: false },
  { id: 'act-3', slot: 'Act III', name: null, night: 'Special Attraction', revealNote: 'Reveal date to be announced', art: '/assets/collage-moon.webp', confirmed: false },
]

/** Fixed points in the running order (ceremonies etc.). PLACEHOLDER — times TBA. */
export interface ScheduleExtra {
  id: string
  title: string
  day: 1 | 2 | 3
  start?: string
  end?: string
  venue?: string
  kind: 'ceremony' | 'headliner' | 'break'
  placeholder: boolean
}
export const scheduleExtras: ScheduleExtra[] = [
  { id: 'opening', title: 'Opening Ceremony', day: 1, kind: 'ceremony', placeholder: true },
  { id: 'night-1', title: 'Pro Show · Night I', day: 2, kind: 'headliner', placeholder: true },
  { id: 'night-2', title: 'Pro Show · Night II', day: 3, kind: 'headliner', placeholder: true },
  { id: 'closing', title: 'Closing Ceremony', day: 3, kind: 'ceremony', placeholder: true },
]
