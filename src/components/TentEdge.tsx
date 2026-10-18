/**
 * Big-top valance: alternating red / cream scallops with a gilt cord. Used to
 * stitch sections together the way a tent's edge hangs over its entrance.
 */
export default function TentEdge({ flip = false, className = '' }: { flip?: boolean; className?: string }) {
  const n = 24
  const w = 1200 / n
  return (
    <div className={`tent-edge ${flip ? 'tent-edge--flip' : ''} ${className}`} aria-hidden>
      <svg viewBox="0 0 1200 60" preserveAspectRatio="none">
        <rect width="1200" height="14" fill="#2a0306" />
        {Array.from({ length: n }, (_, i) => (
          <path key={i} d={`M${i * w} 12 h${w} v6 q${-w / 2} ${44} ${-w} 0 z`} fill={i % 2 ? '#857a66' : '#5c0a10'} />
        ))}
        <rect y="10" width="1200" height="3" fill="#6e5428" />
      </svg>
    </div>
  )
}
