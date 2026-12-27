import type { PageIntro } from './types'

/** WORKSHOPS — Jan 9–10 hands-on workshops at IIT Hyderabad. */
export const workshopsIntro: PageIntro = {
  act: 'Act V',
  eyebrow: 'Workshops',
  title: 'The Apprentice Hall',
  script: 'hands-on experiential learning at IIT Hyderabad',
  intro:
    'Workshops at Elan & nVision are engineered for intensive, hands-on learning in frontier domains — from Generative & Agentic AI and Fixed Wing Aircraft Design to Semiconductors and Bioinformatics in Cancer Research.',
  art: { src: '/assets/porcelain-mask.webp', alt: 'A cracked porcelain mask with rouged cheeks and gilded eye rims', w: 499, h: 687 },
}

export const workshopsAbout = [
  'Designed and led in collaboration with industry pioneers and IIT Hyderabad scholars, each two-day hands-on workshop combines core theory with direct experiential project execution.',
  'Beyond the technical curriculum, earn a certificate of participation and take advantage of networking opportunities during breaks. Planning to attend from out of town? Optional on-campus stay facilities are also available for limited seats alongside economical city shuttle transport.',
]

export const workshopsStay = {
  tag: 'Campus Stay & Transit',
  title: 'Planning Your Visit?',
  text: 'Stay overnight on campus and experience life at IIT Hyderabad. Optional in-campus accommodation (limited seats) and designated city shuttles are available at student-friendly rates.',
  cta: 'Get Accommodation',
}

export const workshopsBadge = '4 Active Tracks · Jan 9–10 Workshops'

export interface Workshop {
  id: string
  title: string
  domain: string
  subtitle: string
  poster: { src: string; alt: string; w: number; h: number }
  dates: string
  venue: string
  unstopUrl: string
  description: string
  highlights: string[]
  coordinators: { name: string; phone: string; tel: string }[]
}

const JAN_COORDINATORS = [
  { name: 'Srihaas', phone: '9848539183', tel: '+919848539183' },
]

export const workshops: Workshop[] = [
  {
    id: 'bioinformatics-cancer-research',
    title: 'Bioinformatics in Cancer Research',
    domain: 'Bioinformatics & Genomics',
    subtitle: 'A hands-on learning experience · Organized by Elan & nVision, IIT Hyderabad',
    poster: { src: '/assets/site/workshops/bioinformatics-cancer-research.webp', alt: 'Bioinformatics in cancer research workshop poster', w: 800, h: 1000 },
    dates: '9th & 10th Jan 2027',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/bioinformatics-in-cancer-research-genomics-data-analysis-and-precision-medicine-and-uses-iit-hyderabad-1869004',
    description:
      'A two-day hands-on workshop exploring AI, computational biology, genomics data analysis, and precision medicine applications in modern cancer research.',
    highlights: [
      'AI & Computational Biology in Cancer Research',
      'Genomics data analysis and precision medicine workflows',
      'Certificate for all Participants',
      'Explore IIT Hyderabad Campus on 9th & 10th Jan 2027',
    ],
    coordinators: JAN_COORDINATORS,
  },
  {
    id: 'semiconductor-manufacturing',
    title: 'Semiconductor & Manufacturing',
    domain: 'Semiconductors',
    subtitle: 'A hands-on learning experience · Organized by Elan & nVision, IIT Hyderabad',
    poster: { src: '/assets/site/workshops/semiconductor-manufacturing.webp', alt: 'Semiconductor & Manufacturing workshop poster', w: 800, h: 1000 },
    dates: '9th & 10th Jan 2027',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/semiconductor-technologies-foundations-fabrication-and-manufacturing-iit-hyderabad-1869002',
    description:
      'A two-day hands-on workshop covering semiconductor technology foundations, chip design principles, wafer fabrication, and modern manufacturing processes.',
    highlights: [
      'Explore Semiconductor Fabrication & Chip Design',
      'Semiconductor foundations and manufacturing workflows',
      'Certificate for all Participants',
      'Explore IIT Hyderabad Campus on 9th & 10th Jan 2027',
    ],
    coordinators: JAN_COORDINATORS,
  },
  {
    id: 'generative-agentic-ai-jan',
    title: 'Generative & Agentic AI (Jan Workshop)',
    domain: 'Generative & Agentic AI',
    subtitle: 'A hands-on learning experience · Organized by Elan & nVision, IIT Hyderabad',
    poster: { src: '/assets/site/workshops/generative-agentic-ai-jan.webp', alt: 'Generative & Agentic AI workshop poster', w: 800, h: 1000 },
    dates: '9th & 10th Jan 2027',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/generative-and-agentic-ai-foundations-frameworks-and-autonomous-application-iit-hyderabad-1868999',
    description:
      'A two-day hands-on workshop on how generative and agentic AI foundations, frameworks, and autonomous applications are transforming real-world workflows.',
    highlights: [
      'How Agentic AI is Transforming Workflows',
      'Generative AI foundations, frameworks, and autonomous applications',
      'Certificate for all Participants',
      'Explore IIT Hyderabad Campus on 9th & 10th Jan 2027',
    ],
    coordinators: JAN_COORDINATORS,
  },
  {
    id: 'fixed-wing-aircraft-design',
    title: 'Fixed Wing Fighter Aircraft Design',
    domain: 'Aerospace & Flight',
    subtitle: '2-Day Interactive Workshop · In association with Namoona Aviation & Intern Forage',
    poster: { src: '/assets/site/workshops/fixed-wing-aircraft-design.webp', alt: '2-Day Fixed Wing Fighter Aircraft Design workshop poster', w: 800, h: 1000 },
    dates: '9th & 10th Jan 2027',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/fixed-wing-fighter-aircraft-design-a-hands-on-deep-dive-into-sizing-modelling-simulation-and-fly-demo-duplicate-iit-hy-1870809',
    description:
      'A two-day hands-on workshop organized by the student body of IIT Hyderabad in association with Namoona Aviation and Intern Forage — covering fixed-wing aircraft sizing, Fusion 360 modelling, CFD & Simscale simulation, electronics, 3D printing, and a live flight demo.',
    highlights: [
      'Fixed Wing Aircraft basics, types & sizing for range, endurance, and payload',
      'Aerofoil selection and Fusion 360 CAD modelling',
      'Introduction to CFD and Simscale simulation',
      'Hands-on electronics, live 3D printing demo, and flight demo',
    ],
    coordinators: [
      { name: 'Manogna', phone: '9154420779', tel: '+919154420779' },
      { name: 'Tejeswar', phone: '8179771767', tel: '+918179771767' },
    ],
  },
]
