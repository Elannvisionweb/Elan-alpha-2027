import { useExplore } from './store'
import './explore-button.css'

/** whether the walk can be offered at all */
export const canExplore = () => typeof window !== 'undefined'

/**
 * The way into the walk, on the landing. On its own, so the landing's bundle carries only this and the walk's store:
 * the walk itself (ExploreMode, its overlay ExploreUI and the boards' text, which pulls in every inner page's data)
 * loads when the show is up and idle, or when this is pointed at (`onWarm`).
 */
export function ExploreButton({ onWarm }: { onWarm: () => void }) {
  const enter = useExplore((s) => s.enter)
  if (!canExplore()) return null
  return (
    <button className="btn explore-btn" onPointerEnter={onWarm} onFocus={onWarm} onClick={enter}>
      Explore the Carnival
    </button>
  )
}
