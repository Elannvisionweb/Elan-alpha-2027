import { useEffect, useState } from 'react'
import { sound } from '../lib/sound'
import './sound.css'

/** Opt-in sound. Browsers only allow audio after a gesture, so this click is that gesture. */
export default function SoundToggle() {
  const [on, setOn] = useState(sound.on)
  // returning visitors who chose sound get a gentle reminder instead of autoplay
  const [hint, setHint] = useState(() => sound.preferred)

  useEffect(() => sound.subscribe(setOn), [])

  // the music box winds down as the visitor scrolls deeper
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight
      sound.setDecay(max > 0 ? scrollY / max : 0)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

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
