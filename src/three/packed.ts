import * as THREE from 'three'
import { PACKED_MODELS } from './packedList'

/**
 * The models in PACKED_MODELS are fetched as their gzipped copies (`<file>.gz`, written by the build) and unpacked by
 * the browser's own DecompressionStream: the bytes three receives are exactly the file's, so nothing drawn differs,
 * and ~2.1 MB less crosses the line on the landing. Every loader that fetches a model goes through three's
 * FileLoader (useGLTF, preloads, the campus kit), so the swap is made there, once, on import: this module is the
 * stage's first import, so it is in place before any model is asked for. Anything else, an older browser without
 * DecompressionStream, or a copy that fails to arrive or unpack, takes FileLoader's own path to the original file.
 * Off in dev, where the copies do not exist.
 */
const packed = new Set(PACKED_MODELS)
type Load = THREE.FileLoader['load']

if (!import.meta.env.DEV && typeof DecompressionStream === 'function' && !(THREE.FileLoader.prototype.load as Load & { packed?: true }).packed) {
  const load = THREE.FileLoader.prototype.load
  const inflight = new Map<string, Promise<ArrayBuffer>>()
  const unpack = (path: string, signal: AbortSignal) => {
    let p = inflight.get(path)
    if (!p) {
      p = fetch(`${path}.gz`, { credentials: 'same-origin', signal })
        .then((r) => {
          if (!r.ok || !r.body) throw new Error(`${path}.gz: ${r.status}`)
          return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        })
        .finally(() => inflight.delete(path))
      inflight.set(path, p)
    }
    return p
  }
  const swapped: Load & { packed?: true } = function (this: THREE.FileLoader, url, onLoad, onProgress, onError) {
    const full = this.manager.resolveURL((this.path ?? '') + (url ?? ''))
    let path = ''
    try {
      const u = new URL(full, location.href)
      if (u.origin === location.origin) path = u.pathname
    } catch {
      // not a URL this page can fetch as a packed copy
    }
    if (this.responseType !== 'arraybuffer' || !packed.has(path) || THREE.Cache.get(`file:${full}`) !== undefined) return load.call(this, url, onLoad, onProgress, onError)
    this.manager.itemStart(full)
    unpack(path, this.manager.abortController.signal).then(
      (buf) => {
        if (THREE.Cache.enabled) THREE.Cache.add(`file:${full}`, buf)
        onLoad?.(buf)
        this.manager.itemEnd(full)
      },
      (err) => {
        this.manager.itemEnd(full)
        // aborted with the rest (loads.ts): so is this; anything else, the original file instead
        if ((err as Error)?.name === 'AbortError') onError?.(err)
        else load.call(this, url, onLoad, onProgress, onError)
      },
    )
  }
  swapped.packed = true
  THREE.FileLoader.prototype.load = swapped
}
