import type { CSSProperties } from 'react'
import CategoryIcon from '../../components/CategoryIcon'
import type { Competition } from '../../data/pages/competitions'
import type { Stage } from './model'

const seedOf = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)

/**
 * The competition's picture: its real photo when the team has one, otherwise an
 * editorial poster drawn from its category (a blackletter initial, the category's
 * line emblem, a print-dot texture), varied per competition so no two match.
 * Pure CSS and one small SVG: nothing to download.
 */
export default function Poster({ c, stage, eager = false, sizes, className = '' }: { c?: Competition; stage: Stage; eager?: boolean; sizes?: string; className?: string }) {
  const image = c ? c.image : stage.image
  if (image)
    return (
      <div className={`poster${image.w / image.h > 2 ? ' poster--wide' : ''} ${className}`} style={image.w / image.h > 2 ? ({ '--src': `url(${image.src})` } as CSSProperties) : undefined}>
        <img src={image.src} alt={image.alt} width={image.w} height={image.h} style={image.pos ? { objectPosition: image.pos } : undefined} sizes={sizes} loading={eager ? 'eager' : 'lazy'} decoding="async" fetchPriority={eager ? 'high' : 'auto'} draggable={false} />
      </div>
    )
  const h = seedOf(c?.id ?? stage.id)
  const style = {
    '--px': `${18 + (h % 64)}%`,
    '--py': `${12 + ((h >> 4) % 56)}%`,
    '--ang': `${(h >> 7) % 180}deg`,
    '--rot': `${((h >> 9) % 34) - 17}deg`,
  } as CSSProperties
  const word = c ? c.title : stage.short
  return (
    <div className={`poster poster--art ${className}`} style={style} aria-hidden>
      <span className="poster__dots" />
      <span className="poster__initial">{word.charAt(0)}</span>
      <CategoryIcon id={stage.icon} className="poster__glyph" />
      <span className="poster__type">{c ? c.type : stage.arena.label}</span>
    </div>
  )
}
