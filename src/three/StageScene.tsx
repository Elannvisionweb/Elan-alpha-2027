// first: the packed models' loader, and the count of files in flight, in place before any module below asks for a
// file (packed.ts, loads.ts)
import './packed'
import './loads'
import { Halos } from './show/Halos'
import { Environment, useEnvironment } from '@react-three/drei'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { Bloom, BrightnessContrast, DepthOfField, EffectComposer, FXAA, HueSaturation, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Step, StepCtx, useSteps } from './steps'
import { SMAAPreset, ToneMappingMode, type DepthOfFieldEffect, type EffectComposer as PostComposer, type SMAAEffect } from 'postprocessing'
import * as THREE from 'three'
import type { SceneImages } from '../lib/assets'
import { detectQuality, prefersReducedMotion, qualitySettings, type Quality, aniso, capTier } from '../lib/device'
import { Curtains, createVelvet } from './Curtains'
import { MidwayCurtain } from './show/MidwayCurtain'
import { GroundFog } from './GroundFog'
import { TitleSign } from './TitleSign'
import { Clown } from './Clown'
import { Signpost } from './Signpost'
import { stage, useApp, stageEvents } from '../lib/store'
import { Sharpen } from './Sharpen'
import { cleanBloom, cleanDepthOfField } from './Sanitize'
import { Grade } from './Grade'
import { Audience } from './show/Audience'
import { House } from './show/House'
import { BigTop } from './show/BigTop'
import { CLOWN_OFFSET, Director, Motes, ShowCamera, ShowLights, SIGN_OFFSET } from './show/Direction'
import { CAM_START_Z, DECK_Y, GROUND_Y, markPoint, rakeY, show, TENT_R } from './show/state'
import { LANDING_R } from './show/layout'
import { askExtensions, compileQuiet, gpuFence } from './compile'
import { DOOR_H, PLAZA_GROUND } from './show/Outside'
import { PlazaInlays } from './show/PlazaInlays'
import { ThrownCard } from './show/ThrownCard'
import { INSIDE_VIEW, LAYER, Zone } from './show/Zone'
import { ActWorld, MoonShafts } from './show/Atmosphere'
import { Midway } from './show/Midway'
import { ComeBackBoard, MidwayAvenue, MidwayFog, NightSky, SideshowBanners, TentExterior } from './show/Outside'
import { FarField, FerrisWheel, Footprints, LampPosts, Lure, Skyline } from './show/Fairground'
import { Fireworks, ProniteStage } from './show/Pronite'
import { useExplore } from '../explore/store'
import { framesHeld } from './frameHold'
import { RoadProps } from './show/RoadProps'

/**
 * The road's things come from the user's Blender layout (RoadProps): its rides, wagons, poles and bunting take
 * the place of the code's sideshow banners, clown, fortune booth, sideshow props and stalls. The poles and
 * festoons, the lamps, the Pronite stage, the wheel, the title and the signpost stay. false brings the old set back.
 */
const BLEND_ROAD = true
import { SideshowProps } from './show/Sideshow'
import { RedBalloon, UvPaint } from './show/Moments'
import { Turntable } from './show/Turntable'
import { ScanPitch } from './show/PaintedBanner'
import { InsideShow } from './inside/InsideShow'
import { useDisposable } from './useDisposable'
import { LOOK, restyleScene, restyled } from './look'
import { showCards } from '../data/pages/show'
import { VELVET_TEXTURES } from './show/BigTop'
import { TURNTABLE_AO } from './show/Turntable'
import { CAROUSEL_AO } from './show/CarouselCore'
import { balancerTextures } from './show/Balancer'
import { aerialistTextures } from './show/Aerialist'
import { trapezeTextures } from './show/Trapeze'
import { bannerTextures } from './show/PaintedBanner'
import { curtainsUrl } from './inside/PrintedCurtains'
import { ghostTextures, plazaTextures } from './show/Outside'
import { PRONITE_LOGO } from './show/Pronite'
import { BRASS_TEXTURES } from './show/PlazaInlays'
import { onEvictLanding } from '../lib/evict'
import { useScenes } from '../lib/scenes'
import { BitmapTextureLoader } from './bitmapTexture'

/** `?capture` keeps the drawing buffer so automated screenshots include the canvas */
const CAPTURE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('capture')
/** review / measurement overrides: `?dpr=1.25` pins the resolution (the governor leaves it), `?aa=1|0` the canvas MSAA */
const PARAMS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
const FORCED_DPR = Number(PARAMS.get('dpr')) || 0
const FORCED_AA = PARAMS.get('aa')
const FORCED_POST = PARAMS.get('post')
/** dev: `?lean=nosmaa,nosharp,nobloom` drops passes from the weak tiers' post stack, to price each one */
const LEAN_OFF = new Set(import.meta.env.DEV ? (PARAMS.get('lean') ?? '').split(',') : [])
/** dev-only profiling aid: `?skip=sky,ground,...` leaves pieces of the midway out to measure what each costs */
const SKIP = new Set(import.meta.env.DEV ? (PARAMS.get('skip') ?? '').split(',') : [])

/** layer used to draw one batch of objects at a time while warming (nothing else uses it) */
const WARM_LAYER = 31
/** milliseconds of warming work per frame. The loader covers the canvas meanwhile and its poster, bulbs and gate
 * animate on the compositor (only the light dust canvas shares the main thread), so 12 ms keeps it at 60fps */
const WARM_BUDGET = 12

/**
 * What compiles after the midway is first drawn: the inside's light set and the thrown card's overlay. Both finish
 * (on the GPU: gpuFence) under the closed-curtain picture, before the curtain parts; `stageSettled` says they have.
 * Reset each time the stage mounts.
 */
const settling = { inside: false, card: false }
function settle(part: keyof typeof settling) {
  settling[part] = true
  if (!settling.inside || !settling.card || useApp.getState().stageSettled) return
  performance.mark?.('stage:settled')
  useApp.getState().setStageSettled()
}

/**
 * The arena HDR, for image-based light only (it is never seen as a background). The 512 cut (scripts/hdr-half.mjs) is
 * a quarter of the 1k's bytes (417 KB against 1.6 MB, and Cloudflare sends .hdr uncompressed) and three.js filters a
 * 128 PMREM cube from it instead of 256: about a quarter of the GGX work that held up the warm-up by ~1.2 s.
 */
const ENV_HDR = '/hdri/circus_arena_512.hdr'
useEnvironment.preload({ files: ENV_HDR })

/**
 * Every texture the stage suspends on, requested the moment this chunk loads, beside the models' useGLTF.preload.
 * React renders a suspended tree one component per pass, so each texture used to be asked for only once the one
 * before it had arrived: nine round trips in a row, ~3.5 s on a fast line before the warm-up could even start, and
 * far more on a phone network. Each list is the component's own (same keys), so every useLoader reads the cache.
 * Only what this look and road set mount: SKIP / BLEND_ROAD / restyled decide as World does.
 */
function preloadStageTextures() {
  performance.mark?.('stage:chunk')
  if (typeof window === 'undefined' || !restyled) return
  const hiRes = detectQuality() === 'high'
  const lists: (string | string[])[] = [VELVET_TEXTURES, CAROUSEL_AO]
  for (const { performer } of showCards)
    lists.push(performer === 'clown' ? balancerTextures(hiRes) : performer === 'jester' ? aerialistTextures(hiRes) : performer === 'magician' ? trapezeTextures(hiRes) : bannerTextures(performer, hiRes))
  if (!SKIP.has('inside')) lists.push(curtainsUrl())
  if (!SKIP.has('tent')) lists.push(ghostTextures())
  if (!SKIP.has('stage')) lists.push(PRONITE_LOGO)
  if (!SKIP.has('avenue') && PLAZA_GROUND) lists.push(plazaTextures())
  if (!SKIP.has('inlays') && PLAZA_GROUND) lists.push(BRASS_TEXTURES)
  // decoded off the main thread (bitmapTexture.ts); the turntable's AO is also painted into a 2D canvas, so it keeps
  // TextureLoader (an upright <img>)
  for (const l of lists) if (l.length) useLoader.preload(BitmapTextureLoader, l)
  useLoader.preload(THREE.TextureLoader, TURNTABLE_AO)
  onEvictLanding(() => {
    for (const l of lists) if (l.length) useLoader.clear(BitmapTextureLoader, l)
    useLoader.clear(THREE.TextureLoader, TURNTABLE_AO)
    useEnvironment.clear({ files: ENV_HDR })
  })
}
preloadStageTextures()

/**
 * Gets every shader and texture ready before the show is revealed, spread over many frames.
 * Three steps: compile every shader in parallel (off the main thread where the browser can) while the textures
 * upload a few at a time; then draw each object once into a one-pixel target, a small batch per frame. That last
 * step matters on Windows (ANGLE / Direct3D), which finishes a shader only on its first real draw — done all
 * at once it froze the loader for seconds. Until it's done the scene isn't drawn at all (the loader covers it):
 * a normal frame would otherwise do all that work in the foreground in one go.
 */
/** a User Timing mark for each warm-up step (DevTools' Performance panel shows them; scripts read them) */
const mark = (name: string) => performance.mark?.(name)

