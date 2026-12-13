/**
 * Colour roles. Every colour in the project (3D looks, canvas-painted textures, CSS) comes from one of these,
 * so a whole palette swaps in one place. Pick one for review with `?palette=<id>`; the CSS side follows through
 * `<html data-palette="<id>">` (set by the inline script in index.html and again here).
 *
 *   bg / surface      the dark: page, fog base, panels and raised surfaces
 *   curtain           velvet: the house curtain and the route curtain
 *   canvasA / canvasB the tent's two stripe colours, banner grounds
 *   signal            the main accent: active states, key lines, the follow-spot's edge
 *   hot               the rare loud accent (≤ 3% of a frame): primary CTA, red-suit pips
 *   interact          hover, focus ring, a second bulb colour
 *   poison            a very rare extra accent for one act world
 *   fill              moon/fill light, rims, secondary text
 *   lightCore / Halo  bulbs, follow-spot, flames (replaces tungsten amber)
 *   text              headings and body text
 *   metal             trim, tassels, frames, card edge foil (replaces brass and gold)
 */
export interface Palette {
  id: PaletteId
  name: string
  bg: string
  surface: string
  curtain: string
  canvasA: string
  canvasB: string
  signal: string
  /** a second signal for palettes that pair two (Jewel Box: amethyst + emerald); else = signal */
  signal2: string
  hot: string
  interact: string
  poison: string
  fill: string
  lightCore: string
  lightHalo: string
  /** bulb halo per festoon string (Jewel Box colours each string; others repeat lightHalo) */
  halos: string[]
  text: string
  metal: string
  /** the four acts' colour worlds: Ringmaster, Clown, Jester, Magician */
  acts: ActWorld[]
}

export interface ActWorld {
  /** the key accent: rim, under-light, practicals */
  key: string
  /** the second accent: haze and fog tint */
  second: string
}

export type PaletteId = 'violet' | 'poison' | 'sapphire' | 'jewel' | 'midway'

type Base = Omit<Palette, 'acts' | 'signal2' | 'halos'> & Partial<Pick<Palette, 'signal2' | 'halos'>>

/** §3.3: (I) signal + fill, (II) interact + hot, (III) poison + signal, (IV) interact + poison */
function finish(b: Base): Palette {
  const signal2 = b.signal2 ?? b.signal
  return {
    ...b,
    signal2,
    halos: b.halos ?? [b.lightHalo, b.lightHalo, b.lightHalo, b.lightHalo],
    acts: [
      { key: b.signal, second: b.fill },
      { key: b.interact, second: b.hot },
      { key: b.poison, second: signal2 },
      { key: b.interact, second: b.poison },
    ],
  }
}

export const PALETTES: Record<PaletteId, Palette> = {
  // A: the user's example. Deep violet dusk, spectral and cold.
  violet: finish({
    id: 'violet',
    name: 'A · Violet Night',
    bg: '#07040d',
    surface: '#1c0f2e',
    curtain: '#4b1f7a',
    canvasA: '#4b1f7a',
    canvasB: '#d9cfe6',
    signal: '#7a2cff',
    hot: '#ff3ec8',
    interact: '#2ee6d6',
    poison: '#a6ff4d',
    fill: '#c9d4ff',
    lightCore: '#f6f0ff',
    lightHalo: '#b48cff',
    text: '#eee7f6',
    metal: '#9a93ae',
  }),
  // B: toxic teal and absinthe, a circus gone sick
  poison: finish({
    id: 'poison',
    name: 'B · Poison Carnival',
    bg: '#030d0c',
    surface: '#0a2420',
    curtain: '#0e5048',
    canvasA: '#0e5048',
    canvasB: '#d8e6da',
    signal: '#2ee6b0',
    hot: '#e040fb',
    interact: '#a6ff4d',
    poison: '#b48cff',
    fill: '#bfffe8',
    lightCore: '#effff6',
    lightHalo: '#5cffc0',
    text: '#e6f2ea',
    metal: '#5e8c80',
  }),
  // C: moonlit indigo and ice, elegant and eerie
  sapphire: finish({
    id: 'sapphire',
    name: 'C · Midnight Sapphire',
    bg: '#04060f',
    surface: '#0f1733',
    curtain: '#1d2a6b',
    canvasA: '#1d2a6b',
    canvasB: '#d6def2',
    signal: '#4c7dff',
    hot: '#ff5fa2',
    interact: '#7ff0ff',
    poison: '#b48cff',
    fill: '#c9d8ff',
    lightCore: '#f2f7ff',
    lightHalo: '#7fb0ff',
    text: '#e8eefa',
    metal: '#a9b4c8',
  }),
  // D: many jewels on near-black, each act a different gem
  jewel: finish({
    id: 'jewel',
    name: 'D · Jewel Box',
    bg: '#050407',
    surface: '#15101c',
    curtain: '#3a1460',
    canvasA: '#3a1460',
    canvasB: '#0e4d44',
    signal: '#7a2cff',
    signal2: '#1fd1a0',
    hot: '#ff3ec8',
    interact: '#2ec8ff',
    poison: '#a6ff4d',
    fill: '#d0d6ff',
    lightCore: '#fff6ff',
    lightHalo: '#b48cff',
    halos: ['#b48cff', '#5cffc0', '#7fd8ff', '#ff8ce0'],
    text: '#f0eaf4',
    metal: '#8e8aa0',
  }),
  // the pass-3 colours (candy blood, tungsten, brass), kept only for before/after comparison
  midway: finish({
    id: 'midway',
    name: 'Before · Midnight Midway',
    bg: '#040306',
    surface: '#140b1c',
    curtain: '#6a0a16',
    canvasA: '#a3121f',
    canvasB: '#cfc4b0',
    signal: '#c3101f',
    hot: '#c3101f',
    interact: '#8cff3f',
    poison: '#5cffb0',
    fill: '#9db8ff',
    lightCore: '#fff0dc',
    lightHalo: '#ffb45a',
    text: '#ece4d4',
    metal: '#6e5a34',
  }),
}

export const DEFAULT_PALETTE: PaletteId = 'midway'

function pick(): Palette {
  if (typeof location === 'undefined') return PALETTES[DEFAULT_PALETTE]
  const q = new URLSearchParams(location.search).get('palette') as PaletteId | null
  const fromHtml = typeof document !== 'undefined' ? (document.documentElement.dataset.palette as PaletteId | undefined) : undefined
  return PALETTES[(q && PALETTES[q] ? q : fromHtml && PALETTES[fromHtml] ? fromHtml : DEFAULT_PALETTE) as PaletteId]
}

/** The active palette. */
export const PAL = pick()
if (typeof document !== 'undefined') document.documentElement.dataset.palette = PAL.id

/* ── colour helpers for canvas art and shaders (sRGB hex in, CSS strings out) ── */

export function rgbOf(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** `rgba()` of a role with an alpha */
export function rgba(hex: string, a: number) {
  const [r, g, b] = rgbOf(hex)
  return `rgba(${r},${g},${b},${a})`
}

/** Mix two hex colours (t = 0 → a, 1 → b), returns hex */
export function mix(a: string, b: string, t: number) {
  const x = rgbOf(a)
  const y = rgbOf(b)
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

/** Darken (k < 1) or lighten towards white (k > 1) */
export function shade(hex: string, k: number) {
  return k <= 1 ? mix('#000000', hex, k) : mix(hex, '#ffffff', Math.min(1, k - 1))
}
