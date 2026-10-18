import type { PageIntro } from './types'

/**
 * CONTACT — the roles follow the official site's structure; names, phone numbers
 * and role emails are PLACEHOLDERS (teams change every year). The general email,
 * social accounts and address live in fest.ts (verified).
 */
export const contactIntro: PageIntro = {
  act: 'Act VII',
  eyebrow: 'Contact Us',
  title: 'Find Us After Dark',
  script: 'someone is always awake',
  intro: 'Questions about events, competitions, stay or sponsorship — reach the team that runs the show.',
  art: { src: '/assets/watcher.webp', alt: 'A pale, staring face painted in black and white', w: 831, h: 831 },
}

export interface Contact {
  role: string
  name: string
  email: string
  phone: string
}

/** PLACEHOLDER: fill name / email / phone for each person. */
export const contacts: Contact[] = [
  { role: 'Overall Coordinator', name: '', email: '', phone: '' },
  { role: 'Overall Coordinator', name: '', email: '', phone: '' },
  { role: 'Sponsorship', name: '', email: '', phone: '' },
  { role: 'Sponsorship', name: '', email: '', phone: '' },
  { role: 'PR & Outreach', name: '', email: '', phone: '' },
  { role: 'PR & Outreach', name: '', email: '', phone: '' },
]

/** Which inbox handles what — PLACEHOLDER routing; the general address is verified. */
export const queryTypes = [
  { label: 'General & business queries', key: 'general' as const },
  { label: 'Sponsorship', key: 'role' as const, role: 'Sponsorship' },
  { label: 'PR & outreach', key: 'role' as const, role: 'PR & Outreach' },
]
