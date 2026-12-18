import { arenas, competitions, prizeTotal, type Arena, type Competition, type CompetitionCategoryId, type CompetitionImage, type CompetitionStatus } from '../../data/pages/competitions'
import type { IconId } from '../../data/pages/types'

/**
 * The page's own view of the competitions data.
 *
 * A "stage" is one category panel: a group inside an arena (Dance, Photo & Film…),
 * or a whole arena while it has no groups yet (Technical and Literary today). When
 * their line-ups arrive as groups in the data file, they become panels of their
 * own with no change here.
 */

export interface Stage {
  id: string
  arena: Arena
  title: string
  short: string
  headline: string
  text: string
  icon: IconId
  /** a CSS colour expression from the theme */
  accent: string
  items: Competition[]
  prize: number
  /** the first real photo among its competitions, for the panel */
  image?: CompetitionImage
  /** an arena whose line-up isn't out yet */
  soon: boolean
}

const ARENA_ACCENT: Record<CompetitionCategoryId, string> = {
  cultural: 'var(--candy-lit)',
  tech: 'var(--moon)',
  literary: 'var(--tungsten)',
}
/** cultural categories stay in the warm reds, each with its own shade */
const GROUP_ACCENT: Record<string, string> = {
  'code-build': 'var(--moon)',
  robotics: 'color-mix(in srgb, var(--moon) 60%, var(--absinthe))',
  'ai-data': 'color-mix(in srgb, var(--moon) 70%, var(--light-core))',
  'science-sky': 'color-mix(in srgb, var(--moon) 55%, var(--tungsten))',
  dance: 'var(--candy-lit)',
  lens: 'color-mix(in srgb, var(--candy-lit) 52%, var(--moon))',
  'music-fashion': 'color-mix(in srgb, var(--candy-lit) 45%, var(--tungsten))',
  'theatre-arts': 'color-mix(in srgb, var(--candy-lit) 58%, var(--light-core))',
}

export const arenaAccent = (id: CompetitionCategoryId) => ARENA_ACCENT[id]
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']

export const stages: Stage[] = arenas.flatMap((arena): Stage[] => {
  if (!arena.groups.length)
    return [
      {
        id: arena.id,
        arena,
        title: arena.label,
        short: arena.label,
        headline: arena.tagline,
        text: arena.pitch,
        icon: arena.icon,
        accent: ARENA_ACCENT[arena.id],
        items: [],
        prize: 0,
        soon: true,
      },
    ]
  return arena.groups.map((g) => {
    const items = competitions.filter((c) => c.category === arena.id && c.group === g.id)
    return {
      id: g.id,
      arena,
      title: g.title,
      short: g.short,
      headline: g.headline,
      text: g.text,
      icon: g.icon,
      accent: GROUP_ACCENT[g.id] ?? ARENA_ACCENT[arena.id],
      items,
      prize: prizeTotal(items),
      image: items.find((c) => c.image)?.image,
      soon: false,
    }
  })
})

/**
 * One stage per arena, for the three arena covers: an arena with categories
 * holds all of their competitions; one still waiting is its "soon" stage.
 */
export const arenaStages: Stage[] = arenas.map((arena) => {
  const own = stages.filter((s) => s.arena.id === arena.id)
  if (own.length === 1 && own[0].soon) return own[0]
  const items = competitions.filter((c) => c.category === arena.id)
  const lead = [...items].filter((c) => c.image).sort((a, b) => (b.prize ?? 0) - (a.prize ?? 0))[0]
  return {
    id: arena.id,
    arena,
    title: arena.label,
    short: arena.label,
    headline: arena.headline ?? arena.tagline,
    text: arena.story?.[0] ?? arena.pitch,
    icon: arena.icon,
    accent: ARENA_ACCENT[arena.id],
    items,
    prize: prizeTotal(items),
    image: lead?.image,
    soon: false,
  }
})
/** the categories inside an arena, for its cover's line-up */
export const subsOf = (arenaId: string) => stages.filter((s) => s.arena.id === arenaId && !s.soon)
/** an arena chosen as a whole (Cultural), not a single category of it */
export const isArenaStage = (id: string) => arenaStages.some((s) => s.id === id && !s.soon)

