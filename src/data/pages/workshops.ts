import type { PageIntro } from './types'

/** WORKSHOPS — every entry is a PLACEHOLDER slot until the line-up is confirmed. */
export const workshopsIntro: PageIntro = {
  act: 'Act IV',
  eyebrow: 'Workshops',
  title: 'The Apprentice Hall',
  script: 'learn the tricks of the trade',
  intro: 'Hands-on sessions led by practitioners. Topics, mentors, schedules and registration will be announced here.',
  art: { src: '/assets/porcelain-mask.webp', alt: 'A cracked porcelain mask with rouged cheeks and gilded eye rims', w: 499, h: 687 },
}

export interface Workshop {
  id: string
  title: string
  summary: string
  description: string
  dates?: string
  duration?: string
  venue?: string
  mentor?: string
  /** e.g. "Unstop" — the platform registration is hosted on */
  platform?: string
  registerUrl: string
  placeholder: boolean
}

const slot = (n: number): Workshop => ({
  id: `workshop-${String(n).padStart(2, '0')}`,
  title: `Workshop ${String(n).padStart(2, '0')}`,
  summary: 'Topic to be announced.',
  description: 'A description of what participants will learn, prerequisites and what to bring will be published here.',
  registerUrl: '',
  placeholder: true,
})

export const workshops: Workshop[] = [slot(1), slot(2), slot(3)]

export const workshopsNote = 'More workshops will be announced closer to the fest.'
