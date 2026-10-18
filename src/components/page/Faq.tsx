import { useId, useState } from 'react'
import { isTba } from '../../data/fest'
import { Tba } from './Ornament'

/** Accessible accordion: one panel open at a time, keyboard-operable buttons. */
export default function Faq({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0)
  const id = useId()
  return (
    <ul className="faq" data-reveal="stagger">
      {items.map((it, i) => {
        const on = open === i
        return (
          <li key={it.q} className={`faq__item ${on ? 'is-open' : ''}`}>
            <h3>
              <button aria-expanded={on} aria-controls={`${id}-${i}`} id={`${id}-q${i}`} onClick={() => setOpen(on ? null : i)}>
                <span className="faq__no">{String(i + 1).padStart(2, '0')}</span>
                <span className="faq__q">{it.q}</span>
                <span className="faq__icon" aria-hidden />
              </button>
            </h3>
            <div className="faq__panel" id={`${id}-${i}`} role="region" aria-labelledby={`${id}-q${i}`}>
              <div className="faq__inner">{isTba(it.a) ? <Tba /> : <p>{it.a}</p>}</div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
