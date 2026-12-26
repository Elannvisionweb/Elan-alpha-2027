import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { fest } from '../data/fest'
import { showCards } from '../data/pages/show'
import { tickets, type TicketId } from '../data/pages/home'
import { countdown } from '../lib/countdown'
import type { SceneImages } from '../lib/assets'
import { detectQuality, introSeen, markIntroSeen, prefersReducedMotion } from '../lib/device'
import { getLenis, gsap, scrollToTarget, useGSAP } from '../lib/motion'
import { releaseToAbout, wantsAbout } from '../lib/homeJump'
import { goToScene, LAST, onSettle, sceneIndexForHash, SCENES, step, useScenes } from '../lib/scenes'
import { emit, lastInteraction, stage, useApp } from '../lib/store'
import { holdFrames } from '../three/frameHold'
import { Link, navigate } from '../lib/router'
import HeroBridge from './HeroBridge'
import HeroFallback from './HeroFallback'
import './hero.css'

const StageScene = lazy(() => import('../three/StageScene'))
import { ExploreButton } from '../explore/ExploreButton'
import { useExplore } from '../explore/store'
// the walk's overlay (its boards' text pulls in every inner page's data): loaded on the way into the walk
const ExploreUI = lazy(() => import('../explore/ExploreUI'))
const warmWalk = () => {
  void import('../explore/ExploreMode').then((m) => m.preloadPlayer())
  void import('../explore/ExploreUI')
}
/** automated screenshots (`?capture`) run on busy machines: give the GPU longer for its first frame there */
const FIRST_FRAME_MS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('capture') ? 120000 : 25000
/** after the press, how long the stage's files may still be arriving before the flat stage takes over (counted while visible) */
const FILES_AFTER_PRESS_MS = 12000

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(err: unknown) {
    console.error('[ELAN] 3D stage failed, showing the fallback stage instead.', err)
    this.props.onError()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}


const setCtaHot = (on: boolean) => {
  stage.ctaHot = on
}

/** a keyboard user tabbing to a card's link is carried to that act */
function scrollToShow(i: number) {
  const k = SCENES.findIndex((s) => s.act === i)
  if (k >= 0 && useScenes.getState().scene !== k) goToScene(k)
}

if (typeof window !== 'undefined' && import.meta.env.DEV) {
  Object.assign(((window as unknown as { __elan: object }).__elan ??= {}), {
    goToScene,
    setShow: (p: number) => (stage.show = p),
    scenes: useScenes,
  })
}

function clearCurtainClock() {
  const html = document.documentElement
  html.classList.remove('stage-going', 'intro-short', 'intro-skipped')
  for (const v of ['--o', '--k', '--spot']) html.style.removeProperty(v)
}

