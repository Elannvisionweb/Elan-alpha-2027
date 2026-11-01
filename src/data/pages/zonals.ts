import type { PageIntro } from './types'

/** ZONAL ELIMINATIONS — content from the fest's current site (Frontend/src/data/zonals_data.js). */
export const zonalsIntro: PageIntro = {
  act: 'Act III',
  eyebrow: 'Zonals',
  title: 'Zonal Eliminations',
  script: 'a chance to perform in the grand finals',
  intro:
    'Before the big stage lights up at Elan & nVision, it all begins here. The Zonal Eliminations are your first shot at the spotlight, offering a chance to showcase your craft and earn a direct place in the Grand Finale at IIT Hyderabad.',
  art: { src: '/assets/site/zonals/breakfree.webp', alt: 'Acrobatic dancers mid-lift on a dark stage', w: 620, h: 660 },
}

export const zonalsMeta = {
  edition: 'IIT Hyderabad presents · Elan & nVision 2027',
  totalPrize: 200000,
  totalPrizeLabel: '₹2,00,000',
  prizeNote: 'Cash Awards & Direct Qualification for Grand Finale at IIT Hyderabad',
  prizePerks: ['5 Flagship Competitions', 'Eliminations Date: 1st November', 'Live Stage at Grand Finale'],
  format:
    'This is the first round of competition. Top-performing teams and soloists selected from the North Zonal will receive direct berths to perform live at the Grand Finale, held during Elan & nVision at IIT Hyderabad.',
  perks: [
    { title: 'Grand Finale Stage', desc: 'Guaranteed live performance slot at the Grand Finale during Elan & nVision' },
    { title: 'Official Certificates', desc: 'Merit and participation recognition authenticated by IIT Hyderabad' },
    { title: 'Concert Access', desc: 'Exclusive VIP artist & backstage access to star pro-nights' },
    { title: 'Goodies & Merch', desc: 'Official fest merchandise kit and exclusive gift hampers' },
  ],
}

export const northZone = {
  name: 'North Zonal',
  hub: 'Northern Hub',
  date: '1st November',
  shortDate: '1 Nov',
  status: 'Applications Open',
  coveredStates: 'Delhi NCR, Punjab, Haryana, Uttar Pradesh, Rajasthan, Chandigarh & Uttarakhand',
  notice:
    'Collegiate performers and independent teams from Northern states submit applications through the North Zonal portal below. Selected participants advance directly to the IIT Hyderabad Grand Finale.',
  grandFinale: 'Elan & nVision, IIT Hyderabad',
}

export const zonalSpecs = [
  { label: 'Active Zone', value: `${northZone.name} (${northZone.hub})` },
  { label: 'Eliminations Date', value: northZone.date },
  { label: 'Applications Sourced From', value: northZone.coveredStates },
  { label: 'Total Prize Pool', value: zonalsMeta.totalPrizeLabel },
  { label: 'Grand Finale', value: northZone.grandFinale },
  { label: 'Participant Perks', value: 'Grand Stage Opportunity, Certificates, Concert Access & Official Goodies' },
]

export interface Person {
  name: string
  phone: string
  tel: string
}

const amir: Person = { name: 'Amir Shaikh', phone: '+91 98906 43997', tel: '+919890643997' }
const priyanshu: Person = { name: 'Priyanshu Sharma', phone: '+91 90506 24137', tel: '+919050624137' }
const anushka: Person = { name: 'Anushka', phone: '+91 93585 15278', tel: '+919358515278' }

export const zonalContacts = [priyanshu, amir, anushka]
export const zonalsEmail = 'elan.nvision.outreach@sa.iith.ac.in'
export const zonalsPortalNote =
  'Applications arriving from Delhi NCR, Punjab, Haryana, UP, Rajasthan, Chandigarh & Uttarakhand. Register your collegiate team directly on Unstop.'

export interface ZonalEvent {
  id: string
  name: string
  category: string
  date: string
  badge: string
  description: string
  prizePool: string
  unstopUrl: string
  contact: Person
  image: string
  qr: string
}

const art = (slug: string) => ({ image: `/assets/site/zonals/${slug}.webp`, qr: `/assets/site/zonals/${slug}-qr.webp` })

export const zonalEvents: ZonalEvent[] = [
  {
    id: 'breakfree',
    name: 'Breakfree',
    category: 'Group Dance',
    date: '1st Nov',
    badge: 'Flagship Group Dance',
    description: 'A group dance event that brings together coordination, creativity, and the strength of performing together as a team.',
    prizePool: '₹50,000',
    unstopUrl: 'https://unstop.com/p/breakfree-duplicate-elan-nvision-2027-elan-nvision-iit-hyderabad-1772450',
    contact: amir,
    ...art('breakfree'),
  },
  {
    id: 'vivid-motion',
    name: 'Vivid Motion',
    category: 'Solo Dance',
    date: '1st Nov',
    badge: 'Solo Dance Showcase',
    description: 'An individual dance event that showcases personal style, artistry, and stage presence in a solo performance.',
    prizePool: '₹25,000',
    unstopUrl: 'https://unstop.com/p/vivid-motion-duplicate-elan-nvision-2027-elan-nvision-iit-hyderabad-1772459',
    contact: priyanshu,
    ...art('vivid-motion'),
  },
  {
    id: 'syncd-souls',
    name: "Sync'd Souls",
    category: 'Duet / Trio Dance',
    date: '1st Nov',
    badge: 'Duet & Trio Dance',
    description: 'A dance competition for pairs or trios that celebrates coordination, connection, and storytelling through shared movement.',
    prizePool: '₹40,000',
    unstopUrl: 'https://unstop.com/p/syncd-souls-duplicate-elan-nvision-2027-elan-nvision-iit-hyderabad-1772457',
    contact: anushka,
    ...art('syncd-souls'),
  },
  {
    id: 'glitz-and-glamour',
    name: 'Glitz And Glamour',
    category: 'Fashion',
    date: '1st Nov',
    badge: 'Fashion & Runway',
    description: 'A fashion event that highlights confidence, presentation, and the art of styling on stage.',
    prizePool: '₹50,000',
    unstopUrl: 'https://unstop.com/p/glitz-glamour-duplicate-elan-nvision-2027-elan-nvision-iit-hyderabad-1772468',
    contact: amir,
    ...art('glitz-and-glamour'),
  },
  {
    id: 'campus-idol',
    name: 'Campus Idol',
    category: 'Solo Singing',
    date: '1st Nov',
    badge: 'Vocal Talent Hunt',
    description: 'A solo singing competition that celebrates vocal talent, musical expression, and the individuality of every performer on stage.',
    prizePool: '₹40,000',
    unstopUrl: 'https://unstop.com/p/campus-idol-duplicate-elan-nvision-2027-elan-nvision-iit-hyderabad-1772451',
    contact: priyanshu,
    ...art('campus-idol'),
  },
]