/**
 * The Enter press: a warm-up already under way behind the gate lets the tear play first. Its first draws and uploads
 * are work on the GPU process, which on Direct3D holds the compositor too (the tear is a CSS animation), so no new
 * GPU work is queued for the tear's length. A warm-up that starts after the press is not held.
 */
let tearUntil = 0
stageEvents.addEventListener('curtain', () => {
  if (warming > 0) tearUntil = performance.now() + 900
})
/** warm-ups in flight (FirstFrame, the card's) */
let warming = 0
const tearing = () => performance.now() < tearUntil

function FirstFrame({ onReady, onDrawn, offscreen }: { onReady: () => void; onDrawn: () => void; offscreen: boolean }) {
  const st = useRef<{
    step: 'start' | 'post' | 'pmrem-compile' | 'pmrem' | 'batch' | 'textures' | 'compiling' | 'drawing' | 'inside' | 'inside-compiling' | 'inside-drawing' | 'fencing' | 'done'
    /** the GPU has finished the inside's first draws (gpuFence) */
    fenced: (() => boolean) | null
    textures: THREE.Texture[]
    objects: THREE.Object3D[]
    /** lit objects the inside can show, drawn again with the inside light set (Zone: OUTSIDE_LIGHT) */
    inside: THREE.Object3D[]
    lights: THREE.Object3D[]
    rt: THREE.WebGLRenderTarget | null
    restore: (() => void) | null
    /** the shader compile, started before the texture uploads */
    compiled: Promise<unknown> | null
    /** the GPU process has worked through the compile batch (gpuFence): uploads wait for it, so none waits behind it */
    drained: (() => boolean) | null
    /** the pre-filter's shaders compiled ahead (compilePmrem): its release, once they are linked */
    pmrem: (() => void) | null
    /** the post stack's frames, held until the scene is first drawn, its shaders compiled ahead (compilePost) */
    post: PostHold | null
    /** objects only the tent's inside shows: first drawn after the gate is up (see 'inside' below) */
    late: THREE.Object3D[]
  }>({ step: 'start', textures: [], objects: [], inside: [], lights: [], rt: null, restore: null, compiled: null, drained: null, pmrem: null, post: null, late: [], fenced: null })
  useEffect(() => {
    warming++
    return () => {
      if (st.current.step !== 'done') warming--
      st.current.restore?.()
      st.current.rt?.dispose()
      st.current.post?.release()
    }
  }, [])
  useFrame(({ gl, scene, camera }) => {
    const s = st.current
    if (s.step === 'done' || s.step === 'compiling' || s.step === 'inside-compiling' || (s.step === 'pmrem' && !s.pmrem)) return
    if (s.step !== 'fencing' && tearing()) return
    const t0 = performance.now()
    if (s.step === 'start') {
      mark('stage:start')
      scene.visible = false
      // restyle first, so the materials compiled are the final ones
      restyleScene(scene)
      const textures = new Set<THREE.Texture>()
      scene.traverse((o) => {
        const mats = (o as THREE.Mesh).material
        if (!mats) return
        for (const m of Array.isArray(mats) ? mats : [mats]) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v)
          const u = (m as THREE.ShaderMaterial).uniforms
          if (u) for (const { value } of Object.values(u)) if (value instanceof THREE.Texture) textures.add(value)
        }
      })
      s.textures = [...textures]
      // Everything that needs an answer from the GPU process is settled before the scene's compile batch goes in: a
      // synchronous call made while the GPU process is translating that batch waits behind all of it (2.2 s of frozen
      // page after the press on an Intel UHD, measured 2026-12-26). So: the extensions three asks for lazily, now; the
      // post stack's shaders and the environment maps' pre-filter, compiled ahead and used once linked (compilePost,
      // compilePmrem); and from then until the GPU has drained the batch, no call that waits for an answer.
      askExtensions(gl)
      // the post stack's frames held (from its creation: keepComposer); its first would compile and use its shaders
      s.post = heldPost ?? holdPost()
      heldPost = null
      // one step a frame from here, so none is a long one at the gate (a 4x-throttled phone took ~800 ms for all three)
      s.step = 'post'
      return
    }
    if (s.step === 'post') {
      mark('stage:post')
      // the post stack's shaders, compiled as its passes will draw (compilePost)
      s.post?.compile(gl, scene)
      s.step = 'pmrem-compile'
      return
    }
    if (s.step === 'pmrem-compile') {
      mark('stage:pmrem-compile')
      // the pre-filter's own shaders first, compiled off the main thread (compilePmrem); then the pre-filter itself
      s.step = 'pmrem'
      void compilePmrem(gl, pmremSources(scene)).then((release) => (s.pmrem = release))
      return
    }
    if (s.step === 'pmrem') {
      mark('stage:pmrem')
      const rt = offscreen ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null
      const prev = gl.getRenderTarget()
      gl.setRenderTarget(rt)
      bakeEnvironments(gl, scene, camera)
      gl.setRenderTarget(prev)
      rt?.dispose()
      s.pmrem?.()
      s.pmrem = null
      s.step = 'batch'
      return
    }
    if (s.step === 'batch') {
      mark('stage:batch')
      // Compile now, then upload the textures: a shader program does not need its textures on the GPU, and the
      // browser compiles in parallel off the main thread. The uploads wait until the GPU process has worked through
      // the batch (drained): issued into it, each upload waited behind the translation of every shader queued before
      // it (up to 198 ms for one on an Intel UHD), and so did the main thread. Holding them until every program had
      // linked smoothed the gate further but opened the curtain ~0.5 s later on the tiers with the most shaders, and
      // pacing each slice behind a fence cost a slow phone seconds under load (both measured 2026-12-26).
      // With post-processing the scene is drawn into an off-screen buffer, and three.js builds different shader
      // variants for that (no tone mapping, linear output): compile those, not the on-screen ones. Everything the
      // show will ever draw, not just what this frame sees (the tent's inside, the banners still up in the flies)
      const rt = offscreen ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null
      const prev = gl.getRenderTarget()
      gl.setRenderTarget(rt)
      s.compiled = Promise.all([warmSeen(gl, scene, camera), s.post?.ready ?? null]).finally(() => {
        rt?.dispose()
        mark('stage:compiled')
      })
      gl.setRenderTarget(prev)
      s.drained = gpuFence(gl)
      s.step = 'textures'
      return
    }
    if (s.step === 'textures') {
      if (s.drained && !s.drained()) return
      s.drained = null
      // anisotropic filtering, or everything viewed at an angle (floor, signs, wings) goes soft: full on high,
      // capped on the tiers whose GPUs pay heavily for every extra sample (aniso, lib/device)
      const level = Math.min(aniso(16), gl.capabilities.getMaxAnisotropy())
      while (s.textures.length && performance.now() - t0 < WARM_BUDGET) {
        const t = s.textures.pop()!
        t.anisotropy = level
        gl.initTexture(t)
      }
      if (s.textures.length) return
      mark('stage:textures-done')
      s.step = 'compiling'
      void (s.compiled ?? Promise.resolve()).finally(() => {
        s.lights.length = 0
        s.objects.length = 0
        s.inside.length = 0
        s.late.length = 0
        const zoned = hasZonedLights(scene)
        // the inside set needs one first draw per shader, not per object: one object for each lit material
        const insideKinds = new Set<string>()
        scene.traverse((o) => {
          if ((o as THREE.Light).isLight) s.lights.push(o)
          else if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) {
            const late = insideOnly(o)
            if (late) s.late.push(o)
            else s.objects.push(o)
            // the inside light set: one first draw per lit shader the inside can show, and per shader at all for what
            // only the inside shows (three.js keys every shader by the light counts, lit or not)
            if (!zoned || !(o.layers.mask & INSIDE_VIEW) || (!late && !drawsLit(o))) return
            const m = o as THREE.Mesh
            const mats = Array.isArray(m.material) ? m.material : [m.material]
            const kind = `${mats.map((x) => x.uuid).join('.')}|${(m as unknown as THREE.InstancedMesh).isInstancedMesh}|${(m as unknown as THREE.SkinnedMesh).isSkinnedMesh}|${Object.keys(m.geometry?.attributes ?? {}).sort().join(',')}`
            if (insideKinds.has(kind)) return
            insideKinds.add(kind)
            s.inside.push(o)
          }
        })
        // Prepare visibility/culling state once for the entire drawing pass instead of traversing on every batch
        const hidden: THREE.Object3D[] = []
        const culled: THREE.Object3D[] = []
        const darkLights: THREE.Object3D[] = []
        scene.traverse((o) => {
          if ((o as THREE.Light).isLight) {
            let on = o.visible
            o.traverseAncestors((p) => {
              if (!p.visible && p !== scene) on = false
            })
            if (!on) darkLights.push(o)
          }
          if (!o.visible) {
            hidden.push(o)
            o.visible = true
          }
          if (o.frustumCulled) {
            culled.push(o)
            o.frustumCulled = false
          }
        })
        const darkWasVisible = darkLights.map((l) => l.visible)
        darkLights.forEach((l) => (l.visible = false))
        s.lights.forEach((l) => l.layers.enable(WARM_LAYER))
        s.restore = () => {
          s.lights.forEach((l) => l.layers.disable(WARM_LAYER))
          hidden.forEach((o) => (o.visible = false))
          culled.forEach((o) => (o.frustumCulled = true))
          darkLights.forEach((l, i) => (l.visible = darkWasVisible[i]))
        }
        if (offscreen && !s.rt) s.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
        s.step = 'drawing'
      })
      return
    }
    if (s.step === 'drawing') {
      // drawing: 2 objects per batch so no single batch stalls ANGLE/Direct3D
      while (s.objects.length && performance.now() - t0 < WARM_BUDGET) {
        drawBatch(gl, scene, camera, s.objects.splice(0, 2), s.rt)
      }
      if (s.objects.length) return
      s.restore?.()
      s.restore = null
      s.step = s.inside.length || s.late.length ? 'inside' : 'done'
      if (s.step === 'done') {
        warming--
        settle('inside')
        s.rt?.dispose()
        s.rt = null
      }
      scene.visible = true
      // the post stack draws again, its shaders linked (compilePost)
      stageDrawn = true
      s.post?.release()
      s.post = null
      mark('stage:drawn')
      // the card's canvas mounts now, to compile alongside the inside's first draws (both under the closed picture)
      onDrawn()
      // ready (the closed-curtain picture fades and the curtain opens: Hero) once the inside is drawn too, below
      if (s.step === 'done') requestAnimationFrame(onReady)
      return
    }
    // The inside light set (Zone: OUTSIDE_LIGHT) is warmed after the reveal, under the intro, where a dropped frame
    // goes unseen and the frame governor is not yet watching: compiled off the main thread, then one first draw per
    // lit shader. It costs the loader nothing, and is long done before the camera can reach the door.
    if (s.step === 'inside') {
      const prev = gl.getRenderTarget()
      gl.setRenderTarget(s.rt)
      s.step = 'inside-compiling'
      // what only the inside shows (left out before the gate), for the midway's light set (the flight through the door
      // draws it so) and the inside's: both compiled off the main thread
      mark('stage:inside-start')
      const insideCompiled = Promise.all([warmAll(gl, scene, camera), warmInside(gl, scene, camera, true)])
      mark('stage:inside-submitted')
      void insideCompiled.finally(() => {
        s.step = 'inside-drawing'
        // compiled off the main thread: what is left is one first draw each, at a few ms a frame
        settle('inside')
      })
      gl.setRenderTarget(prev)
      return
    }
    if (s.step === 'fencing') {
      if (!s.fenced?.()) return
      s.step = 'done'
      warming--
      mark('stage:inside-done')
      requestAnimationFrame(onReady)
      return
    }
    // The inside's first draws, all under the closed-curtain picture (HeroBridge waits for them: sceneReady). On
    // Direct3D (ANGLE) a lit shader's compile finishes at its first draw, on the GPU process, which then shows
    // nothing else, the page's own compositing included: drawn under the opening, they froze it for 0.5-3 s on the
    // medium and high tiers (measured 2026-12-21). Under the picture, whose spot and announcement are done by then,
    // nothing moves to freeze.
    while (s.late.length && performance.now() - t0 < WARM_BUDGET) drawLive(gl, scene, camera, s.late.splice(0, 2), s.rt, 'current')
    while (!s.late.length && s.inside.length && performance.now() - t0 < WARM_BUDGET) drawLive(gl, scene, camera, s.inside.splice(0, 2), s.rt)
    if (s.late.length || s.inside.length) return
    s.rt?.dispose()
    s.rt = null
    // the draws are queued, not done: ready once the GPU says it has finished them
    s.fenced = gpuFence(gl)
    s.step = 'fencing'
  })
  return null
}

