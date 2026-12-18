import { useRef } from 'react'
import { prefersReducedMotion } from '../../lib/device'
import { gsap, useGSAP } from '../../lib/motion'
import { setText } from '../../lib/format'

/** "50,000+" → 50000, "+"; "1.2M+" → 1.2, "M+" */
function parse(value: string) {
  const m = value.match(/^([\d,.]+)(.*)$/)
  if (!m) return null
  return { to: Number(m[1].replace(/,/g, '')), suffix: m[2], decimals: m[1].split('.')[1]?.length ?? 0 }
}

/** Rolls a number up to its value the first time it scrolls into view. */
export function countUp(el: HTMLElement, value: string, locale = 'en-US', prefix = '') {
  const p = parse(value)
  if (!p || prefersReducedMotion()) return
  const n = { v: 0 }
  const write = () => {
    setText(el, prefix + n.v.toLocaleString(locale, { minimumFractionDigits: p.decimals, maximumFractionDigits: p.decimals }) + p.suffix)
  }
  write()
  gsap.to(n, {
    v: p.to,
    duration: 2.1,
    ease: 'power3.out',
    onUpdate: write,
    onComplete: () => setText(el, prefix + value),
    scrollTrigger: { trigger: el, start: 'top 88%', once: true },
  })
}

/** The fest's headline numbers on a row of little marquee arches. */
export default function Stats({ items }: { items: { value: string; label: string; detail?: string }[] }) {
  const root = useRef<HTMLDListElement>(null)
  useGSAP(
    () => {
      root.current?.querySelectorAll<HTMLElement>('.stat__value').forEach((el) => countUp(el, el.dataset.value ?? ''))
    },
    { scope: root },
  )
  return (
    <dl className="stats" ref={root} data-reveal="stagger">
      {items.map((s) => (
        <div key={s.label} className="stat">
          <dd className="stat__value display" data-value={s.value}>
            {s.value}
          </dd>
          <dt>{s.label}</dt>
          {s.detail && <dd className="stat__detail">{s.detail}</dd>}
        </div>
      ))}
    </dl>
  )
}
