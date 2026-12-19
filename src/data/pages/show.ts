/**
 * THE BIG-TOP SHOW — the card each performer throws. One entry per performer, in stage order. The faces are the
 * design team's printed cards (public/assets/cards); the text here is what those cards say, for screen readers and
 * for the plain stage without 3D. `cta` puts a live link over a button printed on the card.
 */
export type PerformerId = 'ringmaster' | 'clown' | 'jester' | 'magician'
export type Suit = 'spade' | 'heart' | 'diamond' | 'club'

export interface ShowCard {
  performer: PerformerId
  /** the printed name, for screen readers */
  performerName: string
  suit: Suit
  rank: string
  title: string
  category: string
  description: string
  date: string
  venue: string
  eligibility: string
  registerUrl: string
  /** the printed card face */
  face: string
  /** a button printed on the face, made live: where it goes and what it says */
  cta?: { href: string; label: string }
}

/** the printed back every card shares */
export const CARD_BACK = '/assets/cards/back.webp'

const base = { date: '', venue: '', eligibility: '', registerUrl: '' }

export const showCards: ShowCard[] = [
  {
    ...base,
    performer: 'ringmaster',
    performerName: 'The Ringmaster',
    suit: 'spade',
    rank: 'A',
    title: 'About Elan & nVision',
    category: 'About',
    description:
      'Elan & nVision is the annual techno-cultural festival of the Indian Institute of Technology Hyderabad, celebrating its 18th edition. With over 40 technical and cultural competitions, workshops and Pronites, it draws over 50,000 participants from across the country for three unforgettable days.',
    face: '/assets/cards/about.webp',
  },
  {
    ...base,
    performer: 'clown',
    performerName: 'The Three-Faced Clown',
    suit: 'club',
    rank: 'K',
    title: 'Theme',
    category: 'Theme',
    description: 'Theme reveal soon.',
    face: '/assets/cards/theme.webp',
  },
  {
    ...base,
    performer: 'jester',
    performerName: 'The Hanged Fool',
    suit: 'diamond',
    rank: 'Q',
    title: 'Workshops',
    category: 'Workshops',
    description:
      'Hands-on sessions with experts from academia and industry, built to teach practical skills and take you beyond the classroom.',
    face: '/assets/cards/workshops.webp',
    cta: { href: '/workshops', label: 'Explore workshops' },
  },
  {
    ...base,
    performer: 'magician',
    performerName: 'The Parrot Ringmistress',
    suit: 'heart',
    rank: 'J',
    title: 'Pronite',
    category: 'Pronite',
    description: 'Guess the artist: the Pronite headliner is revealed soon.',
    face: '/assets/cards/pronite.webp',
  },
]
