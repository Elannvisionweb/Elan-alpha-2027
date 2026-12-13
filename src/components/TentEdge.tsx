/**
 * Big-top valance: alternating canvas-A / unlit canvas-B scallops on a metal cord (palette roles). Used to
 * stitch sections together the way a tent's edge hangs over its entrance.
 */
export default function TentEdge({ flip = false, className = '' }: { flip?: boolean; className?: string }) {
  const n = 24
  const w = 1200 / n
  return (
    <div className={`tent-edge ${flip ? 'tent-edge--flip' : ''} ${className}`} aria-hidden>
      <svg viewBox="0 0 1200 60" preserveAspectRatio="none">
        <rect width="1200" height="14" style={{ fill: 'color-mix(in srgb, var(--p-curtain) 30%, var(--p-bg))' }} />
        {Array.from({ length: n }, (_, i) => (
          <path key={i} d={`M${i * w} 12 h${w} v6 q${-w / 2} ${44} ${-w} 0 z`} style={{ fill: i % 2 ? 'color-mix(in srgb, var(--p-canvas-b) 22%, var(--p-surface))' : 'var(--p-canvas-a)' }} />
        ))}
        <rect y="10" width="1200" height="3" style={{ fill: 'var(--p-metal)' }} />
      </svg>
    </div>
  )
}