/** the post stack's composer, while one is mounted (Post) */
let liveComposer: PostComposer | null = null
/** the post stack's frames held from the moment it exists until the stage is first drawn (FirstFrame releases) */
let heldPost: PostHold | null = null
let stageDrawn = false
const keepComposer = (c: PostComposer | null) => {
  liveComposer = c
  // an empty canvas has nothing to post-process: held now, its first frame would compile and use its shaders at
  // once while the stage's files are still arriving (FirstFrame compiles them ahead: compilePost)
  if (c && !stageDrawn && !heldPost) heldPost = holdPost()
}

/**
 * The post stack's shaders, compiled ahead and in parallel. Its passes build their programs on their first frame and
 * draw with them straight away, so the main thread waited for each (bloom's luminance pass ~350-440 ms behind the
 * stage's batch on an Intel UHD). Here the composer runs one frame with `render` turned into `compile`: every pass
 * sets its own targets and state as it would to draw, so the programs compiled are exactly the ones it will use. The
 * scene's own pass is left out (the stage's batch compiles the scene). The composer then skips its frames until those
 * programs are linked and `release` is called: the scene is hidden through the warm-up anyway, and the closed-curtain
 * picture covers the canvas.
 */
type PostHold = { ready: Promise<void> | null; release: () => void; compile: (gl: THREE.WebGLRenderer, scene: THREE.Scene) => void }
function holdPost(): PostHold | null {
  const composer = liveComposer
  if (!composer) return null
  const draw = composer.render
  composer.render = () => {}
  let released = false
  const hold: PostHold = {
    ready: null,
    release: () => {
      if (released) return
      released = true
      composer.render = draw
    },
    compile: (gl, scene) => {
      hold.ready = compilePost(gl, scene, () => draw.call(composer, 0))
    },
  }
  return hold
}

function compilePost(gl: THREE.WebGLRenderer, scene: THREE.Scene, draw: () => void): Promise<void> {
  const mats = new Set<THREE.Material>()
  const render = gl.render
  gl.render = (sc: THREE.Object3D, cam: THREE.Camera) => {
    if (sc === scene) return
    for (const m of gl.compile(sc, cam) as unknown as Set<THREE.Material>) mats.add(m)
  }
  try {
    draw()
  } catch {
    // a pass that cannot run yet: it compiles on its first frame, as before
  } finally {
    gl.render = render
  }
  const drained = gpuFence(gl)
  const pending = [...mats]
  return new Promise<void>((resolve) => {
    const check = () => {
      if (drained()) {
        while (pending.length) {
          const program = (gl.properties.get(pending[0]) as { currentProgram?: { isReady(): boolean } }).currentProgram
          if (program && !program.isReady()) break
          pending.shift()
        }
        if (!pending.length) return resolve()
      }
      window.setTimeout(check, 10)
    }
    check()
  })
}

/** the PMREM pre-filter's internals this file sizes and compiles ahead (three.js r186 PMREMGenerator) */
type PmremInternals = {
  _setSize(size: number): void
  _allocateTargets(): THREE.WebGLRenderTarget
  _equirectMaterial: THREE.Material | null
  _cubemapMaterial: THREE.Material | null
  _ggxMaterial: THREE.Material | null
  compileEquirectangularShader(): void
  compileCubemapShader(): void
  _compileMaterial(material: THREE.Material): void
  _lodMeshes: THREE.Mesh[]
  dispose(): void
}

