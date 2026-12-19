import type { PageIntro } from './types'
import { themed } from '../fest'

/** ABOUT US — wording from the design and the fest's current site (Frontend/src/data/about_data.js). */
export const aboutIntro: PageIntro = {
  act: 'Act I',
  eyebrow: 'About Us',
  title: 'Behind the Curtain',
  script: 'who keeps the lamps lit',
  intro: 'Elan & nVision is the annual techno-cultural fest of IIT Hyderabad.',
  art: { src: '/assets/harlequins.webp', alt: 'Two harlequin performers face each other beneath a burst of stars', w: 1466, h: 794 },
}

/** The full About text, also shown on the About ticket on the home stage. */
export const aboutText =
  'Elan & nVision is the annual techno-cultural fest of IIT Hyderabad. It is a celebration of the stories, the melodies, and the memories that bring us together, as well as the technology and innovation that propels us forward. Elan & nVision offers to all those who attend, the exciting opportunity to witness some of the best aspects of student life, including, but not limited to, enthralling competitions, exhilarating performances and electrifying concerts, all jam-packed into three days.'

/** The theme for this edition. */
export const themeNote = {
  title: themed('This year: Gala of the Grotesque', 'This year: theme reveal soon'),
  text: themed(
    'A grand gala that opened one night and never quite closed. Velvet and gilt, masks that grin back, cracked porcelain under the chandeliers, and a cast of performers too strange to be beautiful and too beautiful to look away from.',
    "This year's theme is still behind the curtain. It will be revealed soon: watch this space.",
  ),
}

/** Where a head can be reached; each one, when set, lights the matching icon on their card. */
export interface HeadLinks {
  linkedin?: string
  instagram?: string
  /** dialable, e.g. '+91 98765 43210' */
  phone?: string
}

export interface Head {
  name: string
  role: string
  /** the designed card, /assets/contact/heads/<card>-{360,640}.webp */
  card?: string
  links?: HeadLinks
}

export interface Domain {
  id: string
  name: string
  tagline: string
  description: string
  heads: Head[]
}

/**
 * Names, roles and photos follow the designed head cards (/assets/contact/heads).
 * Where the cards differ from the older roster they win, and the differences are
 * flagged here:
 *  - the third Sponsorship card is printed "Dhruv Goyal" under someone else's
 *    photo; the roster's third Sponsorship head is Ameya Khonde (card: sponsorship-head)
 *  - spellings on the cards: Amar Krishna, Krati Mandovra, P. Sai Manogna
 */
const head = (role: string, name: string, card: string, links?: HeadLinks): Head => ({ name, role, card, links })

