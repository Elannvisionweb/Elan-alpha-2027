import * as THREE from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

/*
 * Dev only: writes the live 3D world (landing, walkable game, inside the tent) out as one GLB, so it can be
 * opened in Blender (scripts/blender/environment/build_env_blend.py) and edited by hand.
 *
 * Much of the site is built in code with custom shaders, which glTF cannot carry. Each shader material is
 * swapped for a standard PBR one for the export only: its picture (the first texture among its uniforms) becomes
 * the base colour map, its colour uniform the base colour, and glows (additive, unlit) become emission. Every
 * object is tagged with where it lives (extras.zone: outside / inside / shared) and whether the site was hiding
 * it at that moment, and the live materials are put back afterwards.
 *
 *   await __elan.exportScene()   // then read __elan.exportBytes (an ArrayBuffer)
 */

type Saved = { o: THREE.Object3D; name: string; material?: THREE.Material | THREE.Material[]; geometry?: THREE.BufferGeometry; userData: Record<string, unknown> }

const STD_ATTR = ['position', 'normal', 'uv', 'uv1', 'color']

/** only the attributes glTF readers expect, each as long as the positions (custom per-instance data dropped) */
function cleanGeometry(g: THREE.BufferGeometry, cache: Map<THREE.BufferGeometry, THREE.BufferGeometry | null>) {
  if (cache.has(g)) return cache.get(g)!
  const pos = g.attributes.position
  if (!pos || pos.count === 0) {
    cache.set(g, null)
    return null
  }
  const n = new THREE.BufferGeometry()
  for (const k of STD_ATTR) {
    const a = g.attributes[k] as THREE.BufferAttribute | undefined
    if (!a || a.count !== pos.count || (a as unknown as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) continue
    if (k === 'color' && a.itemSize !== 3 && a.itemSize !== 4) continue
    n.setAttribute(k, a)
  }
  if (g.index) {
    let ok = true
    const ix = g.index.array
    for (let i = 0; i < ix.length; i++) if (ix[i] >= pos.count) { ok = false; break }
    if (!ok) { cache.set(g, null); return null }
    n.setIndex(g.index)
  }
  for (const gr of g.groups) n.addGroup(gr.start, gr.count, gr.materialIndex)
  n.morphAttributes = {}
  cache.set(g, n)
  return n
}

const TEX_KEY = /map|tex|albedo|diffuse|image|img|art|paint|^u[A-Z]?A$|base/i
const COL_KEY = /col|tint|base|paint|albedo|diffuse/i

function usableTex(t: unknown): t is THREE.Texture {
  const x = t as THREE.Texture
  if (!x?.isTexture || (x as THREE.CompressedTexture).isCompressedTexture || (x as THREE.VideoTexture).isVideoTexture) return false
  if ((x as THREE.Data3DTexture).isData3DTexture || (x as THREE.DataArrayTexture).isDataArrayTexture) return false
  if ((x as unknown as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) return false
  const img = x.image as { width?: number; height?: number } | null
  return !!img && (img.width ?? 0) > 0 && (img.height ?? 0) > 0
}

function strip(m: THREE.MeshStandardMaterial) {
  for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap', 'envMap', 'displacementMap'] as const) {
    if ((m as unknown as Record<string, unknown>)[k] && !usableTex((m as unknown as Record<string, unknown>)[k])) (m as unknown as Record<string, unknown>)[k] = null
  }
  return m
}

function convert(m: THREE.Material, cache: Map<THREE.Material, THREE.Material>): THREE.Material {
  const hit = cache.get(m)
  if (hit) return hit
  let out: THREE.Material
  const any = m as unknown as Record<string, unknown> & THREE.Material
  if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
    out = strip((m as THREE.MeshStandardMaterial).clone())
  } else if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
    const b = (m as THREE.MeshBasicMaterial).clone()
    if (b.map && !usableTex(b.map)) b.map = null
    if (b.alphaMap && !usableTex(b.alphaMap)) b.alphaMap = null
    b.envMap = null
    out = b
  } else if ((m as THREE.ShaderMaterial).isShaderMaterial) {
    const u = (m as THREE.ShaderMaterial).uniforms ?? {}
    const keys = Object.keys(u)
    const texKey = keys.find((k) => TEX_KEY.test(k) && usableTex(u[k]?.value)) ?? keys.find((k) => usableTex(u[k]?.value))
    const colKey = keys.find((k) => COL_KEY.test(k) && (u[k]?.value as THREE.Color)?.isColor) ?? keys.find((k) => (u[k]?.value as THREE.Color)?.isColor && !/fog|amb|dir|pt|light|moon|sky|fest/i.test(k))
    const map = texKey ? (u[texKey].value as THREE.Texture) : null
    const col = colKey ? (u[colKey].value as THREE.Color).clone() : new THREE.Color(map ? 0xffffff : 0x808080)
    const glow = m.blending === THREE.AdditiveBlending || (m.transparent && !m.depthWrite)
    const s = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest })
    if (glow) {
      s.color.set(0x000000)
      s.emissive.copy(col)
      s.emissiveMap = map
      s.emissiveIntensity = 1
    } else {
      s.color.copy(col)
      s.map = map
    }
    out = s
  } else if ((m as THREE.LineBasicMaterial).isLineBasicMaterial || (m as THREE.PointsMaterial).isPointsMaterial || (m as THREE.SpriteMaterial).isSpriteMaterial) {
    const b = new THREE.MeshBasicMaterial({ color: (any.color as THREE.Color)?.clone() ?? new THREE.Color(1, 1, 1), transparent: m.transparent, opacity: m.opacity })
    if (usableTex(any.map)) b.map = any.map as THREE.Texture
    out = b
  } else {
    // lambert, phong, toon, matcap, physical-like others
    const s = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest })
    if ((any.color as THREE.Color)?.isColor) s.color.copy(any.color as THREE.Color)
    if ((any.emissive as THREE.Color)?.isColor) s.emissive.copy(any.emissive as THREE.Color)
    for (const k of ['map', 'emissiveMap', 'normalMap', 'aoMap', 'alphaMap'] as const) if (usableTex(any[k])) (s as unknown as Record<string, unknown>)[k] = any[k]
    out = s
  }
  out.name = m.name || ((m as THREE.ShaderMaterial).isShaderMaterial ? 'web_shader' : m.type)
  // glows (added light: halos, bulbs' bloom cards, beams, flares) are rebuilt as additive emission in Blender
  const additive = m.blending === THREE.AdditiveBlending || (m.transparent && !m.depthWrite && (m as THREE.ShaderMaterial).isShaderMaterial)
  out.userData = { webGlow: additive || undefined, webShader: (m as THREE.ShaderMaterial).isShaderMaterial || undefined, webType: m.type }
  if (additive && (out as THREE.MeshBasicMaterial).isMeshBasicMaterial) out.transparent = true
  cache.set(m, out)
  return out
}