/** the environment maps three will pre-filter (PMREM): a standard material's own envMap, or the scene's environment */
function pmremSources(scene: THREE.Scene) {
  const maps = new Map<string, THREE.Texture>()
  scene.traverse((o) => {
    const mats = (o as THREE.Mesh).material
    if (!mats) return
    for (const m of Array.isArray(mats) ? mats : [mats]) {
      if (!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue
      const map = (m as THREE.MeshStandardMaterial).envMap ?? scene.environment
      if (map && !maps.has(map.uuid)) maps.set(map.uuid, map)
    }
  })
  return [...maps.values()]
}

/**
 * The PMREM pre-filter's shaders, compiled ahead and in parallel. three builds them the moment it first needs an
 * environment map and draws with them straight away, so the main thread waited for each to compile (the GGX
 * filter's ~530 ms, the equirect copy's ~420 ms on an Intel UHD). A throwaway generator sized exactly as three sizes
 * it for each map builds the same materials (same source, same defines, drawn into a half-float target), so three's
 * own pre-filter later finds the programs in its cache, linked. Resolves with a release for the throwaway generators,
 * to call once the real pre-filter has run (until then they keep the programs alive).
 */
function compilePmrem(gl: THREE.WebGLRenderer, maps: THREE.Texture[]): Promise<() => void> {
  if (!maps.length) return Promise.resolve(() => {})
  const gens: PmremInternals[] = []
  const targets: THREE.WebGLRenderTarget[] = []
  const mats: THREE.Material[] = []
  const prev = gl.getRenderTarget()
  try {
    for (const tex of maps) {
      const g = new THREE.PMREMGenerator(gl) as unknown as PmremInternals
      gens.push(g)
      const cube = tex.mapping === THREE.CubeReflectionMapping || tex.mapping === THREE.CubeRefractionMapping
      const img = tex.image as { width?: number; length?: number; [i: number]: { width?: number; image?: { width: number } } }
      g._setSize(cube ? (img.length === 0 ? 16 : (img[0].width ?? img[0].image!.width)) : img.width! / 4)
      const target = g._allocateTargets()
      targets.push(target)
      // the copy material made without three's own pre-compile, which compiles it on an empty geometry: three
      // draws it on its plane meshes, which carry normals, so that variant is never the one drawn
      g._compileMaterial = () => {}
      if (cube) g.compileCubemapShader()
      else g.compileEquirectangularShader()
      // three draws all of these on its plane meshes into its half-float targets: compiled exactly so
      gl.setRenderTarget(target)
      const planes = g._lodMeshes[0].geometry
      // the copy and the GGX filter: the blur is used only for pictures of a scene (fromScene), never for a map
      for (const m of [cube ? g._cubemapMaterial : g._equirectMaterial, g._ggxMaterial]) {
        if (!m) continue
        mats.push(m)
        gl.compile(new THREE.Mesh(planes, m), new THREE.OrthographicCamera())
      }
    }
  } catch {
    // an unexpected three.js version: nothing compiled ahead, three does it all as before
  } finally {
    gl.setRenderTarget(prev)
  }
  targets.forEach((t) => t.dispose())
  const release = () => gens.forEach((g) => g.dispose())
  const drained = gpuFence(gl)
  return new Promise((resolve) => {
    const check = () => {
      if (drained()) {
        while (mats.length) {
          const program = (gl.properties.get(mats[0]) as { currentProgram?: { isReady(): boolean } }).currentProgram
          if (program && !program.isReady()) break
          mats.shift()
        }
        if (!mats.length) return resolve(release)
      }
      window.setTimeout(check, 10)
    }
    check()
  })
}

/**
 * The environment maps' pre-filtering (PMREM, and the equirect-to-cube copy for the simpler materials), done now on
 * its own. three.js runs it lazily inside `compile`, when it meets the first material that uses each map: in the
 * middle of the stage's compile batch, where its own draws then waited behind every shader queued before them
 * (552 ms on an Intel UHD). One object per map is compiled here, which runs the same conversion, with the same output.
 */
function bakeEnvironments(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const seen = new Set<string>()
  const picks: THREE.Object3D[] = []
  scene.traverse((o) => {
    const mats = (o as THREE.Mesh).material
    if (!mats) return
    for (const m of Array.isArray(mats) ? mats : [mats]) {
      const std = !!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial
      const map = (m as THREE.MeshStandardMaterial).envMap ?? (std ? scene.environment : null)
      if (!map) continue
      const key = `${map.uuid}|${std}`
      if (seen.has(key)) continue
      seen.add(key)
      picks.push(o)
    }
  })
  if (!picks.length) return
  // with everything shown, as the batch compiles it, so these programs are the batch's own and not extra variants
  everything(scene, camera, () => {
    for (const o of picks) gl.compile(o, camera, scene)
  })
}

/**
 * drawBatch on the live scene, lit by the inside light set: the objects (and whatever hides them) shown and unculled
 * for the one draw, the inside's lights on the warm layer, the midway's own lights left off it.
 */
function drawLive(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, objects: THREE.Object3D[], rt: THREE.WebGLRenderTarget | null, set: 'inside' | 'current' = 'inside') {
  // the lights as the show has them now (before anything hidden is shown): the inside's, or all that are on
  const lights: THREE.Object3D[] = []
  scene.traverseVisible((o) => {
    if ((o as THREE.Light).isLight && (set === 'current' || !outsideOnly(o))) lights.push(o)
  })
  const shown: THREE.Object3D[] = []
  const unculled: THREE.Object3D[] = []
  const show = (o: THREE.Object3D) => {
    if (!o.visible) {
      o.visible = true
      shown.push(o)
    }
  }
  for (const o of objects) {
    show(o)
    o.traverseAncestors(show)
    if (o.frustumCulled) {
      o.frustumCulled = false
      unculled.push(o)
    }
  }
  lights.forEach((l) => l.layers.enable(WARM_LAYER))
  try {
    drawBatch(gl, scene, camera, objects, rt)
  } finally {
    lights.forEach((l) => l.layers.disable(WARM_LAYER))
    shown.forEach((o) => (o.visible = false))
    unculled.forEach((o) => (o.frustumCulled = true))
  }
}

/** Draws only `objects` (everything else skipped through the camera's layers) into a one-pixel target. */
function drawBatch(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, objects: THREE.Object3D[], rt: THREE.WebGLRenderTarget | null) {
  const masks = objects.map((o) => o.layers.mask)
  objects.forEach((o) => o.layers.enable(WARM_LAYER))
  const prevCamMask = camera.layers.mask
  camera.layers.set(WARM_LAYER)
  const prev = gl.getRenderTarget()
  if (rt) {
    gl.setRenderTarget(rt)
    gl.render(scene, camera)
    gl.setRenderTarget(prev)
  } else {
    gl.setRenderTarget(null)
    gl.getViewport(savedViewport)
    gl.getScissor(savedScissor)
    const scissorOn = gl.getScissorTest()
    gl.setViewport(tiny.set(0, 0, 1, 1))
    gl.setScissor(tiny)
    gl.setScissorTest(true)
    gl.render(scene, camera)
    gl.setViewport(savedViewport)
    gl.setScissor(savedScissor)
    gl.setScissorTest(scissorOn)
    gl.setRenderTarget(prev)
  }
  camera.layers.mask = prevCamMask
  objects.forEach((o, i) => (o.layers.mask = masks[i]))
}

/** Compiles every material in `scene`, hidden or on another layer, then puts visibility back. */
export function warmAll(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera) {
  return everything(scene, camera, () => compileQuiet(gl, scene, camera))
}

/** drawn only by a camera inside the tent: on neither the default layer nor the midway's */
const SEEN_OUTSIDE = (1 << 0) | (1 << LAYER.outside)
const insideOnly = (o: THREE.Object3D) => (o.layers.mask & SEEN_OUTSIDE) === 0

/**
 * warmAll for what the midway can show, before the gate. About half the show's ~155 shaders belong only to the tent's
 * inside; the driver compiles them in a queue, so leaving them out halves the wait the loader shows. They are
 * compiled (and first drawn) while the gate is up, and the camera cannot reach the door before that is done.
 */
function warmSeen(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera) {
  return everything(scene, camera, () => {
    const parked: THREE.Object3D[] = []
    scene.traverse((o) => {
      if (o.visible && ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) && insideOnly(o)) {
        o.visible = false
        parked.push(o)
      }
    })
    try {
      return compileQuiet(gl, scene, camera)
    } finally {
      parked.forEach((o) => (o.visible = true))
    }
  })
}

/** whether three.js shades `m` with the scene's lights: only those shaders have a variant per light set */
function isLit(m: THREE.Material) {
  const any = m as THREE.MeshStandardMaterial & THREE.MeshLambertMaterial & THREE.MeshPhongMaterial & THREE.MeshToonMaterial & THREE.ShadowMaterial & THREE.ShaderMaterial
  return !!(any.isMeshStandardMaterial || any.isMeshLambertMaterial || any.isMeshPhongMaterial || any.isMeshToonMaterial || any.isShadowMaterial || (any.isShaderMaterial && any.lights))
}
function drawsLit(o: THREE.Object3D) {
  const mats = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
  return !!mats && (Array.isArray(mats) ? mats : [mats]).some(isLit)
}
/** a light the inside light set leaves out (Zone: OUTSIDE_LIGHT) */
const outsideOnly = (o: THREE.Object3D) => !!(o as THREE.Light).isLight && (o.layers.mask & INSIDE_VIEW) === 0
function hasZonedLights(scene: THREE.Object3D) {
  let any = false
  scene.traverse((o) => void (any ||= outsideOnly(o)))
  return any
}

/**
 * Compiles the inside light set's variant (the midway's own lights left out, Zone: OUTSIDE_LIGHT) of the materials
 * the inside can show; everything else is parked for the call, so nothing compiles that is never drawn. `unlit` too
 * for materials that have not been drawn yet: three.js keys every shader by the light counts, lit or not, so one
 * first drawn inside the tent builds its inside variant there (the first warm-up draws all it has, lit by all).
 */
export function warmInside(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, unlit = false) {
  if (!hasZonedLights(scene)) return Promise.resolve()
  return everything(scene, camera, () => {
    const parked: [THREE.Mesh, THREE.Mesh['material']][] = []
    const dropped: THREE.Object3D[] = []
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (outsideOnly(o)) {
        if (o.visible) dropped.push(o)
      } else if (m.material && ((!unlit && !drawsLit(m)) || !(m.layers.mask & INSIDE_VIEW))) parked.push([m, m.material])
    })
    dropped.forEach((l) => (l.visible = false))
    // three.js compiles only objects that have a material
    parked.forEach(([m]) => ((m as { material: unknown }).material = undefined))
    try {
      return compileQuiet(gl, scene, camera)
    } finally {
      parked.forEach(([m, mat]) => (m.material = mat))
      dropped.forEach((l) => (l.visible = true))
    }
  })
}

