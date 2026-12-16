// @ts-nocheck — ported untyped from the ELAN beta campus map (JS); see src/campus/README.md
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { mix, PAL } from '../../lib/palette'

/**
 * Detailed campus model exported from Blender (OpenStreetMap footprints, landmarks modelled from photos).
 *
 * public/campus-3d/manifest.json lists Draco .gltf chunks sharing one folder of WebP textures (tex/):
 *   first    - ground + vertex-coloured overview massing: what the first view needs
 *   sector   - building detail per 500 m sector, streamed by camera distance (with hysteresis + disposal)
 *   deferred - furniture and trees, loaded after the first view (skipped on the low tier)
 * The model is in the map frame (x = east, z = -north, 1 unit = 1 m). It is purely visual: picking and
 * highlighting happen on the data-driven building overlays in CampusScene.
 *
 * Only the fest-night look exists, so windows, lamps and signs are given their night glow once, on load.
 */
const BASE = '/campus-3d'

// Desktop streams every sector right after the first view (nearest first) and keeps them; the low tier
// loads by distance to save memory.
const UNLOAD_K = 1.4
const _dir = new THREE.Vector3()

function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose()
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
    for (const m of mats) {
      for (const v of Object.values(m)) if (v && v.isTexture) v.dispose()
      m.dispose()
    }
  })
}

// fest night: warm light only (the palette's light roles): lit windows, curtain glass, lamps and signs
const NIGHT_GLOW = {
  W_M_Glass_Blue: [PAL.lightHalo, 0.9],
  W_M_Glass_Curtain_Blue: [mix(PAL.lightHalo, PAL.lightCore, 0.35), 0.7],
  W_M_Glass_Green: [PAL.lightCore, 0.55],
  W_M_Lamp_Emissive: [PAL.lightCore, 3.5],
  W_M_Sign_Letters: [PAL.lightCore, 1.6],
}
// not every room is lit: a per-fragment hash on a ~3 m world grid dims some windows
const WINDOW_MATS = new Set(['W_M_Glass_Blue', 'W_M_Glass_Curtain_Blue', 'W_M_Glass_Green'])

