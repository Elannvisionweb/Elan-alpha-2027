import { useEffect, useRef, useState } from 'react'
import { fest, hasRegistration } from '../data/fest'
import { prefersReducedMotion } from '../lib/device'
import { getLenis, gsap, scrollToTarget } from '../lib/motion'
import { useApp } from '../lib/store'
import { NAV_LINKS, ROUTES } from '../data/nav'
import { goHomeAbout } from '../lib/homeJump'
import { Link, usePath } from '../lib/router'
import SoundToggle from './SoundToggle'
import './nav.css'

/** The fest's logo (design-refs/hero-2027/logo.jpg, cut out). */
export function Logo({ height = 46 }: { height?: number }) {
  return <img className="logo" src="/assets/design/logo.webp" alt="" width={Math.round((height * 324) / 158)} height={height} style={{ height }} />
}

export default function Nav() {
  const phase = useApp((s) => s.phase)
  const path = usePath()
  const root = useRef<HTMLElement>(null)
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  // on the home page the nav waits for the curtains to open; every other page shows it at once
  const visible = path !== '/' || phase === 'ready'

  const items = () => root.current?.querySelectorAll('.nav__brand, .nav__links li, .sound, .nav__cta, .nav__burger') ?? []
  // The items' start state, set at mount (they are hidden by CSS until the reveal, so nothing shows). GSAP's first
  // touch of each element parses its transform and writes inline style before reading the next, a forced style
  // recalc per item: ~14 of them, 130-270 ms on a 4x-throttled phone. Done here it lands under the loader; done at
  // the reveal (as a staggered fromTo did) it landed as the curtains opened, the stage's first moving seconds.
  useEffect(() => {
    if (!prefersReducedMotion()) gsap.set(items(), { autoAlpha: 0, y: -18 })
  }, [])

  useEffect(() => {
    if (!visible || !root.current) return
    if (prefersReducedMotion()) {
      gsap.set(items(), { autoAlpha: 1, y: 0 })
      return
    }
    gsap.to(items(), { autoAlpha: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.05, overwrite: true })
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
  /* with registration live the Register art goes straight to it; until then it scrolls to the Box Office */
  const regOpen = hasRegistration(fest.registrationUrl)
  const reg = regOpen
    ? { href: fest.registrationUrl, target: '_blank', rel: 'noopener noreferrer', onClick: () => setOpen(false) }
    : { href: '#tickets', onClick: tickets }
  const isCurrent = (to: string) => (path === to ? 'page' : undefined)
  const homeClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    setOpen(false)
    goHomeAbout()
  }

  return (
    <header ref={root} className={`nav ${scrolled ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
      <Link className="nav__brand" to="/" aria-label={`${fest.name} — home`} aria-current={isCurrent('/')}>
        <Logo />
      </Link>
      <nav aria-label="Primary">
        <ul className="nav__links">
          {/* Home: the home page's sections, skipping the 3D landing (the logo still opens the whole show) */}
          <li>
            <a href="/#about" onClick={homeClick}>
              Home
            </a>
          </li>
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
<a className="nav__cta reg-art" {...reg}>
        <img src="/assets/ui/register.webp" alt={regOpen ? 'Register: registrations are open (opens in a new tab)' : 'Register'} width={738} height={233} />
        {regOpen && (
          <span className="reg-open" aria-hidden>
            Registrations open
          </span>
        )}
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
                <Link
                  to={l.path}
                  aria-current={isCurrent(l.path)}
                  onClick={(e) => {
                    if (l.path === '/') return homeClick(e)
                    if (path === l.path) setOpen(false)
                  }}
                >
                  {l.label}
                </Link>
              </li>
            ))}
            <li style={{ '--i': ROUTES.length } as React.CSSProperties}>
              <a className="reg-art" {...reg}>
                <img src="/assets/ui/register.webp" alt={regOpen ? 'Register: registrations are open (opens in a new tab)' : 'Register'} width={738} height={233} />
              </a>
              {regOpen && <p className="menu__reg-note">Registrations are open</p>}
            </li>
          </ul>
        </nav>
      </div>
    </header>
  )
}
