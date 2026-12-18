import type { IconId, PageIntro, Tone } from './types'

/**
 * COMPETITIONS — three arenas (Cultural, Technical, Literary), each split into
 * categories, each category holding its competitions.
 *
 * Content: the organising team's "Website content" document (December 2026).
 * Cultural is complete. Technical and Literary have their arena text only: add
 * their categories to `groups` and their competitions to `competitions` and the
 * page lays them out (and animates them) with no other change.
 */

export const competitionsIntro: PageIntro = {
  act: 'Act IV',
  eyebrow: 'Competitions',
  title: 'The Stage Is Yours',
  script: 'only one walks out with the crown',
  intro: 'Three days. Thousands of participants. Endless possibilities. Cultural, technical and literary competitions at the annual techno-cultural fest of IIT Hyderabad.',
  art: { src: '/assets/jester-dancer.webp', alt: 'A contortionist jester in black and gold, twisted mid-leap', w: 723, h: 945 },
}

/** Everything on the page that isn't an arena or a competition. */
export const competitionsPage = {
  eyebrow: 'Competitions',
  /** the opening heading, one entry per line */
  hero: ['Competitions', 'Where ideas', 'become legends.'],
  /** the doc's title: the line that surfaces under the heading as the page scrolls */
  title: ['The Stage', 'Is Yours'],
  tagline: 'Three days. Thousands of participants. Endless possibilities.',
  story: [
    'At Elan & nVision, the annual techno cultural fest of IIT Hyderabad, competition goes beyond winning. It is about bringing your ideas to life, discovering what you are capable of and sharing your passion with thousands of others who feel just as strongly about theirs.',
    'From the roar of the crowd at a dance battle to the excitement of cracking a technical challenge and the silence before a powerful literary performance, every competition has a story of its own.',
    'As one of the largest college festivals in South India, Elan & nVision invites you to challenge yourself, compete with incredible talent from across the country and be part of an experience worth remembering.',
  ],
  numbersTitle: 'Elan & nVision in Numbers',
  numbers: [
    { value: '50,000+', label: 'Footfall' },
    { value: '12,500+', label: 'Participants' },
    { value: '30+', label: 'Competitions' },
    { value: '50+', label: 'Events Throughout the Year' },
    { value: '1.2M+', label: 'Instagram Reach' },
    { value: '15+', label: 'Media Partners' },
  ],
  arenasTitle: 'Explore Your Arena',
  dates: '8th, 9th and 10th January 2027',
  venue: 'IIT Hyderabad',
  closing: {
    eyebrow: 'More Than a Competition',
    perks: ['Exciting prizes', 'Certificates', 'Goodies', 'Concert access', 'A stage for your talent'],
    text: 'Exciting prizes, certificates, goodies, concert access and the opportunity to showcase your talent.',
    signoff: 'See you at Elan & nVision 2027.',
  },
}

export type CompetitionCategoryId = 'cultural' | 'tech' | 'literary'

/** A category inside an arena (Dance, Music and Fashion…). */
export interface CompetitionGroup {
  id: string
  title: string
  /** for tight spots: card corners, the dock, the progress bar */
  short: string
  headline: string
  text: string
  /** the short sign-off line some categories end on */
  kicker?: string
  icon: IconId
}

export interface Arena {
  id: CompetitionCategoryId
  label: string
  icon: IconId
  tone: Tone
  /** one-liner other pages (explore mode, campus map) show */
  blurb: string
  /** "Explore Your Arena" line and paragraph */
  tagline: string
  pitch: string
  /** the arena's own section; falls back to tagline / pitch until written */
  headline?: string
  story?: string[]
  groups: CompetitionGroup[]
}

