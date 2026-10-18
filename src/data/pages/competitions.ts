import type { IconId, PageIntro, Tone } from './types'

/**
 * COMPETITIONS — contests with entries, rounds, prizes and registration.
 * Kept separate from events.ts on purpose: different fields, different page.
 * Categories follow the official site's structure (Tech / Cultural / Lit);
 * every entry is a PLACEHOLDER slot to be replaced with this year's line-up.
 */
export const competitionsIntro: PageIntro = {
  act: 'Act III',
  eyebrow: 'Competitions',
  title: 'Enter the Ring',
  script: 'only one walks out with the crown',
  intro: 'Technical, cultural and literary contests open to students across the country. Rules, prizes and registration will be published for every competition.',
  art: { src: '/assets/jester-dancer.webp', alt: 'A contortionist jester in black and gold, twisted mid-leap', w: 723, h: 945 },
}

export type CompetitionCategoryId = 'tech' | 'cultural' | 'literary'

export const competitionCategories: { id: CompetitionCategoryId; label: string; icon: IconId; tone: Tone; blurb: string }[] = [
  { id: 'tech', label: 'Tech', icon: 'tech', tone: 'ink', blurb: 'Code, circuits and machines.' },
  { id: 'cultural', label: 'Cultural', icon: 'dance', tone: 'velvet', blurb: 'Stage, screen and studio.' },
  { id: 'literary', label: 'Literary', icon: 'literary', tone: 'cream', blurb: 'Quizzes, words and wit.' },
]

export interface Competition {
  id: string
  title: string
  category: CompetitionCategoryId
  summary: string
  description: string
  /** all optional until announced */
  prizePool?: string
  teamSize?: string
  deadline?: string
  rounds?: string
  venue?: string
  contact?: { name: string; phone?: string }
  registerUrl: string
  rulebookUrl: string
  placeholder: boolean
}

const slot = (category: CompetitionCategoryId, n: number): Competition => ({
  id: `${category}-${String(n).padStart(2, '0')}`,
  title: `${competitionCategories.find((c) => c.id === category)!.label} Competition ${String(n).padStart(2, '0')}`,
  category,
  summary: 'Title and format to be announced.',
  description: 'The full description, eligibility, rounds and judging criteria for this competition will be published here.',
  registerUrl: '',
  rulebookUrl: '',
  placeholder: true,
})

export const competitions: Competition[] = [
  slot('tech', 1),
  slot('tech', 2),
  slot('tech', 3),
  slot('tech', 4),
  slot('cultural', 1),
  slot('cultural', 2),
  slot('cultural', 3),
  slot('cultural', 4),
  slot('literary', 1),
  slot('literary', 2),
]

/** How to take part — structure only; each step's details are PLACEHOLDERS. */
export const participationSteps = [
  { title: 'Choose your act', text: 'Browse the competitions and read the rulebook for the one you want to enter.' },
  { title: 'Register', text: 'Registration links open on each competition. Fees and deadlines to be announced.' },
  { title: 'Get confirmation', text: 'Confirmation and round details will reach you once registration closes.' },
  { title: 'Take the stage', text: 'Report at the venue on the day. Venue and reporting times to be announced.' },
]
