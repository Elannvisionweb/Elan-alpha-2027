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

export const fest = {
  name: 'ELAN',
  /** VERIFIED: the fest's full name and institute */
  fullName: 'Elan & nVision',
  institute: 'IIT Hyderabad',
  instituteUrl: 'https://www.iith.ac.in/',
  /** PLACEHOLDER: edition year and theme title */
  year: '2027',
  yearRoman: 'MMXXVII',
  theme: 'The Evil Circus',
  tagline: 'The Greatest Nightmare On Campus',
  /** shown when the calendar dates are not yet announced */
  datesLabel: 'Dates to be announced',
  days: [
    { day: 1 as const, label: 'Day 01', title: 'The Arrival', date: 'TBA' },
    { day: 2 as const, label: 'Day 02', title: 'The Spectacle', date: 'TBA' },
    { day: 3 as const, label: 'Day 03', title: 'The Finale', date: 'TBA' },
  ],
  /** PLACEHOLDER: empty → CTAs point to the Box Office block in the footer */
  registrationUrl: '',
  /** VERIFIED (elan.org.in): organisation-wide address for queries */
  contactEmail: 'elan.nvision@sa.iith.ac.in',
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
