import { lockScroll, scrollToTarget } from './motion'
import { navigate } from './router'
import { useScenes } from './scenes'
import { useApp } from './store'

/**
 * The nav's Home link: the home page's sections ("About the fest", the aftermovie...) without sitting through the
 * 3D landing again. The logo still opens the whole show. From another page it asks Home to skip the intro and the
 * scroll story and open already handed over (Home.tsx, Hero.tsx); on the home page it hands the page over now.
 */
let want = false
/** Home should open at "About the fest" (read once by Home and Hero, then cleared) */
export const wantsAbout = () => want
export const clearAbout = () => {
  want = false
}

/** hand the page back to normal scrolling and glide to "About the fest", once it has mounted (HomeBelow is lazy) */
export function releaseToAbout() {
  useScenes.setState({ released: true })
  const t0 = performance.now()
  const go = () => {
    const el = document.getElementById('about')
    // Home unlocks scrolling in its own effect, which runs after the hero's: make sure it is open before moving.
    // The request stands until then, so an early call (a stale 'ready' from the last visit) cannot use it up
    if (el) {
      want = false
      lockScroll(false)
      scrollToTarget(el, -10)
    } else if (performance.now() - t0 < 20000) requestAnimationFrame(go)
  }
  requestAnimationFrame(go)
}

export function goHomeAbout() {
  const onHome = window.location.pathname === '/'
  if (onHome && useApp.getState().phase === 'ready') return releaseToAbout()
  // still on the way in (loader or intro), or on another page: Home picks it up
  want = true
  if (onHome) useApp.getState().requestSkip()
  else void navigate('/')
}
