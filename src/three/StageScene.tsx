import { Halos } from './show/Halos'
import { Environment, useEnvironment } from '@react-three/drei'
import { Canvas, createPortal, useFrame } from '@react-three/fiber'
import { Bloom, BrightnessContrast, DepthOfField, EffectComposer, FXAA, HueSaturation, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { SMAAPreset, ToneMappingMode, type DepthOfFieldEffect, type SMAAEffect } from 'postprocessing'
import * as THREE from 'three'
import type { SceneImages } from '../lib/assets'
import { prefersReducedMotion, qualitySettings, type Quality } from '../lib/device'
import { Curtains, createVelvet } from './Curtains'
import { MidwayCurtain } from './show/MidwayCurtain'
import { GroundFog } from './GroundFog'
import { TitleSign } from './TitleSign'
import { Clown } from './Clown'
import { Signpost } from './Signpost'
import { stage, useApp } from '../lib/store'
import { Sharpen } from './Sharpen'
import { Grade } from './Grade'
import { Audience } from './show/Audience'
import { House } from './show/House'
import { BigTop } from './show/BigTop'
import { CLOWN_OFFSET, Director, Motes, ShowCamera, ShowLights, SIGN_OFFSET } from './show/Direction'
import { CAM_START_Z, DECK_Y, GROUND_Y, markPoint, rakeY, show, TENT_R } from './show/state'
import { LANDING_R } from './show/layout'
import { DOOR_H, PLAZA_GROUND } from './show/Outside'
import { PlazaInlays } from './show/PlazaInlays'
import { ThrownCard } from './show/ThrownCard'
import { LAYER, Zone } from './show/Zone'
import { ActWorld, MoonShafts } from './show/Atmosphere'
import { Midway } from './show/Midway'
import { ComeBackBoard, MidwayAvenue, MidwayFog, NightSky, SideshowBanners, TentExterior } from './show/Outside'
import { FarField, FerrisWheel, Footprints, LampPosts, Lure, Skyline } from './show/Fairground'
import { Fireworks, ProniteStage } from './show/Pronite'
import ExploreMode from '../explore/ExploreMode'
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
import { InsideShow } from './inside/InsideShow'
import { useDisposable } from './useDisposable'
import { LOOK, restyleScene, restyled } from './look'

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
/** milliseconds of warming work per frame, so the loader keeps animating smoothly */
const WARM_BUDGET = 6

useEnvironment.preload({ files: '/hdri/circus_arena_1k.hdr' })

/**
 * Gets every shader and texture ready before the show is revealed, spread over many frames.
 * Three steps: upload textures a few at a time; compile every shader in parallel (off the main thread where
 * the browser can); then draw each object once into a one-pixel target, a small batch per frame. That last
 * step matters on Windows (ANGLE / Direct3D), which finishes a shader only on its first real draw — done all
 * at once it froze the loader for seconds. Until it's done the scene isn't drawn at all (the loader covers it):
 * a normal frame would otherwise do all that work in the foreground in one go.
 */
function FirstFrame({ onReady, offscreen }: { onReady: () => void; offscreen: boolean }) {
  const st = useRef<{
    step: 'start' | 'textures' | 'compiling' | 'drawing' | 'done'
    textures: THREE.Texture[]
    objects: THREE.Object3D[]
    lights: THREE.Object3D[]
    rt: THREE.WebGLRenderTarget | null
    restore: (() => void) | null
  }>({ step: 'start', textures: [], objects: [], lights: [], rt: null, restore: null })
  useEffect(() => () => {
    st.current.restore?.()
    st.current.rt?.dispose()
  }, [])
  useFrame(({ gl, scene, camera }) => {
    const s = st.current
    if (s.step === 'done' || s.step === 'compiling') return
    const t0 = performance.now()
    if (s.step === 'start') {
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
      s.step = 'textures'
    }
    if (s.step === 'textures') {
      // full anisotropic filtering, or everything viewed at an angle (floor, signs, wings) goes soft
      const aniso = Math.min(16, gl.capabilities.getMaxAnisotropy())
      while (s.textures.length && performance.now() - t0 < WARM_BUDGET) {
        const t = s.textures.pop()!
        t.anisotropy = aniso
        gl.initTexture(t)
      }
      if (s.textures.length) return
      // With post-processing the scene is drawn into an off-screen buffer, and three.js builds different
      // shader variants for that (no tone mapping, linear output): compile those, not the on-screen ones.
      // Everything the show will ever draw, not just what this frame sees (the tent's inside, the banners
      // still up in the flies)
      const rt = offscreen ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null
      const prev = gl.getRenderTarget()
      gl.setRenderTarget(rt)
      const pending = warmAll(gl, scene, camera)
      gl.setRenderTarget(prev)
      s.step = 'compiling'
      void pending.finally(() => {
        rt?.dispose()
        s.lights.length = 0
        s.objects.length = 0
        scene.traverse((o) => {
          if ((o as THREE.Light).isLight) s.lights.push(o)
          else if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) s.objects.push(o)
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
    // drawing: 2 objects per batch so no single batch stalls ANGLE/Direct3D
    while (s.objects.length && performance.now() - t0 < WARM_BUDGET) {
      drawBatch(gl, scene, camera, s.objects.splice(0, 2), s.rt)
    }
    if (s.objects.length) return
    s.restore?.()
    s.restore = null
    s.rt?.dispose()
    s.rt = null
    s.step = 'done'
    scene.visible = true
    requestAnimationFrame(onReady)
  })
  return null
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
  return everything(scene, camera, () => gl.compileAsync(scene, camera).catch(() => gl.compile(scene, camera)))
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
    const pending = warmAll(gl, scene, camera)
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
      t.anisotropy = 4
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
      {/* explore mode: takes the camera from the show while the visitor walks the midway (after ShowCamera on purpose) */}
      <ExploreMode />
      <ShowLights shadows={q.shadows} />
      {/* inside the tent: drawn only while the camera can see in (see Zone.tsx) */}
      <Zone layer={restyled ? LAYER.inside : 0}>
        <BigTop bannerLeft={textures.bannerLeft} bannerRight={textures.bannerRight} rich={quality === 'high'} banners={!restyled} />
        {/* modelled figures on every tier (fest night): the low tier draws only their light versions, no near rows.
            The gilt look keeps the painted rows on the low tier */}
        {SKIP.has('house') ? null : quality === 'low' && !restyled ? <Audience step={2 * q.seatStep} /> : <House near={quality === 'high' ? 40 : quality === 'medium' ? 21 : 0} closeCull={quality === 'low'} />}
        <Turntable shadows={q.shadows} reflect={q.reflect} fine={quality !== 'low'} hiRes={quality === 'high'} />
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
      </Zone>
      {restyled ? <MidwayCurtain /> : <HouseCurtain material={velvet.m} shadows={q.shadows} idle={quality !== 'low'} />}
      {/* outside on the midway (in the gilt look these stood in the tent) */}
      <Zone layer={restyled ? LAYER.outside : 0}>
        <TitleSway>
          {!SKIP.has('title') && <TitleSign shadows={q.shadows} />}
        </TitleSway>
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
            {!SKIP.has('avenue') && <MidwayAvenue detail={quality !== 'low'} mirror={quality === 'high'} />}
            {!BLEND_ROAD && !SKIP.has('banners') && <SideshowBanners />}
            {!BLEND_ROAD && !SKIP.has('board') && <ComeBackBoard />}
            {!SKIP.has('fog') && <MidwayFog layers={quality === 'low' ? 1 : 3} />}
            {/* the fairground round the midway: the land, lamp posts, footprints, the wheel, the skyline */}
            {!SKIP.has('far') && <FarField />}
            {!SKIP.has('skyline') && <Skyline quality={quality} />}
            {!SKIP.has('wheel') && <FerrisWheel quality={quality} />}
            {!SKIP.has('lamps') && <LampPosts quality={quality} />}
            {quality !== 'low' && !PLAZA_GROUND && <Footprints />}
            <Lure />
            {!SKIP.has('stage') && <ProniteStage quality={quality} />}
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
      </Zone>
      <pointLight position={[0, 15, -11]} color={LOOK.practical[0]} intensity={180 * LOOK.practical[2]} distance={26} decay={2} />
      <pointLight position={[0, rakeY(54) + 5, 58]} color={LOOK.practical[1]} intensity={70 * LOOK.practical[2]} distance={20} decay={2} />
      {!SKIP.has('motes') && <Motes count={q.dust} />}
      {/* a real circus arena (CC0, Poly Haven), reflected in all the gilt and lacquer */}
      <Environment files="/hdri/circus_arena_1k.hdr" environmentIntensity={LOOK.env} environmentRotation={[0, 2.2, 0]} />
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
  const mark = useMemo(() => markPoint(new THREE.Vector3()), [])
  const target = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const e = dof.current
    if (!e) return
    const c = show.beat.close
    target.set(mark.x, mark.y + 1.6, mark.z + 0.5)
    e.target = target
    e.bokehScale = 2.4 * c
  })
  return dof
}

function Post({ quality }: { quality: Quality }) {
  return quality === 'low' ? <LeanPost /> : <FullPost quality={quality} />
}

/**
 * The weak-GPU chain: a contrast-adaptive sharpen, a small glow, tone mapping with the grade's colour, and anti-aliasing. The full chain costs
 * ~10 ms a frame on an integrated GPU, and that budget buys more spent on resolution: a sharp picture at the display's own pixels
 * reads better than a graded one stretched up from half of them.
 */
function LeanPost() {
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {/* crisp edges and lettering wherever the picture is drawn below the screen's own density */}
      {!LEAN_OFF.has('nosharp') && <Sharpen amount={0.75} />}
      {/* a small glow, so bulbs, neon and the sign read as light, not as flat white shapes */}
      {!LEAN_OFF.has('nobloom') && <Bloom mipmapBlur levels={3} intensity={LOOK.bloom[1] * 0.85} luminanceThreshold={LOOK.bloom[0]} luminanceSmoothing={0.12} radius={0.45} />}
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
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {/* the costly passes (the glitch's sharpen, depth of field) only where the GPU has room */}
      <Sharpen split={offset} amount={rich ? 0.6 : 0.7} />
      {rich && <DepthOfField ref={dof} worldFocusRange={5.5} bokehScale={0} height={620} />}
      {/* only the true highlights bloom: lamps and gilt catching a spot */}
      <Bloom mipmapBlur levels={rich ? 6 : 3} intensity={LOOK.bloom[1]} luminanceThreshold={LOOK.bloom[0]} luminanceSmoothing={0.12} radius={0.45} />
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
 * The card is drawn after grading, directly to the screen: it stays razor sharp, and depth of field and
 * bloom never touch the text. It is lit by its own rig inside ThrownCard, not left flat.
 */
function CardPass({ quality, post }: { quality: Quality; post: boolean }) {
  const cardScene = useMemo(() => new THREE.Scene(), [])
  const warmed = useRef(0)
  useFrame(({ gl, camera }) => {
    // the card's materials, compiled a few frames in (once its textures exist), not on the throw
    if (warmed.current++ === 20) void warmAll(gl, cardScene, camera).finally(() => prerender(gl, cardScene, camera, false))
  })
  useFrame(({ gl, scene, camera }) => {
    if (!post) gl.render(scene, camera)
    const auto = gl.autoClear
    gl.autoClear = false
    gl.clearDepth()
    gl.render(cardScene, camera)
    gl.autoClear = auto
  }, 2)
  return createPortal(
    // the card brings its own small light rig (a cold key, the act's rim, a low fill), placed round it each frame
    <ThrownCard fine={quality !== 'low'} />,
    cardScene,
  )
}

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
function FrameGovernor({ onDecline, onIncline, level }: { onDecline: () => boolean; onIncline: () => boolean; level: () => number }) {
  const s = useRef({ last: 0, deltas: [] as number[], quiet: 0, ceiling: Infinity, cleanWindows: 0 })
  useFrame(() => {
    const now = performance.now()
    const st = s.current
    const d = st.last ? now - st.last : 0
    st.last = now
    // tab switches and long stalls (asset uploads) are not the render rate
    if (!d || d > 250) return
    if (st.quiet > now) return
    st.deltas.push(d)
    if (st.deltas.length < 120) return
    const missed = st.deltas.filter((x) => x > 25).length / st.deltas.length
    // frames that missed 60Hz without falling to 40fps: a steady 45fps is still a dropped-frame look
    const slow = st.deltas.filter((x) => x > 20).length / st.deltas.length
    st.deltas.length = 0
    if (missed > 0.03 || slow > 0.25) {
      st.ceiling = Math.min(st.ceiling, level() - 0.01)
      st.cleanWindows = 0
      if (onDecline()) st.quiet = now + 2500
    } else if (missed === 0 && slow < 0.02) {
      // about ten clean seconds before trying for more
      if (++st.cleanWindows >= 5 && level() + 0.08 < st.ceiling) {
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
  // resolution changes reallocate render targets — never during the choreographed intro
  const tuning = useApp((s) => s.phase === 'ready')

  const live = useRef({ dpr, post })
  useEffect(() => {
    live.current = { dpr, post }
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
        // clicks (the signpost) must reach both halves of the scene, whatever the camera is drawing
        state.raycaster.layers.enableAll()
        if (import.meta.env.DEV) Object.assign((window as unknown as { __elan: object }).__elan ?? {}, { r3f: state })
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
          onDecline={() => {
            // resolution only: switching the post stack off mid-show recompiles every material for the
            // direct-to-canvas path, a multi-second freeze on weak GPUs (the tier already chose post or not)
            const d = live.current.dpr
            if (d > floor + 0.04) {
              setDpr(Math.max(floor, +(d - 0.15).toFixed(2)))
              return true
            }
            return false
          }}
          onIncline={() => {
            const d = live.current.dpr
            if (d >= native - 0.01) return false
            setDpr(Math.min(native, +(d + 0.08).toFixed(2)))
            return true
          }}
          level={() => live.current.dpr}
        />
      )}
      <Suspense fallback={null}>
        <World quality={quality} textures={textures} images={images} />
        <FirstFrame onReady={onReady} offscreen={post} />
        <Warmup offscreen={post} />
      </Suspense>
      {post && <Post quality={quality} />}
      <Suspense fallback={null}>
        <CardPass quality={quality} post={post} />
      </Suspense>
    </Canvas>
  )
}