export default function Hero({ images, webgl }: { images: SceneImages | null; webgl: boolean }) {
  const root = useRef<HTMLElement>(null)
  const tlRef = useRef<gsap.core.Timeline | null>(null)
  const [failed, setFailed] = useState(!webgl)
  const [active, setActive] = useState(true)
  const [quality] = useState(detectQuality)
  const [hinted, setHinted] = useState(false)
  const phase = useApp((s) => s.phase)
  const loaded = useApp((s) => s.loaded)
  const sceneReady = useApp((s) => s.sceneReady)
  const skip = useApp((s) => s.skipRequested)

  // too slow a line for the 3D stage's files, measured once the loader's are in (pages/homeLoad.ts)
  const lineSlow = useApp((s) => s.lineSlow)
  const useFallback = failed || !webgl || lineSlow
  const walking = useExplore((s) => s.mode !== 'off')

  /* ───────────── the closed curtain over the stage while it compiles (HeroBridge), and the hold before it opens ───────────── */
  const stageSettled = useApp((s) => s.stageSettled)
  const stageHeld = useApp((s) => s.stageHeld)
  // warm behind the gate (Loader), the stage rests there: nothing of it shows until the house goes dark, and the GPU
  // is left to the gate. It draws again from the intro, the frame governor told to look away from the restart
  const parked = sceneReady && phase === 'loading'
  const wasParked = useRef(false)
  useEffect(() => {
    if (parked) wasParked.current = true
    else if (wasParked.current) {
      wasParked.current = false
      holdFrames(800)
    }
  }, [parked])
  const [bridgeGone, setBridgeGone] = useState(false)
  const [holding, setHolding] = useState(false)
  const bridgeOn = !useFallback && !bridgeGone
  const waiters = useRef<(() => void)[]>([])
  const bridgeOnRef = useRef(bridgeOn)
  /** the bridge has started to fade onto the live stage: the curtain may open (HeroBridge) */
  const fading = useRef(false)
  const release = useCallback(() => waiters.current.splice(0).forEach((go) => go()), [])
  useEffect(() => {
    bridgeOnRef.current = bridgeOn
    if (!bridgeOn) release()
  }, [bridgeOn, release])
  const onBridgeGone = useCallback(() => setBridgeGone(true), [])
  const onBridgeFade = useCallback(() => {
    fading.current = true
    // two frames in: the fade's first frame promotes and rasters a full-screen picture (~120 ms on a 4x phone,
    // measured), which must not be the curtain's first frame of parting. It used to wait out the whole fade (480 ms)
    requestAnimationFrame(() => requestAnimationFrame(release))
  }, [release])
  /** resolves once the live stage is showing or fading in: at once if it already is, else when the bridge starts to go */
  const stageShowing = useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (!bridgeOnRef.current || fading.current) return resolve()
        waiters.current.push(resolve)
        // only a hold longer than a beat says anything
        const id = window.setTimeout(() => bridgeOnRef.current && setHolding(true), 300)
        waiters.current.push(() => window.clearTimeout(id))
      }),
    [],
  )
  // the stage has drawn but what settles it (the inside's compile, the card's) has not reported: the first move into
  // the tent waits for it (lib/scenes: step), but never past a few seconds (a hidden or throttled tab can starve the
  // card's own frame loop)
  useEffect(() => {
    if (!sceneReady || stageSettled) return
    const id = window.setTimeout(() => useApp.getState().setStageSettled(), 4000)
    return () => window.clearTimeout(id)
  }, [sceneReady, stageSettled])

  // A line that measured fast enough for the 3D stage (pages/homeLoad.ts) but still has its files arriving well
  // after the press: the closed curtain would stay down until they are in and compiled (~20 s and more at 3 Mbps).
  // Past FILES_AFTER_PRESS_MS of visible time with nothing of the stage drawn yet, the flat stage is shown instead
  // and the downloads stop (three/loads.ts), as for a line measured slow. Once the files are in, the stage is kept
  const filesIn = useApp((s) => s.stageFilesIn)
  useEffect(() => {
    if (phase === 'loading' || filesIn || sceneReady || useFallback || !webgl) return
    let waited = 0
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') waited += 500
      const s = useApp.getState()
      // a warm-up under way means the files are in, whatever is still arriving besides (stopping that broke it)
      const warming = performance.getEntriesByName?.('stage:start').length > 0
      if (waited >= FILES_AFTER_PRESS_MS && !s.stageFilesIn && !s.sceneReady && !warming) s.setLineSlow()
    }, 500)
    return () => window.clearInterval(id)
  }, [phase, filesIn, sceneReady, useFallback, webgl])

  // fallback stage is "ready" as soon as it mounts
  useEffect(() => {
    if (useFallback && loaded) useApp.getState().setSceneReady()
  }, [useFallback, loaded])

  // watchdog: if the stage stops getting anywhere, switch to the fallback stage.
  // Only time the page is actually visible counts — background tabs get no frames,
  // and they must not come back to the fallback stage. Any progress restarts the wait: a file finished downloading
  // or a warm-up step done (StageScene marks each one 'stage:…'). A phone on a cold first visit can spend well over
  // 25 s fetching and compiling while moving steadily; timing the whole of it sent such phones to the flat stage.
  useEffect(() => {
    if (!loaded || stageHeld || sceneReady || useFallback) return
    let waited = 0
    // counted with an observer: the resource timeline itself stops growing once its buffer (250 entries) is full
    let moved = false
    let obs: PerformanceObserver | null = null
    try {
      obs = new PerformanceObserver((list) => {
        if (list.getEntries().some((e) => e.entryType === 'resource' || e.name.startsWith('stage:'))) moved = true
      })
      obs.observe({ entryTypes: ['resource', 'mark'] })
    } catch {
      // no observer: the plain timeout below still applies
    }
    const id = window.setInterval(() => {
      if (moved) {
        moved = false
        waited = 0
      } else if (document.visibilityState === 'visible') waited += 500
      if (waited >= FIRST_FRAME_MS) setFailed(true)
    }, 500)
    return () => {
      window.clearInterval(id)
      obs?.disconnect()
    }
  }, [loaded, stageHeld, sceneReady, useFallback])

  // pause rendering when the hero is off-screen
  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // the home page is up (hero.css thins the site's grain on it)
  useEffect(() => {
    document.documentElement.dataset.home = ''
    return () => {
      delete document.documentElement.dataset.home
    }
  }, [])

  // hide the CSS film grain while the live WebGL post-processing stack (which has its own grain) is active
  useEffect(() => {
    const on = active && !useFallback && quality !== 'low' && phase !== 'loading'
    document.documentElement.dataset.stageActive = on ? '1' : '0'
    return () => {
      document.documentElement.dataset.stageActive = '0'
    }
  }, [active, useFallback, quality, phase])

  /* ───────────── Phases 2–4: closed curtains → grand reveal → interactive ───────────── */
  useGSAP(
    () => {
      if (phase !== 'intro') return
      const q = gsap.utils.selector(root)
      const finish = () => {
        stage.interactive = true
        markIntroSeen()
        useApp.getState().setPhase('ready')
      }
      const date = q('.hero__tagline > *')
      const ctas = q('.hero__ctas > *')

      if (prefersReducedMotion() || wantsAbout()) {
        // no choreography: the curtain is simply open, once the stage shows (the closed-curtain picture over it fades).
        // Also for the nav's Home link, which wants the page below and not the landing again
        let on = true
        void stageShowing().then(() => {
          if (!on) return
          Object.assign(stage, { curtain: 1, lights: 1, seamSpot: 0, curtainPress: 0, camIntro: 1, dust: 0.6, signDrop: 1 })
          gsap.fromTo(q('.hero__title, .hero__ctas'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, onComplete: finish })
        })
        return () => {
          on = false
        }
      }

      // a return visit (or a skip asked for during the loader) gets the short version: about 1.2 s to open
      // (opening the home page again from the menu replays the whole thing). Loader.tsx keeps the same rule
      const short = (introSeen() && !useApp.getState().replay) || useApp.getState().skipRequested
      const html = document.documentElement
      if (!html.classList.contains('stage-going')) {
        // no loader ran (back from another page): the closed curtain's CSS clock starts now (bridge.css)
        html.style.setProperty('--o', '-1050ms')
        html.style.setProperty('--k', '1')
        html.style.setProperty('--spot', short ? '0.05s' : '0.3s')
        html.classList.toggle('intro-short', short)
        html.classList.add('stage-going')
      }
      // two parts: the closed curtain (spot, press, announcement), then the opening. The live stage may still be
      // compiling under the closed curtain (the gate no longer waits for it): the opening waits for it to show
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
      const opening = gsap.timeline({ paused: true, onComplete: finish, defaults: { ease: 'power3.out' } })
      tlRef.current = tl
      // dev: contact sheets seek the intro at real timing (`__elan.intro.pause().seek(t)`; the opening is `introOpen`)
      if (import.meta.env.DEV) {
        Object.assign((window as unknown as { __elan: object }).__elan, { intro: tl, introOpen: opening })
        if (new URLSearchParams(location.search).has('introPause')) tl.pause(0)
      }
      Object.assign(stage, { curtain: 0, seamSpot: 0, lights: 0, curtainPress: 0, camIntro: 0 })
      gsap.set([date, ctas], { autoAlpha: 0, y: 18 })
      gsap.set(q('.hero__title, .hero__ctas'), { autoAlpha: 1 })

      // 1 · black, then a cold follow-spot snaps on to the seam
      const SPOT = short ? 0.05 : 0.3
      tl.call(() => emit('spot'), [], SPOT).to(stage, { seamSpot: 1, duration: short ? 0.25 : 0.4, ease: 'power4.out' }, SPOT)
      let OPEN = SPOT + 0.25
      if (!short) {
        // something behind the cloth presses against it, once
        tl.to(stage, { curtainPress: 1, duration: 0.45, ease: 'power2.out' }, SPOT + 0.35).to(stage, { curtainPress: 0, duration: 0.7, ease: 'power2.inOut' }, SPOT + 0.8)
        // 2 · the announcement, in the spot, on the curtain: a CSS animation on the click's clock (bridge.css), so a
        // compiling stage never stalls it
        OPEN = SPOT + 1.7
      }
      let alive = true
      tl.set({}, {}, OPEN)
      tl.eventCallback('onComplete', () => {
        performance.mark?.('intro:closed')
        void stageShowing().then(() => {
          if (!alive) return
          performance.mark?.('intro:open')
          tlRef.current = opening
          // a skip asked for while the curtain was held: open at the skip's pace
          if (useApp.getState().skipRequested && !short) gsap.to(opening, { progress: 1, duration: 0.9, ease: 'power2.inOut' })
          else opening.play()
        })
      })

      // 3 · the curtain parts from the centre and gathers to the sides, settles into its tie-backs, and the
      // camera goes through as the drapes clear (MidwayCurtain maps stage.curtain to all three)
      const D = short ? 1.15 : 2.5
      opening
        .call(() => emit('curtain'), [], 0)
        .to(stage, { curtain: 1, duration: D, ease: 'power3.inOut' }, 0)
        .to(stage, { seamSpot: 0, duration: D * 0.45, ease: 'sine.inOut' }, D * 0.3)
        // 4 · the midway is already alive behind it
        .to(stage, { lights: 1, duration: D * 0.8, ease: 'sine.inOut' }, D * 0.12)
        .to(stage, { dust: 1, duration: 1.6, ease: 'power1.in' }, D * 0.3)
        .to(stage, { camIntro: 1, duration: D + 0.8, ease: 'sine.inOut' }, D * 0.4)
        .addLabel('title', D * 0.5)
        // the marquee drops on its chains and its bulbs sputter on (TitleSign), the clown is armed after it
        .to(stage, { signDrop: 1, duration: short ? 1.4 : 2.2, ease: 'back.out(1.15)' }, 'title')
        .to(date, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.08 }, `title+=${short ? 0.5 : 1}`)
        .to(ctas, { autoAlpha: 1, y: 0, duration: 0.8 }, `title+=${short ? 0.6 : 1.15}`)
      return () => {
        alive = false
        opening.kill()
      }
    },
    { scope: root, dependencies: [phase] },
  )

  // the closed curtain's CSS clock (bridge.css) is done with once the show is up, or the page is left
  useEffect(() => {
    if (phase === 'ready') clearCurtainClock()
  }, [phase])
  useEffect(() => clearCurtainClock, [])

  // skip: fast-forward whatever is playing (and drop the announcement, which plays on its own CSS clock)
  useEffect(() => {
    if (!skip || !tlRef.current || phase !== 'intro') return
    document.documentElement.classList.add('intro-skipped')
    const tl = tlRef.current
    gsap.to(tl, { progress: 1, duration: 0.9, ease: 'power2.inOut' })
  }, [skip, phase])

  // scrolling, swiping or pressing a key during the intro counts as "skip"
  useEffect(() => {
    if (phase === 'ready') return
    const onIntent = (e: Event) => {
      if (!useApp.getState().loaded) return
      if (e instanceof KeyboardEvent && !['ArrowDown', 'PageDown', ' ', 'Enter', 'Escape', 'End'].includes(e.key)) return
      useApp.getState().requestSkip()
    }
    window.addEventListener('wheel', onIntent, { passive: true })
    window.addEventListener('touchmove', onIntent, { passive: true })
    window.addEventListener('keydown', onIntent)
    return () => {
      window.removeEventListener('wheel', onIntent)
      window.removeEventListener('touchmove', onIntent)
      window.removeEventListener('keydown', onIntent)
    }
  }, [phase])

  /* ───────────── the big-top sequence: the whole pin is one scrubbed value ───────────── */
  // Created at mount (not after the intro) so the one ScrollTrigger.refresh() on the
  // black loading screen already accounts for this pin.
  const staticStage = useFallback
  useGSAP(
    () => {
      const q = gsap.utils.selector(root)
      if (staticStage) {
        const reduce = prefersReducedMotion()
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: root.current,
            start: 'top top',
            end: reduce ? 'bottom top' : '+=120%',
            pin: !reduce,
            anticipatePin: 1,
            scrub: reduce ? true : 0.5,
            onUpdate: (self) => {
              stage.scroll = self.progress
            },
          },
        })
        tl.fromTo(q('.hero__overlay'), { yPercent: 0, autoAlpha: 1 }, { yPercent: -18, autoAlpha: 0, duration: 0.3, ease: 'power1.in' }, 0)
          .fromTo(q('.hero__fade'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25, ease: 'power1.in' }, 0.75)
          .to({}, { duration: 0 }, 1)
        return () => {
          stage.scroll = 0
        }
      }
      // the WebGL stage takes one viewport: the scene controller drives it (see the effect below)
      return undefined
    },
    { scope: root, dependencies: [staticStage], revertOnUpdate: true },
  )

  /* ───────────── scenes: one gesture, one scene; the move plays by itself ───────────── */
  const scene = useScenes((s) => s.scene)
  const playing = useScenes((s) => s.playing)
  const playingRef = useRef(false)
  useEffect(() => {
    playingRef.current = playing
  }, [playing])
  useEffect(() => {
    // no WebGL (the picture fallback scrolls like any page): the Home link still lands on "About the fest"
    if (staticStage && phase === 'ready' && wantsAbout()) releaseToAbout()
    if (staticStage || phase !== 'ready') return
    const el = root.current
    if (!el) return
    const lenis = getLenis()
    let releasingUntil = 0
    // the hero is engaged while it fills the screen and has not handed the page back
    // not while walking the midway: there the arrows, Space, the wheel and swipes belong to the walk
    const engaged = () => !useApp.getState().ticket && window.scrollY < 8 && !useScenes.getState().released && !document.documentElement.dataset.explore
    const hold = () => lenis?.stop()
    const releasePage = () => {
      releasingUntil = performance.now() + 500
      useScenes.setState({ released: true })
      lenis?.start()
      scrollToTarget('#story')
    }
    // the nav's Home link: hand the page over at once and open at "About the fest"
    // (with the same grace as releasePage: the glide starts at the top, where onScroll would grab the page back)
    if (wantsAbout()) {
      releasingUntil = performance.now() + 2500
      releaseToAbout()
    } else if (engaged()) hold()
    const advance = (dir: 1 | -1) => {
      lastInteraction.t = performance.now()
      const s = useScenes.getState()
      if (dir > 0 && s.scene === LAST) {
        if (!s.playing) return releasePage()
        // Wait for the transition into the final scene to finish, then hand off to #story instead of re-running scene 6
        const unsub = onSettle((settledScene) => {
          unsub()
          if (settledScene === LAST) releasePage()
        })
        return
      }
      if (dir < 0 && s.scene === 0 && !s.playing) return
      step(dir)
    }

    // Wheels and trackpads: a gesture counts once. Trackpad momentum keeps firing for a second or more,
    // so a new gesture starts after a brief pause (> 240 ms) or when the event magnitude surges past the
    // decaying tail. Small jitter below 2 px is ignored without resetting the quiet timer.
    let last = 0
    let lastMag = 0
    let gestureAt = 0
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2) return // sideways: free look
      const mag = Math.abs(e.deltaY)
      const s = useScenes.getState()
      if (!engaged()) {
        // coming back up from the page below: re-enter at the last act
        if (s.released && performance.now() > releasingUntil && window.scrollY < 8 && e.deltaY < 0) {
          e.preventDefault()
          e.stopPropagation()
          useScenes.setState({ released: false })
          hold()
          gestureAt = last = e.timeStamp
          lastMag = mag
          goToScene(LAST - 1)
        }
        return
      }
      // caught in the capture phase, before Lenis: the page must not move while the hero has it
      e.preventDefault()
      e.stopPropagation()
      hold()
      if (mag < 2) return
      const gap = e.timeStamp - last
      const fresh = gap > 240 || (gap > 140 && mag >= lastMag * 1.1)
      const surge = mag > lastMag * 2.0 && mag > 20 && e.timeStamp - gestureAt > 240
      last = e.timeStamp
      lastMag = mag
      if (!(fresh || surge)) return
      gestureAt = e.timeStamp
      advance(e.deltaY > 0 ? 1 : -1)
    }
    const key = (e: KeyboardEvent) => {
      if (!engaged() || e.defaultPrevented) return
      const t = e.target as HTMLElement | null
      if (t && (t.closest('input, textarea, select, [contenteditable]') || (t.closest('a, button') && e.key === ' '))) return
      const dir = ['ArrowDown', 'PageDown', ' '].includes(e.key) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0
      if (!dir) return
      e.preventDefault()
      advance(dir as 1 | -1)
    }
    // touch: one vertical swipe is one scene
    let ty = 0
    let tx = 0
    let swiping = false
    const tStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      ty = e.touches[0].clientY
      tx = e.touches[0].clientX
      swiping = engaged()
    }
    const tMove = (e: TouchEvent) => {
      if (!swiping) return
      const dy = Math.abs(e.touches[0].clientY - ty)
      const dx = Math.abs(e.touches[0].clientX - tx)
      if (dy > dx && e.cancelable) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const tEnd = (e: TouchEvent) => {
      if (!swiping) return
      swiping = false
      const t = e.changedTouches[0]
      const dy = ty - t.clientY
      const dx = tx - t.clientX
      if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) advance(dy > 0 ? 1 : -1)
      // a sideways swipe across the card moves between acts
      else if (Math.abs(dx) > 60 && SCENES[useScenes.getState().scene].act !== undefined && (t.target as Element)?.closest?.('.show-cta, .hero__stage'))
        advance(dx > 0 ? 1 : -1)
    }
    // the page can be scrolled back to the top some other way (a link, the scrollbar): engage again
    const onScroll = () => {
      if (performance.now() > releasingUntil && useScenes.getState().released && window.scrollY < 2 && !playingRef.current) {
        useScenes.setState({ released: false })
        hold()
      }
    }
    window.addEventListener('wheel', wheel, { passive: false, capture: true })
    window.addEventListener('keydown', key)
    el.addEventListener('touchstart', tStart, { passive: true })
    el.addEventListener('touchmove', tMove, { passive: false, capture: true })
    el.addEventListener('touchend', tEnd)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('wheel', wheel, { capture: true })
      window.removeEventListener('keydown', key)
      el.removeEventListener('touchstart', tStart)
      el.removeEventListener('touchmove', tMove, { capture: true })
      el.removeEventListener('touchend', tEnd)
      window.removeEventListener('scroll', onScroll)
      lenis?.start()
    }
  }, [staticStage, phase])

  // deep links: #act-clown opens on the Clown; settling writes the hash back
  useEffect(() => {
    if (staticStage || phase !== 'ready') return
    const i = sceneIndexForHash(location.hash)
    if (i > 0) goToScene(i, true)
    return onSettle((k) => {
      const h = SCENES[k].hash
      history.replaceState(null, '', h ? `#${h}` : location.pathname + location.search)
    })
  }, [staticStage, phase])

  // the title, dates and calls to action belong to the outside; inside the tent the stage has the screen
  useGSAP(
    () => {
      if (staticStage || phase !== 'ready') return
      const q = gsap.utils.selector(root)
      gsap.to(q('.hero__overlay'), { autoAlpha: scene === 0 ? 1 : 0, y: scene === 0 ? 0 : -18, duration: scene === 0 ? 0.9 : 0.5, ease: 'power2.out', overwrite: 'auto' })
      // the outro plays in full; the page beneath simply rises over it when the visitor scrolls on
      gsap.to(q('.hero__fade'), { autoAlpha: 0, duration: 0.6, overwrite: 'auto' })
    },
    { scope: root, dependencies: [scene, phase, staticStage] },
  )

  /* ───────────── free look: drag left/right/up/down (mouse, pen, touch, keys) ───────────── */
  const nudge = useCallback((dx: number, dy: number) => {
    lastInteraction.t = performance.now()
    gsap.to(stage, {
      lookTarget: gsap.utils.clamp(-1, 1, stage.lookTarget + dx),
      pitchTarget: gsap.utils.clamp(-1, 1, stage.pitchTarget + dy),
      duration: 0.8,
      ease: 'power3.out',
      overwrite: 'auto',
    })
    setHinted(true)
  }, [])

  useEffect(() => {
    const el = root.current
    if (!el) return
    const isUi = (t: EventTarget | null) => t instanceof Element && !!t.closest('a, button, input, [data-no-drag]')
    // sensitivity: a drag across ~45% of the width covers the full yaw range
    const sx = () => 1 / (el.clientWidth * 0.45)
    const sy = () => 1 / (el.clientHeight * 0.5)
    let drag: { id: number; x: number; y: number; t: number; vx: number; vy: number } | null = null

    const apply = (dx: number, dy: number) => {
      stage.lookTarget = gsap.utils.clamp(-1, 1, stage.lookTarget - dx * sx())
      stage.pitchTarget = gsap.utils.clamp(-1, 1, stage.pitchTarget - dy * sy())
      lastInteraction.t = performance.now()
    }
    // release with momentum, like letting go of a heavy camera dolly
    const glide = (vx: number, vy: number) => {
      gsap.to(stage, {
        lookTarget: gsap.utils.clamp(-1, 1, stage.lookTarget - vx * 260 * sx()),
        pitchTarget: gsap.utils.clamp(-1, 1, stage.pitchTarget - vy * 260 * sy()),
        duration: 0.9,
        ease: 'power3.out',
        overwrite: 'auto',
      })
    }
    const track = (x: number, y: number) => {
      if (!drag) return
      const now = performance.now()
      const dt = Math.max(1, now - drag.t)
      const dx = x - drag.x
      const dy = y - drag.y
      drag.vx = drag.vx * 0.6 + (dx / dt) * 0.4
      drag.vy = drag.vy * 0.6 + (dy / dt) * 0.4
      drag.x = x
      drag.y = y
      drag.t = now
      apply(dx, dy)
      if (Math.abs(dx) + Math.abs(dy) > 4) setHinted(true)
    }

    // mouse & pen
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !stage.interactive || !e.isPrimary || isUi(e.target)) return
      gsap.killTweensOf(stage, 'lookTarget,pitchTarget')
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), vx: 0, vy: 0 }
      el.classList.add('is-dragging')
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        const rect = el.getBoundingClientRect()
        stage.cursorX = ((e.clientX - rect.left) / rect.width) * 2 - 1
        stage.cursorY = ((e.clientY - rect.top) / rect.height) * 2 - 1
      }
      if (drag && drag.id === e.pointerId) track(e.clientX, e.clientY)
    }
    const up = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return
      glide(drag.vx, drag.vy)
      drag = null
      el.classList.remove('is-dragging')
    }
    const leave = () => {
      stage.cursorX = 0
      stage.cursorY = 0
    }

    // touch: a gesture that starts sideways becomes a free look (both axes);
    // one that starts vertically is left alone, so the page still scrolls
    let mode: 'look' | 'scroll' | null = null
    let start = { x: 0, y: 0 }
    const tStart = (e: TouchEvent) => {
      if (!stage.interactive || e.touches.length !== 1 || isUi(e.target)) return
      gsap.killTweensOf(stage, 'lookTarget,pitchTarget')
      const t = e.touches[0]
      start = { x: t.clientX, y: t.clientY }
      mode = null
      drag = { id: -1, x: t.clientX, y: t.clientY, t: performance.now(), vx: 0, vy: 0 }
    }
    const tMove = (e: TouchEvent) => {
      if (!drag || drag.id !== -1) return
      const t = e.touches[0]
      if (!mode) {
        const dx = Math.abs(t.clientX - start.x)
        const dy = Math.abs(t.clientY - start.y)
        if (dx < 8 && dy < 8) return
        mode = dx > dy * 1.1 ? 'look' : 'scroll'
        if (mode === 'scroll') {
          drag = null
          return
        }
      }
      if (e.cancelable) e.preventDefault()
      track(t.clientX, t.clientY)
    }
    const tEnd = () => {
      if (drag && drag.id === -1 && mode === 'look') glide(drag.vx, drag.vy)
      if (drag?.id === -1) drag = null
      mode = null
    }

    // horizontal trackpad swipes look sideways; vertical wheel scrolling is untouched
    const wheel = (e: WheelEvent) => {
      if (!stage.interactive || Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2) return
      stage.lookTarget = gsap.utils.clamp(-1, 1, stage.lookTarget + e.deltaX * 0.0035)
      lastInteraction.t = performance.now()
      setHinted(true)
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('touchstart', tStart, { passive: true })
    el.addEventListener('touchmove', tMove, { passive: false })
    el.addEventListener('touchend', tEnd)
    el.addEventListener('touchcancel', tEnd)
    el.addEventListener('wheel', wheel, { passive: true })
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('touchstart', tStart)
      el.removeEventListener('touchmove', tMove)
      el.removeEventListener('touchend', tEnd)
      el.removeEventListener('touchcancel', tEnd)
      el.removeEventListener('wheel', wheel)
    }
  }, [])

  // arrow keys look around while the stage has focus
  const onStageKey = (e: React.KeyboardEvent) => {
    if (!stage.interactive) return
    const map: Record<string, [number, number]> = { ArrowLeft: [-0.35, 0], ArrowRight: [0.35, 0] }
    const m = map[e.key]
    if (!m) return
    e.preventDefault()
    nudge(...m)
  }

  return (
    <section id="top" ref={root} className={`hero ${phase === 'ready' ? 'is-ready' : ''} ${staticStage ? 'is-flat-stage' : ''}`} aria-label={`${fest.name} ${fest.year}${fest.themeRevealed ? ` — ${fest.theme}` : ''}`}>
      <div className="hero__stage" tabIndex={phase === 'ready' && !useFallback ? 0 : -1} role="application" aria-label="3D circus stage. Up and down arrows move between scenes; left and right look around." onKeyDown={onStageKey}>
        {bridgeOn && <HeroBridge waiting={holding} onFade={onBridgeFade} onGone={onBridgeGone} />}
        {useFallback ? (
          <HeroFallback />
        ) : (
          images &&
          !stageHeld && (
            <SceneBoundary onError={() => setFailed(true)}>
              <Suspense fallback={null}>
                <StageScene quality={quality} images={images} active={active && !parked} onReady={() => useApp.getState().setSceneReady()} onContextLost={() => setFailed(true)} />
              </Suspense>
            </SceneBoundary>
          )
        )}
      </div>

      <div className="hero__overlay">
      <div className="hero__announce" aria-hidden>
        <p className="script">Ladies &amp; Gentlemen</p>
        <p className="editorial">the doors are locked. the show begins.</p>
      </div>

      {/* outside, the HTML says only when: the title, the countdown and the signs are in the scene */}
      <div className="hero__title">
        <div className="hero__title-inner">
          <h1 className="sr-only">
            {fest.name} {fest.year}
            {fest.themeRevealed && ` — ${fest.theme}`}
          </h1>
          <p className="hero__tagline">
            {useFallback && fest.tagline && <span className="hero__tagline-main">{fest.tagline}</span>}
            <span className="hero__date">{fest.datesLabel}</span>
            <span className="hero__tagline-sub">{fest.yearRoman}</span>
          </p>
        </div>
      </div>

      <div className="hero__ctas">
        <a
          className="btn ticket-btn"
          href="#act-ringmaster"
          onClick={(e) => {
            e.preventDefault()
            if (staticStage) scrollToTarget('#story')
            else goToScene(1)
          }}
        >
          Enter If You Dare
        </a>
        {!useFallback && !staticStage && <ExploreButton onWarm={warmWalk} />}
      </div>

      {/* the signs on the stage, for keyboards, screen readers, small screens and the no-WebGL stage */}
      <nav className={`hero__signs ${useFallback ? 'is-flat' : 'is-shadow'}`} aria-label="Signpost" data-no-drag>
        <span className="hero__count">{[countdown().big, countdown().small].filter(Boolean).join(' ')}</span>
        {(Object.keys(tickets) as TicketId[]).map((id) => (
          <button key={id} onClick={() => useApp.getState().openTicket(id)}>
            {tickets[id].sign}
          </button>
        ))}
      </nav>

      {!useFallback && (
        <div className={`hero__look ${hinted ? 'is-hinted' : ''}`} data-no-drag>
          {/* hidden until the visitor first drags, or tabs onto it */}
          <div className="hero__pad" role="group" aria-label="Look around the stage">
            <button className="pad-up" aria-label="Look up" onClick={() => nudge(0, -0.45)}>
              ▴
            </button>
            <button className="pad-left" aria-label="Look left" onClick={() => nudge(-0.45, 0)}>
              ◂
            </button>
            <button className="pad-right" aria-label="Look right" onClick={() => nudge(0.45, 0)}>
              ▸
            </button>
            <button className="pad-down" aria-label="Look down" onClick={() => nudge(0, 0.45)}>
              ▾
            </button>
          </div>
          <span className="hero__look-fine">Drag to explore · click the signs</span>
          <span className="hero__look-touch">Swipe sideways to explore</span>
        </div>
      )}
      <div className="hero__cue" aria-hidden>
        <span>Scroll to enter</span>
        <i />
      </div>
      </div>
      {!useFallback && walking && (
        <Suspense fallback={null}>
          <ExploreUI />
        </Suspense>
      )}
      {!staticStage && phase === 'ready' && (
        <nav className="hero__scenes" aria-label="Scenes" data-no-drag>
          <p className="hero__act-count" aria-live="polite">
            {SCENES[scene].act !== undefined ? `Act ${['I', 'II', 'III', 'IV'][SCENES[scene].act!]} of IV` : SCENES[scene].label}
          </p>
          <ol>
            {SCENES.map((sc, i) => (
              <li key={sc.id}>
                <button className={i === scene ? 'is-current' : ''} aria-current={i === scene ? 'step' : undefined} onClick={() => goToScene(i)}>
                  <span>{sc.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="hero__fade" aria-hidden />
      {!staticStage && (
        <a
          className="show-cta"
          ref={(el) => {
            stage.cta = el
            if (el) el.style.visibility = 'hidden'
          }}
          href={showCards.find((c) => c.cta)?.cta?.href ?? '/'}
          onClick={(e) => {
            // the card's printed button: an in-app page, opened through the curtain
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            void navigate(e.currentTarget.getAttribute('href') ?? '/')
          }}
          tabIndex={-1}
          aria-hidden
          data-no-drag
          onPointerEnter={() => setCtaHot(true)}
          onPointerLeave={() => setCtaHot(false)}
        />
      )}
      <ol className={`show-acts ${staticStage ? '' : 'sr-only'}`} aria-label="The big top's cards">
        {showCards.map((c, i) => (
          <li key={c.performer} className="show-acts__card">
            <p className="show-acts__rank" aria-hidden>
              {c.rank}
            </p>
            <h2>{c.title}</h2>
            <p className="show-acts__kind">{c.category}</p>
            <p>{c.description}</p>
            {c.cta && (
              <Link className="btn" to={c.cta.href} onFocus={() => !staticStage && scrollToShow(i)}>
                {c.cta.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
      {phase === 'intro' && (
        <button className="hero__skip" onClick={() => useApp.getState().requestSkip()}>
          Skip intro
        </button>
      )}
    </section>
  )
}
