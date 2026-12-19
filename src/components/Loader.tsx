import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fest, themed } from '../data/fest'
import { introSeen, prefersReducedMotion } from '../lib/device'
import { gsap, ScrollTrigger } from '../lib/motion'
import { sound } from '../lib/sound'
import { emit, useApp } from '../lib/store'
import { PAL, rgbOf } from '../lib/palette'
import './loader.css'
import './gate.css'

/** Bulbs around the poster frame — the progress indicator. */
const BULBS = 34
const DEAD = 7 // this one never lights
const BROKEN = 22 // this one won't stop stuttering
/**
 * The poster is never shown for less than this: long enough to read it as a poster, not a flash. The gate no longer
 * waits for the 3D stage (it finishes compiling under the gate, the tear and the closed curtain: Hero), so on a fast
 * line this floor is what the visitor waits for.
 */
const MIN_SHOW = prefersReducedMotion() ? 500 : introSeen() ? 700 : 1000
/** when the gate's Enter button starts sliding in (gate.css: `.gate__enter`, delay 1.4s); input before it is held */
const GATE_ARM_MS = 1400
/** the tear: the stub rips and the ticket is taken (gate.css), then the house goes dark */
const TEAR_MS = 620
/** the short intro (Hero's rule): a return visit, or a skip asked for during the loader */
const short = () => (introSeen() && !useApp.getState().replay) || useApp.getState().skipRequested
/** However things go, the curtain rises by then. */
const HARD_CAP = 25000

