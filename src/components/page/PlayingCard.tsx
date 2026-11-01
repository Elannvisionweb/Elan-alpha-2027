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

/** A person as a card from the ringmaster's hand. */
export default function PlayingCard({ name, role, suit = 0 }: { name: string; role: string; suit?: number }) {
  const s = SUITS[suit % SUITS.length]
  const red = s === '♥' || s === '♦'
  return (
    <article className={`pcard ${red ? 'is-red' : ''}`}>
      <span className="pcard__corner" aria-hidden>
        {initials(name)}
        <i>{s}</i>
      </span>
      <span className="pcard__suit" aria-hidden>
        {s}
      </span>
      <h3 className="pcard__name">{name}</h3>
      <p className="pcard__role">{role}</p>
      <span className="pcard__corner is-flip" aria-hidden>
        {initials(name)}
        <i>{s}</i>
      </span>
    </article>
  )
}
