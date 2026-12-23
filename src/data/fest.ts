/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  FEST-WIDE CONTENT
 * ─────────────────────────────────────────────────────────────────────────────
 *  Facts used on every page. Page-specific content lives in src/data/pages/.
 *
 *  VERIFIED = taken from the fest's official site (elan.org.in, previous edition)
 *  and expected to carry over: the fest's identity, its official social accounts,
 *  the organisation-wide email and the campus address.
 *  Everything else is a PLACEHOLDER until the organising team confirms it.
 *  Replace values in place — no component code needs to change.
 */

/** A value that is not announced yet renders as "To be announced". */
export const TBA = 'To be announced'
export const isTba = (v: string | undefined | null) => !v || v.trim() === '' || v === TBA
export const hasRegistration = (url: string | undefined) => !!url && url.trim().length > 0

/**
 * THE THEME REVEAL SWITCH. Off: the theme's name, tagline and story are hidden site-wide, and words that would
 * give it away ("the gala", "grotesques") read neutrally (themed() below). On reveal day set it to true; the
 * only other place to change by hand is index.html, which loads before any of this code (an HTML comment there
 * would be readable in the page source, so the revealed wording is kept here):
 *   <title>Elan &amp; nVision · Gala of the Grotesque</title>
 *   description: "Elan &amp; nVision, the annual techno-cultural fest of IIT Hyderabad. This year: Gala of the
 *     Grotesque. Events, schedule, headliners and registration."
 *   noscript: "Elan &amp; nVision · Gala of the Grotesque — please enable JavaScript to enter the gala."
 * index.html's link-preview tags (og:/twitter: title and description), its JSON-LD Event description and
 * public/og-image.jpg (scripts/make-og-image.mjs) stay theme-free until then too; add the theme to them on reveal day.
 */
const THEME_REVEALED = false

/** `revealed` once the theme is out, `hidden` until then */
export const themed = (revealed: string, hidden: string) => (THEME_REVEALED ? revealed : hidden)

export const fest = {
  /** VERIFIED: the fest's name and institute */
  name: 'Elan & nVision',
  institute: 'IIT Hyderabad',
  instituteUrl: 'https://www.iith.ac.in/',
  /** edition year; theme title confirmed by the organisers (2026-12-18) */
  year: '2027',
  yearRoman: 'MMXXVII',
  /** the theme's name and tagline: shown only once THEME_REVEALED is on (until then, a teaser and nothing) */
  theme: themed('Gala of the Grotesque', 'Theme reveal soon'),
  tagline: themed('Where the Beautiful Turn Grotesque', ''),
  themeRevealed: THEME_REVEALED,
  /** from the design. The countdown runs to `startsAt` (midnight, India time): change both together */
  datesLabel: 'January 8, 9, 10',
  startsAt: '2027-01-08T00:00:00+05:30',
  days: [
    { day: 1 as const, label: 'Day 01', title: 'The Arrival', date: 'Jan 8' },
    { day: 2 as const, label: 'Day 02', title: 'The Spectacle', date: 'Jan 9' },
    { day: 3 as const, label: 'Day 03', title: 'The Finale', date: 'Jan 10' },
  ],
  /** fest registration (from the team, 2026-12-23). Empty → CTAs point to the Box Office block in the footer */
  registrationUrl: 'https://events.gigpoint.in/iith',
  /** VERIFIED (elan.org.in): organisation-wide address for queries */
  contactEmail: 'elan.nvision@sa.iith.ac.in',
  /** from the team (2026-12-19): business & sponsorship, competition queries, workshop queries */
  sponsorshipEmail: 'elan.nvision.sponsorship@sa.iith.ac.in',
  outreachEmail: 'elan.nvision.outreach@sa.iith.ac.in',
  eventsEmail: 'elan.nvision.events@sa.iith.ac.in',
  /** VERIFIED (elan.org.in): official accounts */
  socials: [
    { label: 'Instagram', url: 'https://www.instagram.com/elan_nvision.iith' },
    { label: 'YouTube', url: 'https://www.youtube.com/@Elan_nVisionIITHyderabad' },
    { label: 'X / Twitter', url: 'https://x.com/elan_nvision' },
    { label: 'LinkedIn', url: 'https://www.linkedin.com/company/elan-nvision-iith/' },
    { label: 'Facebook', url: 'https://www.facebook.com/elannvision.iithyderabad/' },
  ],
  /** VERIFIED: public campus address */
  address: ['Indian Institute of Technology Hyderabad', 'Kandi, Sangareddy', 'Telangana 502284, India'],
  mapUrl: 'https://www.google.com/maps/search/?api=1&query=IIT+Hyderabad+Kandi',
}

/** Headline numbers from the fest's current site. */
export const festHighlights = [
  { value: '50,000+', label: 'Attendees', detail: 'Drawing crowds from IIT Hyderabad and beyond' },
  { value: '12,500+', label: 'Participants', detail: 'Competing across cultural, technical, and literary events' },
  { value: '30+', label: 'Competitions', detail: 'Spanning cultural, technical, and literary domains' },
  { value: '50+', label: 'Annual Events', detail: 'Including walkathons, tree plantation drives, and blood donation camps' },
  { value: '1.2M+', label: 'Instagram Reach', detail: 'Engaged audience across official social handles' },
  { value: '15+', label: 'Media Partners', detail: 'Eenadu, The Hindu, Telangana Today, ETV, NTV, Red FM, Big FM' },
]

export const pastArtists = [
  'Darshan Raval',
  'Papon',
  'Mohit Chauhan',
  'Zakir Khan',
  'The Local Train',
  'When Chai Met Toast',
  'The Yellow Diary',
  'Shreya Baruah',
  'Shirley Setia',
  'Gajendra Verma',
  'DJ Tasha',
  'Pranav Sharma',
  'The Deccan Project',
  'Anuj Rehan',
]
export const artistsIntro = 'Our fest has played host to some of the biggest names in music and comedy over the years. Past editions have featured renowned headliners alongside acclaimed acts.'

/** Theme artwork used across the pages (the supplied references). */
export const gallery = [
  { src: '/assets/harlequins.webp', alt: 'Two harlequin performers face each other beneath a burst of stars', w: 1466, h: 794 },
  { src: '/assets/elephant.webp', alt: 'Painted circus elephant balancing on a striped ball under a “The Big Show” blanket', w: 686, h: 962 },
  { src: '/assets/stage-collage.webp', alt: 'Vintage collage: red velvet curtains, a sunburst, a crescent moon and “time to shine”', w: 1488, h: 832 },
  { src: '/assets/collage-moon.webp', alt: 'A stone crescent moon with a face, surrounded by gold stars and sheet music', w: 570, h: 680 },
  { src: '/assets/pierrot.webp', alt: 'A pierrot in a harlequin collar, head tilted, against a black ground', w: 680, h: 948 },
  { src: '/assets/collage-birds.webp', alt: 'Gilded birds flying out of sheet-music ribbons', w: 480, h: 380 },
  { src: '/assets/jester-dancer.webp', alt: 'A contortionist jester in black and gold, twisted mid-leap', w: 723, h: 945 },
]
