import { TBA } from '../fest'
import type { PageIntro } from './types'

/**
 * ACCOMMODATION — the directions are VERIFIED (geography of the IIT Hyderabad
 * campus, from elan.org.in). Facilities, packages, prices and policies are
 * PLACEHOLDERS: last year's policies are not assumed to carry over.
 */
export const accommodationIntro: PageIntro = {
  act: 'Act V',
  eyebrow: 'Accommodation',
  title: 'Rest Among Us',
  script: 'the tents stay open all night',
  intro: 'On-campus stay for participants during the fest. Booking, facilities and prices will be announced here.',
  art: { src: '/assets/collage-moon.webp', alt: 'A stone crescent moon with a face, surrounded by gold stars and sheet music', w: 570, h: 680 },
}

/** What a stay includes — headings only until confirmed. */
export const facilities = [
  { title: 'Rooms', text: 'Room type and allocation details to be announced.' },
  { title: 'Bedding', text: 'What is provided will be listed here.' },
  { title: 'Luggage', text: 'Storage and cloakroom details to be announced.' },
  { title: 'Meals', text: 'Food options on campus to be announced.' },
]

/** Stay options — durations follow the three-day format; prices are PLACEHOLDERS. */
export const packages = [
  { name: 'One Night', detail: 'Any one night of the fest', price: TBA },
  { name: 'Two Nights', detail: 'Two consecutive nights', price: TBA },
  { name: 'Full Fest', detail: 'Every night of the fest', price: TBA },
]

/** PLACEHOLDER: booking form link */
export const bookingUrl = ''
/** PLACEHOLDER: downloadable guides */
export const guides = [
  { label: 'Accommodation guide', url: '' },
  { label: 'Transportation guide', url: '' },
]

/** VERIFIED (elan.org.in): how to reach the campus */
export const gettingThere = [
  'The main gate is on the road from Patancheru to Kandi, marked by large signboards.',
  'Patancheru is reachable by bus or train.',
  'From Patancheru, take a bus or an auto to the IIT Hyderabad main gate.',
]

/** FAQ — questions to answer before booking opens; answers are PLACEHOLDERS. */
export const faqs = [
  { q: 'What facilities are provided with accommodation?', a: TBA },
  { q: 'Are there group or multi-night offers?', a: TBA },
  { q: 'Is on-spot accommodation available?', a: TBA },
  { q: 'Can I be placed near my friends?', a: TBA },
  { q: 'Can I leave the campus at night?', a: TBA },
  { q: 'What is the refund policy?', a: TBA },
  { q: 'Is there a cloakroom for luggage?', a: TBA },
  { q: 'Is food available on campus?', a: TBA },
]
