import { useEffect, useRef, useState } from 'react'
import { fest } from '../data/fest'
import { prefersReducedMotion } from '../lib/device'
import { getLenis, gsap, scrollToTarget } from '../lib/motion'
import { useApp } from '../lib/store'
import { NAV_LINKS, ROUTES } from '../data/nav'
import { Link, usePath } from '../lib/router'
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
  const path = usePath()
  const root = useRef<HTMLElement>(null)
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  // on the home page the nav waits for the curtains to open; every other page shows it at once
  const visible = path !== '/' || phase === 'ready'

  useEffect(() => {
    if (!visible || !root.current) return
    const items = root.current.querySelectorAll('.nav__brand, .nav__links li, .sound, .nav__cta, .nav__burger')
    if (prefersReducedMotion()) {
      gsap.set(items, { autoAlpha: 1, y: 0 })
      return
    }
    gsap.fromTo(items, { autoAlpha: 0, y: -18 }, { autoAlpha: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.05, overwrite: true })
  }, [visible])

  // solid bar once the page has moved; a plain listener stays right however the page height changes
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 80)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('menu-open', open)
    if (open) getLenis()?.stop()
    else if (!document.documentElement.classList.contains('is-locked')) getLenis()?.start()
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // a route change always closes the menu
  const [menuPath, setMenuPath] = useState(path)
  if (menuPath !== path) {
    setMenuPath(path)
    setOpen(false)
  }

  const tickets = (e: React.MouseEvent) => {
    e.preventDefault()
    setOpen(false)
    scrollToTarget('#tickets')
  }
  const isCurrent = (to: string) => (path === to ? 'page' : undefined)

  return (
    <header ref={root} className={`nav ${scrolled ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
      <Link className="nav__brand" to="/" aria-label={`${fest.name} — home`} aria-current={isCurrent('/')}>
        <Emblem size={34} />
        <span className="nav__word">{fest.name}</span>
        <span className="nav__year">’{fest.year.slice(-2)}</span>
      </Link>
      <nav aria-label="Primary">
        <ul className="nav__links">
          {NAV_LINKS.map((l) => (
            <li key={l.path}>
              <Link to={l.path} aria-current={isCurrent(l.path)}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <SoundToggle />
      <a className="nav__cta btn btn--gold ticket-btn" href="#tickets" onClick={tickets}>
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
        <nav aria-label="Menu">
          <ul className="menu__links">
            {ROUTES.map((l, i) => (
              <li key={l.path} style={{ '--i': i } as React.CSSProperties}>
                <Link to={l.path} aria-current={isCurrent(l.path)} onClick={() => path === l.path && setOpen(false)}>
                  <span className="menu__no">{String(i + 1).padStart(2, '0')}</span>
                  {l.label}
                </Link>
              </li>
            ))}
            <li style={{ '--i': ROUTES.length } as React.CSSProperties}>
              <a className="btn btn--gold ticket-btn" href="#tickets" onClick={tickets}>
                Register
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  )
}
