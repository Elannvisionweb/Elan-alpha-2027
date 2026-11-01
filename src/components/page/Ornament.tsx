import './page.css'
import './content.css'

/** Antique divider: two tapering rules either side of a small eight-point star. */
export function Ornament({ className = '' }: { className?: string }) {
  return (
    <svg className={`ornament ${className}`} viewBox="0 0 240 20" aria-hidden>
      <path d="M0 10 H96 M144 10 H240" className="ornament__rule" />
      <path d="M86 10 C96 4 104 4 110 10 C104 16 96 16 86 10Z M154 10 C144 4 136 4 130 10 C136 16 144 16 154 10Z" className="ornament__leaf" />
      <path d="M120 2 L122.5 7.5 L128 10 L122.5 12.5 L120 18 L117.5 12.5 L112 10 L117.5 7.5Z" className="ornament__star" />
    </svg>
  )
}

/** Small "to be announced" stamp used wherever content is still a placeholder. */
export function Tba({ label = 'To be announced' }: { label?: string }) {
  return <span className="tba">{label}</span>
}

/** Section heading shared by all inner pages. */
export function SectionHead({ eyebrow, title, lede, align = 'left', id }: { eyebrow: string; title: string; lede?: string; align?: 'left' | 'center'; id?: string }) {
  return (
    <header className={`shead shead--${align}`}>
      <p className="eyebrow" data-reveal="up">
        {eyebrow}
      </p>
      <h2 id={id} className="shead__title display" data-reveal="chars">
        {title}
      </h2>
      {lede && (
        <p className="shead__lede" data-reveal="lines">
          {lede}
        </p>
      )}
    </header>
  )
}
