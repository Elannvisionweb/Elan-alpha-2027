import * as THREE from 'three'
import { useApp } from '../lib/store'

/**
 * When every file the stage has asked for has arrived. Its models, textures and environment map all load through
 * three's default loading manager (useGLTF, useLoader's preloads, the bitmap and HDR loaders), from the moment this
 * chunk loads. The Loader mounts the stage behind the gate only once they are in: mounted earlier, React rendered the
 * whole world again each time one more file landed, and with the post stack running on an empty canvas the gate
 * dropped to ~6 fps on a 4x-throttled phone on fast 4G (its Enter button never settled; measured 2026-12-26). A
 * quiet moment (no file in flight for 250 ms) counts as in: a model's own textures start loading only after the
 * model has arrived and been read. Imported before any module that asks for a file (StageScene's first imports).
 */
const manager = THREE.DefaultLoadingManager
let pending = 0
let quiet = 0
const settle = () => {
  window.clearTimeout(quiet)
  if (pending > 0) return
  quiet = window.setTimeout(() => {
    if (pending === 0) useApp.getState().setStageFilesIn()
  }, 250)
}
const start = manager.itemStart.bind(manager)
const end = manager.itemEnd.bind(manager)
const failed = manager.itemError.bind(manager)
manager.itemStart = (url) => {
  pending++
  window.clearTimeout(quiet)
  start(url)
}
manager.itemEnd = (url) => {
  pending = Math.max(0, pending - 1)
  end(url)
  settle()
}
manager.itemError = (url) => {
  failed(url)
}

// The flat stage chosen after all (a line too slow for these files, measured once the loader's own were in:
// pages/homeLoad.ts): what this chunk has asked for so far stops downloading, and leaves the line to the page
const unsubscribe = useApp.subscribe((s) => {
  if (!s.lineSlow) return
  unsubscribe()
  manager.abort()
})

/**
 * A request for one of the site's own 3D files that fails on the network ("Failed to fetch": a mobile connection
 * dropping one request among ~150) is tried again, up to three times, before its loader is told. One failed texture
 * used to fail the whole stage, and the visit got the flat stage instead (reproduced on a 3 Mbps line, reported as
 * "sometimes, on some devices" 2026-12-27). The bytes are the same either way. Aborts (loads.ts above) and HTTP
 * errors are not retried.
 */
const RETRY = /^\/(assets|models|hdri|draco|campus-3d|fonts)\//
const waits = [400, 1200, 3000]
if (typeof window !== 'undefined' && !(window.fetch as typeof fetch & { retried?: true }).retried) {
  const plain = window.fetch.bind(window)
  const retrying = (async (input: RequestInfo | URL, init?: RequestInit) => {
    let path = ''
    try {
      const u = new URL(input instanceof Request ? input.url : String(input), location.href)
      if (u.origin === location.origin) path = u.pathname
    } catch {
      // not a URL this can judge: fetched once, as asked
    }
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    if (!RETRY.test(path) || method !== 'GET') return plain(input, init)
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined)
    for (let i = 0; ; i++) {
      try {
        // a Request's body is used up by a try: each try gets its own copy
        return await plain(input instanceof Request ? input.clone() : input, init)
      } catch (e) {
        if (signal?.aborted || (e as Error)?.name === 'AbortError' || i >= waits.length) throw e
        await new Promise((r) => setTimeout(r, waits[i]))
        if (signal?.aborted) throw e
      }
    }
  }) as typeof fetch & { retried?: true }
  retrying.retried = true
  window.fetch = retrying
}
