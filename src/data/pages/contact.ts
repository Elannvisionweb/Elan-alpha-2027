import { fest } from '../fest'
import { domains } from './about'
import type { PageIntro } from './types'
import { zonalContacts, zonalsEmail } from './zonals'

/** CONTACT — emails, phone numbers and names from the fest's current site. */
export const contactIntro: PageIntro = {
  act: 'Act VIII',
  eyebrow: 'Contact Us',
  title: 'Find Us After Dark',
  script: 'someone is always awake',
  intro: 'Questions about events, competitions, stay or sponsorship — reach the team that runs the show.',
  art: { src: '/assets/watcher.webp', alt: 'A pale, staring face painted in black and white', w: 831, h: 831 },
}

export const inboxes = [
  { label: 'General & business queries', email: fest.contactEmail },
  { label: 'Zonals & outreach', email: zonalsEmail },
]

export const zonalDesk = { title: 'Zonal Eliminations desk', people: zonalContacts }

/** The people most often asked for, taken from the domains on the About page. */
export const team = ['overall', 'sponsorship', 'public-relations'].flatMap((id) => domains.find((d) => d.id === id)?.heads ?? [])
