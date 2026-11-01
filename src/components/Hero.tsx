import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { fest } from '../data/fest'
import { tickets, type TicketId } from '../data/pages/home'
import { countdown } from '../lib/countdown'
import type { SceneImages } from '../lib/assets'
import { detectQuality, introSeen, markIntroSeen, prefersReducedMotion } from '../lib/device'
import { gsap, scrollToTarget, useGSAP } from '../lib/motion'
import { emit, lastInteraction, stage, useApp } from '../lib/store'
import HeroFallback from './HeroFallback'
import './hero.css'

const StageScene = lazy(() => import('../three/StageScene'))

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


export default function Hero({ images, webgl }: { images: SceneImages | null; webgl: boolean }) {
  const root = useRef<HTMLElement>(null)
  const titleOuter = useRef<HTMLDivElement>(null)
  const titleInner = useRef<HTMLDivElement>(null)
  const tlRef = useRef<gsap.core.Timeline | null>(null)
  const [failed, setFailed] = useState(!webgl)
  const [active, setActive] = useState(true)
  const [quality] = useState(detectQuality)
  const [hinted, setHinted] = useState(false)
  const phase = useApp((s) => s.phase)
  const loaded = useApp((s) => s.loaded)
  const sceneReady = useApp((s) => s.sceneReady)
  const skip = useApp((s) => s.skipRequested)

  const useFallback = failed || !webgl

  // fallback stage is "ready" as soon as it mounts
  useEffect(() => {
    if (useFallback && loaded) useApp.getState().setSceneReady()
  }, [useFallback, loaded])

  // watchdog: if the GPU never produces a frame, switch to the fallback stage.
  // Only time the page is actually visible counts — background tabs get no frames,
  // and they must not come back to the fallback stage.
  useEffect(() => {
    if (!loaded || sceneReady || useFallback) return
    let waited = 0
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') waited += 500
      if (waited >= 12000) setFailed(true)
    }, 500)
    return () => window.clearInterval(id)
  }, [loaded, sceneReady, useFallback])

  // pause rendering when the hero is off-screen
  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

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
      const kicker = q('.hero__kicker')
      const banner = q('.hero__banner')
      const tagline = q('.hero__tagline > *')
      const ctas = q('.hero__ctas > *')
      const announce = q('.hero__announce > *')

      if (prefersReducedMotion()) {
        Object.assign(stage, { curtain: 1, lights: 1, seamSpot: 0, camIntro: 1, dust: 0.6, signDrop: 1, candles: 1 })
        gsap.fromTo(q('.hero__title, .hero__ctas'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5, onComplete: finish })
        return
      }

      const short = introSeen() || useApp.getState().skipRequested
      const D = short ? 2.6 : 3.6
      const tl = gsap.timeline({ onComplete: finish, defaults: { ease: 'power3.out' } })
      tlRef.current = tl
      gsap.set(banner, { clipPath: 'inset(0% 50% 0% 50%)' })
      gsap.set([kicker, tagline, ctas], { autoAlpha: 0, y: 24 })
      gsap.set(q('.hero__title, .hero__ctas'), { autoAlpha: 1 })

      tl.call(() => emit('spot'), [], 0)
      if (!short) {
        // Phase 2 — the spot finds the closed curtain while the camera creeps forward
        tl.to(stage, { seamSpot: 1, duration: 1.6, ease: 'sine.inOut' }, 0)
          .to(stage, { camIntro: 0.12, duration: 3.6, ease: 'sine.inOut' }, 0)
          .fromTo(announce, { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, stagger: 0.3, duration: 1.2, ease: 'sine.out' }, 0.5)
          .to(announce, { autoAlpha: 0, y: -10, duration: 0.7, stagger: 0.08, ease: 'sine.in' }, '+=0.5')
      } else {
        tl.to(stage, { seamSpot: 0.7, duration: 0.6, ease: 'sine.inOut' }, 0)
      }
      // Phase 3 — the grand reveal
      tl.addLabel('open', '-=0.2')
        .call(() => emit('curtain'), [], 'open')
        .to(stage, { curtain: 1, duration: D, ease: 'power3.inOut' }, 'open')
        .to(stage, { seamSpot: 0, duration: 1.6, ease: 'sine.inOut' }, `open+=${D * 0.25}`)
        .to(stage, { lights: 1, duration: D * 0.9, ease: 'sine.inOut' }, 'open+=0.3')
        .to(stage, { camIntro: 1, duration: D + 1.2, ease: 'sine.inOut' }, 'open')
        .to(stage, { dust: 1, duration: 2.2, ease: 'power1.in' }, `open+=${D * 0.35}`)
        // candles catch one after another in the dark
        .to(stage, { candles: 1, duration: 2.6, ease: 'none' }, `open+=${D * 0.3}`)
        .addLabel('title', `open+=${D * 0.55}`)
        // the marquee is lowered from the fly on its chains and its bulbs sputter on
        .to(stage, { signDrop: 1, duration: 2.4, ease: 'back.out(1.15)' }, 'title')
        .to(kicker, { autoAlpha: 1, y: 0, duration: 0.9 }, 'title+=1.2')
        .to(banner, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1, ease: 'power3.inOut' }, 'title+=1.35')
        .to(tagline, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.1 }, 'title+=1.6')
        .to(ctas, { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.1 }, 'title+=1.75')
      if (short) tl.timeScale(1.15)
    },
    { scope: root, dependencies: [phase] },
  )

  // skip: fast-forward whatever is playing
  useEffect(() => {
    if (!skip || !tlRef.current || phase !== 'intro') return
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

  /* ───────────── scroll-out: the curtains close again and we push into the seam ───────────── */
  // Created at mount (not after the intro) so the one ScrollTrigger.refresh() on the
  // black loading screen already accounts for this pin.
  useGSAP(
    () => {
      const reduce = prefersReducedMotion()
      const q = gsap.utils.selector(root)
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
    },
    { scope: root },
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
    const map: Record<string, [number, number]> = { ArrowLeft: [-0.35, 0], ArrowRight: [0.35, 0], ArrowUp: [0, -0.35], ArrowDown: [0, 0.35] }
    const m = map[e.key]
    if (!m) return
    e.preventDefault()
    nudge(...m)
  }

  return (
    <section id="top" ref={root} className={`hero ${phase === 'ready' ? 'is-ready' : ''}`} aria-label={`${fest.name} ${fest.year} — ${fest.theme}`}>
      <div className="hero__stage" tabIndex={phase === 'ready' && !useFallback ? 0 : -1} role="application" aria-label="3D circus stage. Drag, or use the arrow keys, to look around." onKeyDown={onStageKey}>
        {useFallback ? (
          <HeroFallback />
        ) : (
          images && (
            <SceneBoundary onError={() => setFailed(true)}>
              <Suspense fallback={null}>
                <StageScene quality={quality} images={images} active={active} onReady={() => useApp.getState().setSceneReady()} onContextLost={() => setFailed(true)} />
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

      <div className="hero__title" ref={titleOuter}>
        <div className="hero__title-inner" ref={titleInner}>
          <h1 className="sr-only">
            {fest.name} {fest.year} — {fest.theme}
          </h1>
          <p className="hero__kicker">Ladies · Gentlemen · Lost Souls</p>
          <div className="hero__banner">
            <span>{fest.theme}</span>
          </div>
          <div className="hero__tagline">
            <span className="hero__tagline-main">{fest.tagline}</span>
            <span className="hero__date">{fest.datesLabel}</span>
            <span className="hero__tagline-sub">{fest.yearRoman}</span>
          </div>
        </div>
      </div>

      <div className="hero__ctas">
        <a
          className="btn ticket-btn"
          href="#story"
          onClick={(e) => {
            e.preventDefault()
            scrollToTarget('#story')
          }}
        >
          Enter If You Dare
        </a>
        <a
          className="btn btn--ghost"
          href="#tickets"
          onClick={(e) => {
            e.preventDefault()
            scrollToTarget('#tickets')
          }}
        >
          Get Tickets
        </a>
      </div>

      {/* the signs on the stage, for keyboards, screen readers, small screens and the no-WebGL stage */}
      <nav className={`hero__signs ${useFallback ? 'is-flat' : ''}`} aria-label="Signpost" data-no-drag>
        <span className="hero__count">{[countdown().big, countdown().small].filter(Boolean).join(' ')}</span>
        {(Object.keys(tickets) as TicketId[]).map((id) => (
          <button key={id} onClick={() => useApp.getState().openTicket(id)}>
            {tickets[id].sign}
          </button>
        ))}
      </nav>

      {!useFallback && (
        <div className={`hero__look ${hinted ? 'is-hinted' : ''}`} data-no-drag>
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
      <div className="hero__fade" aria-hidden />
      {phase === 'intro' && (
        <button className="hero__skip" onClick={() => useApp.getState().requestSkip()}>
          Skip intro
        </button>
      )}
    </section>
  )
}
