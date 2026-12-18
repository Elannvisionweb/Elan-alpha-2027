/** Shared shapes for page content. */

export interface Art {
  src: string
  alt: string
  w: number
  h: number
}

/** The top of every inner page. */
export interface PageIntro {
  /** "Act II" — pages are numbered like acts on a bill */
  act: string
  eyebrow: string
  title: string
  /** short script line under the title */
  script: string
  intro: string
  art: Art
}

export type Tone = 'velvet' | 'teal' | 'cream' | 'ink' | 'rose' | 'azure'
/** Icons available in components/CategoryIcon.tsx */
export type IconId = 'music' | 'dance' | 'theatre' | 'tech' | 'literary' | 'art' | 'gaming' | 'comedy' | 'fashion' | 'camera' | 'robot' | 'chip' | 'telescope'