/** Runs `fn` with every object visible, unculled and on the camera's layers, then puts it all back. */
function everything<T>(scene: THREE.Object3D, camera: THREE.Camera, fn: () => T): T {
  const hidden: THREE.Object3D[] = []
  const culled: THREE.Object3D[] = []
  // lights stay exactly as lit as they are: the light count is part of every lit shader's key, so a
  // dark light switched on here would compile variants the show never uses
  const darkLights: THREE.Object3D[] = []
  scene.traverse((o) => {
    if (!(o as THREE.Light).isLight) return
    let on = o.visible
    o.traverseAncestors((p) => {
      // the scene root itself is hidden while the first warm-up runs: that doesn't make the lights dark
      if (!p.visible && p !== scene) on = false
    })
    if (!on) darkLights.push(o)
  })
  const darkWasVisible = darkLights.map((l) => l.visible)
  scene.traverse((o) => {
    if (!o.visible) {
      hidden.push(o)
      o.visible = true
    }
    if (o.frustumCulled) {
      culled.push(o)
      o.frustumCulled = false
    }
  })
  darkLights.forEach((l) => (l.visible = false))
  const mask = camera.layers.mask
  camera.layers.enableAll()
  try {
    return fn()
  } finally {
    camera.layers.mask = mask
    hidden.forEach((o) => (o.visible = false))
    culled.forEach((o) => (o.frustumCulled = true))
    darkLights.forEach((l, i) => (l.visible = darkWasVisible[i]))
  }
}

const tiny = new THREE.Vector4()
const savedViewport = new THREE.Vector4()
const savedScissor = new THREE.Vector4()
/**
 * Draws the whole show once into a single pixel, exactly as a real frame would (same target, same lights,
 * same shadows), so every shader variant the show will ever need exists before anyone sees it.
 * Compiling alone misses some: three.js only settles a few variants at draw time.
 */
export function prerender(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, offscreen: boolean, layer?: number, sharedRt?: THREE.WebGLRenderTarget) {
  everything(scene, camera, () => {
    if (layer !== undefined) camera.layers.set(layer)
    const prev = gl.getRenderTarget()
    if (offscreen) {
      const rt = sharedRt ?? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
      gl.setRenderTarget(rt)
      gl.render(scene, camera)
      gl.setRenderTarget(prev)
      if (!sharedRt) rt.dispose()
    } else {
      gl.setRenderTarget(null)
      gl.getViewport(savedViewport)
      gl.getScissor(savedScissor)
      const scissorOn = gl.getScissorTest()
      gl.setViewport(tiny.set(0, 0, 1, 1))
      gl.setScissor(tiny)
      gl.setScissorTest(true)
      gl.render(scene, camera)
      gl.setViewport(savedViewport)
      gl.setScissor(savedScissor)
      gl.setScissorTest(scissorOn)
      gl.setRenderTarget(prev)
    }
  })
}

/**
 * Keeps compiling ahead of the show: one async pass once the scene is settled catches any late
 * material variants without causing a mid-show synchronous full-world draw hitch.
 */
function Warmup({ offscreen }: { offscreen: boolean }) {
  const n = useRef(0)
  const done = useRef(false)
  useFrame(({ gl, scene, camera }) => {
    if (!scene.visible || done.current) return
    if (n.current++ < 25) return
    done.current = true
    const rt = offscreen ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null
    const prev = gl.getRenderTarget()
    gl.setRenderTarget(rt)
    // what mounted after the first warm-up: compiled for both light sets, as it may first be drawn in either
    const pending = Promise.all([warmAll(gl, scene, camera), warmInside(gl, scene, camera, true)])
    gl.setRenderTarget(prev)
    void pending.finally(() => rt?.dispose())
  })
  return null
}

/** Takes the gilt out of materials as they load (on mount and once after late attachments). */
function Restyle() {
  const n = useRef(0)
  useFrame(({ scene }) => {
    if (!restyled || n.current > 30) return
    const i = n.current++
    if (i === 0 || i === 30) restyleScene(scene)
  }, -1)
  return null
}

/** The marquee hangs from the fly on chains, so it is never quite still. */
function TitleSway({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!g.current || !restyled || prefersReducedMotion()) return
    const t = clock.elapsedTime
    g.current.rotation.z = Math.sin(t * 0.37) * 0.007 + Math.sin(t * 0.91) * 0.002
    g.current.rotation.x = Math.sin(t * 0.29 + 1) * 0.005
  })
  return (
    <group ref={g} position={restyled ? [0, GROUND_Y + DOOR_H - 5.2, TENT_R + 3.2] : [0, 2.4, -19]} scale={restyled ? 1.75 : 2.2}>
      {children}
    </group>
  )
}

type SceneTextures = Record<keyof SceneImages, THREE.Texture | null>

function useImageTextures(images: SceneImages): SceneTextures {
  return useDisposable(() => {
    const out = {} as SceneTextures
    for (const [k, img] of Object.entries(images) as [keyof SceneImages, HTMLImageElement | null][]) {
      // the signpost and clown are painted onto their own canvases
      if (!img || k === 'signpost' || k === 'clownHead' || k === 'clownTongue') {
        out[k] = null
        continue
      }
      const t = new THREE.Texture(img)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = aniso(4)
      t.needsUpdate = true
      out[k] = t
    }
    return out
  })
}

/** The original curtain, now hung just in front of the last row: it opens onto the whole tent. */
function HouseCurtain({ material, shadows, idle }: { material: THREE.Material; shadows: boolean; idle: boolean }) {
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    if (group.current) group.current.visible = stage.curtain < 1 || show.beat.aisle < 0.08
  })
  return (
    <group ref={group} position={[0, rakeY(CAM_START_Z) + 2.3 - 4.9 - 0.55, CAM_START_Z - 7.4]}>
      <Curtains material={material} castShadow={shadows} idle={idle} />
    </group>
  )
}

function World({ quality, textures, images }: { quality: Quality; textures: SceneTextures; images: SceneImages }) {
  const q = qualitySettings[quality]
  const velvet = useDisposable(() => {
    const m = createVelvet()
    return { m, map: m.map!, bump: m.bumpMap! }
  })
  return (
    <>
      <color attach="background" args={[LOOK.bg]} />
      <fogExp2 attach="fog" args={[LOOK.fog, LOOK.fogDensity]} />
      <Restyle />
      {restyled && <ActWorld />}
      <Director />
      <ShowCamera />
      <ShowLights shadows={q.shadows} />
      {/* the heavier pieces each in a step of their own, in tree order (three/steps.tsx); step 0 is all of the above */}
      <Step i={0} />
      {/* inside the tent: drawn only while the camera can see in (see Zone.tsx) */}
      <Zone layer={restyled ? LAYER.inside : 0}>
        <Step i={1}>
          <BigTop bannerLeft={textures.bannerLeft} bannerRight={textures.bannerRight} rich={quality === 'high'} banners={!restyled} />
        </Step>
        {/* modelled figures on every tier (fest night): the low tier draws only their light versions, no near rows.
            The gilt look keeps the painted rows on the low tier */}
        <Step i={2}>{SKIP.has('house') ? null : quality === 'low' && !restyled ? <Audience step={2 * q.seatStep} /> : <House near={quality === 'high' ? 40 : quality === 'medium' ? 21 : 0} closeCull={quality === 'low'} />}</Step>
        <Step i={3}>
          <Turntable shadows={q.shadows} reflect={q.reflect} fine={quality !== 'low'} hiRes={quality === 'high'} />
        </Step>
        <Step i={4}>
        {restyled && <MoonShafts count={q.shafts} />}
        {restyled && <Halos fine={quality !== 'low'} />}
        {restyled && (
          <Suspense fallback={null}>
            {!SKIP.has('inside') && <InsideShow quality={quality} />}
          </Suspense>
        )}
        {restyled && <RedBalloon />}
        {restyled && <UvPaint />}
        {q.fog && (
          <group scale={[2.4, 1, 2.4]} position={[0, DECK_Y - 0.6, 0]}>
            <GroundFog />
          </group>
        )}
        </Step>
      </Zone>
      <Step i={5}>{restyled ? <MidwayCurtain /> : <HouseCurtain material={velvet.m} shadows={q.shadows} idle={quality !== 'low'} />}</Step>
      {/* outside on the midway (in the gilt look these stood in the tent) */}
      <Zone layer={restyled ? LAYER.outside : 0}>
        <Step i={6}>
          <TitleSway>
            {!SKIP.has('title') && <TitleSign shadows={q.shadows} />}
          </TitleSway>
        </Step>
        <Step i={7}>
        <group position={SIGN_OFFSET}>
          <Signpost image={images.signpost} shadows={false} />
        </group>
        {!BLEND_ROAD && (
          <group position={CLOWN_OFFSET}>
            <Clown head={images.clownHead} tongue={images.clownTongue} shadows={false} />
          </group>
        )}
        {restyled && (
          <>
            {!SKIP.has('sky') && <NightSky />}
            {!SKIP.has('tent') && <TentExterior />}
          </>
        )}
        </Step>
        <Step i={8}>{restyled && !SKIP.has('avenue') && <MidwayAvenue detail={quality !== 'low'} mirror={quality === 'high'} />}</Step>
        <Step i={9}>
        {restyled && (
          <>
            {!BLEND_ROAD && !SKIP.has('banners') && <SideshowBanners />}
            {!BLEND_ROAD && !SKIP.has('board') && <ComeBackBoard />}
            {!SKIP.has('fog') && <MidwayFog layers={quality === 'low' ? 1 : 3} />}
            {/* the fairground round the midway: the land, lamp posts, footprints, the wheel, the skyline */}
            {!SKIP.has('far') && <FarField />}
          </>
        )}
        </Step>
        <Step i={10}>{restyled && !SKIP.has('skyline') && <Skyline quality={quality} />}</Step>
        <Step i={11}>{restyled && !SKIP.has('wheel') && <FerrisWheel quality={quality} />}</Step>
        <Step i={12}>
        {restyled && (
          <>
            {!SKIP.has('lamps') && <LampPosts quality={quality} />}
            {quality !== 'low' && !PLAZA_GROUND && <Footprints />}
            <Lure />
          </>
        )}
        </Step>
        <Step i={13}>{restyled && !SKIP.has('stage') && <ProniteStage quality={quality} />}</Step>
        <Step i={14}>
        {restyled && (
          <>
            <Fireworks quality={quality} />
            {!BLEND_ROAD && !SKIP.has('props') && <SideshowProps quality={quality} />}
            {/* the road's rides and props, from the user's Blender layout */}
            {!SKIP.has('road') && (
              <Suspense fallback={null}>
                <RoadProps quality={quality} />
              </Suspense>
            )}
            {/* the plaza's antique-brass inlays, laid in the stone (asset-src/ground-plaza) */}
            {PLAZA_GROUND && !SKIP.has('inlays') && (
              <Suspense fallback={null}>
                <PlazaInlays />
              </Suspense>
            )}
            {/* the sideshow stalls, built round the old landing, now stand out on the midway */}
            {!BLEND_ROAD && (
              <group position={[0, GROUND_Y - (LANDING_R - 16) * 0.2, 64]}>
                {!SKIP.has('midway') && <Midway />}
              </group>
            )}
          </>
        )}
        </Step>
      </Zone>
      <Step i={15}>
      <pointLight position={[0, 15, -11]} color={LOOK.practical[0]} intensity={180 * LOOK.practical[2]} distance={26} decay={2} />
      <pointLight position={[0, rakeY(54) + 5, 58]} color={LOOK.practical[1]} intensity={70 * LOOK.practical[2]} distance={20} decay={2} />
      {!SKIP.has('motes') && <Motes count={q.dust} />}
      {/* a real circus arena (CC0, Poly Haven), reflected in all the gilt and lacquer */}
      <Environment files={ENV_HDR} environmentIntensity={LOOK.env} environmentRotation={[0, 2.2, 0]} />
      </Step>
    </>
  )
}

