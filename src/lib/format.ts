import { fest } from '../data/fest'

/** "18:00" → "6:00 PM" */
export function time12(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const hr = h % 12 || 12
  return `${hr}:${String(m).padStart(2, '0')} ${suffix}`
}

export function timeRange(start: string, end: string) {
  return start === end ? `${time12(start)} · overnight` : `${time12(start)} – ${time12(end)}`
}

export function dayLabel(day: 1 | 2 | 3) {
  const d = fest.days.find((x) => x.day === day)!
  return d.date === 'TBA' ? d.label : `${d.label} · ${d.date}`
}
