import { useEffect, useState } from 'react'
import Company from '../components/Company'
import DarkRoom from '../components/DarkRoom'
import Hero from '../components/Hero'
import Loader from '../components/Loader'
import Programme from '../components/Programme'
import Story, { Note } from '../components/Story'
import TicketDialog from '../components/TicketDialog'
import Watcher from '../components/Watcher'
import { preloadHero, type SceneImages } from '../lib/assets'
import { hasWebGL } from '../lib/device'
import { lockScroll } from '../lib/motion'
import { useApp } from '../lib/store'

const webgl = typeof window !== 'undefined' && hasWebGL()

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
  const [returning] = useState(() => useApp.getState().loaded)
  const [images, setImages] = useState<SceneImages | null>(null)
  const phase = useApp((s) => s.phase)
  const sceneReady = useApp((s) => s.sceneReady)

  useEffect(() => {
    let alive = true
    if (returning) useApp.getState().rearm()
    lockScroll(true)
    loadHero().then((imgs) => alive && setImages(imgs))
    return () => {
      alive = false
      lockScroll(false)
    }
  }, [returning])

  useEffect(() => {
    if (returning && sceneReady && useApp.getState().phase === 'loading') useApp.getState().setPhase('intro')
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
      <Company />
      <DarkRoom />
      <Note />
      <Programme />
      <TicketDialog />
    </>
  )
}