/** Evenly spaced points round the inside of the frame (poster is 2:3), as % of width / height. */
function framePoints(n: number) {
  const w = 2
  const h = 3
  const inset = 0.11
  const x0 = inset
  const y0 = inset
  const x1 = w - inset
  const y1 = h - inset
  const per = 2 * (x1 - x0 + (y1 - y0))
  return Array.from({ length: n }, (_, i) => {
    // start at top centre, run clockwise
    let d = ((i / n) * per + (x1 - x0) / 2) % per
    let x: number
    let y: number
    if (d < x1 - x0) [x, y] = [x0 + d, y0]
    else if ((d -= x1 - x0) < y1 - y0) [x, y] = [x1, y0 + d]
    else if ((d -= y1 - y0) < x1 - x0) [x, y] = [x1 - d, y1]
    else [x, y] = [x0, y1 - (d - (x1 - x0))]
    return { x: (x / w) * 100, y: (y / h) * 100 }
  })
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
 * The admission: an antique poster lit by a single swaying spot. Its marquee
 * bulbs light as the real work finishes — images, fonts and the 3D code, then
 * the stage itself being built on the GPU. When everything is ready the house
 * surges, the bulbs die, and the spot carries straight on to the curtain.
 */
export default function Loader() {
  const progress = useApp((s) => s.progress)
  const loaded = useApp((s) => s.loaded)
  const sceneReady = useApp((s) => s.sceneReady)
  const skip = useApp((s) => s.skipRequested)
  const root = useRef<HTMLDivElement>(null)
  const poster = useRef<HTMLDivElement>(null)
  const mask = useRef<HTMLDivElement>(null)
  const dust = useRef<HTMLCanvasElement>(null)
  const [gone, setGone] = useState(false)
  const [soundOn, setSoundOn] = useState(sound.on)
  const [minDone, setMinDone] = useState(MIN_SHOW <= 0)
  const [capped, setCapped] = useState(false)
  const exiting = useRef(false)
  const timers = useRef<number[]>([])
  const points = useMemo(() => framePoints(BULBS), [])
  // when each bulb dies as the house goes dark (s after the surge), in a shuffled order
  const [dieAt] = useState(() => {
    const order = gsap.utils.shuffle(Array.from({ length: BULBS }, (_, i) => i))
    const at: number[] = []
    order.forEach((b, k) => (at[b] = 0.45 + 0.04 + k * 0.014 + Math.random() * 0.06))
    return at
  })
  const reduce = useMemo(() => prefersReducedMotion(), [])

  // honest progress: the assets the poster and the gate need. With reduced motion there is no curtain to finish the
  // stage under, so the gate still waits for it and building it is the last 12%
  const shown = reduce ? Math.min(1, progress * 0.88 + (sceneReady ? 0.12 : 0)) : progress
  const lit = Math.round(shown * BULBS)
  const pct = Math.round(shown * 100)
  const status = STATUS.reduce((s, [at, label]) => (shown >= at ? label : s), STATUS[0][1])

  useEffect(() => sound.subscribe(setSoundOn), [])

  // the static boot backdrop in index.html has done its job once the poster is up
  useEffect(() => {
    document.getElementById('boot')?.remove()
  }, [])

  useEffect(() => {
    const a = window.setTimeout(() => setMinDone(true), MIN_SHOW)
    const b = window.setTimeout(() => setCapped(true), HARD_CAP)
    return () => {
      window.clearTimeout(a)
      window.clearTimeout(b)
    }
  }, [])

  // each bulb that catches gives a tiny filament click (only if the visitor turned sound on)
  const lastLit = useRef(0)
  useEffect(() => {
    if (lit <= lastLit.current) return
    const n = Math.min(4, lit - lastLit.current)
    for (let i = 0; i < n; i++) window.setTimeout(() => emit('bulb'), i * 70)
    lastLit.current = lit
  }, [lit])

  /* ───────────── life in the poster: dips, twitches, eyes ───────────── */
  useEffect(() => {
    if (reduce) return
    const el = root.current
    const m = mask.current
    if (!el || !m) return
    const timers: number[] = []
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms))
    // a lit bulb sags for a moment
    const dip = () => {
      const on = el.querySelectorAll<HTMLElement>('.lbulb.is-on:not(.is-broken)')
      const b = on[Math.floor(Math.random() * on.length)]
      if (b) {
        b.classList.add('is-dip')
        later(() => b.classList.remove('is-dip'), 90 + Math.random() * 160)
      }
      later(dip, 900 + Math.random() * 2400)
    }
    // the mask twitches — small, sudden, then settles too slowly
    const twitch = () => {
      gsap.timeline()
        .to(m, { rotate: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4), duration: 0.07, ease: 'power4.out' })
        .to(m, { rotate: 0, duration: 1.4, ease: 'elastic.out(1, 0.5)' })
      later(twitch, 2600 + Math.random() * 4200)
    }
    // something looks out through the eye holes
    const stare = () => {
      m.classList.add('is-staring')
      later(() => m.classList.remove('is-staring'), 500 + Math.random() * 700)
      later(stare, 3000 + Math.random() * 4000)
    }
    later(dip, 800)
    later(twitch, 1400)
    later(stare, 2200)
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [reduce])

  /* ───────────── dust in the beam ───────────── */
  useEffect(() => {
    const c = dust.current
    if (!c || reduce) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    let raf = 0
    const resize = () => {
      c.width = innerWidth
      c.height = innerHeight
    }
    resize()
    window.addEventListener('resize', resize)
    const dustRgb = rgbOf(PAL.lightCore).join(',')
    const motes = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), r: 0.4 + Math.random() * 1.6, s: 0.004 + Math.random() * 0.012, p: Math.random() * 6 }))
    const draw = (now: number) => {
      const t = now / 1000
      const w = c.width
      const h = c.height
      ctx.clearRect(0, 0, w, h)
      for (const m of motes) {
        m.y -= m.s * 0.016
        m.x += Math.sin(t * 0.3 + m.p) * 0.00025
        if (m.y < -0.02) {
          m.y = 1.02
          m.x = Math.random()
        }
        // brighter inside the cone that widens from the top centre
        const half = 0.06 + m.y * 0.22
        const inBeam = Math.max(0, 1 - Math.abs(m.x - 0.5) / half)
        const a = (0.1 + inBeam * 0.8) * (0.6 + 0.4 * Math.sin(t * 2 + m.p * 5))
        ctx.fillStyle = `rgba(${dustRgb},${a.toFixed(3)})` // dust in the spot's light
        ctx.beginPath()
        ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2)
        ctx.fill()
      }
      // once the show is up the loader is off screen: stop painting dust nobody sees
      if (useApp.getState().phase !== 'ready') raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [reduce])

  /* ───────────── the house comes up, then goes dark onto the curtain ───────────── */
  // The gate opens on the assets alone: the stage keeps compiling on the GPU through the wait at the gate, the tear,
  // the house going dark and the closed curtain, and Hero holds the curtain shut until it is done
  const ready = (loaded && minDone && (sceneReady || !reduce)) || capped
  // The stage mounts on the way in, not at the gate (store: stageHeld). Mounting and compiling it hold the main thread
  // for a second or two at a time: under the gate, a press on Enter would wait that long to tear the ticket (measured:
  // 1.3-3 s). From the press on, everything on screen until the curtain opens plays on the compositor (loader.css,
  // bridge.css), and Hero holds the curtain shut if the stage is not ready yet. With reduced motion there is no
  // curtain to finish it under: the gate waits for the stage, as before
  useEffect(() => {
    if (reduce) return
    useApp.getState().holdStage(true)
    return () => useApp.getState().holdStage(false)
  }, [reduce])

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
  /** The house surges and goes dark, the poster drops away, the spot narrows onto where the curtain will be, and the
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
    setTorn(true)
    emit('curtain')
    // the whole way out is set going here, on the click, as CSS animations: the stage may be compiling (a main
    // thread held for a second or two), and what the compositor plays never stalls with it
    goDark(TEAR_MS)
    timers.current.push(window.setTimeout(() => setOpened(true), TEAR_MS))
  }, [goDark])
  useEffect(() => {
    if (gate !== 'shown') return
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
    <div className="loader" ref={root}>
      <p className="sr-only" role="status" aria-live="polite">
        {status}, {pct} percent
      </p>
      <canvas className="loader__dust" ref={dust} aria-hidden />
      <div className="loader__beam" aria-hidden />

      <div className="poster" ref={poster} aria-hidden>
        <div className="poster__paper">
          <svg className="poster__frame" viewBox="0 0 200 300" preserveAspectRatio="none">
            <rect x="4" y="4" width="192" height="292" rx="3" />
            <rect x="8" y="8" width="184" height="284" rx="2" className="thin" />
            {[
              [8, 8, 1, 1],
              [192, 8, -1, 1],
              [8, 292, 1, -1],
              [192, 292, -1, -1],
            ].map(([x, y, sx, sy]) => (
              <path
                key={`${x}-${y}`}
                className="flourish"
                transform={`translate(${x} ${y}) scale(${sx} ${sy})`}
                d="M0 22 C2 10 10 2 22 0 M0 14 C6 14 14 6 14 0 M6 6 a3 3 0 1 0 0.01 0"
              />
            ))}
          </svg>

          <div className="poster__bulbs">
            {points.map((p, i) => (
              <i
                key={i}
                className={`lbulb ${i !== DEAD && i < lit ? 'is-on' : ''} ${i === BROKEN ? 'is-broken' : ''}`}
                style={{ left: `${p.x}%`, top: `${p.y}%`, '--die': `${dieAt[i].toFixed(3)}s` } as React.CSSProperties}
              />
            ))}
          </div>

          <div className="poster__body">
            <p className="poster__admit">Admit One · No Refunds · No Exit</p>
            <p className="poster__presents">The management regrets to present</p>
            <h2 className="poster__name">
              <img src="/assets/design/title.svg" alt={fest.name} width={824} height={138} />
            </h2>
            <p className="poster__theme">{fest.theme}</p>

            <div className="poster__stage">
              <div className="poster__pool" />
              <div className="poster__mask" ref={mask}>
                <img src="/assets/jester-mask.webp" alt="" width={536} height={668} />
                <span className="eye l" />
                <span className="eye r" />
              </div>
            </div>

            <div className="poster__meter">
              <span className="poster__rule">
                <i style={{ transform: `scaleX(${shown})` }} />
              </span>
              <span className="poster__pct">{String(pct).padStart(3, '0')}</span>
            </div>
            <p className="poster__year">{fest.yearRoman}</p>
          </div>
          <div className="poster__glow" />
        </div>
      </div>

      {gate !== 'off' && (
        <div className={`gate ${gate === 'torn' ? 'is-torn' : ''}`}>
          <div className="gate__glass" aria-hidden>
            <svg viewBox="0 0 400 260" preserveAspectRatio="none">
              <path d="M262 64 L230 20 M262 64 L300 8 M262 64 L330 92 M262 64 L250 140 M262 64 L196 88 M230 20 L214 4 M330 92 L392 120 M250 140 L240 214" />
            </svg>
            <span className="gate__lamp" />
          </div>
          <div className="gate__ticket" role="group" aria-label={`Admit one, ${fest.name}, admitted ${stamp}`}>
            <div className="gate__main">
              <p className="gate__admit">Admit One</p>
              <p className="gate__name">{fest.name}</p>
              <p className="gate__night">The Midnight Midway · {fest.datesLabel}</p>
              <p className="gate__stamp">Admitted {stamp}</p>
            </div>
            <div className="gate__stub" aria-hidden>
              <span>No.</span>
              <b>1927</b>
            </div>
          </div>
          <button className="gate__enter" onClick={tear} data-cursor="hover" autoFocus>
            Enter
          </button>
        </div>
      )}

      <p className="loader__status" aria-hidden>
        {status}…
      </p>
      <div className="loader__controls">
        <button className={`lsound ${soundOn ? 'is-on' : ''}`} onClick={() => sound.toggle()} aria-pressed={soundOn} data-cursor="hover">
          <span className="lsound__bars" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          {soundOn ? 'Sound on' : sound.preferred ? 'Resume sound' : 'Enter with sound'}
        </button>
        {loaded && (
          <button className="lskip" onClick={() => useApp.getState().requestSkip()} data-cursor="hover">
            Skip intro
          </button>
        )}
      </div>
    </div>
  )
}