/** Splits the colour channels for a few frames whenever the lights stutter. */
function useGlitchOffset() {
  const offset = useMemo(() => new THREE.Vector2(0, 0), [])
  useFrame(({ clock }) => {
    const dark = 1 - stage.flicker
    const jitter = Math.sin(clock.elapsedTime * 90) * 0.5 + 0.5
    // only during a stutter: a constant split would soften every edge in the frame
    offset.set(dark * 0.006 * jitter, dark * 0.002)
  })
  return offset
}

/** The scene is dark, so SMAA's default contrast threshold would miss most of its edges. */
function tuneSmaa(effect: SMAAEffect | null) {
  if (effect) effect.edgeDetectionMaterial.edgeDetectionThreshold = 0.03
}

/** Pulls focus onto the selected performer, so the ring falls away behind them. */
function useFocusPull() {
  const dof = useRef<DepthOfFieldEffect>(null)
  const live = useMemo(() => ({ on: true, clean: null as DepthOfFieldEffect | null, update: null as DepthOfFieldEffect['update'] | null }), [])
  const mark = useMemo(() => markPoint(new THREE.Vector3()), [])
  const target = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const e = dof.current
    if (!e) return
    if (live.clean !== e) {
      // its mask and near-bokeh passes read the raw scene: keep NaN/Inf out of the blur (see Sanitize.ts)
      cleanDepthOfField(e)
      live.clean = e
    }
    const c = show.beat.close
    target.set(mark.x, mark.y + 1.6, mark.z + 0.5)
    e.target = target
    e.bokehScale = 2.4 * c
    // out of the close-ups (most of the show) the effect is switched out: its own passes (circle of confusion, its
    // blur, the mask and two bokeh passes, at 620 px tall) skip, and its blend passes the picture through untouched.
    // The first frame of a close-up runs them again before it is drawn.
    const on = c > 0.001
    if (on !== live.on) {
      live.on = on
      if (!live.update) live.update = e.update.bind(e)
      e.update = on ? live.update : () => {}
      e.blendMode.opacity.value = on ? 1 : 0
    }
  })
  return dof
}

function Post({ quality, bare, lean }: { quality: Quality; bare: boolean; lean: boolean }) {
  return quality === 'low' || lean ? <LeanPost bare={bare} /> : <FullPost quality={quality} />
}

/**
 * The weak-GPU chain: a contrast-adaptive sharpen, a small glow, tone mapping with the grade's colour, and anti-aliasing. The full chain costs
 * ~10 ms a frame on an integrated GPU, and that budget buys more spent on resolution: a sharp picture at the display's own pixels
 * reads better than a graded one stretched up from half of them.
 */
function LeanPost({ bare }: { bare: boolean }) {
  return (
    <EffectComposer ref={keepComposer} multisampling={0} enableNormalPass={false}>
      {/* crisp edges and lettering wherever the picture is drawn below the screen's own density */}
      {!bare && !LEAN_OFF.has('nosharp') && <Sharpen amount={0.75} />}
      {/* a small glow, so bulbs, neon and the sign read as light, not as flat white shapes */}
      {!bare && !LEAN_OFF.has('nobloom') && <Bloom ref={cleanBloom} mipmapBlur levels={3} intensity={LOOK.bloom[1] * 0.85} luminanceThreshold={LOOK.bloom[0]} luminanceSmoothing={0.12} radius={0.45} />}
      <ToneMapping mode={LOOK.agx ? ToneMappingMode.AGX : ToneMappingMode.ACES_FILMIC} />
      {/* the grade's colour (no halation): per-pixel maths folded into the tone-mapping pass, so nearly free */}
      <HueSaturation saturation={LOOK.grade.sat} />
      {restyled && <Grade black={0.004} contrast={0.32} halation={0} />}
      {LEAN_OFF.has('smaa') ? <SMAA ref={tuneSmaa} preset={SMAAPreset.MEDIUM} /> : !LEAN_OFF.has('nosmaa') && <FXAA />}
    </EffectComposer>
  )
}

function FullPost({ quality }: { quality: Quality }) {
  const rich = quality === 'high'
  const offset = useGlitchOffset()
  const dof = useFocusPull()
  return (
    // No MSAA: on integrated GPUs it comes out black, or leaves invalid pixels that bloom smears into white blocks
    <EffectComposer ref={keepComposer} multisampling={0} enableNormalPass={false}>
      {/* the costly passes (the glitch's sharpen, depth of field) only where the GPU has room */}
      <Sharpen split={offset} amount={rich ? 0.6 : 0.7} />
      {rich && <DepthOfField ref={dof} worldFocusRange={5.5} bokehScale={0} height={620} />}
      {/* only the true highlights bloom: lamps and gilt catching a spot */}
      <Bloom ref={cleanBloom} mipmapBlur levels={rich ? 6 : 3} intensity={LOOK.bloom[1]} luminanceThreshold={LOOK.bloom[0]} luminanceSmoothing={0.12} radius={0.45} />
      <ToneMapping mode={LOOK.agx ? ToneMappingMode.AGX : ToneMappingMode.ACES_FILMIC} />
      <HueSaturation saturation={LOOK.grade.sat} />
      {restyled ? <Grade black={0.004} contrast={0.32} halation={quality === 'high' ? 0.1 : 0} /> : <BrightnessContrast brightness={LOOK.grade.brightness} contrast={LOOK.grade.contrast} />}
      <Vignette offset={0.3} darkness={LOOK.grade.vignette} />
      {/* no film grain: premultiplied, it was strongest exactly on the bright neon and bulbs (glitter along the
          wheel's spokes), and SMAA then took the grain for edges */}
      <SMAA ref={tuneSmaa} preset={rich ? SMAAPreset.ULTRA : SMAAPreset.HIGH} />
    </EffectComposer>
  )
}

/**
 * The card is the point of every act, so it gets its own canvas laid over the stage, drawn at the screen's full
 * pixel density whatever resolution the frame governor has the world at (on a weak GPU the world may run at
 * 0.85x a 1.5x screen; the card's lettering never does). Depth of field and bloom never touch it either. It is
 * lit by its own rig inside ThrownCard. The main canvas shares its camera through `cardLink`; R3F runs every
 * root from one loop, main first, so the card always draws with this frame's camera.
 */
const cardLink: { camera: THREE.PerspectiveCamera | null } = { camera: null }

function ShareCamera() {
  // only the reference is shared (the card root copies it later in the same frame, after every camera move here),
  // so the default priority: a positive one would switch off R3F's own render when the post stack is off
  useFrame(({ camera }) => {
    cardLink.camera = camera as THREE.PerspectiveCamera
  })
  return null
}

