import { fest, festHighlights, pastArtists, themed } from '../data/fest'
import { ACCOMMODATION_ENABLED, accommodationIntro, bookingUrl, generalInfo, gettingThere, inclusions } from '../data/pages/accommodation'
import { competitionCategories, competitions, competitionsIntro } from '../data/pages/competitions'
import { EVENTS_ENABLED, eventKinds, eventsIntro, headliners } from '../data/pages/events'
import { SPONSORS_ENABLED, sponsorsIntro, sponsorTiers } from '../data/pages/sponsors'
import { workshops, workshopsIntro } from '../data/pages/workshops'
import type { StationId } from './boards'

/**
 * What a kiosk's panel says, built from the site's own data modules (src/data/**). One shape for all six
 * kiosks keeps the panel a single component: a heading, a lede, a row of cards, and a link to the full page.
 */
export interface PanelItem {
  text: string
  /** an outside link (registration, booking) */
  href?: string
  hrefLabel?: string
  /** a quiet note on the right when there is no link */
  note?: string
}
export interface PanelCard {
  title: string
  sub?: string
  body?: string
  items?: PanelItem[]
}
export interface PanelContent {
  kicker: string
  title: string
  script: string
  lede: string
  cards: PanelCard[]
  /** the site page this kiosk is the doorway to */
  page: { to: string; label: string }
}

const first = (s: string, n: number) => {
  if (s.length <= n) return s
  const cut = s.lastIndexOf(' ', n)
  return `${s.slice(0, cut > 0 ? cut : n).replace(/[,.;:\s]+$/, '')}…`
}
const kicker = (what: string) => `${what} · ${fest.datesLabel}`

const builders: Record<StationId, () => PanelContent> = {
  events: () => ({
    kicker: kicker('The Programme'),
    title: eventsIntro.title,
    script: eventsIntro.script,
    lede: eventsIntro.intro,
    cards: [
      ...eventKinds.map((k) => ({ title: k.title, body: first(k.text, 200) })),
      { title: 'Headliners', sub: 'Revealed one by one', items: headliners.map((h) => ({ text: `${h.slot} · ${h.night}`, note: h.name ?? 'Soon' })) },
      { title: 'Past stars', sub: 'Who has played here', body: pastArtists.slice(0, 8).join(' · ') },
    ],
    page: EVENTS_ENABLED ? { to: '/events', label: 'Open the full programme' } : { to: '/competitions', label: 'See competitions' },
  }),
  competitions: () => ({
    kicker: kicker('The Midway Notice'),
    title: competitionsIntro.title,
    script: competitionsIntro.script,
    lede: competitionsIntro.intro,
    cards: competitionCategories.map((c) => {
      const items = competitions
        .filter((x) => x.category === c.id)
        .map((x) => ({ text: x.placeholder ? 'To be announced' : x.title, href: x.registerUrl || undefined, hrefLabel: 'Register ↗', note: 'Soon' }))
      return { title: c.label, sub: c.blurb, items: items.length ? items : [{ text: 'Line-up to be announced', note: 'Soon' }] }
    }),
    page: { to: '/competitions', label: 'Open the full competitions page' },
  }),
  workshops: () => ({
    kicker: kicker('The Apprentice Hall'),
    title: workshopsIntro.title,
    script: workshopsIntro.script,
    lede: workshopsIntro.intro,
    cards: workshops.map((w) => ({
      title: w.title,
      sub: `${w.domain} · ${w.dates}`,
      body: first(w.description, 190),
      items: [...w.highlights.slice(0, 3).map((h) => ({ text: h })), { text: w.venue, href: w.unstopUrl, hrefLabel: 'Register ↗' }],
    })),
    page: { to: '/workshops', label: 'Open the workshops page' },
  }),
  stay: () => ({
    kicker: kicker('Campus Stay'),
    title: accommodationIntro.title,
    script: accommodationIntro.script,
    lede: first(generalInfo.charges.text, 200),
    cards: [
      { title: 'Included', items: inclusions.map((i) => ({ text: `${i.title}: ${first(i.text, 70)}` })) },
      { title: 'Getting there', items: gettingThere.map((g) => ({ text: first(g, 110) })) },
      { title: 'Book a bed', body: generalInfo.identification.text.slice(0, 150), items: [{ text: generalInfo.charges.price, href: bookingUrl, hrefLabel: 'Book ↗' }] },
    ],
    page: ACCOMMODATION_ENABLED ? { to: '/accommodation', label: 'Open the accommodation page' } : { to: '/contact', label: 'Accommodation enquiries' },
  }),
  sponsors: () => ({
    kicker: kicker(themed('Patrons of the Gala', 'Patrons of the Fest')),
    title: sponsorsIntro.title,
    script: sponsorsIntro.script,
    lede: sponsorsIntro.intro,
    cards: [
      ...festHighlights.slice(0, 4).map((h) => ({ title: h.value, sub: h.label, body: h.detail })),
      { title: 'Tiers', items: sponsorTiers.map((t) => ({ text: t.label, note: `${t.slots} open` })) },
    ],
    page: SPONSORS_ENABLED ? { to: '/sponsors', label: 'Open the sponsors page' } : { to: '/contact', label: 'Sponsor enquiries' },
  }),
}

export const panelFor = (id: StationId): PanelContent => builders[id]()