const stageById = new Map([...stages, ...arenaStages].map((s) => [s.id, s]))
const stageByCompetition = new Map(competitions.map((c) => [c.id, stages.find((s) => s.arena.id === c.category && (s.soon || s.items.includes(c)))!]))

export const getStage = (id: string | null | undefined) => (id ? stageById.get(id) : undefined)
export const stageOf = (c: Competition) => stageByCompetition.get(c.id)!
export const getCompetition = (id: string | null | undefined) => (id ? competitions.find((c) => c.id === id) : undefined)

export const totalPrize = prizeTotal(competitions)
export const pad = (n: number) => String(n).padStart(2, '0')

/** The biggest prize pools (all the ones tied at the top, at most three) for the stacked "headline acts". */
export const headliners: Competition[] = (() => {
  const sorted = [...competitions].filter((c) => c.prize).sort((a, b) => (b.prize ?? 0) - (a.prize ?? 0))
  const top = sorted[0]?.prize ?? 0
  const tied = sorted.filter((c) => c.prize === top)
  return (tied.length >= 2 ? tied : sorted).slice(0, 3)
})()

/* ───────────── filtering ───────────── */

export interface Filter {
  stage: string // 'all' or a stage id
  q: string
  status: CompetitionStatus | 'all'
}
export const NO_FILTER: Filter = { stage: 'all', q: '', status: 'all' }

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const haystack = new Map(competitions.map((c) => [c.id, fold(`${c.title} ${c.type} ${stageOf(c).title} ${stageOf(c).short} ${stageOf(c).arena.label}`)]))

export function matches(c: Competition, f: Filter) {
  if (f.stage !== 'all' && stageOf(c).id !== f.stage && c.category !== f.stage) return false
  if (f.status !== 'all' && c.status !== f.status) return false
  const q = fold(f.q)
  if (!q) return true
  const hay = haystack.get(c.id) ?? ''
  // every word typed has to appear somewhere: "solo dance" finds Vivid Motion
  return q.split(' ').every((w) => hay.includes(w))
}

/** statuses some competition actually has, in a fixed order */
export const statuses = (['open', 'closing-soon', 'closed'] as CompetitionStatus[]).filter((s) => competitions.some((c) => c.status === s))
export const statusLabel: Record<CompetitionStatus, string> = { open: 'Registrations open', 'closing-soon': 'Closing soon', closed: 'Registrations closed' }

/* ───────────── the URL: ?category=dance&competition=breakfree ───────────── */

export interface UrlState {
  stage: string
  competition: string | null
}

export function readUrl(): UrlState {
  const p = new URLSearchParams(window.location.search)
  const stage = p.get('category')
  return { stage: stage && stageById.has(stage) ? stage : 'all', competition: getCompetition(p.get('competition'))?.id ?? null }
}

/** ?arena=cultural: the arena opened in the "Explore your arena" row, showing its categories */
export function readArena(): string | null {
  const a = new URLSearchParams(window.location.search).get('arena')
  return a && arenaStages.some((s) => s.id === a) ? a : null
}
export function writeArena(id: string | null, mode: 'push' | 'replace') {
  const p = new URLSearchParams(window.location.search)
  if (id) p.set('arena', id)
  else p.delete('arena')
  const qs = p.toString()
  const url = window.location.pathname + (qs ? `?${qs}` : '')
  if (url === window.location.pathname + window.location.search) return
  history[mode === 'push' ? 'pushState' : 'replaceState']({ competitions: true, arena: id }, '', url)
}

export function writeUrl(next: UrlState, mode: 'push' | 'replace') {
  const p = new URLSearchParams(window.location.search)
  if (next.stage === 'all') p.delete('category')
  else p.set('category', next.stage)
  if (next.competition) p.set('competition', next.competition)
  else p.delete('competition')
  const qs = p.toString()
  const url = window.location.pathname + (qs ? `?${qs}` : '')
  if (url === window.location.pathname + window.location.search) return
  history[mode === 'push' ? 'pushState' : 'replaceState']({ competitions: true, ...next }, '', url)
}
