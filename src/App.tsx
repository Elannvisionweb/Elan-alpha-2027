import { Suspense, useEffect, useLayoutEffect } from 'react'
import Cursor from './components/Cursor'
import Footer from './components/Footer'
import Haunt from './components/Haunt'
import Nav from './components/Nav'
import { Recovery } from './components/Recovery'
import RouteCurtain from './components/page/RouteCurtain'
import { ROUTES } from './data/nav'
import { detectQuality, prefersReducedMotion } from './lib/device'
import { setPageHead } from './lib/head'
import { getLenis, initSmoothScroll, initVelocitySkew, ScrollTrigger, scrollToTarget } from './lib/motion'
import { usePath } from './lib/router'
import { NotFoundPage, PAGES, preloadPage } from './pages/routes'

if (typeof history !== 'undefined') history.scrollRestoration = 'manual'

function toTop(smooth: boolean) {
  const lenis = getLenis()
  if (lenis) lenis.scrollTo(0, smooth ? { duration: 1.4 } : { immediate: true, force: true })
  else window.scrollTo({ top: 0, behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto' })
}

/**
 * Rendered inside the page's Suspense boundary, so its effects run only once
 * the page itself has mounted: reset the scroll, set the title, re-measure.
 */
function PageMounted({ path }: { path: string }) {
  useLayoutEffect(() => {
    if (!window.location.hash) toTop(false)
  }, [path])

  useEffect(() => {
    const route = ROUTES.find((r) => r.path === path)
    setPageHead(
      route
        ? { title: route.title, description: route.description, path: route.path }
        : { title: 'Page not found · Elan & nVision', description: 'This page does not exist. Elan & nVision 2027, the techno-cultural fest of IIT Hyderabad.', path: null },
    )
    const stopSkew = initVelocitySkew()
    let hashTimer = 0
    if (window.location.hash) hashTimer = window.setTimeout(() => scrollToTarget(window.location.hash), 400)

    // inner pages: re-measure scroll triggers as images and fonts settle the layout.
    // (The home page measures once on its dark loading screen — see Loader.)
    let ro: ResizeObserver | undefined
    if (path !== '/') {
      ScrollTrigger.refresh()
      let t = 0
      ro = new ResizeObserver(() => {
        window.clearTimeout(t)
        t = window.setTimeout(() => ScrollTrigger.refresh(), 200)
      })
      ro.observe(document.getElementById('main')!)
    }
    return () => {
      stopSkew()
      ro?.disconnect()
      window.clearTimeout(hashTimer)
    }
  }, [path])
  return null
}

// the rendering tier, for CSS too: weak devices drop the full-screen blended layers. A browser that throws while
// probing (a locked-down WebView, a blocked WebGL) gets the light tier rather than a page that never starts
if (typeof document !== 'undefined') {
  let tier = 'low'
  try {
    tier = detectQuality()
  } catch {
    /* keep 'low' */
  }
  document.documentElement.dataset.quality = tier
}

export default function App() {
  const path = usePath()
  const Page = PAGES[path] ?? NotFoundPage

  useEffect(() => {
    const stopScroll = initSmoothScroll()
    const onTop = () => toTop(true)
    window.addEventListener('elan:top', onTop)
    return () => {
      window.removeEventListener('elan:top', onTop)
      stopScroll()
    }
  }, [])

  // the static boot backdrop in index.html is removed by the home loader;
  // any other page clears it straight away
  useEffect(() => {
    if (path === '/') return
    const boot = document.getElementById('boot')
    if (!boot) return
    boot.style.transition = 'opacity .5s'
    boot.style.opacity = '0'
    const t = window.setTimeout(() => boot.remove(), 520)
    return () => window.clearTimeout(t)
  }, [path])

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Nav />
      <main id="main" tabIndex={-1}>
        {/* always mounted (pinned scroll sections move DOM around it); dormant on the 3D home */}
        <Haunt active={path !== '/'} />
        {/* a page that fails to load or throws shows a reload card here, inside the site's frame, never a blank screen */}
        <Recovery page key={path}>
          <Suspense fallback={<div className="page-pending" aria-busy="true" />}>
            <Page key={path} />
            <PageMounted path={path} />
          </Suspense>
        </Recovery>
      </main>
      <Footer />
      <RouteCurtain prepare={preloadPage} />
      <div className="grain" aria-hidden />
      <Cursor />
    </>
  )
}
