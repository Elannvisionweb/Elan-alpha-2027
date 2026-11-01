import { useSyncExternalStore } from 'react'

/** Live result of a media query, for layouts that differ in behaviour, not just in CSS. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia(query)
      m.addEventListener('change', notify)
      return () => m.removeEventListener('change', notify)
    },
    () => window.matchMedia(query).matches,
  )
}
