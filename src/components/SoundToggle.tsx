import { useEffect, useState } from 'react'
import { SOUND_ENABLED, sound } from '../lib/sound'
import './sound.css'

/** Opt-in sound. Browsers only allow audio after a gesture, so this click is that gesture. */
export default function SoundToggle() {
  return SOUND_ENABLED ? <SoundToggleInner /> : null
}

function SoundToggleInner() {
  const [on, setOn] = useState(sound.on)
  // returning visitors who chose sound get a gentle reminder instead of autoplay
  const [hint, setHint] = useState(() => sound.preferred)

  useEffect(() => sound.subscribe(setOn), [])

  // the music box winds down as the visitor scrolls deeper (only while it plays; the page height is measured
  // on resize, not on every scroll, which would force a layout each frame)
  useEffect(() => {
    if (!on) return
    let max = 1
    const measure = () => (max = Math.max(1, document.documentElement.scrollHeight - innerHeight))
    const onScroll = () => sound.setDecay(scrollY / max)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(document.body)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      ro.disconnect()
      window.removeEventListener('scroll', onScroll)
    }
  }, [on])

  useEffect(() => {
    if (!hint) return
    const id = window.setTimeout(() => setHint(false), 6000)
    return () => window.clearTimeout(id)
  }, [hint])

  return (
    <button className={`sound ${on ? 'is-on' : ''} ${hint && !on ? 'is-hint' : ''}`} aria-pressed={on} onClick={() => sound.toggle()} data-cursor="hover">
      <span className="sound__bars" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="sound__label">{on ? 'Sound on' : 'Sound off'}</span>
    </button>
  )
}
