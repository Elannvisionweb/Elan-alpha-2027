import type { IconId } from '../data/pages/types'

/** Engraved-style line emblems, one per category, drawn for the poster cards. */
const PATHS: Record<IconId, React.ReactNode> = {
  music: (
    <>
      <path d="M40 66V22l30-8v44" />
      <ellipse cx="32" cy="66" rx="9" ry="7" />
      <ellipse cx="62" cy="58" rx="9" ry="7" />
      <path d="M40 30l30-8" />
    </>
  ),
  dance: (
    <>
      <circle cx="50" cy="20" r="6" />
      <path d="M50 27l-4 22 14 12M46 49l-12 16M50 32l18-8M50 34l-20 2" />
      <path d="M22 70c14-6 24 6 38 0s20-4 22 0" />
    </>
  ),
  theatre: (
    <>
      <path d="M18 22h30v20c0 12-7 20-15 20s-15-8-15-20z" />
      <path d="M26 34h4M38 34h4M27 48c4 4 8 4 12 0" />
      <path d="M52 32h30v20c0 12-7 20-15 20s-15-8-15-20z" />
      <path d="M60 44h4M72 44h4M61 62c4-4 8-4 12 0" />
    </>
  ),
  tech: (
    <>
      <circle cx="50" cy="45" r="12" />
      <path d="M50 18v8M50 64v8M23 45h8M69 45h8M31 26l6 6M63 58l6 6M69 26l-6 6M37 58l-6 6" />
      <circle cx="50" cy="45" r="22" />
    </>
  ),
  literary: (
    <>
      <path d="M20 26c10-4 20-4 30 2v42c-10-6-20-6-30-2z" />
      <path d="M80 26c-10-4-20-4-30 2v42c10-6 20-6 30-2z" />
      <path d="M58 16l14 30-6 2" />
    </>
  ),
  art: (
    <>
      <path d="M50 18c-18 0-32 12-32 28 0 12 10 16 18 14 6-2 8 4 6 8-2 6 4 10 10 10 16 0 30-14 30-32S68 18 50 18z" />
      <circle cx="36" cy="38" r="4" />
      <circle cx="52" cy="30" r="4" />
      <circle cx="66" cy="40" r="4" />
    </>
  ),
  gaming: (
    <>
      <path d="M30 34h40c8 0 14 8 14 20s-4 18-10 18c-8 0-10-10-24-10s-16 10-24 10c-6 0-10-6-10-18s6-20 14-20z" />
      <path d="M32 46v12M26 52h12" />
      <circle cx="64" cy="48" r="3" />
      <circle cx="72" cy="56" r="3" />
    </>
  ),
  comedy: (
    <>
      <circle cx="50" cy="46" r="26" />
      <circle cx="50" cy="48" r="6" />
      <path d="M38 38c2-3 6-3 8 0M54 38c2-3 6-3 8 0M36 58c8 10 20 10 28 0" />
    </>
  ),
  fashion: (
    <>
      <path d="M38 18l12 10 12-10 14 10-6 14-6-2v38H36V40l-6 2-6-14z" />
      <path d="M50 28v52" />
    </>
  ),
  camera: (
    <>
      <path d="M16 32h16l6-10h24l6 10h16v40H16z" />
      <circle cx="50" cy="52" r="13" />
      <circle cx="50" cy="52" r="5" />
      <path d="M72 41h5" />
    </>
  ),
  robot: (
    <>
      <rect x="28" y="28" width="44" height="34" rx="6" />
      <circle cx="40" cy="44" r="5" />
      <circle cx="60" cy="44" r="5" />
      <path d="M50 28V16M46 14h8M42 54h16M28 44h-8M72 44h8M36 62v12M64 62v12" />
    </>
  ),
  chip: (
    <>
      <rect x="30" y="25" width="40" height="40" rx="4" />
      <rect x="40" y="35" width="20" height="20" />
      <path d="M38 25v-9M50 25v-9M62 25v-9M38 65v9M50 65v9M62 65v9M30 33h-9M30 45h-9M30 57h-9M70 33h9M70 45h9M70 57h9" />
    </>
  ),
  telescope: (
    <>
      <path d="M22 50l44-22 6 12-44 22z" />
      <path d="M66 28l8-4 6 12-8 4" />
      <path d="M44 56l-12 24M48 56l12 24M46 56v24" />
      <path d="M20 18l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
    </>
  ),
}

export default function CategoryIcon({ id, className }: { id: IconId; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 90" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[id]}
    </svg>
  )
}
