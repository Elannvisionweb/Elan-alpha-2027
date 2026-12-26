import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fest, themed } from '../data/fest'
import { introSeen, prefersReducedMotion } from '../lib/device'
import { gsap, ScrollTrigger } from '../lib/motion'
import { SOUND_ENABLED, sound } from '../lib/sound'
import { emit, useApp } from '../lib/store'
import './loader.css'
import './gate.css'

/**
 * The card is never shown for less than this: long enough to read it, not a flash. The gate no longer
 * waits for the 3D stage (it finishes compiling under the gate, the tear and the closed curtain: Hero), so on a fast
 * line this floor is what the visitor waits for.
 */
const MIN_SHOW = prefersReducedMotion() ? 500 : introSeen() ? 700 : 1000
/** when the gate's Enter button has come up (gate.css: `.gate__enter`, 0.2s + 0.8s); input before it is held */
const GATE_ARM_MS = 700
/** the tear: the stub rips and the ticket is taken (gate.css), then the house goes dark */
const TEAR_MS = 620
/** the short intro (Hero's rule): a return visit, or a skip asked for during the loader */
const short = () => (introSeen() && !useApp.getState().replay) || useApp.getState().skipRequested
/** However things go, the curtain rises by then. */
const HARD_CAP = 25000

/** the corner engravings fade in once decoded (a cached one may be complete before React sees it) */
function fadeInWhenLoaded(img: HTMLImageElement | null) {
  if (!img) return
  const show = () => img.classList.add('is-in')
  if (img.complete && img.naturalWidth) requestAnimationFrame(show)
  else img.addEventListener('load', show, { once: true })
}

const STATUS: [number, string][] = [
  [0, 'Unlocking the gates'],
  [0.25, themed('Waking the grotesques', 'Waking the performers')],
  [0.5, 'Polishing the masks'],
  [0.75, 'Lighting the chandeliers'],
  [0.88, 'Raising the stage'],
  [1, 'Places, please'],
]

/**
 * The admission: a plain red gala card. Card suits in halftone drift slowly across the felt, engraved masks and
 * scrolls sit in the corners, and under the title one thin rule fills as the real work finishes (images, fonts and
 * the 3D code, then, with reduced motion, the stage itself). When everything is ready an Enter button arrives; on
 * it the card dims to the dark and hands over to the curtain.
 */
