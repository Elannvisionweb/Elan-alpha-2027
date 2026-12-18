import { fest, TBA } from '../data/fest'

/** "18:00" → "6:00 PM" */
export function time12(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const hr = h % 12 || 12
  return `${hr}:${String(m).padStart(2, '0')} ${suffix}`
}

/** Missing times render as "To be announced". */
export function timeRange(start?: string, end?: string) {
  if (!start) return TBA
  if (!end) return time12(start)
  return start === end ? `${time12(start)} · overnight` : `${time12(start)} – ${time12(end)}`
}

export function dayLabel(day?: 1 | 2 | 3) {
  if (!day) return TBA
  const d = fest.days.find((x) => x.day === day)!
  return d.date === 'TBA' ? d.label : `${d.label} · ${d.date}`
}

/** Fill-in helper: shows the value, or "To be announced" when it is empty. */
export const orTba = (v?: string | null) => (v && v.trim() ? v : TBA)

/**
 * Sets an element's text in place: the text node it already has keeps its identity and only its characters change.
 * `textContent =` replaces the node, which is a change to the page's structure; with an `:has()` rule anywhere in the
 * styles, Chrome then restyles from the root down (~400 elements on Competitions), and a number rolling up did that
 * every frame. Changing a text node's data is not structural.
 */
export function setText(el: Element, text: string) {
  const t = el.firstChild
  if (t && t === el.lastChild && t.nodeType === Node.TEXT_NODE) {
    if ((t as Text).data !== text) (t as Text).data = text
  } else el.textContent = text
}
