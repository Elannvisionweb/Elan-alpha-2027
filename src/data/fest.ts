/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  FEST CONTENT — single source of truth
 * ─────────────────────────────────────────────────────────────────────────────
 *  Everything the site displays about the fest lives here.
 *
 *  IMPORTANT: apart from the fest name (taken from the project folder), the
 *  content below is DRAFT / SAMPLE content written to demonstrate the layout.
 *  Nothing here is official. Every item carries `provisional: true` until the
 *  organising team confirms it, and the UI visibly marks provisional items.
 *  Replace values in place — no component code needs to change.
 */

export type CategoryId =
  | 'music'
  | 'dance'
  | 'theatre'
  | 'tech'
  | 'literary'
  | 'art'
  | 'gaming'
  | 'comedy'
  | 'fashion'

export interface Category {
  id: CategoryId
  label: string
  /** poster colourway, maps to CSS classes in events.css */
  tone: 'velvet' | 'teal' | 'cream' | 'ink' | 'rose' | 'azure'
}

export interface FestEvent {
  id: string
  title: string
  tagline: string
  description: string
  category: CategoryId
  day: 1 | 2 | 3
  /** 24h "HH:MM" */
  start: string
  end: string
  venue: string
  /** leave empty until registration is live */
  registerUrl: string
  provisional: boolean
}

export interface ScheduleExtra {
  id: string
  title: string
  day: 1 | 2 | 3
  start: string
  end: string
  venue: string
  kind: 'ceremony' | 'headliner' | 'break'
  provisional: boolean
}

export interface Headliner {
  id: string
  slot: string
  name: string | null // null → shown as "To be unveiled"
  night: string
  revealNote: string
  art: string
  confirmed: boolean
}

export interface Sponsor {
  name: string
  tier: 'title' | 'associate' | 'partner'
  logo: string
  url: string
}

export const fest = {
  name: 'ELAN',
  /** TODO(confirm): edition year and theme title are placeholders */
  year: '2027',
  yearRoman: 'MMXXVII',
  theme: 'The Evil Circus',
  tagline: 'The Greatest Nightmare On Campus',
  /** shown when the calendar dates are not yet announced */
  datesLabel: 'Dates to be announced',
  days: [
    { day: 1 as const, label: 'Day 01', title: 'The Arrival', date: 'TBA' },
    { day: 2 as const, label: 'Day 02', title: 'The Spectacle', date: 'TBA' },
    { day: 3 as const, label: 'Day 03', title: 'The Finale', date: 'TBA' },
  ],
  /** empty → CTAs scroll to the Box Office block in the footer */
  registrationUrl: '',
  /** TODO(confirm): placeholder contact details */
  contactEmail: '',
  socials: [
    { label: 'Instagram', url: '' },
    { label: 'YouTube', url: '' },
    { label: 'X / Twitter', url: '' },
    { label: 'LinkedIn', url: '' },
  ],
}

export const categories: Category[] = [
  { id: 'music', label: 'Music', tone: 'velvet' },
  { id: 'dance', label: 'Dance', tone: 'rose' },
  { id: 'theatre', label: 'Theatre', tone: 'ink' },
  { id: 'tech', label: 'Tech', tone: 'azure' },
  { id: 'literary', label: 'Literary', tone: 'cream' },
  { id: 'art', label: 'Art', tone: 'teal' },
  { id: 'gaming', label: 'Gaming', tone: 'ink' },
  { id: 'comedy', label: 'Comedy', tone: 'cream' },
  { id: 'fashion', label: 'Fashion', tone: 'velvet' },
]