function anyDrawable(o: THREE.Object3D): boolean {
  for (const c of o.children) {
    if (!c.visible) continue
    if ((c as THREE.Mesh).isMesh || (c as THREE.Points).isPoints || anyDrawable(c)) return true
  }
  return false
}

function CardRoot({ quality }: { quality: Quality }) {
  const warmed = useRef(0)
  const cardFence = useRef<(() => boolean) | null>(null)
  // a warm-up in flight until its fence signals (the tear holds it: see tearing)
  useEffect(() => {
    warming++
    return () => {
      if (warmed.current >= 0) warming--
    }
  }, [])
  useFrame(({ camera, gl, scene }) => {
    const src = cardLink.camera
    const cam = camera as THREE.PerspectiveCamera
    if (src) {
      cam.position.copy(src.position)
      cam.quaternion.copy(src.quaternion)
      if (cam.fov !== src.fov || cam.near !== src.near || cam.far !== src.far) {
        cam.fov = src.fov
        cam.near = src.near
        cam.far = src.far
        cam.updateProjectionMatrix()
      }
      cam.updateMatrixWorld()
    }
    // the card's materials, compiled a few frames in (once its painted textures exist), not on the throw. The canvas
    // mounts once the stage is warm (StageScene), with the gate up: three frames in, this is done before the Enter
    // button has even slid into view (1.4 s), where twenty (frames slowed by the context's creation) met the click
    if (warmed.current >= 0 && warmed.current < 4 && !tearing() && ++warmed.current === 4) {
      performance.mark?.('card:warm')
      void warmAll(gl, scene, camera).finally(() => {
        prerender(gl, scene, camera, false)
        // the curtain opens after this (HeroBridge): while the card's shaders are still compiling, the stage's own
        // frames wait behind them in the GPU process. The prerender's first draws finish that compile after this call
        // returns (a 196 + 55 ms stall in the opening on an Intel UHD, measured): ready once the GPU says so
        cardFence.current = gpuFence(gl)
      })
    }
    if (cardFence.current?.()) {
      cardFence.current = null
      warmed.current = -1
      warming--
      settle('card')
      useApp.getState().setCardReady()
    }
  }, -100)
  // R3F's own render is off (a positive priority): the overlay draws only while some of the card is showing, and
  // otherwise leaves the compositor (hidden), so the landing and the acts between throws pay nothing for it
  const shown = useRef(true)
  useFrame(({ gl, scene, camera }) => {
    const any = anyDrawable(scene)
    if (any) gl.render(scene, camera)
    if (any !== shown.current) {
      shown.current = any
      gl.domElement.style.visibility = any ? '' : 'hidden'
    }
  }, 1)
  // the card brings its own small light rig (a cold key, the act's rim, a low fill), placed round it each frame
  return <ThrownCard fine={quality !== 'low'} />
}

function CardCanvas({ quality, active }: { quality: Quality; active: boolean }) {
  // the screen's own density (supersampled a little on high), never the governor's. Low tier (phones, weak
  // GPUs) tops out at 1.75: on a 3x phone that is still razor sharp, at two thirds of the pixels of 2x
  const dpr = Math.min(quality === 'low' ? 1.75 : 2, (window.devicePixelRatio || 1) * (quality === 'high' ? 1.25 : 1))
  return (
    <Canvas
      className="stage-canvas stage-canvas--card"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      frameloop={active ? 'always' : 'never'}
      dpr={dpr}
      camera={{ fov: 40, near: 0.15, far: 900, position: [0, 12, 66] }}
      // MSAA here is cheap (the card is the only thing drawn) and keeps its rim and corners clean on every tier
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: CAPTURE, toneMapping: LOOK.agx ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping, toneMappingExposure: LOOK.exposure, stencil: false }}
      onCreated={({ gl }) => {
        gl.debug.checkShaderErrors = import.meta.env.DEV
        askExtensions(gl)
        gl.setClearColor(0x000000, 0)
        performance.mark?.('card:created')
      }}
      aria-hidden
    >
      <Suspense fallback={null}>
        <CardRoot quality={quality} />
      </Suspense>
    </Canvas>
  )
}

/**
 * The world mounted as a transition, which React renders a component at a time, giving the page its turn between
 * them, instead of one block. Mounted in one go it held the main thread ~410 ms on an Intel UHD (the gate's Enter
 * press, or the tear, waited behind it). Nothing is drawn until the warm-up inside has run, so nothing shows sooner
 * or later than it did.
 */
function Sliced({ children }: { children: ReactNode }) {
  const steps = useSteps(WARM_STEP)
  // nothing drawn while the pieces arrive: the warm-up (the last step) hides the scene itself from its first frame
  const scene = useThree((s) => s.scene)
  useLayoutEffect(() => {
    scene.visible = false
  }, [scene])
  return <StepCtx.Provider value={steps}>{steps.at >= 0 ? children : null}</StepCtx.Provider>
}
/** the warm-up mounts once every piece of the world has (World: steps 0-15) */
const WARM_STEP = 16

export interface StageSceneProps {
  quality: Quality
  images: SceneImages
  active: boolean
  onReady: () => void
  onContextLost: () => void
}

/**
 * Holds 60fps. It counts frames that miss a 60Hz refresh (longer than 25 ms) over a two-second window
 * (faster displays still count a steady 60 as smooth): more than 3% missed and it
 * declines; a long run with none and it inclines, but never back up to a level that already missed (that
 * see-saw between "just fast enough" and "just too slow" is the stutter people feel as lag). After every
 * change it waits out the resize hitch before judging again.
 */
/** the current animation frame's timestamp (the one rAF callbacks get), where the browser has it */
const frameTime = () => {
  const t = typeof document !== 'undefined' ? document.timeline?.currentTime : null
  return typeof t === 'number' ? t : performance.now()
}

type GovZone = 'out' | 'in' | 'mixed'
/** what the camera is drawing: the midway, the tent, or both at once (the flight through the door) */
const govZone = (c: THREE.Camera): GovZone => {
  const i = c.layers.isEnabled(LAYER.inside)
  const o = c.layers.isEnabled(LAYER.outside)
  return i && o ? 'mixed' : i ? 'in' : 'out'
}

/**
 * Resolution follows the frame rate, separately outside and inside the tent: they cost very different amounts,
 * so a level the ring missed at must not cap the midway, and coming back out restores the level the midway last
 * held cleanly instead of climbing back a step every ten seconds. The flight through the door draws both and
 * passes quickly, so there it reacts in one second and leaves both memories alone; so does a zone the first time
 * in (the ring is reached at the midway's resolution, and the drops were piling up while it took two-second looks).
 */
/**
 * The walk (explore/ExploreMode: the mode, its warm-up and everything they import) is its own chunk, which the landing
 * never downloads before it is needed: once the show is up and the browser idle (its warm-up then waits for a still
 * moment itself), or at once if the visitor heads for the walk first (warmed from the button, or entered).
 */
const ExploreChunk = lazy(() =>
  import('../explore/ExploreMode').then((m) => ({
    default: ({ offscreen }: { offscreen: boolean }) => (
      <>
        <m.default />
        <m.ExploreWarm offscreen={offscreen} />
      </>
    ),
  })),
)
function Walk({ offscreen }: { offscreen: boolean }) {
  const wanted = useExplore((s) => s.warm || s.mode !== 'off')
  const ready = useApp((s) => s.phase === 'ready')
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    if (!ready || idle) return
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => setIdle(true), { timeout: 3000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(() => setIdle(true), 1500)
    return () => window.clearTimeout(id)
  }, [ready, idle])
  return wanted || idle ? <ExploreChunk offscreen={offscreen} /> : null
}

