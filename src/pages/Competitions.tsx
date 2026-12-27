import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { competitions } from '../data/pages/competitions'
import { getLenis, gsap, scrollToTarget, SplitText, useGSAP } from '../lib/motion'
import CategoryCurtain, { type CurtainApi } from './competitions/CategoryCurtain'
import CategoryHorizontalScroll, { type StagesApi } from './competitions/CategoryHorizontalScroll'
import CompetitionClosing from './competitions/CompetitionClosing'
import CompetitionDetailTransition from './competitions/CompetitionDetailTransition'
import CompetitionFilters from './competitions/CompetitionFilters'
import CompetitionGrid, { type GridApi } from './competitions/CompetitionGrid'
import CompetitionHero from './competitions/CompetitionHero'
import CompetitionStory from './competitions/CompetitionStory'
import { arenaStages, getStage, matches, NO_FILTER, readArena, readUrl, stages, subsOf, writeArena, writeUrl, type Filter, type Stage } from './competitions/model'
import { magnetic, MQ, reducedMotion } from './competitions/motion'
import { predecode } from '../lib/predecode'
import '../components/page/page.css'
import './competitions.css'

/** jump the page (no glide) so the listing's top sits just under the nav */
function jumpTo(el: HTMLElement | null) {
  if (!el) return
  const y = el.getBoundingClientRect().top + window.scrollY - 64
  const lenis = getLenis()
  if (lenis) lenis.scrollTo(y, { immediate: true, force: true })
  else window.scrollTo(0, y)
}

/**
 * COMPETITIONS. Hero → story and numbers → the categories (pinned horizontal
 * covers) → discovery (search, filters, the
 * editorial grid) → sign-off. Choosing a category plays a chapter transition into
 * the grid; a competition opens in a detail view. Category and competition live in
 * the URL (?category=…&competition=…) so they can be shared and the back button
 * steps out of them.
 */
