import type { PageIntro } from './types'

/** WORKSHOPS — content from the fest's current site (Frontend/src/pages/Workshops). */
export const workshopsIntro: PageIntro = {
  act: 'Act V',
  eyebrow: 'Workshops',
  title: 'The Apprentice Hall',
  script: 'hands-on experiential learning at IIT Hyderabad',
  intro:
    'Workshops at Elan & nVision are engineered for intensive, hands-on learning in frontier domains — from foundational Machine Learning and AI to high-performance aeronautical design and simulation.',
  art: { src: '/assets/porcelain-mask.webp', alt: 'A cracked porcelain mask with rouged cheeks and gilded eye rims', w: 499, h: 687 },
}

export const workshopsAbout = [
  'Designed and led in collaboration with industry pioneers and IIT Hyderabad scholars, each session combines core theory with direct experiential execution.',
  'Beyond the technical curriculum, take advantage of networking opportunities, student catch-up sessions, and friendly games during breaks. Planning to attend from out of town? We provide affordable on-campus hostel accommodation and economical city shuttle transport to make your stay effortless.',
]

export const workshopsStay = {
  tag: 'Campus Stay & Transit',
  title: 'Planning Your Visit?',
  text: 'Stay overnight on campus and experience life at IIT Hyderabad. In-campus accommodation and designated city shuttles are available at student-friendly rates.',
  cta: 'Get Accommodation',
}

export const workshopsBadge = '2 Active Tracks · Oct 31 – Nov 1'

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

export const workshops: Workshop[] = [
  {
    id: 'ml-foundations',
    title: 'ML Foundations: From Basics to Building Models',
    domain: 'Artificial Intelligence',
    subtitle: 'Organized by Elan & nVision, Student Body of IIT Hyderabad',
    poster: { src: '/assets/site/workshops/ml-foundations.webp', alt: 'Machine Learning Foundations workshop poster', w: 800, h: 1000 },
    dates: '31st Oct & 1st Nov 2026',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/ml-foundations-from-basics-to-building-models-iit-hyderabad-1773767?lb=eWyGjzSO&utm_medium=Share&utm_source=workshops&utm_campaign=Eventsei51134',
    description:
      'Step into the world of Artificial Intelligence with an exclusive, hands-on workshop designed to take you from foundational mathematics and Python libraries to training and evaluating real-world predictive models directly on campus.',
    highlights: [
      'Build a strong foundation in core Machine Learning concepts',
      'Gain valuable insights directly from IIT Hyderabad PhD researchers',
      'Receive official certification for all registered participants',
      'Experience campus life with interactive sessions & activities',
    ],
    coordinators: [
      { name: 'Akhil', phone: '9704960508', tel: '+919704960508' },
      { name: 'Tejeswar', phone: '8179771767', tel: '+918179771767' },
    ],
  },
  {
    id: 'fighter-aircraft-design',
    title: '2-Day Fixed Wing Fighter Aircraft Design',
    domain: 'Aerospace & Modelling',
    subtitle: 'Organized by IIT Hyderabad in association with Namoona Aviation',
    poster: { src: '/assets/site/workshops/fighter-aircraft.webp', alt: 'Fixed Wing Fighter Aircraft Design workshop poster', w: 800, h: 1000 },
    dates: '31st Oct & 1st Nov 2026',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/fixed-wing-fighter-aircraft-design-a-hands-on-deep-dive-into-sizing-modelling-simulation-and-fly-demo-iit-hyderabad-1773186',
    description:
      'A comprehensive, hands-on deep dive into modern fighter aircraft engineering. Learn aeronautical sizing, aerofoil selection, Fusion 360 3D CAD modelling, aerodynamic CFD simulations, avionics electronics, followed by a live flight demo.',
    highlights: [
      'Fixed wing aircraft aerodynamics, configurations and mission sizing',
      'Aerofoil selection & parametric 3D CAD design in Fusion 360',
      'Computational Fluid Dynamics (CFD) simulation with Simscale',
      'Practical hands-on electronics assembly with a live flight demonstration',
    ],
    coordinators: [
      { name: 'Manogna', phone: '9154420779', tel: '+919154420779' },
      { name: 'Tejeswar', phone: '8179771767', tel: '+918179771767' },
    ],
  },
]
