import { useRef } from 'react'
import { prefersReducedMotion } from '../../lib/device'
import { gsap, useGSAP } from '../../lib/motion'

/** A paragraph whose words light up one after another as you scroll through it. */
export default function WordReveal({ text, className = '' }: { text: string; className?: string }) {
  const root = useRef<HTMLParagraphElement>(null)
  useGSAP(
    () => {
      if (prefersReducedMotion() || !root.current) return
      gsap.fromTo(
        root.current.querySelectorAll('span'),
        { opacity: 0.14 },
        { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top 82%', end: 'bottom 55%', scrub: 0.6 } },
      )
    },
    { scope: root },
  )
  return (
    <p ref={root} className={`wreveal ${className}`} aria-label={text}>
      {text.split(' ').map((w, i) => (
        <span key={i} aria-hidden>
          {w}{' '}
        </span>
      ))}
    </p>
  )
}