export const arenas: Arena[] = [
  {
    id: 'cultural',
    label: 'Cultural',
    icon: 'dance',
    tone: 'velvet',
    blurb: 'Dance, music, fashion, film, theatre and art.',
    tagline: 'For the love of art and everything in between.',
    pitch: 'The rhythm of a dancer, the voice of a singer, the imagination of an artist and the perspective of a storyteller all find a home here. Step into a world of music, movement, fashion, cinema and art, where creativity takes centre stage.',
    headline: 'Where Passion Meets Performance',
    story: [
      'With 13 competitions across dance, music, fashion, photography, cinema, theatre and fine arts, our cultural arena brings together different forms of expression under one roof.',
      'Whether you have spent years perfecting your art or are simply looking for a place to share what you love, there is a space for you here.',
    ],
    groups: [
      {
        id: 'dance',
        title: 'Dance',
        short: 'Dance',
        headline: 'Every Beat Has a Story',
        text: 'Some stories are told through words, others through movement. From the intricate expressions of Indian classical dance to the energy of contemporary choreography, our dance competitions bring together diverse styles, cultures and performers. Go solo, find your perfect dance partner or bring your entire crew.',
        kicker: 'The floor is yours.',
        icon: 'dance',
      },
      {
        id: 'lens',
        title: 'Photography and Film Making',
        short: 'Photo & Film',
        headline: 'The World Through Your Lens',
        text: 'A photograph can preserve a moment forever. A film can transport you into an entirely different world. Discover the extraordinary in everyday life, capture perspectives that often go unnoticed and tell stories that deserve to be seen.',
        icon: 'camera',
      },
      {
        id: 'music-fashion',
        title: 'Music and Fashion',
        short: 'Music & Fashion',
        headline: 'Own the Spotlight',
        text: 'A melody that stays in your head, a guitar riff that gets the crowd moving or a look that turns every head in the room. Music and fashion have their own ways of making an impression. This is where individuality finds its voice and confidence takes centre stage.',
        icon: 'music',
      },
      {
        id: 'theatre-arts',
        title: 'Theatre and Arts',
        short: 'Theatre & Arts',
        headline: 'Imagine It. Create It. Bring It to Life.',
        text: 'An empty stage, a handful of clay or a palette of colours can become something remarkable in the hands of an artist. Explore the freedom of creating something from nothing and expressing ideas in ways that are uniquely yours.',
        icon: 'theatre',
      },
    ],
  },
  {
    id: 'tech',
    label: 'Technical',
    icon: 'tech',
    tone: 'ink',
    blurb: 'Build, solve and think differently.',
    tagline: 'Curiosity is where it all begins.',
    pitch: 'Build something unexpected, solve the seemingly impossible and put your ideas to the test. Explore a world of technology and innovation where every challenge is an opportunity to think differently.',
    story: ['With 15 competitions across coding, robotics, artificial intelligence, data and science, our technical arena is where ideas get built, tested and pushed further.'],
    groups: [
      {
        id: 'code-build',
        title: 'Code and Build',
        short: 'Code & Build',
        headline: 'Ship Something Real',
        text: 'Competitive programming, app and game development, blockchain and cybersecurity. Solve hard problems against the clock, or turn an idea into something people can use.',
        icon: 'tech',
      },
      {
        id: 'robotics',
        title: 'Robotics and Drones',
        short: 'Robotics',
        headline: 'Machines That Move',
        text: 'Design it, wire it and let it loose. Robot football, a maze to solve, a line to follow and a drone obstacle course: built by you, judged on the track.',
        icon: 'robot',
      },
      {
        id: 'ai-data',
        title: 'AI and Data',
        short: 'AI & Data',
        headline: 'Teach the Machine',
        text: 'Hackathons and case studies built around artificial intelligence and data, from real-world business problems to autonomous rescue robots.',
        icon: 'chip',
      },
      {
        id: 'science-sky',
        title: 'Science and Sky',
        short: 'Science & Sky',
        headline: 'Physics, Code and the Night Sky',
        text: 'Bring real-world physics to life through simulation, or capture the wonders of the night sky through your lens.',
        icon: 'telescope',
      },
    ],
  },
  {
    id: 'literary',
    label: 'Literary',
    icon: 'literary',
    tone: 'cream',
    blurb: 'Words have power. Make yours count.',
    tagline: 'Words have power. Make yours count.',
    pitch: 'For the thinkers, speakers, writers and storytellers. Find yourself in a battle of intellect, an exchange of perspectives or a world built entirely through words.',
    groups: [],
  },
]

/** Kept under its old name: explore mode and the campus map read the arenas through it. */
export const competitionCategories = arenas

export interface CompetitionImage {
  src: string
  alt: string
  w: number
  h: number
  /** which part stays in frame when a card crops it (CSS object-position) */
  pos?: string
}