function zoneOf(o: THREE.Object3D) {
  const inside = o.layers.isEnabled(1)
  const outside = o.layers.isEnabled(2)
  return inside && !outside ? 'inside' : outside && !inside ? 'outside' : 'shared'
}

/** the path of names from the root, for grouping in Blender */
function path(o: THREE.Object3D) {
  const p: string[] = []
  for (let x: THREE.Object3D | null = o; x && !(x as THREE.Scene).isScene; x = x.parent) p.unshift(x.name || x.type)
  return p.join('/')
}

export async function exportScene(scene: THREE.Scene, opts: { skip?: (o: THREE.Object3D) => boolean; compOf?: WeakMap<THREE.Object3D, string> } = {}) {
  scene.updateMatrixWorld(true)
  const saved: Saved[] = []
  const cache = new Map<THREE.Material, THREE.Material>()
  const geos = new Map<THREE.BufferGeometry, THREE.BufferGeometry | null>()
  const roots: THREE.Object3D[] = []
  const skipped: string[] = []
  // top-level objects, skipping cameras, the walker (exported from its own GLB) and anything the caller rules out
  const skip = (o: THREE.Object3D) =>
    (o as THREE.Camera).isCamera || (o as THREE.SkinnedMesh).isSkinnedMesh || o.userData?.exportSkip === true || !!opts.skip?.(o)
  for (const c of scene.children) if (!skip(c)) roots.push(c)
  const parked: { o: THREE.Object3D; parent: THREE.Object3D }[] = []
  scene.traverse((o) => {
    if (o === scene) return
    if (skip(o) && o.parent && o.parent !== scene) {
      parked.push({ o, parent: o.parent })
      skipped.push(path(o))
      return
    }
    const s: Saved = { o, userData: o.userData, name: o.name }
    const comp = opts.compOf?.get(o)
    if (comp) {
      const leaf = comp.split('>').pop()
      if (!o.name) o.name = `${leaf}_${o.type}`
    }
    o.userData = {
      webComp: comp,
      zone: zoneOf(o),
      webHidden: !o.visible || undefined,
      webPath: path(o),
      webType: o.type,
    }
    const mesh = o as THREE.Mesh
    if (mesh.geometry && (mesh.isMesh || (o as THREE.Line).isLine || (o as THREE.Points).isPoints)) {
      s.geometry = mesh.geometry
      const g = cleanGeometry(mesh.geometry, geos)
      if (g) mesh.geometry = g
      else {
        // nothing a glTF reader could draw: leave it out
        parked.push({ o, parent: o.parent! })
        skipped.push(path(o) + ' (geometry)')
        saved.push(s)
        return
      }
    }
    if (mesh.material) {
      s.material = mesh.material
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => convert(m, cache)) : convert(mesh.material, cache)
    }
    saved.push(s)
  })
  for (const { o } of parked) if (o.parent) o.removeFromParent()
  try {
    const bytes = await new GLTFExporter().parseAsync(roots, { binary: true, onlyVisible: false, maxTextureSize: 2048, includeCustomExtensions: false })
    return { bytes: bytes as ArrayBuffer, materials: cache.size, roots: roots.length, skipped }
  } finally {
    for (const s of saved) {
      s.o.userData = s.userData
      s.o.name = s.name
      if (s.material) (s.o as THREE.Mesh).material = s.material
      if (s.geometry) (s.o as THREE.Mesh).geometry = s.geometry
    }
    for (const g of geos.values()) g?.dispose()
    for (const { o, parent } of parked) parent.add(o)
    for (const m of cache.values()) if (!saved.some((s) => s.material === m)) m.dispose()
  }
}