export default function Competitions() {
  const root = useRef<HTMLDivElement>(null)
  const initial = useMemo(() => readUrl(), [])
  const [filter, setFilter] = useState<Filter>(() => {
    if (initial.stage !== 'all') return { ...NO_FILTER, stage: initial.stage }
    const a = readArena()
    const subs = a ? subsOf(a) : []
    return subs.length === 1 ? { ...NO_FILTER, stage: subs[0].id } : NO_FILTER
  })
  const [openId, setOpenId] = useState<string | null>(initial.competition)
  // the arena opened in "Explore your arena" (?arena=…): its categories show there (single-category arenas skip straight to their competitions)
  const [arena, setArena] = useState<string | null>(() => {
    const a = readArena()
    return a && subsOf(a).length === 1 ? null : a
  })
  const arenaNow = useRef(arena)
  const filterNow = useRef(filter)
  const source = useRef<HTMLElement | null>(null)
  const pushed = useRef(false)
  const grid = useRef<GridApi>(null)
  const curtain = useRef<CurtainApi>(null)
  const stagesApi = useRef<StagesApi>(null)
  const search = useRef<HTMLInputElement>(null)
  const viaCurtain = useRef(false)
  const firstStage = useRef(true)

  useEffect(() => {
    filterNow.current = filter
  }, [filter])

  // the covers and card photos below the fold are decoded one by one while the visitor is
  // still at the top, in the order they come up, so no reveal waits on a burst of decodes
  useEffect(
    () =>
      predecode([
        ...arenaStages.map((s) => s.image?.src),
        ...stages.map((s) => s.image?.src),
        ...competitions.map((c) => c.image?.src),
      ].filter((u): u is string => !!u)),
    [],
  )

  const shownIds = useMemo(() => competitions.filter((c) => matches(c, filter)).map((c) => c.id), [filter])
  const stage = getStage(filter.stage === 'all' ? null : filter.stage)

  const changeFilter = useCallback((f: Filter) => {
    grid.current?.capture()
    setFilter(f)
    writeUrl({ stage: f.stage, competition: null }, 'replace')
    // deep in the list, a new filter would leave the reader below a shorter list: bring its top back
    const top = document.getElementById('discover')!.getBoundingClientRect().top
    if (top < -120) scrollToTarget('#discover', -64)
  }, [])

  const chooseStage = useCallback((s: Stage | null, from: HTMLElement) => {
    const id = s?.id ?? 'all'
    const commit = () => {
      viaCurtain.current = true
      flushSync(() => setFilter({ ...NO_FILTER, stage: id }))
      writeUrl({ stage: id, competition: null }, 'push')
      jumpTo(document.getElementById('discover'))
      grid.current?.reveal()
    }
    if (reducedMotion() || !curtain.current) {
      commit()
      document.getElementById('discover-title')?.focus({ preventScroll: true })
      return
    }
    curtain.current.play({
      from,
      title: s?.title ?? 'All competitions',
      accent: s?.accent ?? 'var(--bone)',
      commit,
      target: () => document.getElementById('discover-title'),
      done: () => document.getElementById('discover-title')?.focus({ preventScroll: true }),
    })
  }, [])

  // opening or closing an arena: a step in the history, so back closes it again
  const onArena = useCallback((id: string | null) => {
    arenaNow.current = id
    flushSync(() => setArena(id))
    writeArena(id, 'push')
  }, [])

  const openDetail = useCallback((id: string, from: HTMLElement) => {
    source.current = from
    setOpenId(id)
    writeUrl({ stage: filterNow.current.stage, competition: id }, 'push')
    pushed.current = true
  }, [])

  const closeDetail = useCallback(() => {
    if (pushed.current) {
      pushed.current = false
      history.back() // popstate closes it
      return
    }
    setOpenId(null)
    writeUrl({ stage: filterNow.current.stage, competition: null }, 'replace')
  }, [])

  const goDetail = useCallback((id: string) => {
    source.current = document.querySelector<HTMLElement>(`.ccard[data-id="${id}"]:not([hidden])`)
    setOpenId(id)
    writeUrl({ stage: filterNow.current.stage, competition: id }, 'replace')
  }, [])

  const onJump = useCallback((id: 'stages' | 'discover', e: MouseEvent) => {
    e.preventDefault()
    scrollToTarget(`#${id}`, id === 'discover' ? -64 : 0)
    if (id === 'discover') window.setTimeout(() => search.current?.focus({ preventScroll: true }), 1300)
  }, [])

  // the browser's back / forward: follow the URL
  useEffect(() => {
    const onPop = () => {
      if (!window.location.pathname.startsWith('/competitions')) return
      const u = readUrl()
      const a = readArena()
      const single = a && subsOf(a).length === 1 ? subsOf(a)[0].id : null
      const nextArena = single ? null : a
      if (nextArena !== arenaNow.current) {
        arenaNow.current = nextArena
        const apply = () => flushSync(() => setArena(nextArena))
        if (stagesApi.current) stagesApi.current.show(nextArena, apply)
        else apply()
      }
      setOpenId(u.competition)
      if (!u.competition) pushed.current = false
      const nextStage = single && u.stage === 'all' ? single : u.stage
      const was = filterNow.current.stage
      if (nextStage !== was) {
        grid.current?.capture()
        setFilter({ ...NO_FILTER, stage: nextStage })
        // stepping back out of a chapter returns to the cover it was opened from
        if (nextStage === 'all' && !u.competition) stagesApi.current?.reveal(was)
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // arriving with ?category=… goes straight to that category's listing; with
  // ?competition=… the listing waits behind its details, so closing lands there
  useEffect(() => {
    if (initial.stage === 'all' && !initial.competition && filterNow.current.stage === 'all') {
      // ?arena=… alone: land on the opened arena
      if (!arenaNow.current) return
      const t = window.setTimeout(() => jumpTo(document.getElementById('stages')), 450)
      return () => window.clearTimeout(t)
    }
    const t = window.setTimeout(() => {
      jumpTo(document.getElementById('discover'))
      if (initial.competition) source.current = document.querySelector<HTMLElement>(`.ccard[data-id="${initial.competition}"]`)
    }, 450)
    return () => window.clearTimeout(t)
  }, [initial])

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add(MQ, (ctx) => {
        const { fine, reduce } = ctx.conditions as { fine: boolean; reduce: boolean }
        if (fine && !reduce) return magnetic(root.current!)
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  // the sticky bar's marker slides to the category being read (only while showing everything)
  const onHere = useCallback((id: string | null) => {
    const bar = document.querySelector<HTMLElement>('.cfilters__chips')
    const mark = bar?.querySelector<HTMLElement>('.cfilters__here')
    if (!bar || !mark) return
    const chip = id ? bar.querySelector<HTMLElement>(`.cchip[data-stage="${id}"]`) : null
    bar.querySelectorAll('.cchip.is-here').forEach((c) => c.classList.remove('is-here'))
    if (!chip) {
      gsap.to(mark, { opacity: 0, duration: 0.3 })
      return
    }
    chip.classList.add('is-here')
    const instant = reducedMotion() || gsap.getProperty(mark, 'opacity') === 0
    mark.style.setProperty('--a', chip.style.getPropertyValue('--a') || 'var(--candy-lit)')
    gsap.to(mark, { x: chip.offsetLeft, width: chip.offsetWidth, opacity: 1, duration: instant ? 0 : 0.55, ease: 'power3.out', overwrite: 'auto' })
    // a narrow bar scrolls itself so the marked chip stays in sight
    if (bar.scrollWidth > bar.clientWidth) {
      const left = chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2
      bar.scrollTo({ left, behavior: reducedMotion() ? 'auto' : 'smooth' })
    }
  }, [])

  // switching category from the bar: the new title rises letter by letter through a mask
  useLayoutEffect(() => {
    if (firstStage.current) {
      firstStage.current = false
      return
    }
    if (viaCurtain.current) {
      viaCurtain.current = false
      return
    }
    const title = document.getElementById('discover-title')
    if (!title || reducedMotion()) return
    const split = SplitText.create(title, { type: 'lines,chars', mask: 'lines' })
    const tl = gsap.timeline({ onComplete: () => split.revert() })
    tl.from(split.chars, { yPercent: 110, duration: 0.8, ease: 'expo.out', stagger: 0.018 }, 0).from(
      title.parentElement!.querySelectorAll('.eyebrow, .cfind__headline, .cfind__text'),
      { y: 16, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.06, clearProps: 'transform,opacity' },
      0.1,
    )
    return () => {
      tl.kill()
      split.revert()
    }
  }, [filter.stage])

  const soon = stage?.soon
  return (
    <>
      <div className="page page--competitions" ref={root}>
        <CompetitionHero onJump={onJump} />
        <CompetitionStory />
        <CategoryHorizontalScroll arena={arena} onArena={onArena} onChoose={chooseStage} api={stagesApi} />

        <section className="cfind" id="discover" aria-labelledby="discover-title" data-stage={stage?.id ?? 'all'} style={{ '--a': stage?.accent ?? 'var(--candy-lit)' } as CSSProperties}>
          {/* the mood light: follows the reader and takes the colour of the arena on screen */}
          <span className="cfind__mood" aria-hidden />
          <header className="wrap cfind__head">
            <p className="eyebrow">{stage ? `${stage.arena.label} · ${stage.soon ? 'Line-up soon' : `${stage.items.length} competitions`}` : 'All competitions'}</p>
            <h2 id="discover-title" className="cfind__title" tabIndex={-1}>
              {stage?.title ?? 'Find your competition'}
            </h2>
            {(!stage || stage.headline) && <p className="cfind__headline">{stage ? stage.headline : `Three arenas, every category, every competition of Elan & nVision 2027.`}</p>}
            {stage && !soon && <p className="cfind__text">{stage.text}</p>}
          </header>

          <CompetitionFilters filter={filter} shown={shownIds.length} onChange={changeFilter} searchRef={search} />

          <div className="wrap cfind__body">
            <CompetitionGrid filter={filter} onOpen={openDetail} onHere={onHere} api={grid} />
            {shownIds.length === 0 && !(soon && !filter.q && filter.status === 'all') && (
              <div className="cfind__empty">
                <p className="cfind__emptytitle">
                  {filter.q ? `Nothing matches “${filter.q}”` : 'Nothing here yet'}
                  {stage ? ` in ${stage.short}` : ''}.
                </p>
                <p>Try another word, or look across every category.</p>
                <button type="button" className="clink" onClick={() => changeFilter(NO_FILTER)}>
                  Clear filters
                </button>
              </div>
            )}
          </div>
        </section>

        <CompetitionClosing onJump={onJump} />
      </div>
      <CategoryCurtain api={curtain} />
      <CompetitionDetailTransition id={openId} source={source} list={shownIds.includes(openId ?? '') ? shownIds : competitions.map((c) => c.id)} onClose={closeDetail} onGo={goDetail} />
    </>
  )
}