export default function Loader() {
  const progress = useApp((s) => s.progress)
  const loaded = useApp((s) => s.loaded)
  const sceneReady = useApp((s) => s.sceneReady)
  const skip = useApp((s) => s.skipRequested)
  const root = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState(false)
  const [soundOn, setSoundOn] = useState(sound.on)
  const [minDone, setMinDone] = useState(MIN_SHOW <= 0)
  const [capped, setCapped] = useState(false)
  const exiting = useRef(false)
  const timers = useRef<number[]>([])
  const reduce = useMemo(() => prefersReducedMotion(), [])

  // honest progress: the assets the card and the gate need. With reduced motion there is no curtain to finish the
  // stage under, so the gate still waits for it and building it is the last 12%
  const shown = reduce ? Math.min(1, progress * 0.88 + (sceneReady ? 0.12 : 0)) : progress
  const pct = Math.round(shown * 100)
  // the title is set in Honey Star (preloaded in index.html): held back until it is in, so it never swaps from a
  // fallback face in front of the visitor
  const [fontReady, setFontReady] = useState(() => document.fonts.check('1em "Honey Star"'))
  useEffect(() => {
    if (fontReady) return
    let live = true
    const done = () => live && setFontReady(true)
    document.fonts.load('1em "Honey Star"').then(done, done)
    const id = window.setTimeout(done, 1500)
    return () => {
      live = false
      window.clearTimeout(id)
    }
  }, [fontReady])
  const pctEl = useRef<HTMLSpanElement>(null)
  const status = STATUS.reduce((s, [at, label]) => (shown >= at ? label : s), STATUS[0][1])

  useEffect(() => sound.subscribe(setSoundOn), [])

  // the static boot card in index.html (the name and a breathing rule) stays over the loader until the loader's own
  // title can show (its font is in, or 1.5 s passed), then fades: the name never blinks out in between
  useEffect(() => {
    if (!fontReady) return
    const boot = document.getElementById('boot')
    if (!boot) return
    boot.style.opacity = '0'
    const id = window.setTimeout(() => boot.remove(), 380)
    return () => {
      window.clearTimeout(id)
      boot.remove()
    }
  }, [fontReady])

  useEffect(() => {
    const a = window.setTimeout(() => setMinDone(true), MIN_SHOW)
    const b = window.setTimeout(() => setCapped(true), HARD_CAP)
    return () => {
      window.clearTimeout(a)
      window.clearTimeout(b)
    }
  }, [])

  /* ───────────── the meter ─────────────
     Progress arrives in steps (a font, a batch of images, the 3D code). The rule glides after it on a CSS
     transition of transform, which the compositor plays even while the app's code is being evaluated; the number
     counts up alongside it, written straight to the DOM rather than through a React render per frame */
  const meter = useRef({ v: 0 })
  useEffect(() => {
    const draw = () => {
      const v = meter.current.v
      if (pctEl.current) pctEl.current.textContent = `${Math.round(v * 100)}%`
    }
    if (reduce) {
      meter.current.v = shown
      draw()
      return
    }
    // the closer it gets to the end, the quicker it closes: a load that finishes is never kept waiting on the bar
    const tween = gsap.to(meter.current, { v: shown, duration: shown >= 1 ? 0.45 : 0.9, ease: 'power2.out', overwrite: true, onUpdate: draw })
    return () => {
      tween.kill()
    }
  }, [shown, reduce])

  /* ───────────── the house comes up, then goes dark onto the curtain ───────────── */
  // The gate opens on the assets alone: the stage keeps compiling on the GPU through the wait at the gate, the tear,
  // the house going dark and the closed curtain, and Hero holds the curtain shut until it is done
  const ready = (loaded && minDone && (sceneReady || !reduce)) || capped
  // The stage is held (store: stageHeld) until the Enter button has slid in, then mounts and warms up behind the
  // ticket, so the visitor's time at the gate is spent on it. It used to wait for the press: mounting and compiling
  // held the main thread for seconds at a time, and under the gate a press waited that long (measured 1.3-3 s). Now
  // the world mounts as a transition, in slices (StageScene: Sliced), the shaders compile off the main thread
  // (compileQuiet), and the press holds any new GPU work for the tear (StageScene: tearing): the longest frame at the
  // gate on an Intel UHD is ~125-250 ms, and the curtain opens on its cue there (measured 2026-12-26). Started as soon
  // as the assets were in, it made the gate itself appear ~0.5 s later: a worse trade than the warm-up it bought.
  // It also waits for the stage's own files (three/loads.ts): mounted while they were still arriving, it took the
  // gate to ~6 fps on a slow phone on 4G. Not in by the press, it mounts on the press, as it always used to.
  // From the press on, everything on screen until the curtain opens plays on the compositor (loader.css, bridge.css),
  // and Hero holds the curtain shut if the stage is not ready yet. With reduced motion there is no curtain to finish
  // it under: the gate waits for the stage, as before
  useEffect(() => {
    if (reduce) return
    useApp.getState().holdStage(true)
    return () => useApp.getState().holdStage(false)
  }, [reduce])
  const filesIn = useApp((s) => s.stageFilesIn)
  const gateUp = ready && filesIn && !(reduce || skip)
  useEffect(() => {
    if (!gateUp) return
    const id = window.setTimeout(() => startTransition(() => useApp.getState().holdStage(false)), GATE_ARM_MS)
    return () => window.clearTimeout(id)
  }, [gateUp])

  /* ───────────── the gate: a ticket slid under the glass, stamped with the time; Enter tears the stub ───────────── */
  const [torn, setTorn] = useState(false)
  const [opened, setOpened] = useState(false)
  // reduced motion, or a visitor who asked to skip: straight in, no gate
  const direct = ready && (reduce || skip)
  const gate: 'off' | 'shown' | 'torn' = !ready || direct ? 'off' : torn ? 'torn' : 'shown'
  const open = opened || direct
  // the moment the visitor arrived, stamped on their ticket
  const [stamp] = useState(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
  const tornRef = useRef(false)
  /** The card dims to the dark, its title settles away, the corners drift out, and the
   * loader fades: all CSS (loader.css: `.loader.is-out`), started once, `after` ms from now */
  const goDark = useCallback((after: number) => {
    const el = root.current
    if (!el || el.classList.contains('is-out')) return
    const app = useApp.getState()
    const k = app.skipRequested ? 0.4 : 1
    // the clock the closed curtain under the loader keeps too (bridge.css): when the intro will start, and whether
    // it is the short one (Hero: a return visit, or a skip asked for already)
    const html = document.documentElement
    html.style.setProperty('--o', `${after}ms`)
    html.style.setProperty('--k', String(k))
    html.style.setProperty('--spot', short() ? '0.05s' : '0.3s')
    html.classList.toggle('intro-short', short())
    html.classList.add('stage-going')
    el.classList.add('is-out')
    app.holdStage(false)
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, after + ms * k))
    at(0, () => emit('surge'))
    // under the dark, the stage's own spot is already finding the curtain
    at(1050, () => useApp.getState().setPhase('intro'))
    at(2300, () => setGone(true))
  }, [])
  // Input in the gate's first moments (a key on the focused button, or a wheel still turning from the wait) is held
  // until the Enter button has slid in, then honoured: no visitor has seen the button before then
  const armAt = useRef(0)
  const held = useRef(0)
  const tear = useCallback(function tearNow() {
    if (tornRef.current) return
    const wait = armAt.current - performance.now()
    if (wait > 0) {
      if (!held.current) held.current = window.setTimeout(() => {
        held.current = 0
        tearNow()
      }, wait)
      return
    }
    tornRef.current = true
    // User Timing marks for the way in (scripts/perf-matrix.mjs reads them; DevTools' Performance panel shows them)
    performance.mark?.('enter:click')
    setTorn(true)
    emit('curtain')
    // the whole way out is set going here, on the click, as CSS animations: the stage may be compiling (a main
    // thread held for a second or two), and what the compositor plays never stalls with it
    goDark(TEAR_MS)
    timers.current.push(window.setTimeout(() => setOpened(true), TEAR_MS))
  }, [goDark])
  useEffect(() => {
    if (gate !== 'shown') return
    performance.mark?.('gate:shown')
    armAt.current = performance.now() + GATE_ARM_MS
    // nobody is kept at the gate: a hand tears it for them if they wait
    const id = window.setTimeout(tear, 4200)
    const any = (e: Event) => {
      if (e instanceof KeyboardEvent && !['Enter', ' ', 'ArrowDown', 'PageDown', 'Escape'].includes(e.key)) return
      if (e.target instanceof Element && e.target.closest('.loader__controls')) return
      tear()
    }
    window.addEventListener('wheel', any, { passive: true })
    window.addEventListener('keydown', any)
    window.addEventListener('pointerdown', any, { passive: true })
    return () => {
      window.clearTimeout(id)
      window.clearTimeout(held.current)
      held.current = 0
      window.removeEventListener('wheel', any)
      window.removeEventListener('keydown', any)
      window.removeEventListener('pointerdown', any)
    }
  }, [gate, tear])

  useEffect(() => {
    if (!open || exiting.current || !root.current) return
    exiting.current = true
    // measure every scroll trigger now, while the screen is still dark,
    // so the hand-off from the intro to scrolling never stalls
    ScrollTrigger.refresh()
    if (reduce) {
      useApp.getState().setPhase('intro')
      gsap.to(root.current, { autoAlpha: 0, duration: 0.5, onComplete: () => setGone(true) })
      return
    }
    // straight in (a skip asked for before the gate): no tear, the house goes dark now
    goDark(0)
  }, [open, reduce, goDark])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  if (gone) return null
  return (
    <div className={`loader ${loaded ? 'is-loaded' : ''}`} ref={root}>
      <p className="sr-only" role="status" aria-live="polite">
        {status}, {pct} percent
      </p>
      <div className="loader__felt" aria-hidden>
        <div className="loader__suits" />
      </div>
      <div className="loader__ornaments" aria-hidden>
        {(['tl', 'top', 'tr', 'bl', 'br'] as const).map((k) => (
          <img key={k} className={`lorn lorn--${k}`} src={`/assets/loader/${k}.webp`} alt="" decoding="async" ref={fadeInWhenLoaded} />
        ))}
      </div>

      <div className="loader__card">
        <h2 className={`loader__name ${fontReady ? 'is-ready' : ''}`}>{fest.name}</h2>
        <div className="loader__meter" aria-hidden>
          <span className="loader__rule">
            <i style={{ transform: `scaleX(${shown})` }} />
          </span>
          <span className="loader__pct" ref={pctEl}>
            0%
          </span>
        </div>
        {gate !== 'off' && (
          <div className={`gate ${gate === 'torn' ? 'is-torn' : ''}`} role="group" aria-label={`${fest.name}, ${fest.datesLabel}`}>
            <button className="gate__enter" onClick={tear} data-cursor="hover" autoFocus>
              Enter
            </button>
            <p className="gate__note" aria-hidden>
              {fest.datesLabel} · {stamp}
            </p>
          </div>
        )}
      </div>
      <div className="loader__dark" aria-hidden />

      <div className="loader__controls">
        {SOUND_ENABLED && (
          <button className={`lsound ${soundOn ? 'is-on' : ''}`} onClick={() => sound.toggle()} aria-pressed={soundOn} data-cursor="hover">
            <span className="lsound__bars" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            {soundOn ? 'Sound on' : sound.preferred ? 'Resume sound' : 'Enter with sound'}
          </button>
        )}
        {loaded && (
          <button className="lskip" onClick={() => useApp.getState().requestSkip()} data-cursor="hover">
            Skip intro
          </button>
        )}
      </div>
    </div>
  )
}