export const domains: Domain[] = [
  {
    id: 'overall',
    name: 'Overall Coordinators',
    tagline: 'Vision, Strategy & Festival Direction',
    description: 'Leading the overarching vision, administrative synergy, and seamless inter-domain execution of Elan & nVision.',
    heads: [head('Overall Coordinator', 'Dhruv Goyal', 'dhruv-goyal'), head('Overall Coordinator', 'Sai Midhun', 'sai-midhun')],
  },
  {
    id: 'competitions',
    name: 'Competitions',
    tagline: 'National Arenas of Skill & Innovation',
    description: 'Curating national-level technical tournaments, cultural battles, robotics challenges, and high-stakes competitions.',
    heads: [head('Competitions Head', 'Anushka Gupta', 'anushka-gupta'), head('Competitions Head', 'Gouresh Dusa', 'gouresh-dusa')],
  },
  {
    id: 'creatives',
    name: 'Creatives',
    tagline: 'Design Language, Artistry & Visual Identity',
    description: 'Crafting festival visual aesthetics, branding, campus decor, installations, and digital creative assets.',
    heads: [head('Creatives Head', 'Amar Krishna', 'amar-krishna')],
  },
  {
    id: 'events',
    name: 'Events',
    tagline: 'Flagship Showcases & Cultural Experiences',
    description: 'Orchestrating signature stage acts, pro-talks, workshops, literary exhibitions, and engaging cultural experiences.',
    heads: [head('Events Head', 'G. Srihaas', 'g-srihaas'), head('Events Head', 'P. Sai Manogna', 'p-sai-manogna'), head('Events Head', 'K. Akhil', 'k-akhil')],
  },
  {
    id: 'finance-logistics',
    name: 'Finance & Logistics',
    tagline: 'Budgeting, Procurement & Strategic Operations',
    description: 'Managing multi-tier accounts, fiscal compliance, inventory logistics, and seamless infrastructure procurement.',
    heads: [head('Finance & Logistics Head', 'Karthika Boddupally', 'karthika-boddupally')],
  },
  {
    id: 'public-relations',
    name: 'Public Relations, Outreach & Multimedia',
    tagline: 'Public Diplomacy, Digital Media & Brand Reach',
    description: 'Amplifying festival presence across global institutions, media houses, cinematic video production, and social channels.',
    heads: [head('PR Head', 'Krati Mandovra', 'krati-mandovra'), head('Outreach Head', 'Ansika Savireddy', 'ansika-savireddy'), head('Multimedia Head', 'Prashant Kumar', 'prashant-kumar')],
  },
  {
    id: 'production-pronites',
    name: 'Production & Pronites',
    tagline: 'Mega Concerts, Sound Engineering & Stage Craft',
    description: 'Executing high-octane celebrity concert nights, arena sound design, lighting rigs, and professional artist hospitality.',
    heads: [head('Production & Pronites Head', 'Shresth Kumar', 'shresth-kumar')],
  },
  {
    id: 'sponsorship',
    name: 'Sponsorship',
    tagline: 'Corporate Alliances & Strategic Capital',
    description: 'Securing major industry partnerships, brand sponsorships, co-branding activations, and long-term benefactor relations.',
    heads: [
      head('Sponsorship Head', 'Shreedhanvi', 'shreedhanvi', { phone: '+91 83328 73230' }),
      head('Sponsorship Head', 'Ameya Khonde', 'sponsorship-head', { phone: '+91 94226 81926' }),
      head('Sponsorship Head', 'Satya Chopra', 'satya-chopra', { phone: '+91 98190 26005' }),
    ],
  },
  {
    id: 'web',
    name: 'Web',
    tagline: 'Digital Architecture & Cyber Systems',
    description: 'Architecting the official web portals, ticketing workflows, interactive interfaces, and core digital systems.',
    heads: [head('Web Head', 'Preetham', 'preetham')],
  },
  {
    id: 'hospitality-transport',
    name: 'Hospitality & Transport',
    tagline: 'Campus Welcome, Accommodation & Mobility',
    description: 'Ensuring guest comfort, hospitality lounges, transportation networks, campus reception, and 24/7 participant assistance.',
    heads: [head('Hospitality & Transport Head', 'Sai Tejeswar', 'sai-tejeswar'), head('Hospitality & Transport Head', 'Charan Rongali', 'charan-rongali')],
  },
  {
    id: 'infra-security',
    name: 'Infra & Security',
    tagline: 'Campus Infrastructure, Power Grids & Security Protocols',
    description: 'Powering physical grounds, structural installations, rapid-response safety networks, power backup, and access control.',
    heads: [head('Infra & Security Head', 'Pavan Dev', 'pavan-dev')],
  },
]

export const socialCause = {
  title: 'Social Cause',
  text: [
    'Every year, we have a social theme for our fest in support of a community cause. The main fest features talks given by prominent people who wish to support the cause. Meanwhile we do our fair share of engagement through social media campaigns and raising money through charity for the cause.',
    'Last year the social cause theme was ‘Healing little hearts’, an endeavour launched by the Elan & nVision team to make sure that little children get the medical help they so rightly deserve. Every year, thousands of innocent children perish due to lack of medical care. We at Elan & nVision hope to do our best to change this grim reality. We believe every child has a right to a healthy life, and it is our duty as a society to make that happen.',
    'As part of this initiative, we organized talks and seminars to spread awareness among the student community here at IITH. We also collected money through charity to fund local orphanages.',
  ],
}
