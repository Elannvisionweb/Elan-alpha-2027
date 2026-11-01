import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Bloom, BrightnessContrast, ChromaticAberration, EffectComposer, HueSaturation, SMAA, Vignette } from '@react-three/postprocessing'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { SceneImages } from '../lib/assets'
import { qualitySettings, type Quality } from '../lib/device'
import { CameraRig } from './CameraRig'
import { Curtains, createVelvet } from './Curtains'
import { Dust } from './Dust'
import { GroundFog } from './GroundFog'
import { Apparitions, HouseHaze } from './Apparitions'
import { Horror } from './Horror'
import { TitleSign } from './TitleSign'
import { Clown } from './Clown'
import { Signpost } from './Signpost'
import { stage, useApp } from '../lib/store'
import { Lights } from './Lights'
import { Proscenium } from './Proscenium'
import { Props } from './Props'
import { Stage } from './Stage'
import { Tent } from './Tent'
import { useDisposable } from './useDisposable'

/** `?capture` keeps the drawing buffer so automated screenshots include the canvas */
const CAPTURE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('capture')

function FirstFrame({ onReady, offscreen }: { onReady: () => void; offscreen: boolean }) {
  const done = useRef(false)
  useFrame(({ gl, scene, camera }) => {
    if (done.current) return
    done.current = true
    // Warm the GPU while the screen is still black: props that only enter the
    // frame later (the lowered sign, the chandelier, the side walls) would
    // otherwise build shaders and upload textures mid-intro and stall it.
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
    textures.forEach((t) => gl.initTexture(t))
    // With post-processing the scene is drawn into an off-screen buffer, and three.js
    // builds different shader variants for that (no tone mapping, linear output) —
    // compile those, not the on-screen ones.
    const rt = offscreen ? new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }) : null
    const prev = gl.getRenderTarget()
    gl.setRenderTarget(rt)
    const pending = gl.compileAsync(scene, camera).catch(() => gl.compile(scene, camera))
    gl.setRenderTarget(prev)
    pending.finally(() => {
      rt?.dispose()
      requestAnimationFrame(onReady)
    })
  })
  return null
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

function World({ quality, textures, images }: { quality: Quality; textures: SceneTextures; images: SceneImages }) {
  const q = qualitySettings[quality]
  const velvet = useDisposable(() => {
    const m = createVelvet()
    return { m, map: m.map!, bump: m.bumpMap! }
  })
  return (
    <>
      <color attach="background" args={['#020102']} />
      {/* the tent still fades into murk at the back, but the stage stays clear */}
      <fogExp2 attach="fog" args={['#060304', 0.034]} />
      <CameraRig />
      <Lights shadows={q.shadows} />
      <Tent bannerLeft={textures.bannerLeft} bannerRight={textures.bannerRight} />
      <Stage shadows={q.shadows} />
      <Proscenium velvet={velvet.m} />
      <Curtains material={velvet.m} castShadow={q.shadows} idle={quality !== 'low'} />
      <TitleSign shadows={q.shadows} />
      <Signpost image={images.signpost} shadows={q.shadows} />
      <Clown head={images.clownHead} tongue={images.clownTongue} shadows={q.shadows} />
      <Horror shadows={q.shadows} practicalLights={q.practical} face={textures.watcherFace} />
      <Props shadows={q.shadows} elephant={textures.elephant} jesterMask={textures.jesterMask} porcelainMask={textures.porcelainMask} watcherFace={textures.watcherFace} />
      <Dust count={q.dust} />
      {q.fog && <GroundFog />}
      {q.fog && <HouseHaze />}
      <Apparitions porcelain={textures.porcelainMask} jester={textures.jesterMask} />
      {/* in-scene environment for the gilt and brass — no HDR download needed */}
      <Environment resolution={128} frames={1} environmentIntensity={0.22}>
        <Lightformer form="rect" intensity={2} color="#d8cdb0" position={[0, 6, 6]} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#ff2a1a" position={[-8, 3, 0]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={1} color="#7fa6c0" position={[8, 3, 0]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer form="ring" intensity={1.2} color="#ffe0c0" position={[0, 9, -4]} scale={3} />
      </Environment>
    </>
  )
}

/** Splits the colour channels for a few frames whenever the lights stutter. */
function useGlitchOffset() {
  const offset = useMemo(() => new THREE.Vector2(0, 0), [])
  useFrame(({ clock }) => {
    const dark = 1 - stage.flicker
    const jitter = Math.sin(clock.elapsedTime * 90) * 0.5 + 0.5
    offset.set(0.0004 + dark * 0.006 * jitter, dark * 0.002)
  })
  return offset
}

function Post({ quality }: { quality: Quality }) {
  const offset = useGlitchOffset()
  return (
    // MSAA render targets come out black on some integrated GPUs, so anti-alias with SMAA instead
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {/* the marquee glow is part of the show */}
      <Bloom mipmapBlur levels={quality === 'high' ? 6 : 4} intensity={0.95} luminanceThreshold={0.78} luminanceSmoothing={0.2} radius={0.72} />
      <ChromaticAberration offset={offset} radialModulation={false} modulationOffset={0} />
      <HueSaturation saturation={-0.08} />
      <BrightnessContrast brightness={0} contrast={0.06} />
      <Vignette offset={0.18} darkness={1.0} />
      {quality === 'high' ? <SMAA /> : <></>}
    </EffectComposer>
  )
}

export interface StageSceneProps {
  quality: Quality
  images: SceneImages
  active: boolean
  onReady: () => void
  onContextLost: () => void
}

/** The WebGL hero. Rendering pauses whenever the hero is scrolled out of view. */
export default function StageScene({ quality, images, active, onReady, onContextLost }: StageSceneProps) {
  const textures = useImageTextures(images)
  const q = qualitySettings[quality]
  const [dpr, setDpr] = useState(Math.min(q.dpr[1], window.devicePixelRatio || 1))
  const [post, setPost] = useState(q.post)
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
      camera={{ fov: 45, near: 0.5, far: 80, position: [0, 4.5, 10] }}
      gl={{ antialias: !q.post, powerPreference: 'high-performance', preserveDrawingBuffer: CAPTURE, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.9, stencil: false }}
      onCreated={(state) => {
        const { gl } = state
        if (import.meta.env.DEV) Object.assign((window as unknown as { __elan: object }).__elan ?? {}, { r3f: state })
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          if (mounted.current) onContextLost()
        })
      }}
      aria-hidden
    >
      {tuning && <PerformanceMonitor
        flipflops={3}
        onDecline={() => {
          const { dpr: d, post: p } = live.current
          const min = q.dpr[0]
          if (d > min + 0.04) setDpr(Math.max(min, +(d - 0.15).toFixed(2)))
          else if (p) setPost(false)
        }}
      />}
      <Suspense fallback={null}>
        <World quality={quality} textures={textures} images={images} />
        <FirstFrame onReady={onReady} offscreen={post} />
      </Suspense>
      {post && <Post quality={quality} />}
    </Canvas>
  )
}
