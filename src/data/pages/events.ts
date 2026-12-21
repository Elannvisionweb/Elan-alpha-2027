import type { PageIntro } from './types'

/**
 * EVENTS — this edition's line-up is not announced, so the page says so. The three
 * kinds of event are described with the wording from the fest's current site.
 */
export const eventsIntro: PageIntro = {
  act: 'Act II',
  eyebrow: 'Events',
  title: 'The Programme',
  script: 'step right up',
  intro: 'Three days of shows, stalls and spectacles: pronites, workshops, carnival games and late-night acts across the grounds.',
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

/* ───────────── the programme, from the team's doc (2026-12-21) ───────────── */

export const programmeIntro = {
  title: 'The Programme',
  script: 'Step right up. The curtain is about to rise.',
  text: 'Elan & nVision brings three days of shows, stalls and spectacles to IIT Hyderabad. Pronites, workshops, carnival games and late-night acts fill the grounds from the first evening to the last, and there is something for every kind of visitor. Here is a look at what is waiting behind the curtain.',
}

export type EventIcon =
  | 'nvisionx'
  | 'prom'
  | 'tron'
  | 'fireworks'
  | 'robo'
  | 'talk'
  | 'movie'
  | 'premiere'
  | 'photobooth'
  | 'art'
  | 'disco'
  | 'rides'
  | 'karting'
  | 'arcade'
  | 'escape'
  | 'carsim'
  | 'zorb'
  | 'gel'
  | 'foosball'
  | 'target'
  | 'vr'
  | 'artist'
  | 'library'
  | 'cause'

export interface ProgrammeEvent {
  id: string
  title: string
  text: string
  icon: EventIcon
  /** the team marked it a highlight: a headline act / a lit-up stall */
  highlight?: boolean
  note?: string
}

export const mainStage = {
  title: 'The Main Stage',
  lede: 'Shows, performances and gatherings that anchor the three days.',
  events: [
    {
      id: 'nvisionx',
      title: 'nVisionX',
      icon: 'nvisionx',
      text: 'The tech summit of Elan & nVision, held alongside Innovation Day. This edition looks at sustainability and the impact of AI, through three competitions: the Design Challenge, the Case Study and the Poster Presentation. Students, innovators and industry voices come together to turn ideas into solutions.',
      note: 'For competition details, rules and registration, visit the nVisionX website.',
    },
    { id: 'prom-night', title: 'Prom Night', icon: 'prom', text: 'An evening of formal wear, music and dancing under the lights. Dress up, find your date or arrive with friends, and dance the night away.' },
    { id: 'tron-dance', title: 'Tron Dance', icon: 'tron', highlight: true, text: 'A dance performance in the dark, lit only by glowing costumes and neon light. Synchronised moves and shifting patterns turn the stage into a living light show.' },
    { id: 'fireworks', title: 'Fireworks Show', icon: 'fireworks', text: 'The night sky over campus lights up with colour and sound. A fitting finale for an evening of celebration.' },
    { id: 'robo-show', title: 'Robo Show', icon: 'robo', text: 'Robots take the stage with live demonstrations. Watch machines move, dance and respond to the crowd in a display of engineering and showmanship.' },
    { id: 'talk-show', title: 'Talk Show', icon: 'talk', text: 'An open conversation with a guest from the world of entertainment, business or public life. Hear their story, and put your own questions to them.' },
    { id: 'movie-screening', title: 'Movie Screening', icon: 'movie', text: 'A film showing for the fest crowd. Settle in with friends and watch on the big screen.' },
    { id: 'movie-promotion', title: 'Movie Promotion', icon: 'premiere', highlight: true, text: 'The cast and team of an upcoming film visit the campus to meet the audience, share a few moments from the film and bring a bit of the cinema world to the fest.' },
    { id: 'photobooth', title: 'Photobooth', icon: 'photobooth', text: 'Props, backdrops and costumes for picture-perfect souvenirs. Step in with your group and walk out with a keepsake of the fest.' },
    { id: 'art-workshop', title: 'Art Workshop and More', icon: 'art', text: 'Hands-on creative sessions where you can paint, craft and make something to take home, alongside a few surprise activities that pop up across the venue.' },
    { id: 'silent-disco', title: 'Silent Disco', icon: 'disco', text: 'Everyone dances on headphones, with two or three channels to choose from. Fun to watch, and it keeps the noise down late at night.' },
  ] as ProgrammeEvent[],
}

export const carnivalGrounds = {
  title: 'The Carnival Grounds',
  lede: 'Games, rides and thrills for those who like to play.',
  events: [
    { id: 'amusement-rides', title: 'Amusement Rides', icon: 'rides', highlight: true, text: 'Classic fairground rides for all ages, with spins, swings and a few surprises. Hop on and enjoy.' },
    { id: 'go-karting', title: 'Go-Karting', icon: 'karting', highlight: true, text: 'Get behind the wheel and race your friends around the track. Quick turns, close finishes and bragging rights.' },
    { id: 'baha-games', title: 'Baha Games', icon: 'arcade', text: 'A lineup of skill and arcade-style challenges. Take on your friends and see who tops the board.' },
    { id: 'escape-rooms', title: 'Mystery and Escape Rooms', icon: 'escape', highlight: true, text: 'Locked doors, hidden clues and a ticking clock. Work as a team to solve the puzzles and find the way out.' },
    { id: 'car-simulation', title: 'Car Simulation', icon: 'carsim', text: 'A racing rig with a real driver’s seat and wheel, so you can feel the road from the inside.' },
    { id: 'zorbing', title: 'Zorbing', icon: 'zorb', text: 'Climb inside a giant inflatable ball and roll, bounce and tumble. It is as silly as it sounds, and as much fun.' },
    { id: 'gelblaster', title: 'Gelblaster', icon: 'gel', text: 'Team battles with soft gel pellets. Pick a side, take cover and play for the win.' },
    { id: 'human-foosball', title: 'Human Foosball', icon: 'foosball', text: 'Foosball played by people. Strap in, hold your line on the rod and work with your team to score.' },
    { id: 'pistol-shooting', title: 'Pistol Shooting', icon: 'target', text: 'A target range where aim and a steady hand count. Test your accuracy and challenge your friends.' },
    { id: 'bubble-vr', title: 'Bubble Shooting and VR Gaming', icon: 'vr', highlight: true, text: 'A stall that pairs a bubble-popping shooter with virtual reality games. Put on the headset and step into another world.' },
    { id: 'carnival-artist', title: 'Carnival Artist', icon: 'artist', text: 'A roaming performer who brings the old-fashioned carnival to life with colour, character and a little magic.' },
  ] as ProgrammeEvent[],
}

export const moreEvents: ProgrammeEvent[] = [
  { id: 'human-library', title: 'Human Library', icon: 'library', text: 'Here the books are people. Sit down with a storyteller, listen to their experiences and borrow a new way of looking at the world.' },
  { id: 'social-cause', title: 'Social Cause Events', icon: 'cause', text: 'A space to give back. Join an initiative that supports a good cause and be part of something larger than the fest itself.' },
]

export const lineupSoon = 'Full line-up to be announced soon'