export const events: FestEvent[] = [
  {
    id: 'battle-of-bands',
    title: 'Battle of the Bands',
    tagline: 'Amps up, gloves off',
    description:
      'College bands take the centre ring for a loud, unforgiving set. One stage, one crowd, one band left standing when the lights come up.',
    category: 'music',
    day: 1,
    start: '18:00',
    end: '21:00',
    venue: 'Main Stage',
    registerUrl: '',
    provisional: true,
  },
  {
    id: 'step-into-the-ring',
    title: 'Step Into The Ring',
    tagline: 'A choreography showdown',
    description:
      'Crews bring their sharpest routines to the big top. Expect synchronised chaos, impossible lifts and costumes worthy of the ringmaster.',
    category: 'dance',
    day: 2,
    start: '17:00',
    end: '20:00',
    venue: 'Main Stage',
    registerUrl: '',
    provisional: true,
  },
  {
    id: 'the-masquerade',
    title: 'The Masquerade',
    tagline: 'Stage play & street theatre',
    description:
      'Masks on. Dramatics societies perform original short plays and street pieces. Judged on story, craft and the courage to be strange.',
    category: 'theatre',
    day: 1,
    start: '14:00',
    end: '17:00',
    venue: 'Auditorium',
    registerUrl: '',
    provisional: true,
  },
  {
    id: 'iron-menagerie',
    title: 'Iron Menagerie',
    tagline: 'Robot combat arena',
    description:
      'Teams build combat robots and send them into the cage. Sparks, smoke and a bracket that leaves only one machine moving.',
    category: 'tech',
    day: 2,
    start: '11:00',
    end: '16:00',
    venue: 'The Cage, Open Arena',
    registerUrl: '',
    provisional: true,
  },
  {
    id: 'midnight-build',
    title: 'The Midnight Build',
    tagline: '24-hour hackathon',
    description:
      'Form a troupe, pick a problem, build through the night. Mentors roam the tent; demos happen at dawn in front of the judges.',
    category: 'tech',
    day: 1,
    start: '20:00',
    end: '20:00',
    venue: 'Innovation Hall',
    registerUrl: '',
    provisional: true,
  },
  {
    id: 'ringmasters-quiz',
    title: "The Ringmaster's Quiz",
    tagline: 'General & pop-culture quiz',
    description:
      'Prelims on paper, finals on stage. Questions on everything from circus history to the internet’s strangest corners.',
    category: 'literary',
    day: 2,
    start: '10:00',
    end: '13:00',
    venue: 'Seminar Hall',
    registerUrl: '',
    provisional: true,
  },
  {
    id: 'paint-the-big-top',
    title: 'Paint The Big Top',
    tagline: 'Live art & mural jam',
    description:
      'Artists get a wall, a theme drawn from a hat and four hours. Watch the canvas change as the fest goes on around it.',
    category: 'art',
    day: 3,
    start: '10:00',
    end: '14:00',
    venue: 'Courtyard Walls',
    registerUrl: '',
    provisional: true,
  },
  {
    id: 'arcade-of-oddities',
    title: 'Arcade of Oddities',
    tagline: 'Esports & retro gaming',
    description:
      'Bracketed esports tournaments on the main screens, and a sideshow of retro cabinets for anyone who wants to wander in.',
    category: 'gaming',
    day: 3,
    start: '12:00',
    end: '18:00',
    venue: 'Gaming Pavilion',
    registerUrl: '',
    provisional: true,
  },
  {
    id: 'clowns-allowed',
    title: 'Clowns Allowed',
    tagline: 'Open-mic stand-up',
    description:
      'Five minutes, one microphone, no safety net. Student comics try out their sharpest material on a forgiving (mostly) crowd.',
    category: 'comedy',
    day: 2,
    start: '21:00',
    end: '22:30',
    venue: 'Studio Stage',
    registerUrl: '',
    provisional: true,
  },
  {
    id: 'couture-carnival',
    title: 'Couture Carnival',
    tagline: 'Theme fashion parade',
    description:
      'Designers and models reinterpret the circus: harlequin diamonds, ruffled collars, velvet and gold. The runway is the ring.',
    category: 'fashion',
    day: 3,
    start: '17:00',
    end: '19:00',
    venue: 'Main Stage',
    registerUrl: '',
    provisional: true,
  },
]

export const scheduleExtras: ScheduleExtra[] = [
  { id: 'opening', title: 'Opening Ceremony — Curtains Up', day: 1, start: '10:00', end: '11:00', venue: 'Main Stage', kind: 'ceremony', provisional: true },
  { id: 'night-1', title: 'Headliner Night I', day: 2, start: '22:30', end: '23:59', venue: 'Main Stage', kind: 'headliner', provisional: true },
  { id: 'night-2', title: 'Headliner Night II', day: 3, start: '20:00', end: '22:30', venue: 'Main Stage', kind: 'headliner', provisional: true },
  { id: 'closing', title: 'Closing Ceremony — The Final Bow', day: 3, start: '22:30', end: '23:30', venue: 'Main Stage', kind: 'ceremony', provisional: true },
]

export const headliners: Headliner[] = [
  {
    id: 'act-1',
    slot: 'Act I',
    name: null,
    night: 'Headliner Night I',
    revealNote: 'Reveal date to be announced',
    art: '/assets/harlequin-rose.webp',
    confirmed: false,
  },
  {
    id: 'act-2',
    slot: 'Act II',
    name: null,
    night: 'Headliner Night II',
    revealNote: 'Reveal date to be announced',
    art: '/assets/harlequin-azure.webp',
    confirmed: false,
  },
  {
    id: 'act-3',
    slot: 'Act III',
    name: null,
    night: 'Special Attraction',
    revealNote: 'Reveal date to be announced',
    art: '/assets/collage-moon.webp',
    confirmed: false,
  },
]

/** No sponsors are confirmed — the section renders open "slots" until filled. */
export const sponsors: Sponsor[] = []

export const gallery = [
  { src: '/assets/harlequins.webp', alt: 'Two harlequin performers face each other beneath a burst of stars', w: 1466, h: 794 },
  { src: '/assets/elephant.webp', alt: 'Painted circus elephant balancing on a striped ball under a “The Big Show” blanket', w: 686, h: 962 },
  { src: '/assets/stage-collage.webp', alt: 'Vintage collage: red velvet curtains, a sunburst, a crescent moon and “time to shine”', w: 1488, h: 832 },
  { src: '/assets/collage-moon.webp', alt: 'A stone crescent moon with a face, surrounded by gold stars and sheet music', w: 570, h: 680 },
  { src: '/assets/harlequin-rose.webp', alt: 'Rose-patterned harlequin in profile', w: 740, h: 794 },
  { src: '/assets/collage-birds.webp', alt: 'Gilded birds flying out of sheet-music ribbons', w: 480, h: 380 },
  { src: '/assets/harlequin-azure.webp', alt: 'Azure-patterned harlequin in profile with a tasselled earring', w: 760, h: 794 },
]

export const categoryById = Object.fromEntries(categories.map((c) => [c.id, c])) as Record<CategoryId, Category>

export const hasRegistration = (url: string) => url.trim().length > 0
