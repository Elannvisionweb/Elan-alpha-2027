import { aboutText, themeNote } from './about'
import { pronitesText } from './events'

/**
 * The signs on the home stage. Each one opens a ticket overlay with this content.
 * About: wording supplied with the design. Pronite: from the fest's current site. Theme: PLACEHOLDER.
 */
export type TicketId = 'about' | 'theme' | 'pronite'

export interface Ticket {
  /** the word on the sign */
  sign: string
  /** screen-reader title and the heading shown when `lettering` is not set */
  title: string
  /** lettered heading traced from the design, in /public */
  lettering?: { src: string; aspect: number }
  body: string[]
  link: { to: string; label: string }
}

export const tickets: Record<TicketId, Ticket> = {
  about: {
    sign: 'About',
    title: 'About Elan & nVision',
    lettering: { src: '/assets/design/about-title.svg', aspect: 9.3 },
    body: [aboutText],
    link: { to: '/contact#domains', label: 'Meet the company' },
  },
  theme: {
    sign: 'Theme',
    title: 'Gala of the Grotesque',
    body: [themeNote.text],
    link: { to: '/contact#domains', label: 'Behind the curtain' },
  },
  pronite: {
    sign: 'Pronite',
    title: 'Pronite',
    body: [pronitesText],
    link: { to: '/events#acts', label: 'See the headliners' },
  },
}
