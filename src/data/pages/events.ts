import type { PageIntro } from './types'

/**
 * EVENTS — this edition's line-up is not announced, so the page says so. The three
 * kinds of event are described with the wording from the fest's current site.
 */
export const eventsIntro: PageIntro = {
  act: 'Act II',
  eyebrow: 'Events',
  title: 'The Programme',
  script: 'to be announced soon',
  intro: 'Pronites, workshops, informals and late-night spectacles across three days. The full line-up will be announced here soon.',
  art: { src: '/assets/screamer.webp', alt: 'A painted clown screaming, her mouth trailing red ribbons, against a black, star-flecked sky', w: 961, h: 956 },
}

export interface EventKind {
  id: string
  title: string
  text: string
  /** link to a page that already has this year's details */
  link?: { to: string; label: string }
  /** theme artwork */
  art: { src: string; w: number; h: number }
}

export const pronitesText =
  'Pronites are the highlight event of our fest, spanning three captivating evenings designed to leave the audience with unforgettable memories. Featuring a diverse array of performances by popular singers, musical bands, stand-up comedians and DJs, these talented artists bring their unique flair and energy to the stage, ensuring that every moment is filled with excitement and wonder. Our meticulously curated line-up, which has previously featured the likes of Darshan Raval, Zakir Khan, Divine, Shirley Setia, Gajendra Verma, The Local Train, When Chai Met Toast, Aashish Solanki, The Yellow Diary and many more, promises not only to entertain but also to create an electrifying atmosphere that resonates long after the event concludes.'

export const eventKinds: EventKind[] = [
  { id: 'pronites', title: 'Pronites', text: pronitesText, art: { src: '/assets/pierrot.webp', w: 680, h: 948 } },
  {
    id: 'workshops',
    title: 'Workshops',
    text: 'Along with the joy and fun part of our fest there must be some learning cornerstone which are the workshops. The workshops help the attendees delve into cutting-edge topics in the industry, offering valuable insights and practical skills. They are designed and planned in such a way that they improve students’ critical thinking skills along with the technical takeaways. From emerging trends to established practices, our workshops cover a diverse range of subjects, ensuring attendees stay ahead of the curve.',
    link: { to: '/workshops', label: 'See the workshops' },
    art: { src: '/assets/collage-birds.webp', w: 480, h: 380 },
  },
  {
    id: 'informals',
    title: 'Informals',
    text: 'Informals are the place where fun begins. We curate an extensive variety of games like scavenger hunt, human knot and much more, ensuring our fest is a joyous and unforgettable experience. Every activity is designed for pure enjoyment, ranging from crazy antics to simple pleasures. With activities tailored for all, we guarantee every moment is filled with excitement and laughter.',
    art: { src: '/assets/elephant.webp', w: 686, h: 962 },
  },
]

export const nexus = { title: 'Nexus', text: 'Coming Soon!! Stay Tuned' }

/** Headliners — revealed one by one. Set `name` and `confirmed: true` to unveil. */
export interface Headliner {
  id: string
  slot: string
  name: string | null
  night: string
  revealNote: string
  art: string
  confirmed: boolean
}
export const headliners: Headliner[] = [
  { id: 'act-1', slot: 'Act I', name: null, night: 'Pronite · Night I', revealNote: 'Reveal date to be announced', art: '/assets/harlequin-rose.webp', confirmed: false },
  { id: 'act-2', slot: 'Act II', name: null, night: 'Pronite · Night II', revealNote: 'Reveal date to be announced', art: '/assets/harlequin-azure.webp', confirmed: false },
  { id: 'act-3', slot: 'Act III', name: null, night: 'Pronite · Night III', revealNote: 'Reveal date to be announced', art: '/assets/collage-moon.webp', confirmed: false },
]
