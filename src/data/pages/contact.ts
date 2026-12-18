import { fest } from '../fest'
import type { PageIntro } from './types'

/** CONTACT — emails, phone numbers and names from the fest's current site. */
export const contactIntro: PageIntro = {
  act: 'Act VIII',
  eyebrow: 'Contact Us',
  title: 'Deal Us In',
  script: 'every card has a name',
  intro: 'Questions about events, competitions, stay or sponsorship — reach the team that runs the show.',
  art: { src: '/assets/watcher.webp', alt: 'A pale, staring face painted in black and white', w: 831, h: 831 },
}

/** which inbox answers what (from the team, 2026-12-19) */
export const inboxes = [
  { label: 'General queries', email: fest.contactEmail },
  { label: 'Business & sponsorship', email: fest.sponsorshipEmail },
  { label: 'Competition queries', email: fest.outreachEmail },
  { label: 'Workshop queries', email: fest.eventsEmail },
]
