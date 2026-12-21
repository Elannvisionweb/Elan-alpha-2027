import type { PageIntro } from './types'
import { themed } from '../fest'

/** the three Sponsorship heads, for anyone who'd rather call (from the team, 2026-12-19) */
/** Set to `true` once sponsors are announced to re-enable `/sponsors` across nav, home, and Explore. */
export const SPONSORS_ENABLED = false

export const sponsorshipHeads = [
  { name: 'Satya Chopra', phone: '98190 26005' },
  { name: 'Shree Dhanvi', phone: '83328 73230' },
  { name: 'Ameya Khonde', phone: '94226 81926' },
]
export const telOf = (phone: string) => `tel:+91${phone.replace(/\s+/g, '')}`

/** SPONSORS — no sponsors are confirmed. Add entries to `sponsors`; empty tiers show open slots. */
export const sponsorsIntro: PageIntro = {
  act: 'Act VII',
  eyebrow: 'Sponsors',
  title: themed('Patrons of the Gala', 'Patrons of the Fest'),
  script: 'who keeps the lamps burning',
  intro: 'The partners who make the fest possible. Sponsors for this edition will be announced here.',
  art: { src: '/assets/jester-mask.webp', alt: 'An antique Venetian jester mask in gold and oxblood with bells', w: 536, h: 668 },
}

export type SponsorTier = 'title' | 'associate' | 'partner' | 'media'

export const sponsorTiers: { id: SponsorTier; label: string; slots: number }[] = [
  { id: 'title', label: 'Title Sponsor', slots: 1 },
  { id: 'associate', label: 'Associate Sponsors', slots: 2 },
  { id: 'partner', label: 'Partners', slots: 4 },
  { id: 'media', label: 'Media Partners', slots: 3 },
]

export interface Sponsor {
  name: string
  tier: SponsorTier
  /** path under /public, e.g. /sponsors/acme.svg */
  logo: string
  url: string
}

export const sponsors: Sponsor[] = []

/** Why partner — PLACEHOLDER copy; replace with the sponsorship deck's points. */
export const whyPartner = [
  { title: 'Reach', text: 'Audience and footfall figures to be added.' },
  { title: 'Presence', text: 'Branding opportunities across the fest to be listed.' },
  { title: 'Talent', text: 'Engagement with participants and students to be described.' },
]
/** PLACEHOLDER: sponsorship brochure link */
export const brochureUrl = ''
