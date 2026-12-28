import { themed } from '../fest'
import type { PageIntro } from './types'

/**
 * CAMPUS AMBASSADOR PROGRAM — content from the team's doc (2026-12-21).
 * `applyUrl` is the "Claim your act" form; empty until the team shares it, and the
 * buttons then read "Form opens soon" instead of linking anywhere.
 */
export const caApplyUrl = 'https://unstop.com/o/vsFOLeY?utm_medium=Share&utm_source=elannvi40945&utm_campaign=Events'

/** Switch to false to hide the CA Program page from the nav, playbill, sitemap and routes (direct visits show Not Found). */
export const CA_PROGRAM_ENABLED = false

/** the page's row on the home playbill: an encore after the numbered acts */
export const caIntro: PageIntro = {
  act: 'Encore',
  eyebrow: 'CA Program',
  title: 'Step Into the Spotlight',
  script: 'become the ringmaster of your campus',
  intro: 'Become the face of Elan & nVision on your campus: rally the crowd, rack up points, claim the spoils.',
  art: { src: '/assets/booths/ringmaster.webp', alt: 'The Ringmaster, cane in one hand and a fan of cards in the other', w: 487, h: 900 },
}

export const caHero = {
  eyebrow: 'Campus Ambassador Program',
  title: 'Step Into the Spotlight',
  script: 'become the ringmaster of your campus',
  cta: 'Claim your act',
}

export const caCall = themed(
  'The curtains are rising on the Gala of the Grotesque, and we need someone to command the crowd. The Elan & nVision Campus Ambassador Program invites you to become the official face and mastermind of IIT Hyderabad’s annual techno-cultural fest on your campus. Rally the crowd, lure in participants, and complete mischievous tasks to rack up points. Those who rule the leaderboard walk away with rewards, certificates, exclusive merch, and perks, while sharpening real-world leadership and marketing skills.',
  'The curtains are rising on Elan & nVision 2027, and we need someone to command the crowd. The Elan & nVision Campus Ambassador Program invites you to become the official face and mastermind of IIT Hyderabad’s annual techno-cultural fest on your campus. Rally the crowd, lure in participants, and complete mischievous tasks to rack up points. Those who rule the leaderboard walk away with rewards, certificates, exclusive merch, and perks, while sharpening real-world leadership and marketing skills.',
)

export const caWhy = [
  { title: 'Run your own circus', text: 'You’re the one your college turns to for Elan & nVision, and you call the shots on how to spread the word: posters, reels, WhatsApp groups, whatever pulls the crowd in.' },
  { title: 'Claim the spoils', text: 'Complete tasks, hoard points, and climb the ranks. Top performers walk away with prizes, fest merch, and official certificates.' },
  { title: 'Build your troupe', text: 'Ambassadors from colleges across the country are in the same arena. The connections you make here stay in your contact list long after the final curtain falls.' },
  { title: 'Master the art', text: 'Outreach, marketing, content, and convincing your friends to sign up will teach you more about running a show than you’d expect.' },
]

export const caRoles = [
  'Spread the spectacle of Elan & nVision through posters and college groups.',
  'Summon students to register for competitions and workshops.',
  'Share event drops, reels, and stories across your social media.',
  'Complete assigned outreach, content, and event-based tasks.',
  'Build and lead your college contingent into Elan & nVision.',
  'Share crowd feedback to help sharpen the show.',
]

export const caSteps = [
  { title: 'Audition', text: 'Submit the form to enter the selection pool.' },
  { title: 'Get your playbook', text: 'Receive your responsibilities, an activity calendar, and direct coordinator support.' },
  { title: 'Collect points', text: 'Earn points through registrations, promotions, content, and campus activations.' },
  { title: 'Climb the board', text: 'Watch your leaderboard rank rise and unlock rewards, perks, and recognition.' },
  { title: 'Take the ring', text: 'Represent Elan & nVision and bring your entire campus under the big top.' },
]

export type RewardIcon = 'certificate' | 'merch' | 'goodies' | 'stay'
export const caRewards: { icon: RewardIcon; title: string; text: string }[] = [
  { icon: 'certificate', title: 'Official Certificate', text: 'Awarded upon hitting the minimum activity threshold.' },
  { icon: 'merch', title: 'Merch', text: 'Exclusive Elan & nVision CA merchandise for top performers.' },
  { icon: 'goodies', title: 'Goodies', text: 'Exclusive goodies unlocked once you hit the minimum activity threshold.' },
  { icon: 'stay', title: 'Accommodation', text: 'On-campus stay during the fest for eligible ambassadors.' },
]

export const caRules = [
  { title: 'Stick to the script', text: 'Share only official, approved messaging. Don’t invent or spread unofficial claims about prizes, dates, or partnerships.' },
  { title: 'Know your role', text: 'Don’t pass yourself off as official Elan & nVision staff beyond your ambassador title.' },
  { title: 'No rigged acts', text: 'Fake registrations, duplicate accounts, or forged proof for points mean instant disqualification: you lose all points and rewards.' },
  { title: 'Keep your code yours', text: 'Don’t exploit your referral code or ambassador status for personal commercial gain.' },
  { title: 'Keep it civil', text: 'Show respect in all official groups and whenever you represent Elan & nVision in public.' },
  { title: 'Settle drama backstage', text: 'If there’s an issue, conflict, or miscommunication, bring it to your coordinator instead of airing it on social media.' },
  { title: 'No vanishing acts', text: 'If a planned activity can’t happen, give your coordinator a heads-up as early as possible.' },
]

export const caFaqs = [
  { q: 'Who can apply?', a: 'Any current college or university student can audition to become an Elan & nVision Campus Ambassador.' },
  { q: 'What if I go silent?', a: 'Two weeks with no verified activity gets you a check-in from your coordinator. Four weeks of radio silence, and you may be dropped from the roster to keep the show alive.' },
  { q: 'How do I track my points?', a: 'Keep an eye on your CA dashboard and leaderboard: points update as your acts are verified.' },
  { q: 'Do I need a troupe?', a: 'No. This is a solo act built around individual contribution and tracking.' },
  { q: 'What if I want to bow out?', a: 'Tell your coordinator directly, no need to vanish without a word.' },
]

export const caContactNote = 'Questions about the Campus Ambassador Program or Elan & nVision ’27? Call the team.'
export const caContacts = [
  { role: 'Public Relations & Outreach Head', name: 'Krati', phone: '88178 89188' },
  { role: 'Public Relations & Outreach Head', name: 'Ansika', phone: '97010 38745' },
  { role: 'Public Relations Coordinator', name: 'Prem', phone: '70574 67097' },
  { role: 'Public Relations Coordinator', name: 'Akshat', phone: '98684 89476' },
]
export const caTel = (phone: string) => `tel:+91${phone.replace(/\s+/g, '')}`