function FrameGovernor({ onDecline, onIncline, onSet, onExhausted, level }: { onDecline: (severe: boolean) => boolean; onIncline: () => boolean; onSet: (dpr: number) => boolean; onExhausted: (severe: boolean) => void; level: () => number }) {
  const s = useRef({ last: 0, spent: 0, stuck: 0, deltas: [] as number[], quiet: 0, cleanWindows: 0, zone: null as GovZone | null, ceiling: { out: Infinity, in: Infinity }, held: { out: 0, in: 0 }, settled: { out: 0, in: 0 }, pending: 0 })
  useFrame(({ camera }) => {
    // the frame's own timestamp (vsync-aligned, as rAF gets it), not the clock now: a frame that costs a little
    // over the budget runs every callback ~1ms late, so performance.now() steps a steady 17.5ms while the display
    // quietly skips one refresh in fourteen (a judder at 56fps) and the governor never saw a miss
    const now = frameTime()
    const st = s.current
    const d = st.last ? now - st.last : 0
    st.last = now
    const zone = govZone(camera)
    if (zone !== st.zone) {
      const first = st.zone === null
      st.zone = zone
      st.deltas.length = 0
      st.spent = 0
      st.cleanWindows = 0
      st.pending = !first && zone !== 'mixed' && st.held[zone] ? Math.min(st.held[zone], st.ceiling[zone]) : 0
    }
    // A resolution change reallocates every render target and re-renders the stage's React tree (~40 ms on a desktop,
    // more on a phone): never in the middle of a scene's move (the flight through the door crosses all three zones),
    // and the move's own frames, the door's heavier ones included, are not a reading of the resting rate either. A
    // zone's own resolution is put back once the camera comes to rest in it.
    if (useScenes.getState().playing) {
      st.deltas.length = 0
      st.spent = 0
      return
    }
    if (st.pending) {
      const to = st.pending
      st.pending = 0
      if (Math.abs(to - level()) > 0.02 && onSet(to)) {
        st.quiet = now + 1500
        return
      }
    }
    // tab switches and long stalls (asset uploads) are not the render rate; nor is one-off work that said so
    if (!d || d > 250) return
    if (st.quiet > now || framesHeld(now)) return
    st.deltas.push(d)
    // quick, one-second looks while there's nothing to go on: the flight, and a zone until it has run three clean
    // seconds in a row (the first time in, and after each step down)
    const quick = zone === 'mixed' || st.settled[zone] < 3
    // a look is 60 (120) frames or 1 (2) seconds, whichever comes first: counted in frames alone, a GPU running at
    // 10 fps waited 6-12 s for each verdict and never got through its steps
    st.spent += d
    if (st.deltas.length < (quick ? 60 : 120) && st.spent < (quick ? 1000 : 2000)) return
    st.spent = 0
    const missed = st.deltas.filter((x) => x > 25).length / st.deltas.length
    // frames that missed 60Hz without falling to 40fps: a steady 45fps is still a dropped-frame look
    const slow = st.deltas.filter((x) => x > 20).length / st.deltas.length
    st.deltas.length = 0
    // most frames missing (under ~40 fps): a device far from its tier, which goes to the floor in one step
    const severe = missed > 0.5
    if (missed > 0.03 || slow > 0.25) {
      // only a long look caps a zone for good: a quick one can be fooled by a couple of upload hitches
      if (zone !== 'mixed') {
        if (!quick) st.ceiling[zone] = Math.min(st.ceiling[zone], level() - 0.01)
        st.settled[zone] = 0
      }
      st.cleanWindows = 0
      if (onDecline(severe)) {
        st.quiet = now + (quick ? 1000 : 2500)
        st.stuck = 0
      }
      // nothing left to give up and three looks in a row (a device that never runs clean never gets past the quick
      // ones) still missing one frame in ten, or with most frames over 20 ms (a steady 45 fps): the wrong tier
      else if (zone !== 'mixed' && (missed > 0.1 || slow > 0.5) && ++st.stuck >= 3) {
        st.stuck = 0
        onExhausted(severe)
      }
    } else if (missed === 0 && slow < 0.02) {
      st.stuck = 0
      if (zone === 'mixed') return
      st.held[zone] = level()
      if (quick) {
        st.settled[zone]++
        return
      }
      // about ten clean seconds before trying for more
      if (++st.cleanWindows >= 5 && level() + 0.08 < st.ceiling[zone]) {
        st.cleanWindows = 0
        if (onIncline()) st.quiet = now + 2500
      }
    } else st.cleanWindows = 0
  })
  return null
}

/** The WebGL hero. Rendering pauses whenever the hero is scrolled out of view. */
export default function StageScene({ quality, images, active, onReady, onContextLost }: StageSceneProps) {
  const textures = useImageTextures(images)
  const q = qualitySettings[quality]
  // high renders above the screen's own density (supersampling) when the GPU can afford it
  const native = Math.min(q.stageDpr[1], (window.devicePixelRatio || 1) * (quality === 'high' ? 1.34 : 1))
  const floor = Math.min(q.stageDpr[0], native)
  const [dpr, setDpr] = useState(() => {
    if (FORCED_DPR) return FORCED_DPR
    const fit = Math.sqrt((q.pixels * 1e6) / (window.innerWidth * window.innerHeight))
    return +Math.min(native, Math.max(floor, fit)).toFixed(2)
  })
  const post = FORCED_POST !== null ? FORCED_POST === '1' : q.post
  // the last step down for the weakest GPUs: still missing 60fps at the resolution floor, the low tier's post chain
  // drops its sharpen and glow (only that chain's own shader rebuilds; the scene's materials are untouched)
  const [bare, setBare] = useState(false)
  // the step before that on medium and high: their full chain (SMAA, the vignette and grade passes, on high depth of
  // field and six bloom levels) swapped for the low tier's lean one. Like `bare`, only the post chain's shaders rebuild
  const [lean, setLean] = useState(false)
  // resolution changes reallocate render targets — never during the choreographed intro
  const tuning = useApp((s) => s.phase === 'ready')
  // The thrown card's overlay canvas mounts once the stage has drawn (on the same GPU process, mounted earlier it
  // only pushed the stage's first frame back: on a desktop that opened the curtain later). Its mount and its first
  // frames are the two longest stalls left (~350 and ~400 ms on a desktop, measured), so the closed curtain stays
  // over them and over its shaders' compile (cardReady, HeroBridge); the inside's first draws finish under the
  // opening. Latched: a replay resets sceneReady, and unmounting would throw the context away
  const ready = useApp((s) => s.sceneReady)
  const [cardOn, setCardOn] = useState(ready)
  if (ready && !cardOn) setCardOn(true)
  const onDrawn = useCallback(() => setCardOn(true), [])

  useEffect(() => {
    settling.inside = false
    settling.card = false
  }, [])

  const live = useRef({ dpr, post, bare, lean })
  useEffect(() => {
    live.current = { dpr, post, bare, lean }
  })

  // R3F deliberately loses the context when the canvas unmounts — that is not a GPU failure
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  return (
    <>
      <Canvas
        className="stage-canvas"
        frameloop={active ? 'always' : 'never'}
        dpr={dpr}
        shadows={q.shadows ? 'percentage' : false}
        camera={{ fov: 40, near: 0.15, far: 900, position: [0, 12, 66] }}
        // MSAA on the canvas is only worth it on strong GPUs: weak ones spend most of a frame resolving it
        gl={{ antialias: FORCED_AA !== null ? FORCED_AA === '1' : quality === 'high', powerPreference: 'high-performance', preserveDrawingBuffer: CAPTURE, toneMapping: LOOK.agx ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping, toneMappingExposure: LOOK.exposure, stencil: false }}
        onCreated={(state) => {
          const { gl } = state
          // in production, don't ask the driver for every shader's log: that call blocks until the compile is done
          gl.debug.checkShaderErrors = import.meta.env.DEV
          // the extensions three asks for lazily, asked before anything is queued (askExtensions)
          askExtensions(gl)
          // clicks (the signpost) must reach both halves of the scene, whatever the camera is drawing
          state.raycaster.layers.enableAll()
          if (import.meta.env.DEV) {
            Object.assign((window as unknown as { __elan: object }).__elan ?? {}, { r3f: state })
            // dev: __elan.exportScene() writes the 3D world out for Blender (scripts/blender/environment)
            void import('../dev/sceneExport')
          }
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault()
            if (mounted.current) onContextLost()
          })
        }}
        aria-hidden
      >
        {/* Smoothness comes first: give up resolution (then the post stack) the moment frames miss the display's
            refresh, and only take it back after long stretches with no misses, never past a level that missed */}
        {tuning && !FORCED_DPR && (
          <FrameGovernor
            onDecline={(severe) => {
              // resolution only: switching the post stack off mid-show recompiles every material for the
              // direct-to-canvas path, a multi-second freeze on weak GPUs (the tier already chose post or not)
              const d = live.current.dpr
              if (d > floor + 0.04) {
                setDpr(severe ? floor : Math.max(floor, +(d - 0.15).toFixed(2)))
                return true
              }
              if (quality !== 'low' && post && !live.current.lean) {
                setLean(true)
                return true
              }
              if (post && !live.current.bare) {
                setBare(true)
                return true
              }
              return false
            }}
            onExhausted={(severe) => capTier(quality, severe)}
            onIncline={() => {
              const d = live.current.dpr
              if (d >= native - 0.01) return false
              setDpr(Math.min(native, +(d + 0.08).toFixed(2)))
              return true
            }}
            onSet={(to) => {
              const d = +Math.min(native, Math.max(floor, to)).toFixed(2)
              if (Math.abs(d - live.current.dpr) < 0.01) return false
              setDpr(d)
              return true
            }}
            level={() => live.current.dpr}
          />
        )}
        <Suspense fallback={null}>
          <Sliced>
            <World quality={quality} textures={textures} images={images} />
            <Step i={WARM_STEP}>
              <FirstFrame onReady={onReady} onDrawn={onDrawn} offscreen={post} />
              <Warmup offscreen={post} />
            </Step>
          </Sliced>
        </Suspense>
        {/* the walk, in its own boundary (its code arriving must never suspend the show), mounted after ShowCamera so it
            takes the camera from the show each frame */}
        <Suspense fallback={null}>
          <Walk offscreen={post} />
        </Suspense>
        {post && <Post quality={quality} bare={bare} lean={lean} />}
        <ShareCamera />
        <ScanPitch />
      </Canvas>
      {cardOn && <CardCanvas quality={quality} active={active} />}
    </>
  )
}