/** Where registration stands. Leave unset until it's known: the status filter only appears once some competition has one. */
export type CompetitionStatus = 'open' | 'closing-soon' | 'closed'

export interface Competition {
  id: string
  title: string
  /** the line under the title: "Classical Dance Competition" */
  type: string
  category: CompetitionCategoryId
  /** CompetitionGroup id */
  group: string
  description: string
  /** prize pool in rupees */
  prize?: number
  registerUrl: string
  /** true for stand-in entries with no real details yet */
  placeholder: boolean
  /** a real photo for the competition; without one the page draws a poster from its category */
  image?: CompetitionImage
  /*
   * Optional details, shown in the competition's detail view only when filled in.
   * Until they are, the view points to the Unstop listing for them.
   */
  status?: CompetitionStatus
  /** "Solo", "2–3 members", "4–20 members" */
  teamSize?: string
  eligibility?: string
  rules?: string[]
  /** "Registrations close 31 December 2026" */
  deadline?: string
  /** the competition's own slot: "9 January, 6 pm" */
  schedule?: string
  venue?: string
}

const entry = (category: CompetitionCategoryId, group: string, title: string, type: string, prize: number, registerUrl: string, description: string): Competition => ({
  id: title
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, ''),
  title,
  type,
  category,
  group,
  description,
  prize,
  registerUrl,
  placeholder: false,
})

const techPhoto = (slug: string, alt: string, w: number, h: number, pos = '50% 50%'): CompetitionImage => ({ src: `/assets/competitions/tech/${slug}.webp`, alt, w, h, pos })
/** Each competition's photo, cut from the team's Cultural brochure (the slide's red velvet kept behind it). */
const photo = (slug: string, alt: string, w: number, h: number, pos: string): CompetitionImage => ({ src: `/assets/competitions/cultural/${slug}.webp`, alt, w, h, pos })
const images: Record<string, CompetitionImage> = {
  nrityanjali: photo('nrityanjali', 'A Bharatanatyam dancer in a red and gold costume and temple jewellery', 700, 940, '50% 22%'),
  'vivid-motion': photo('vivid-motion', 'A dancer mid-leap in a flowing dress lit pink, teal and gold', 830, 940, '50% 28%'),
  'sync-d-souls': photo('sync-d-souls', 'Two contemporary dancers in white moving together in the air', 720, 940, '50% 38%'),
  breakfree: photo('breakfree', 'A dance crew on stage, one dancer flipping overhead', 800, 940, '50% 45%'),
  'filmfare-fiesta': photo('filmfare-fiesta', 'Hands snapping a film clapperboard shut', 730, 920, '50% 50%'),
  'chronicles-and-clicks': photo('chronicles-and-clicks', 'A classic black film camera', 990, 700, '50% 50%'),
  'tales-in-a-frame': photo('tales-in-a-frame', 'Hands framing a shot on the screen of a camera', 760, 930, '50% 50%'),
  'campus-idol': photo('campus-idol', 'A singer with a microphone and one hand raised high', 660, 940, '50% 30%'),
  'battle-of-bands': photo('battle-of-bands', 'A drummer mid-beat behind his kit and cymbals', 840, 840, '50% 35%'),
  'glitz-and-glamour': photo('glitz-and-glamour', 'A model on the runway in a cream jacket, red beads and a tiered white skirt', 610, 930, '50% 18%'),
  'clay-mosaic': photo('clay-mosaic', 'Hands shaping a clay pot', 860, 930, '50% 50%'),
  'face-painting': photo('face-painting', 'A face being painted with a fine brush, white and gold around the eye', 730, 830, '45% 45%'),
  'curtain-call': photo('curtain-call', 'An actor on stage, arms flung wide mid-line', 1080, 800, '50% 38%'),
  'code-clash': techPhoto('code-clash', 'Columns of green binary code falling down a dark screen', 1177, 306),
  'dev-duel': techPhoto('dev-duel', 'A finger touching a glowing web development interface', 1177, 306, '62% 50%'),
  'game-jam': techPhoto('game-jam', 'Hands on a game controller under floating AI and game icons', 1177, 306, '68% 50%'),
  'blockchain-hackathon': techPhoto('blockchain-hackathon', 'Glowing blue chain links made of binary digits', 1177, 306, '55% 50%'),
  'enigma-ctf': techPhoto('enigma-ctf', 'A teal capture-the-flag emblem', 884, 636),
  'robo-soccer': techPhoto('robo-soccer', 'Two wheeled robots and a ball on a green football pitch', 1177, 306, '38% 50%'),
  'maze-explorer': techPhoto('maze-explorer', 'A small robot driving through a walled maze', 1177, 306, '62% 60%'),
  'linex': techPhoto('linex', 'A wheeled robot with an Arduino board following a black line', 1177, 306, '35% 50%'),
  'drone-challenge': techPhoto('drone-challenge', 'A white quadcopter drone in flight with red and green lights', 1177, 306, '47% 50%'),
  'innov-ai-thon': techPhoto('innov-ai-thon', 'Hands at a keyboard behind a glowing AI chip and circuit lines', 1177, 306, '58% 50%'),
  'sparkx-ai-hackathon': techPhoto('sparkx-ai-hackathon', 'A robot head facing walls of glowing blue data', 1177, 306, '88% 40%'),
  'pulse-quest': techPhoto('pulse-quest', 'Hands typing among floating code and language badges', 1177, 306, '72% 50%'),
  'the-unforeseen': techPhoto('the-unforeseen', 'A robotic hand touching a glowing panel among data charts', 1177, 306, '68% 50%'),
  'simulation-rush': techPhoto('simulation-rush', 'A glowing blue grid bending into a funnel, like warped space', 1177, 306),
  'astrophotography': techPhoto('astrophotography', 'A pink nebula full of bright stars', 1177, 306),
}