/**
 * The React component each three.js object was made by ("World>Zone>BigTop>Pole"), read off the fiber trees the
 * capture script collects through a stand-in devtools hook (scripts/blender/environment-capture.mjs).
 */
function componentMap() {
  const map = new WeakMap<THREE.Object3D, string>()
  const roots = (window as unknown as { __elanFiberRoots?: Set<{ current: Fiber }> }).__elanFiberRoots
  if (!roots) return map
  type Fiber = { tag: number; type: unknown; stateNode: unknown; child: Fiber | null; sibling: Fiber | null }
  const nameOf = (f: Fiber) => {
    const t = f.type as { displayName?: string; name?: string; render?: { name?: string }; type?: { name?: string } } | string | null
    if (!t || typeof t === 'string') return null
    const n = t.displayName || t.name || t.render?.name || t.type?.name
    return n && /^[A-Z]/.test(n) && !/^(Suspense|Fragment|Provider|Consumer|Context|Canvas|ErrorBoundary|Bvh|StrictMode)/.test(n) ? n : null
  }
  const walk = (f: Fiber | null, stack: string[]) => {
    for (let x = f; x; x = x.sibling) {
      const n = nameOf(x)
      const st = n && stack[stack.length - 1] !== n ? [...stack, n] : stack
      const obj = (x.stateNode as { object?: THREE.Object3D } | null)?.object
      if (obj?.isObject3D && !map.has(obj) && st.length) map.set(obj, st.join('>'))
      walk(x.child, st)
    }
  }
  for (const r of roots) walk(r.current, [])
  // objects made inside a component without JSX (loaded models, built groups) take their nearest tagged parent's
  const scene = (window as unknown as { __elan?: { r3f?: { scene: THREE.Scene } } }).__elan?.r3f?.scene
  scene?.traverse((o) => {
    if (!map.has(o) && o.parent && map.has(o.parent)) map.set(o, map.get(o.parent)!)
  })
  return map
}

if (typeof window !== 'undefined') {
  const w = window as unknown as { __elan?: Record<string, unknown> }
  const elan = (w.__elan ??= {})
  elan.exportScene = async () => {
    const r3f = elan.r3f as { scene: THREE.Scene; setFrameloop?: (f: 'always' | 'never' | 'demand') => void; frameloop?: string } | undefined
    if (!r3f) throw new Error('scene not ready')
    const compOf = componentMap()
    // hold the frame loop: the export swaps materials and geometry for a moment
    const loop = (r3f as unknown as { frameloop: 'always' | 'never' | 'demand' }).frameloop ?? 'always'
    r3f.setFrameloop?.('never')
    let r
    try {
      r = await exportScene(r3f.scene, { compOf })
    } finally {
      r3f.setFrameloop?.(loop)
    }
    elan.exportBytes = r.bytes
    return { size: r.bytes.byteLength, materials: r.materials, roots: r.roots, skipped: r.skipped }
  }
  elan.enterExplore = async () => (await import('../explore/store')).useExplore.getState().enter()
}
