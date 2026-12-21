import type { ReactNode } from 'react'
import type { EventIcon as IconId } from '../../data/pages/events'

/**
 * One line drawing per event, on a 64-unit grid, stroked in currentColor (gilt on
 * the stage, crimson on the cream stalls). Kept simple so they read at 40px and
 * draw themselves in (stroke-dashoffset) when a card arrives.
 */
const P: Record<IconId, ReactNode> = {
  nvisionx: (
    <>
      <path d="M32 8a16 16 0 0 0-9 29c2 2 3 4 3 7h12c0-3 1-5 3-7a16 16 0 0 0-9-29z" />
      <path d="M26 50h12M28 56h8M32 22v10l6 4" />
    </>
  ),
  prom: (
    <>
      <circle cx="32" cy="24" r="14" />
      <path d="M18 24h28M32 10c-6 8-6 20 0 28M32 10c6 8 6 20 0 28M22 14l20 20M42 14L22 34" />
      <path d="M32 38v8M20 56l12-6 12 6" />
    </>
  ),
  tron: (
    <>
      <circle cx="32" cy="12" r="5" />
      <path d="M32 18v18M32 24l-12-6M32 24l12-8M32 36l-10 18M32 36l12 16" />
      <path d="M8 58h48" />
    </>
  ),
  fireworks: (
    <>
      <path d="M32 30V6M32 30l17-17M32 30h24M32 30L15 13M32 30H8M32 30l12 12M32 30L20 42" />
      <circle cx="32" cy="30" r="3" />
      <path d="M32 46v12" />
    </>
  ),
  robo: (
    <>
      <rect x="18" y="16" width="28" height="22" rx="4" />
      <path d="M32 16V8M24 26h4M36 26h4M26 32h12M14 24v8M50 24v8M22 38v8h20v-8M24 46v10M40 46v10" />
    </>
  ),
  talk: (
    <>
      <rect x="25" y="6" width="14" height="24" rx="7" />
      <path d="M18 24a14 14 0 0 0 28 0M32 38v10M22 56h20M22 48h20" />
    </>
  ),
  movie: (
    <>
      <circle cx="22" cy="22" r="12" />
      <circle cx="44" cy="26" r="9" />
      <path d="M10 40h36v16H10zM46 44l10-5v18l-10-5" />
    </>
  ),
  premiere: (
    <>
      <path d="M32 6l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z" />
      <path d="M14 52h36M20 58h24" />
    </>
  ),
  photobooth: (
    <>
      <rect x="8" y="18" width="48" height="32" rx="4" />
      <circle cx="32" cy="34" r="9" />
      <path d="M22 18l4-8h12l4 8M46 26h4" />
    </>
  ),
  art: (
    <>
      <path d="M32 8C18 8 8 18 8 30c0 10 8 16 14 14 4-1 4 4 8 6 12 4 26-6 26-22C56 16 46 8 32 8z" />
      <circle cx="22" cy="24" r="3" />
      <circle cx="32" cy="18" r="3" />
      <circle cx="43" cy="24" r="3" />
    </>
  ),
  disco: (
    <>
      <path d="M12 38v-6a20 20 0 0 1 40 0v6" />
      <rect x="8" y="36" width="10" height="16" rx="3" />
      <rect x="46" y="36" width="10" height="16" rx="3" />
      <path d="M26 46l4-4 4 4 4-4" />
    </>
  ),
  rides: (
    <>
      <circle cx="32" cy="28" r="18" />
      <path d="M32 10v36M14 28h36M19 15l26 26M45 15L19 41" />
      <path d="M24 56l8-28 8 28M18 56h28" />
    </>
  ),
  karting: (
    <>
      <path d="M8 42h48M14 42l4-12h22l8 12M24 30l4-8h8" />
      <circle cx="18" cy="48" r="6" />
      <circle cx="46" cy="48" r="6" />
      <path d="M50 8v18M50 8h8v6h-8" />
    </>
  ),
  arcade: (
    <>
      <rect x="10" y="30" width="44" height="22" rx="6" />
      <path d="M22 36v10M17 41h10M32 30V16" />
      <circle cx="32" cy="12" r="5" />
      <circle cx="42" cy="38" r="2.5" />
      <circle cx="47" cy="44" r="2.5" />
    </>
  ),
  escape: (
    <>
      <rect x="14" y="28" width="36" height="28" rx="4" />
      <path d="M22 28v-8a10 10 0 0 1 20 0v8" />
      <circle cx="32" cy="40" r="4" />
      <path d="M32 44v6" />
    </>
  ),
  carsim: (
    <>
      <circle cx="32" cy="32" r="22" />
      <circle cx="32" cy="32" r="6" />
      <path d="M11 28h15M38 28h15M32 38v16" />
    </>
  ),
  zorb: (
    <>
      <circle cx="32" cy="32" r="24" />
      <circle cx="32" cy="24" r="4" />
      <path d="M32 28v12M32 32l-7 4M32 32l7-6M32 40l-6 8M32 40l6 8M14 18c4-5 9-8 14-9" />
    </>
  ),
  gel: (
    <>
      <path d="M8 26h36l6-6h6v10H44v4H28l-4 16h-8l2-16H8z" />
      <circle cx="54" cy="44" r="2.5" />
      <circle cx="46" cy="52" r="2" />
    </>
  ),
  foosball: (
    <>
      <path d="M6 20h52" />
      <circle cx="20" cy="14" r="4" />
      <circle cx="44" cy="14" r="4" />
      <path d="M20 20v18l-4 10M20 38l4 10M44 20v18l-4 10M44 38l4 10" />
      <circle cx="32" cy="52" r="4" />
    </>
  ),
  target: (
    <>
      <circle cx="32" cy="32" r="22" />
      <circle cx="32" cy="32" r="13" />
      <circle cx="32" cy="32" r="4" />
      <path d="M32 4v8M32 52v8M4 32h8M52 32h8" />
    </>
  ),
  vr: (
    <>
      <path d="M8 24h48v18H38l-6-6-6 6H8z" />
      <circle cx="20" cy="33" r="4" />
      <circle cx="44" cy="33" r="4" />
      <circle cx="18" cy="12" r="3" />
      <circle cx="30" cy="8" r="2" />
      <circle cx="48" cy="12" r="4" />
    </>
  ),
  artist: (
    <>
      <path d="M18 22h28v-8c0-3-2-6-6-6H24c-4 0-6 3-6 6zM12 22h40" />
      <path d="M20 32c0 10 5 20 12 20s12-10 12-20M26 36h2M36 36h2M27 44c3 2 7 2 10 0" />
    </>
  ),
  library: (
    <>
      <path d="M32 16c-6-4-14-6-22-6v36c8 0 16 2 22 6 6-4 14-6 22-6V10c-8 0-16 2-22 6zM32 16v36" />
    </>
  ),
  cause: (
    <>
      <path d="M32 50S10 38 10 22a11 11 0 0 1 22-3 11 11 0 0 1 22 3c0 16-22 28-22 28z" />
      <path d="M22 26h6l3-5 4 10 3-5h4" />
    </>
  ),
}

export default function EventIcon({ id, className = '' }: { id: IconId; className?: string }) {
  return (
    <svg className={`evicon ${className}`} viewBox="0 0 64 64" aria-hidden>
      {P[id]}
    </svg>
  )
}
