import { useEffect, useRef, useState } from 'react'
import { fest } from '../data/fest'
import { prefersReducedMotion } from '../lib/device'
import { getLenis, gsap, scrollToTarget, ScrollTrigger } from '../lib/motion'
import { useApp } from '../lib/store'
import { NAV_LINKS } from '../data/nav'
import SoundToggle from './SoundToggle'
import './nav.css'


export function Emblem({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="emblem">
      <circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".5" />
      <path d="M32 7l4.6 13.6L50 15l-5.6 13.4L57 32l-12.6 3.6L50 49l-13.4-5.6L32 57l-4.6-13.6L14 49l5.6-13.4L7 32l12.6-3.6L14 15l13.4 5.6z" fill="currentColor" />
      <circle cx="32" cy="32" r="8" fill="#b3262b" />
    </svg>
  )
}

export default function Nav() {
  const phase = useApp((s) => s.phase)
  const root = useRef<HTMLElement>(null)
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [current, setCurrent] = useState('')

  // revealed only once the curtains are open
  useEffect(() => {
    if (phase !== 'ready' || !root.current) return
    const items = root.current.querySelectorAll('.nav__brand, .nav__links li, .sound, .nav__cta, .nav__burger')
    if (prefersReducedMotion()) {
      gsap.set(items, { autoAlpha: 1, y: 0 })
      return
    }
    gsap.fromTo(items, { autoAlpha: 0, y: -18 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.05 })
  }, [phase])

  useEffect(() => {
    const st = ScrollTrigger.create({ start: 80, end: 'max', onToggle: (self) => setScrolled(self.isActive) })
    const sections = NAV_LINKS.map((l) =>
      ScrollTrigger.create({
        trigger: l.href,
        start: 'top 45%',
        end: 'bottom 45%',
        onToggle: (self) => self.isActive && setCurrent(l.href),
        onLeaveBack: () => l.href === '#story' && setCurrent(''),
      }),
    )
    return () => {
      st.kill()
      sections.forEach((s) => s.kill())
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('menu-open', open)
    if (open) getLenis()?.stop()
    else if (useApp.getState().phase === 'ready') getLenis()?.start()
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const go = (href: string) => (e: React.MouseEvent) => {
    e.preventDefault()
    setOpen(false)
    scrollToTarget(href)
  }

  return (
    <header ref={root} className={`nav ${scrolled ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
      <a className="nav__brand" href="#top" onClick={go('#top')} aria-label={`${fest.name} — back to top`}>
        <Emblem size={34} />
        <span className="nav__word">{fest.name}</span>
        <span className="nav__year">’{fest.year.slice(-2)}</span>
      </a>
      <nav aria-label="Primary">
        <ul className="nav__links">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} onClick={go(l.href)} aria-current={current === l.href ? 'true' : undefined}>
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <SoundToggle />
      <a className="nav__cta btn btn--gold ticket-btn" href="#tickets" onClick={go('#tickets')}>
        Register
      </a>
      <button className="nav__burger" aria-expanded={open} aria-controls="menu" onClick={() => setOpen((o) => !o)}>
        <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
        <i />
        <i />
      </button>

      <div id="menu" className="menu" hidden={!open}>
        <div className="menu__curtain menu__curtain--l" aria-hidden />
        <div className="menu__curtain menu__curtain--r" aria-hidden />
        <ul className="menu__links">
          {NAV_LINKS.map((l, i) => (
            <li key={l.href} style={{ '--i': i } as React.CSSProperties}>
              <a href={l.href} onClick={go(l.href)}>
                <span className="menu__no">{String(i + 1).padStart(2, '0')}</span>
                {l.label}
              </a>
            </li>
          ))}
          <li style={{ '--i': NAV_LINKS.length } as React.CSSProperties}>
            <a className="btn btn--gold ticket-btn" href="#tickets" onClick={go('#tickets')}>
              Register
            </a>
          </li>
        </ul>
      </div>
    </header>
  )
}
