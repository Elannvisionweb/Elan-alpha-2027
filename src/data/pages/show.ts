import { northZone, zonalEvents } from './zonals'

/**
 * THE BIG-TOP SHOW — what each performer's thrown card says. One entry per performer,
 * in stage order. Title, description, date and registration link come straight from the
 * zonal competition named by `eventId`, so editing zonals.ts updates the cards too.
 * Anything set here in `overrides` wins over the zonal data. Leave a value empty and the
 * card prints "To be announced".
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
}

interface Entry {
  performer: PerformerId
  performerName: string
  suit: Suit
  rank: string
  eventId: string
  /** PLACEHOLDER until each competition's team rules are confirmed; taken from its category */
  eligibility: string
  overrides?: Partial<Pick<ShowCard, 'title' | 'category' | 'description' | 'date' | 'venue' | 'registerUrl'>>
}

const ENTRIES: Entry[] = [
  { performer: 'ringmaster', performerName: 'The Ringmaster', suit: 'spade', rank: 'A', eventId: 'breakfree', eligibility: 'Group' },
  { performer: 'clown', performerName: 'The Three-Faced Clown', suit: 'club', rank: 'K', eventId: 'campus-idol', eligibility: 'Solo' },
  { performer: 'jester', performerName: 'The Hanged Fool', suit: 'diamond', rank: 'Q', eventId: 'vivid-motion', eligibility: 'Solo' },
  { performer: 'magician', performerName: 'The Parrot Ringmistress', suit: 'heart', rank: 'J', eventId: 'syncd-souls', eligibility: 'Duet / Trio' },
]

export const showCards: ShowCard[] = ENTRIES.map((e) => {
  const z = zonalEvents.find((ev) => ev.id === e.eventId)
  return {
    performer: e.performer,
    performerName: e.performerName,
    suit: e.suit,
    rank: e.rank,
    eligibility: e.eligibility,
    title: e.overrides?.title ?? z?.name ?? '',
    category: e.overrides?.category ?? z?.category ?? '',
    description: e.overrides?.description ?? z?.description ?? '',
    date: e.overrides?.date ?? z?.date ?? '',
    venue: e.overrides?.venue ?? northZone.name,
    registerUrl: e.overrides?.registerUrl ?? z?.unstopUrl ?? '',
  }
})