// world-space noise breaks up the dry-grass ground with soil and scrub patches: pure shader, no geometry
const SPLAT_GLSL = `
varying vec3 vSplatPos;
float sp_h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float sp_n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sp_h(i), sp_h(i + vec2(1, 0)), u.x), mix(sp_h(i + vec2(0, 1)), sp_h(i + vec2(1, 1)), u.x), u.y); }
float sp_fbm(vec2 p){ float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++){ s += a * sp_n(p); p *= 2.03; a *= 0.5; } return s; }
`
function withWorldPos(sh) {
  sh.vertexShader = `varying vec3 vSplatPos;
${sh.vertexShader.replace(
  '#include <worldpos_vertex>',
  `#include <worldpos_vertex>
  vSplatPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
)}`
}
function addGroundSplat(m) {
  if (m.userData.splat) return
  m.userData.splat = true
  m.onBeforeCompile = (sh) => {
    withWorldPos(sh)
    sh.fragmentShader =
      SPLAT_GLSL +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      {
        vec2 q = vSplatPos.xz;
        float soil = smoothstep(0.58, 0.72, sp_fbm(q / 210.0));
        float scrub = smoothstep(0.6, 0.74, sp_fbm(q / 85.0 + 31.0)) * (1.0 - soil);
        float drift = sp_fbm(q / 600.0 + 7.0) - 0.5;
        diffuseColor.rgb *= 1.0 + drift * 0.16;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.14, 0.96, 0.82), soil * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.74, 0.84, 0.66), scrub * 0.8);
      }`,
      )
  }
  m.customProgramCacheKey = () => 'ground-splat-v1'
  m.needsUpdate = true
}
function addWindowVariation(m) {
  if (m.userData.winvar) return
  m.userData.winvar = true
  m.onBeforeCompile = (sh) => {
    withWorldPos(sh)
    sh.fragmentShader =
      SPLAT_GLSL +
      sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      {
        vec3 cell = floor(vSplatPos / vec3(3.2, 3.6, 3.2));
        float r = sp_h(cell.xz + cell.y * 17.13);
        totalEmissiveRadiance *= r < 0.32 ? 0.08 : (0.65 + 0.7 * r);
      }`,
      )
  }
  m.customProgramCacheKey = () => 'window-var-v1'
  m.needsUpdate = true
}

function prepare(c, scene, shadows) {
  scene.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = shadows && c.role !== 'ground'
    o.receiveShadow = shadows && (c.role === 'ground' || c.role === 'buildings' || c.role === 'overview')
    o.raycast = () => {} // visual only; picking happens on the data overlays
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue
      if (m.name === 'W_M_Grass_Dry') addGroundSplat(m)
      else if (WINDOW_MATS.has(m.name)) addWindowVariation(m)
      const glow = NIGHT_GLOW[m.name]
      if (glow) {
        m.emissive.set(glow[0])
        m.emissiveIntensity = glow[1]
      }
    }
  })
}

export default function CampusModel({ settings, lowPower, shadows, onStatus }) {
  const { invalidate, camera } = useThree()
  const [chunks, setChunks] = useState([])
  const stream = useRef(null)

  useEffect(() => {
    let cancelled = false
    const loaded = new Map()
    let draco = null
    // chunks share tex/*.webp: fetch each image once while the map is open, and give the memory back after
    const prevCache = THREE.Cache.enabled
    THREE.Cache.enabled = true
    const publish = () => !cancelled && setChunks([...loaded.values()])

    ;(async () => {
      let manifest
      try {
        const res = await fetch(`${BASE}/manifest.json`)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        manifest = await res.json()
      } catch {
        onStatus?.({ state: 'absent', progress: 0, roles: new Set() })
        return
      }
      if (cancelled) return
      const first = manifest.chunks.filter((c) => (c.load ?? 'first') === 'first')
      const deferred = lowPower ? [] : manifest.chunks.filter((c) => c.load === 'deferred')
      const sectors = manifest.chunks.filter((c) => c.load === 'sector')
      const total = first.reduce((s, c) => s + (c.bytes || 1), 0)
      const done = new Map()
      const report = (state, extra = {}) =>
        onStatus?.({
          state,
          progress: Math.min(1, [...done.values()].reduce((s, v) => s + v, 0) / total),
          // the overview massing stands in for the buildings until sector detail streams in, so the
          // data overlays switch to their invisible picking ("ghost") mode straight away
          roles: new Set([...loaded.values()].flatMap((c) => (c.role === 'overview' ? ['overview', 'buildings'] : [c.role]))),
          ...extra,
        })
      report('loading')

      // WebAssembly is the decoder's default wherever it exists (setDecoderConfig is deprecated, gone in three r194)
      draco = new DRACOLoader().setDecoderPath(manifest.dracoDecoderPath || '/draco/')
      const loader = new GLTFLoader().setDRACOLoader(draco)
      const load = (c, track) =>
        new Promise((resolve, reject) =>
          loader.load(
            `${BASE}/${c.file}`,
            (gltf) => {
              done.set(c.file, c.bytes || 1)
              prepare(c, gltf.scene, shadows)
              resolve({ ...c, scene: gltf.scene })
            },
            (ev) => {
              if (track && ev.total) {
                done.set(c.file, (ev.loaded / ev.total) * (c.bytes || 1))
                if (!cancelled) report('loading')
              }
            },
            reject,
          ),
        )

      const results = await Promise.allSettled(first.map((c) => load(c, true)))
      if (cancelled) {
        results.forEach((r) => r.status === 'fulfilled' && disposeTree(r.value.scene))
        return
      }
      for (const r of results) if (r.status === 'fulfilled') loaded.set(r.value.file, r.value)
      publish()
      const failed = results.filter((r) => r.status === 'rejected')
      if (!loaded.size) {
        report('error', { message: String(failed[0]?.reason?.message ?? failed[0]?.reason ?? 'load failed') })
        return
      }
      report('ready', { modelHeights: manifest.modelHeights || null })
      invalidate()

      stream.current = {
        load,
        loadM: lowPower ? 600 : Infinity,
        sectors: sectors.map((c) => ({ chunk: c, state: 'idle' })),
        add: (c) => {
          loaded.set(c.file, c)
          publish()
          invalidate()
        },
        remove: (file) => {
          const c = loaded.get(file)
          if (c) disposeTree(c.scene)
          loaded.delete(file)
          publish()
          invalidate()
        },
        cancelled: () => cancelled,
      }
      invalidate() // the streamer runs on frames: ask for one now
      for (const c of deferred) {
        try {
          const r = await load(c, false)
          if (cancelled) return disposeTree(r.scene)
          loaded.set(r.file, r)
          publish()
          invalidate()
        } catch (e) {
          console.warn(`[campus-3d] ${c.file} failed`, e)
        }
      }
    })()

    return () => {
      cancelled = true
      stream.current = null
      for (const c of loaded.values()) disposeTree(c.scene)
      draco?.dispose()
      THREE.Cache.clear()
      THREE.Cache.enabled = prevCache
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lowPower, shadows])

  // Sector streamer: checked 4x a second while frames run, nearest first, at most three requests in flight.
  const tick = useRef(0)
  useFrame((_, dt) => {
    const st = stream.current
    if (!st) return
    if ((tick.current += dt) < 0.25) {
      // the canvas renders on demand: keep frames coming only while sectors are still due or in flight
      if (st.busy) invalidate()
      return
    }
    tick.current = 0
    // distance is measured from the ground point the camera looks at (aerial views sit ~2 km back)
    camera.getWorldDirection(_dir)
    const t = _dir.y < -0.05 ? Math.min(-camera.position.y / _dir.y, 4000) : 300
    const px = camera.position.x + _dir.x * t
    const pz = camera.position.z + _dir.z * t
    let inflight = st.sectors.filter((s) => s.state === 'loading').length
    const order = st.sectors.map((s) => ({ s, d: Math.hypot(px - s.chunk.center[0], pz - s.chunk.center[1]) - s.chunk.radius })).sort((a, b) => a.d - b.d)
    for (const { s, d } of order) {
      if (s.state === 'idle' && d < st.loadM && inflight < 3) {
        s.state = 'loading'
        inflight++
        st.load(s.chunk, false).then(
          (r) => {
            if (st.cancelled() || s.state !== 'loading') return disposeTree(r.scene)
            s.state = 'ready'
            st.add(r)
          },
          () => {
            s.state = 'failed'
          },
        )
      } else if (s.state === 'ready' && d > st.loadM * UNLOAD_K) {
        s.state = 'idle'
        st.remove(s.chunk.file)
      } else if (s.state === 'loading' && d > st.loadM * UNLOAD_K) {
        s.state = 'idle' // result is disposed on arrival
      }
    }
    st.busy = order.some(({ s, d }) => s.state === 'loading' || (s.state === 'idle' && d < st.loadM))
    if (st.busy) invalidate()
  })

  // a sector's overview massing is hidden while that sector's detail is shown
  const detailedSectors = useMemo(() => new Set(chunks.filter((c) => c.role === 'buildings').map((c) => c.sector)), [chunks])
  useEffect(() => {
    for (const c of chunks) if (c.role === 'overview') c.scene.visible = !detailedSectors.has(c.sector)
    invalidate()
  }, [chunks, detailedSectors, invalidate])

  // settings.model: map frame -> model frame similarity (identity for the generated model)
  const transform = useMemo(() => {
    const m = settings?.model ?? {}
    return { rotationY: THREE.MathUtils.degToRad(m.rotationDeg ?? 0), scale: m.scale ?? 1, position: [m.offsetE ?? 0, 0, -(m.offsetN ?? 0)] }
  }, [settings])

  if (!chunks.length) return null
  return (
    <group rotation-y={transform.rotationY} scale={transform.scale} position={transform.position}>
      {chunks.map((c) => (
        <primitive key={c.file} object={c.scene} />
      ))}
    </group>
  )
}
