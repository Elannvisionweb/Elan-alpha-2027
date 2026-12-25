import { lazy, Suspense, useEffect, useState } from 'react'
import Hero from '../components/Hero'
import Loader from '../components/Loader'
import type { SceneImages } from '../lib/assets'
import { lockScroll } from '../lib/motion'
import { wantsAbout } from '../lib/homeJump'
import { goToScene, LAST, useScenes } from '../lib/scenes'
import { stage, useApp } from '../lib/store'
import { loadHero, webgl } from './homeLoad'

/**
 * Whether Home has been shown before on this visit. Not "the assets are loaded": main.tsx starts loading them before
 * this page has mounted, and on a slow line they finish first, which made a first visit look like a return and skip
 * the loader (no gate, the boot backdrop left up).
 */
let shownBefore = false

/** the sections under the stage (HomeBelow.tsx): fetched while the intro plays, mounted when the show is handed over */
const loadBelow = () => import('./HomeBelow')
const HomeBelow = lazy(loadBelow)

/** The only page with the 3D stage: loader → curtain intro → scroll story. */
export default function Home() {
  // a return visit (the loader already ran on this visit) skips the loader and replays the short intro
  const [returning] = useState(() => {
    const back = shownBefore
    // back from another page: start out on the midway, not wherever the visitor left the show (the last act
    // or the "come back" board). Done before the hero mounts, so it never builds that scene's overlay state
    if (back) {
      // the nav's Home link: the show is already over, the page handed over below it (Hero: releaseToAbout)
      goToScene(wantsAbout() ? LAST : 0, true)
      useScenes.setState({ released: false })
    }
    return back
  })
  const [images, setImages] = useState<SceneImages | null>(null)
  const phase = useApp((s) => s.phase)
  const sceneReady = useApp((s) => s.sceneReady)

  useEffect(() => {
    // set on mount, not in the state initialiser above (StrictMode runs initialisers twice in development)
    shownBefore = true
    let alive = true
    // the nav's Home link on a first visit: no gate, straight through the loader (the intro is skipped: Hero)
    if (!returning && wantsAbout()) useApp.getState().requestSkip()
    if (returning) {
      // back from another page: the whole landing again, from the top and out on the midway, not wherever
      // the visitor left it (the last act, or the "come back" board)
      useApp.getState().rearm()
      window.scrollTo(0, 0)
      // the nav's Home link: nothing to watch up here, so hand the page over now, curtain open, rather than wait for
      // the 3D stage to be rebuilt; it finishes above while the visitor reads "About the fest" (Hero: releaseToAbout)
      if (wantsAbout()) {
        Object.assign(stage, { curtain: 1, lights: 1, seamSpot: 0, curtainPress: 0, camIntro: 1, dust: 0.6, signDrop: 1, interactive: true })
        useApp.getState().setPhase('ready')
      }
    }
    lockScroll(true)
    loadHero().then((imgs) => alive && setImages(imgs))
    return () => {
      alive = false
      lockScroll(false)
    }
  }, [returning])

  useEffect(() => {
    // read the live store: on the first pass `sceneReady` is still the previous visit's (rearm has just cleared it)
    const app = useApp.getState()
    if (returning && sceneReady && app.sceneReady && app.phase === 'loading') app.setPhase('intro')
  }, [returning, sceneReady])

  useEffect(() => {
    if (phase === 'ready') lockScroll(false)
    else if (phase === 'intro') void loadBelow()
  }, [phase])

  return (
    <>
      {!returning && <Loader />}
      <Hero images={images} webgl={webgl} />
      {/* scrolling stays locked until the show is handed over (phase 'ready'), so nothing below is reachable before */}
      {phase === 'ready' && (
        <Suspense fallback={null}>
          <HomeBelow />
        </Suspense>
      )}
    </>
  )
}
