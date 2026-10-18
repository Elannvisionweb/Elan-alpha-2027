import { TBA } from '../fest'
import type { PageIntro } from './types'

/**
 * ABOUT US — VERIFIED lines are paraphrased from the official site (elan.org.in).
 * Everything marked PLACEHOLDER waits for the organising team.
 */
export const aboutIntro: PageIntro = {
  act: 'Act I',
  eyebrow: 'About Us',
  title: 'Behind the Curtain',
  script: 'who keeps the lamps lit',
  // VERIFIED (paraphrased): Elan & nVision is IIT Hyderabad's annual techno-cultural fest
  intro:
    'Elan & nVision is the annual techno-cultural festival of IIT Hyderabad — three days of competitions, performances and concerts, built by students, for everyone who walks through the gates.',
  art: { src: '/assets/harlequins.webp', alt: 'Two harlequin performers face each other beneath a burst of stars', w: 1466, h: 794 },
}

/** Opening statement — PLACEHOLDER copy, written in the theme's voice. */
export const aboutStatement = {
  kicker: 'The fest',
  lines: [
    'Every year the campus stops being a campus.',
    'For three days it becomes a stage — for code and choreography, robots and rhyme, music loud enough to move the tent poles.',
    'This edition, the lights go down on something stranger.',
  ],
}

/** What the fest is made of. Copy is PLACEHOLDER; pillars follow the techno-cultural format. */
export const pillars = [
  { no: 'I', title: 'Culture', icon: 'theatre' as const, text: 'Dance, music, drama, art and the performances that fill the main stage. Detailed description to be added.' },
  { no: 'II', title: 'Technology', icon: 'tech' as const, text: 'Hackathons, robotics, coding challenges and exhibitions from across the country. Detailed description to be added.' },
  { no: 'III', title: 'Words', icon: 'literary' as const, text: 'Quizzes, debates, open mics and stories told in the dark. Detailed description to be added.' },
  { no: 'IV', title: 'Spectacle', icon: 'music' as const, text: 'Concerts, pro shows and the nights nobody forgets. Detailed description to be added.' },
]

/** The theme for this edition. */
export const themeNote = {
  title: 'This year: The Evil Circus',
  text: 'A travelling circus that arrived one night and never quite left. Cracked porcelain, painted grins, a marquee that hums with the wrong kind of electricity. Full theme story to be added.',
}

/** Past editions — PLACEHOLDER rows; add real years, themes and highlights. */
export const history = [
  { year: TBA, title: 'Edition — to be added', text: 'Theme, highlights and footfall of a past edition.' },
  { year: TBA, title: 'Edition — to be added', text: 'Theme, highlights and footfall of a past edition.' },
  { year: TBA, title: 'Edition — to be added', text: 'Theme, highlights and footfall of a past edition.' },
  { year: TBA, title: 'Edition — to be added', text: 'Theme, highlights and footfall of a past edition.' },
]

/** Headline numbers — PLACEHOLDER: fill `value` once confirmed. */
export const stats = [
  { label: 'Days of the fest', value: '3' }, // VERIFIED: three-day format
  { label: 'Footfall', value: TBA },
  { label: 'Competitions', value: TBA },
  { label: 'Prize pool', value: TBA },
]

/** Vision / mission — PLACEHOLDER */
export const vision = {
  quote: 'Our vision statement will be written here by the organising team.',
  by: 'The organising team',
}
