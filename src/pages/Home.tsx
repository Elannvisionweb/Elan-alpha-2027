import { useEffect, useState } from 'react'
import DarkRoom from '../components/DarkRoom'
import Hero from '../components/Hero'
import Loader from '../components/Loader'
import Programme from '../components/Programme'
import Story, { Note } from '../components/Story'
import TicketDialog from '../components/TicketDialog'
import Watcher from '../components/Watcher'
import { preloadHero, type SceneImages } from '../lib/assets'
import { hasFastWebGL } from '../lib/device'
import { lockScroll } from '../lib/motion'
import { goToScene, useScenes } from '../lib/scenes'
import { useApp } from '../lib/store'

const webgl = typeof window !== 'undefined' && hasFastWebGL()

// The 3D chunk and the hero images are fetched once per visit — the first time
// the home page mounts (this module is itself lazy, so other pages never pay for it).
let preload: Promise<SceneImages> | null = null
function loadHero() {
  if (!preload) {
    const scene = webgl ? import('../three/StageScene') : null
    preload = preloadHero((p) => useApp.getState().setProgress(p), scene ? [{ label: '3D scene', task: scene }] : []).then(({ images, failures }) => {
      if (failures.length) console.warn('[ELAN] some hero assets failed to load and were replaced:', failures)
      useApp.getState().setLoaded()
      return images
    })
  }
  return preload
}

/** The only page with the 3D stage: loader → curtain intro → scroll story. */
export default function Home() {
  // a return visit (the loader already ran on this visit) skips the loader and replays the short intro
  const [returning] = useState(() => {
    const back = useApp.getState().loaded
    // back from another page: start out on the midway, not wherever the visitor left the show (the last act
    // or the "come back" board). Done before the hero mounts, so it never builds that scene's overlay state
    if (back) {
      goToScene(0, true)
      useScenes.setState({ released: false })
    }
    return back
  })
  const [images, setImages] = useState<SceneImages | null>(null)
  const phase = useApp((s) => s.phase)
  const sceneReady = useApp((s) => s.sceneReady)

  useEffect(() => {
    let alive = true
    if (returning) {
      // back from another page: the whole landing again, from the top and out on the midway, not wherever
      // the visitor left it (the last act, or the "come back" board)
      useApp.getState().rearm()
      window.scrollTo(0, 0)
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
  }, [phase])

  return (
    <>
      {!returning && <Loader />}
      <Hero images={images} webgl={webgl} />
      <Story />
      <Watcher />
      <DarkRoom />
      <Note />
      <Programme />
      <TicketDialog />
    </>
  )
}
