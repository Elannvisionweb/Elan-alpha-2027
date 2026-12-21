import type { PageIntro } from './types'

/** WORKSHOPS — 40 hrs winter bootcamp / internship tracks at IIT Hyderabad. */
export const workshopsIntro: PageIntro = {
  act: 'Act V',
  eyebrow: 'Workshops',
  title: 'The Apprentice Hall',
  script: 'hands-on experiential learning at IIT Hyderabad',
  intro:
    'Workshops at Elan & nVision are engineered for intensive, hands-on learning in frontier domains — from Generative & Agentic AI and Drone Technology to ROS with IoT & Robotics and Cyber Security.',
  art: { src: '/assets/porcelain-mask.webp', alt: 'A cracked porcelain mask with rouged cheeks and gilded eye rims', w: 499, h: 687 },
}

export const workshopsAbout = [
  'Designed and led in collaboration with industry pioneers and IIT Hyderabad scholars, each 40-hour offline winter bootcamp and internship program combines core theory with direct experiential project execution.',
  'Beyond the technical curriculum, earn an Advanced Certificate and take advantage of networking opportunities during breaks. Planning to attend from out of town? Optional on-campus stay facilities are also available for limited seats alongside economical city shuttle transport.',
]

export const workshopsStay = {
  tag: 'Campus Stay & Transit',
  title: 'Planning Your Visit?',
  text: 'Stay overnight on campus and experience life at IIT Hyderabad. Optional in-campus accommodation (limited seats) and designated city shuttles are available at student-friendly rates.',
  cta: 'Get Accommodation',
}

export const workshopsBadge = '8 Active Tracks · Winter Bootcamps & Jan 9–10 Workshops'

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

const SHARED_COORDINATORS = [
  { name: 'Akhil', phone: '9704960508', tel: '+919704960508' },
  { name: 'Tejeswar', phone: '8179771767', tel: '+918179771767' },
]

const JAN_COORDINATORS = [
  { name: 'Srihaas', phone: '9848539183', tel: '+919848539183' },
]

export const workshops: Workshop[] = [
  {
    id: 'drone-technology',
    title: 'Drone Technology',
    domain: 'Drone Technology',
    subtitle: '40 hrs Winter Bootcamp & Internship Program · Organized by Elan & nVision, IIT Hyderabad',
    poster: { src: '/assets/site/workshops/drone-technology.webp', alt: 'Drone Technology 40 hrs winter bootcamp and internship program poster', w: 800, h: 1000 },
    dates: '26th Dec 2026',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/drone-design-development-flight-iit-hyderabad-1827090',
    description:
      'An intensive 40-hour offline winter bootcamp and internship program covering end-to-end drone design, hardware development, integration, and flight mechanics directly on campus.',
    highlights: [
      'Advanced Certificate Program organized by Elan & nVision, IIT Hyderabad',
      '40-hour offline hands-on training with real-world project work',
      'Drone design, development, assembly, and flight fundamentals',
      'Optional on-campus stay facility available for limited seats',
    ],
    coordinators: SHARED_COORDINATORS,
  },
  {
    id: 'ros-iot-robotics',
    title: 'ROS with IoT and Robotics',
    domain: 'IoT & Robotics',
    subtitle: '40 hrs Winter Bootcamp & Internship Program · Organized by Elan & nVision, IIT Hyderabad',
    poster: { src: '/assets/site/workshops/ros-iot-robotics.webp', alt: 'ROS with IoT and Robotics 40 hrs winter bootcamp and internship program poster', w: 800, h: 1000 },
    dates: '26th Dec 2026',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/iot-robotics-ros-foundations-and-applications-iit-hyderabad-1827088',
    description:
      'A hands-on 40-hour offline winter bootcamp and internship program diving into Robot Operating System (ROS) foundations, connected IoT systems, and applied robotics projects.',
    highlights: [
      'Advanced Certificate Program organized by Elan & nVision, IIT Hyderabad',
      '40-hour offline training with guided robotics & IoT project build',
      'ROS foundations, sensor integration, and autonomous robotics applications',
      'Optional on-campus stay facility available for limited seats',
    ],
    coordinators: SHARED_COORDINATORS,
  },
  {
    id: 'cyber-security',
    title: 'Cyber Security with Ethical Hacking',
    domain: 'Cyber Security',
    subtitle: '40 hrs Winter Bootcamp & Internship Program · Organized by Elan & nVision, IIT Hyderabad',
    poster: { src: '/assets/site/workshops/cyber-security.webp', alt: 'Cyber Security with Ethical Hacking 40 hrs winter bootcamp and internship program poster', w: 800, h: 1000 },
    dates: '26th Dec 2026',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/cybersecurity-and-ethical-hacking-foundations-tools-and-emerging-applications-iit-hyderabad-1827081',
    description:
      'An intensive 40-hour offline winter bootcamp and internship program focused on cybersecurity foundations, industry ethical hacking tools, and emerging security applications.',
    highlights: [
      'Advanced Certificate Program organized by Elan & nVision, IIT Hyderabad',
      '40-hour offline training with practical security lab projects',
      'Cybersecurity foundations, ethical hacking tools, and emerging applications',
      'Optional on-campus stay facility available for limited seats',
    ],
    coordinators: SHARED_COORDINATORS,
  },
  {
    id: 'generative-agentic-ai',
    title: 'Generative and Agentic AI',
    domain: 'Generative & Agentic AI',
    subtitle: '40 hrs Winter Bootcamp & Internship Program · Organized by Elan & nVision, IIT Hyderabad',
    poster: { src: '/assets/site/workshops/generative-agentic-ai.webp', alt: 'Generative and Agentic AI 40 hrs winter bootcamp and internship program poster', w: 800, h: 1000 },
    dates: '26th Dec 2026',
    venue: 'IIT Hyderabad Campus',
    unstopUrl: 'https://unstop.com/p/generative-and-agentic-ai-foundations-frameworks-and-autonomous-applications-iit-hyderabad-1827048',
    description:
      'A 40-hour offline winter bootcamp and internship program exploring Generative AI foundations, modern agentic frameworks, and building autonomous real-world applications.',
    highlights: [
      'Advanced Certificate Program organized by Elan & nVision, IIT Hyderabad',
      '40-hour offline training with autonomous AI project execution',
      'Generative & agentic AI foundations, frameworks, and autonomous applications',
      'Optional on-campus stay facility available for limited seats',
    ],
    coordinators: SHARED_COORDINATORS,
  },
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
