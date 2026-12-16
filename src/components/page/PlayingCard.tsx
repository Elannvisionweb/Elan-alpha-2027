import { useRef } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import './content.css'

const SUITS = ['♠', '♥', '♦', '♣']

const initials = (name: string) =>
  name
    .replace(/[^A-Za-z ]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()

/**
 * A person as a card from the ringmaster's hand.
 *
 * Structure (so a deal animation can flip it): .pcard > .pcard__tilt > .pcard__flip >
 * (.pcard__face | .pcard__back). Animate `.pcard__flip` rotateY 180 → 0 to turn it over.
 * The tilt layer follows the pointer and a foil glare slides across the face.
 * `--solid` (0..1, default 1) is how material the card is: at 0 it is a ghost of glass, its back a faint
 * outline and its face not there yet; tween it up while flipping and the face burns in from the medallion out.
 */
export default function PlayingCard({ name, role, suit = 0 }: { name: string; role: string; suit?: number }) {
  const s = SUITS[suit % SUITS.length]
  const red = s === '♥' || s === '♦'
  const tilt = useRef<HTMLDivElement>(null)
  const glare = useRef<HTMLSpanElement>(null)

  const move = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return
    const el = tilt.current
    const gl = glare.current
    if (!el || !gl) return
    const r = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width
    const py = (e.clientY - r.top) / r.height
    el.style.setProperty('--rx', `${((0.5 - py) * 14).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${((px - 0.5) * 18).toFixed(2)}deg`)
    // the sheen's own properties go on the sheen, so a move restyles one span and not the whole card face
    gl.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`)
    gl.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`)
  }
  const leave = () => {
    const el = tilt.current
    if (!el) return
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
  }

  return (
    <article className={`pcard ${red ? 'is-red' : ''}`} onPointerMove={move} onPointerLeave={leave} style={{ '--rx': '0deg', '--ry': '0deg' } as CSSProperties}>
      <div className="pcard__tilt" ref={tilt}>
        <div className="pcard__flip">
          <div className="pcard__face">
            <span className="pcard__corner" aria-hidden>
              {initials(name)}
              <i>{s}</i>
            </span>
            <span className="pcard__medal" aria-hidden>
              <b>{initials(name)}</b>
              <i>{s}</i>
            </span>
            <h3 className="pcard__name">{name}</h3>
            <span className="pcard__rule" aria-hidden>
              <u />✦<u />
            </span>
            <p className="pcard__role">{role}</p>
            <span className="pcard__corner is-flip" aria-hidden>
              {initials(name)}
              <i>{s}</i>
            </span>
            <span className="pcard__glare" aria-hidden ref={glare} />
          </div>
          <div className="pcard__back" aria-hidden>
            <span>E</span>
          </div>
          {/* the ring of light at the edge of the face as it materialises (see --solid in content.css) */}
          <span className="pcard__aura" aria-hidden />
        </div>
      </div>
    </article>
  )
}
