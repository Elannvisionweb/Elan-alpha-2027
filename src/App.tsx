import { useEffect, useState } from 'react'
import Footer from './components/Footer'
import Hero from './components/Hero'
import Loader from './components/Loader'
import Nav from './components/Nav'
import Company from './components/Company'
import Cursor from './components/Cursor'
import DarkRoom from './components/DarkRoom'
import Story, { Note } from './components/Story'
import Watcher from './components/Watcher'
import { preloadHero, type SceneImages } from './lib/assets'
import { hasWebGL } from './lib/device'
import { initSmoothScroll, initVelocitySkew, lockScroll } from './lib/motion'
import { useApp } from './lib/store'

// Start fetching the 3D chunk immediately, in parallel with images and fonts.
const webgl = typeof window !== 'undefined' && hasWebGL()
const sceneModule = webgl ? import('./three/StageScene') : null

export default function App() {
  const [images, setImages] = useState<SceneImages | null>(null)
  const phase = useApp((s) => s.phase)

  useEffect(() => {
    const stopScroll = initSmoothScroll()
    const stopSkew = initVelocitySkew()
    return () => {
      stopSkew()
      stopScroll()
    }
  }, [])

  useEffect(() => {
    let alive = true
    lockScroll(true)
    preloadHero((p) => alive && useApp.getState().setProgress(p), sceneModule ? [{ label: '3D scene', task: sceneModule }] : []).then(({ images, failures }) => {
      if (!alive) return
      if (failures.length) console.warn('[ELAN] some hero assets failed to load and were replaced:', failures)
      setImages(images)
      useApp.getState().setLoaded()
    })
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (phase !== 'ready') return
    lockScroll(false)
  }, [phase])

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Loader />
      <Nav />
      <main id="main">
        <Hero images={images} webgl={webgl} />
        <Story />
        <Watcher />
        <Company />
        <DarkRoom />
        <Note />
      </main>
      <Footer />
      <div className="grain" aria-hidden />
      <Cursor />
    </>
  )
}