export const competitions: Competition[] = [
  // ── Cultural · Dance
  entry('cultural', 'dance', 'Nrityanjali', 'Classical Dance Competition', 30000, 'https://unstop.com/p/nrityanjali-duplicate-elan-nvision-2027-iit-hyderabad-1844131', 'Celebrate the grace and beauty of Indian classical dance, where every movement tells a story and every performance brings our rich traditions to life.'),
  entry('cultural', 'dance', 'Vivid Motion', 'Solo Dance Competition', 25000, 'https://unstop.com/p/vivid-motion-south-zonals-duplicate-elan-nvision-2027-elan-nvision-iit-hyderabad-1844870', 'An individual dance event that showcases personal style, artistry, and stage presence in a solo performance.'),
  entry('cultural', 'dance', "Sync'd Souls", 'Duo/Trio Dance Competition', 40000, 'https://unstop.com/p/syncd-souls-online-elan-nvision-2027-elan-nvision-iit-hyderabad-1844878', 'A dance competition for pairs or trios that celebrates coordination, connection, and storytelling through shared movement.'),
  entry('cultural', 'dance', 'Breakfree', 'Group Dance Competition', 50000, 'https://unstop.com/p/breakfree-south-zonals-duplicate-elan-nvision-2027-elan-nvision-iit-hyderabad-1845207', 'A group dance event that brings together coordination, creativity, and the strength of performing together as a team.'),
  // ── Cultural · Photography and Film Making
  entry('cultural', 'lens', 'Filmfare Fiesta', 'Film Making Competition', 30000, 'https://unstop.com/o/MRd7IeP?utm_medium=Share&utm_source=elannvi40945&utm_campaign=Events', 'Drama brings stories and emotions to life through the art of performance. Step into the spotlight, embrace your creativity, and let your story unfold on stage.'),
  entry('cultural', 'lens', 'Chronicles and Clicks', 'Photography Competition', 25000, 'https://unstop.com/p/chronicles-and-clicks-duplicate-elan-nvision-2027-iit-hyderabad-1844135', 'Capture the beauty of Indian traditions through your lens. Let every frame tell a story, reflecting the colours, emotions, and culture that make our heritage unique.'),
  entry('cultural', 'lens', 'Tales in a Frame', 'Photostory Competition', 25000, 'https://unstop.com/p/tales-in-a-frame-duplicate-elan-nvision-2027-iit-hyderabad-1844134', "Photography is more than just capturing a moment. It's about preserving emotions, telling stories, and holding on to memories that might otherwise fade with time."),
  // ── Cultural · Music and Fashion
  entry('cultural', 'music-fashion', 'Campus Idol', 'Solo Singing Competition', 40000, 'https://unstop.com/p/campus-idol-south-zonals-duplicate-elan-nvision-2027-elan-nvision-iit-hyderabad-1844900', 'A solo singing competition that celebrates vocal talent, musical expression, and the individuality of every performer on stage.'),
  entry('cultural', 'music-fashion', 'Battle of Bands', 'Live Music Contest', 50000, 'https://unstop.com/p/battle-of-bands-duplicate-elan-nvision-2027-iit-hyderabad-1844125', 'Bring your band together, take the stage, and let your music do the talking. Show your passion, energy, and sound in the ultimate battle of bands.'),
  entry('cultural', 'music-fashion', 'Glitz & Glamour', 'Fashion Show', 50000, 'https://unstop.com/p/glitz-glamour-south-zonals-duplicate-elan-nvision-2027-elan-nvision-iit-hyderabad-1845092', 'A fashion event that highlights confidence, presentation, and the art of styling on stage.'),
  // ── Cultural · Theatre and Arts
  entry('cultural', 'theatre-arts', 'Clay Mosaic', 'Clay Art Competition', 10000, 'https://unstop.com/p/clay-mosaic-duplicate-elan-nvision-2027-iit-hyderabad-1844852', 'Piece together your creativity and turn simple clay into a work of art. Join us and let your imagination take shape.'),
  entry('cultural', 'theatre-arts', 'Face Painting', 'Face Painting Competition', 10000, 'https://unstop.com/p/face-painting-duplicate-elan-nvision-2027-iit-hyderabad-1844853', "Face painting is a fun way to play with colours and express your creativity. Whether you're a beginner or have been painting for years, there's always something new to try."),
  entry('cultural', 'theatre-arts', 'Curtain Call', 'Stage Play Competition', 30000, 'https://unstop.com/p/curtain-call-duplicate-elan-nvision-2027-iit-hyderabad-1842703', 'Every stage has a story waiting to be told. Bring your characters to life, express emotions, and captivate the audience with a performance that stays with them long after the curtains fall.'),
  // ── Technical (from the team's Tech brochure)
  { ...entry('tech', 'code-build', 'Code Clash', 'Competitive Programming Contest', 15000, 'https://unstop.com/p/code-clash-duplicate-elan-nvision-2027-iit-hyderabad-1845850', 'A competitive programming event that tests logical thinking, algorithmic knowledge and problem-solving skills through challenging coding problems.'), venue: 'Online' },
  { ...entry('tech', 'code-build', 'Dev Duel', 'Software Development Hackathon', 40000, 'https://unstop.com/p/dev-duel-duplicate-elan-nvision-2027-iit-hyderabad-1845920', 'A software development hackathon where participants transform innovative ideas into functional applications, showcasing their creativity and development skills.') },
  { ...entry('tech', 'code-build', 'Game Jam', 'Game Development Competition', 20000, 'https://unstop.com/p/game-jam-duplicate-elan-nvision-2027-iit-hyderabad-1845918', 'A game development competition that brings together creativity, storytelling and programming to transform original ideas into interactive gaming experiences.') },
  { ...entry('tech', 'code-build', 'Blockchain Hackathon', 'Blockchain Hackathon', 20000, 'https://unstop.com/p/blockchain-hackathon-duplicate-elan-nvision-2027-iit-hyderabad-1845922', 'A hackathon that encourages participants to explore blockchain and cryptocurrency technologies and develop innovative solutions using decentralised systems.'), venue: 'Online' },
  { ...entry('tech', 'code-build', 'Enigma CTF', 'Capture the Flag (Cybersecurity)', 20000, 'https://unstop.com/p/enigma-ctf-duplicate-elan-nvision-2027-iit-hyderabad-1845849', 'A cybersecurity competition that challenges participants to uncover hidden vulnerabilities, solve security puzzles and capture flags using their technical and analytical skills.'), venue: 'Online' },
  { ...entry('tech', 'robotics', 'Robo Soccer', 'Robotics Football', 50000, 'https://unstop.com/p/robosoccer-by-safran-duplicate-elan-nvision-2027-iit-hyderabad-1845935', 'A robotics competition that combines engineering, strategy and the excitement of football, where participants build robots to compete in thrilling football matches.') },
  { ...entry('tech', 'robotics', 'Maze Explorer', 'Autonomous Maze-Solving Robots', 50000, 'https://unstop.com/p/maze-explorer-duplicate-elan-nvision-2026-iit-hyderabad-1845933', 'An autonomous robotics competition that challenges participants to design intelligent robots capable of navigating complex mazes through efficient path planning and obstacle detection.') },
  { ...entry('tech', 'robotics', 'LineX', 'Line-Following Robots', 30000, 'https://unstop.com/p/linex-elan-nvision-2027-iit-hyderabad-1866696', 'An autonomous robotics competition where participants design and build robots that follow a predefined track using onboard sensors. The challenge is to navigate straight paths, curves and sharp turns with maximum accuracy and minimum completion time.') },
  { ...entry('tech', 'robotics', 'Drone Challenge', 'Drone Racing', 50000, 'https://unstop.com/competitions/drone-challenge-elan-nvision-2027-iit-hyderabad-1861697', 'A drone racing competition that brings together engineering, precision and piloting skills as participants navigate their drones through challenging obstacle courses.') },
  { ...entry('tech', 'ai-data', 'Innov-AI-thon', 'AI Hackathon', 50000, 'https://unstop.com/hackathons/innov-ai-thon-elan-nvision-2027-iit-hyderabad-1861730', 'An artificial intelligence hackathon that brings together creativity and technical knowledge to develop intelligent solutions to real-world challenges.') },
  { ...entry('tech', 'ai-data', 'SparkX – AI Hackathon', 'Autonomous Rescue Robotics Hackathon', 20000, '', 'A national-level hackathon where undergraduate students develop autonomous rescue robots using ROS and Gazebo to navigate disaster-affected environments.'), venue: 'Hybrid: online and at IIT Hyderabad' },
  { ...entry('tech', 'ai-data', 'Pulse Quest', 'Data Science Competition', 30000, 'https://unstop.com/p/pulse-quest-by-kla-duplicate-elan-nvision-2027-iit-hyderabad-1845929', 'A data science competition that challenges participants to explore complex datasets, discover meaningful patterns and develop data-driven solutions.'), venue: 'Online' },
  { ...entry('tech', 'ai-data', 'The Unforeseen', 'AI Case Study Competition', 100000, 'https://unstop.com/p/the-unforseen-elan-nvision-2027-iit-hyderabad-1857342', 'An AI-driven case study competition challenging participants to develop innovative solutions to real-world business problems and adapt to unexpected challenges.'), venue: 'Online' },
  { ...entry('tech', 'science-sky', 'Simulation Rush', 'Physics Simulation Challenge', 10000, 'https://unstop.com/competitions/physics-simulation-elan-nvision-2027-iit-hyderabad-1845939', 'An exciting technical challenge where physics meets programming, as participants bring real-world physical phenomena to life through computational simulations and visualisation.'), venue: 'Online' },
  { ...entry('tech', 'science-sky', 'Astrophotography', 'Astrophotography Competition', 10000, 'https://unstop.com/p/astro-photography-duplicate-elan-nvision-2027-iit-hyderabad-1845936', 'A photography competition that combines scientific curiosity with artistic expression, encouraging participants to capture the beauty and wonders of the night sky.'), venue: 'Online' },
].map((c) => (images[c.id] ? { ...c, image: images[c.id] } : c))

/* ───────────── derived ───────────── */

export const competitionsIn = (arena: CompetitionCategoryId) => competitions.filter((c) => c.category === arena)
export const competitionsInGroup = (arena: CompetitionCategoryId, group: string) => competitions.filter((c) => c.category === arena && c.group === group)
export const prizeTotal = (list: Competition[]) => list.reduce((sum, c) => sum + (c.prize ?? 0), 0)

/** 30000 → "30,000" (Indian grouping) */
export const rupees = (n: number) => n.toLocaleString('en-IN')

/** 415000 → "4.15"; shown as "₹4.15 Lakhs" */
export const lakhs = (n: number) => String(Math.round((n / 100000) * 100) / 100)
