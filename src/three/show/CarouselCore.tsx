import { useGLTF } from '@react-three/drei'
import { useFrame, useLoader } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../../lib/store'
import { prefersReducedMotion } from '../../lib/device'
import { noise } from '../dread'
import { albedoAo, prepareAo } from '../bakedAo'
import { weathered } from '../weathered'
import { useDisposable } from '../useDisposable'
import { LOOK, restyled } from '../look'
import { show } from './state'
import { PAL, mix, shade } from '../../lib/palette'
import { onEvictLanding } from '../../lib/evict'
import { BitmapTextureLoader } from '../bitmapTexture'

const URL = '/models/carousel.glb'
useGLTF.preload(URL)
onEvictLanding(() => useGLTF.clear(URL))

/** restyled colours: the palette's roles in place of candy red, bone, brass and tungsten */
const C = restyled
  ? { boards: LOOK.wood, red: shade(PAL.signal, 0.5), bone: mix(PAL.text, PAL.metal, 0.3), brass: shade(PAL.metal, 0.6), under: shade(PAL.surface, 0.9), rust: shade(PAL.surface, 1.1), enamelUnder: shade(PAL.metal, 0.8), dead: shade(PAL.surface, 0.6) }
  : { boards: '#2a1e18', red: '#7a0c16', bone: '#d4c9b2', brass: '#5a4c30', under: '#3a2618', rust: '#4a2410', enamelUnder: '#8a7e6a', dead: '#181210' }
/** the carousel bulbs, linear and over-bright for bloom */
const BULB = restyled ? new THREE.Color(mix(PAL.lightCore, PAL.lightHalo, 0.4)).multiplyScalar(1.6) : new THREE.Color(1.6, 0.95, 0.45)

const hsl = { h: 0, s: 0, l: 0 }
const target = new THREE.Color()
/**
 * The horses' paint lives in their vertex colours (scripts/blender/carousel.py paint_horse): candy-red
 * blankets and manes, a pink coat, bone, brown chips. In the restyled look the warm ones take the palette's
 * roles (red to signal, pink to interact, bone to text, brown chips to metal), each keeping its brightness.
 */
function repaintHorses(geo: THREE.BufferGeometry) {
  const col = geo.getAttribute('color') as THREE.BufferAttribute | undefined
  if (!col || geo.userData.repainted) return
  geo.userData.repainted = true
  const roles = { red: new THREE.Color(PAL.signal), pink: new THREE.Color(PAL.interact), bone: new THREE.Color(PAL.text), brown: new THREE.Color(PAL.metal) }
  const c = new THREE.Color()
  for (let i = 0; i < col.count; i++) {
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i))
    c.getHSL(hsl)
    const warm = hsl.h < 0.17 || hsl.h > 0.94
    const v = Math.max(c.r, c.g, c.b)
    if (!warm || v < 0.004) continue
    if (hsl.s > 0.6 && c.g < c.r * 0.4) target.copy(roles.red)
    else if (c.r > 0.3 && c.g < c.r * 0.85 && c.b < c.r * 0.85 && c.g / c.r < 0.8) target.copy(roles.pink)
    else if (v > 0.25) target.copy(roles.bone)
    else target.copy(roles.brown)
    // same brightness as the original paint
    target.multiplyScalar(v / Math.max(1e-4, target.r, target.g, target.b))
    col.setXYZ(i, target.r, target.g, target.b)
  }
  col.needsUpdate = true
}

/** the lamps whose beams the mirrors catch: the follow-spot and two of the beam rigs on the truss */
const GLINT_SRC = [new THREE.Vector3(-4, 24, 18), new THREE.Vector3(0, 24.4, 15.5), new THREE.Vector3(14.8, 24.4, 4.7)]
const GLINT = { k: { value: 0 }, color: { value: new THREE.Color(PAL.lightCore) }, dirs: { value: GLINT_SRC.map(() => new THREE.Vector3(0, 1, 0)) } }
const tmpV = new THREE.Vector3()

/**
 * Old mirror glass catching the beams: a hard glint where a facet reflects one of the lamps into the lens,
 * so as the ride turns the panels flash one after another. Pure shader, no light.
 */
function glinting(m: THREE.MeshStandardMaterial) {
  if (!restyled) return m
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlintK = GLINT.k
    sh.uniforms.uGlintColor = GLINT.color
    sh.uniforms.uGlintDirs = GLINT.dirs
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlintK;\nuniform vec3 uGlintColor;\nuniform vec3 uGlintDirs[3];')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 rv = reflect(-normalize(vViewPosition), normal);
        float gl = 0.0;
        for (int i = 0; i < 3; i++) gl += pow(max(dot(rv, uGlintDirs[i]), 0.0), 90.0);
        totalEmissiveRadiance += uGlintColor * gl * uGlintK;`,
      )
  }
  m.customProgramCacheKey = () => 'glint'
  return m
}

/** height of the torn canopy over the horses; keep in step with CANOPY_Z in scripts/blender/carousel.py */
export const CAROUSEL_CANOPY = 5.6

/**
 * The broken carousel at the centre of the ring: a drum of warped mirrors (some blacked out), eight
 * barley-twist poles and six horses, one headless, one down to its ribs, one slid down its pole;
 * one pole bent and empty. Modelled in Blender (asset-src/blender/elan-stage.blend, built by
 * scripts/blender/carousel.py) with its ambient occlusion baked in Cycles.
 * Only the geometry comes from the file: the materials are made here to match the rest of the stage.
 */
export const CAROUSEL_AO = '/assets/stage/carousel-ao.webp'

export function CarouselCore({ shadows, capture: live = true }: { shadows: boolean; capture?: boolean }) {
  const { scene } = useGLTF(URL)
  const ao = useLoader(BitmapTextureLoader, CAROUSEL_AO)
  const res = useDisposable(() => {
    // glTF UVs run top-down
    prepareAo(ao, false)
    const std = (color: string, roughness: number, metalness = 0) => albedoAo(new THREE.MeshStandardMaterial({ color, roughness, metalness }), ao, 0.8)
    const mats: Record<string, THREE.Material> = {
      boards: weathered(std(C.boards, 0.86), { scale: 0.9, mottle: 0.45, rough: 0.2 }),
      paint_red: weathered(std(C.red, 0.62), { scale: 0.7, chips: 0.16, under: C.under }),
      bone: weathered(std(C.bone, 0.72), { scale: 0.6, chips: 0.12, under: C.under, mottle: 0.25 }),
      // the horses' paint is in the vertex colours (body, mane, blanket, chips): see carousel.py paint_horse
      enamel: (() => {
        const m = weathered(std('#ffffff', 0.46), { scale: 0.35, chips: 0.1, under: C.enamelUnder, mottle: 0.18, rough: 0.2 })
        m.vertexColors = true
        return m
      })(),
      brass: weathered(std(C.brass, 0.58, 0.5), { scale: 0.4, chips: 0.2, under: '#2e4a40', rough: 0.3 }),
      iron: weathered(std('#141214', 0.62, 0.6), { scale: 0.5, chips: 0.22, under: C.rust, rough: 0.3 }),
      // old glass, cold and warped: it reflects the tent itself (captured below)
      mirror: glinting(new THREE.MeshStandardMaterial({ color: '#9aa0b0', roughness: 0.16, metalness: 1, aoMap: ao })),
      mirror_dead: std('#060507', 0.5),
      bulb: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      bulb_dead: new THREE.MeshStandardMaterial({ color: C.dead, roughness: 0.3 }),
    }
    const reflection = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    // Attach envMap at creation so FirstFrame compiles the mirror shader ahead of time (zero mid-intro compile stall)
    ;(mats.mirror as THREE.MeshStandardMaterial).envMap = reflection.texture
    return { mats, ao, reflection }
  })
  const core = useMemo(() => {
    const root = scene.clone(true)
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const name = (m.material as THREE.Material).name
      m.material = res.mats[name] ?? res.mats.bone
      if (restyled && name === 'enamel') repaintHorses(m.geometry)
      m.userData.lookSkip = true
      m.castShadow = shadows && !name.startsWith('bulb')
      m.receiveShadow = shadows
    })
    return root
  }, [scene, res, shadows])

  // The arena HDRI is nearly black in the directions the glass faces, so the mirrors would read as holes.
  // Instead the tent is photographed once from inside the drum, with the house lights up and the cast
  // hidden (they move; a frozen copy of them in the glass would give the trick away).
  const capture = useMemo(() => {
    const c = new THREE.CubeCamera(0.4, 220, res.reflection)
    // the mirrors only see inside the tent (default layer 0 + LAYER.inside 1), skipping the outside midway
    c.layers.set(0)
    c.layers.enable(1)
    return c
  }, [res])
  const captureFace = useRef(0)
  useFrame(({ gl, scene: world, camera }) => {
    const mirror = res.mats.mirror as THREE.MeshStandardMaterial
    // Spread the 6 cube faces across 6 consecutive frames (1 face/frame) so the capture never drops a frame.
    if (captureFace.current < 6 && live && world.visible && stage.lights > 0.97 && stage.flicker > 0.97) {
      const face = captureFace.current++
      const hidden: THREE.Object3D[] = []
      world.traverse((o) => {
        if (o.visible && ((o as THREE.SkinnedMesh).isSkinnedMesh || o.userData.apparition || o === core)) hidden.push(o)
      })
      hidden.forEach((o) => (o.visible = false))
      core.getWorldPosition(capture.position)
      capture.position.y += 1.2
      capture.updateMatrixWorld()
      if (capture.coordinateSystem !== gl.coordinateSystem) {
        capture.coordinateSystem = gl.coordinateSystem
        capture.updateCoordinateSystem()
      }
      const prevTarget = gl.getRenderTarget()
      const prevFace = gl.getActiveCubeFace()
      const prevMip = gl.getActiveMipmapLevel()
      const prevXr = gl.xr.enabled
      gl.xr.enabled = false
      res.reflection.texture.generateMipmaps = face === 5
      gl.setRenderTarget(res.reflection, face, 0)
      gl.render(world, capture.children[face] as THREE.PerspectiveCamera)
      gl.setRenderTarget(prevTarget, prevFace, prevMip)
      gl.xr.enabled = prevXr
      hidden.forEach((o) => (o.visible = true))
    }
    const k = (0.15 + 0.85 * stage.lights) * (0.45 + 0.55 * stage.flicker)
    // the glass dims with the house: in a blackout it holds only the bulbs' afterglow
    mirror.envMapIntensity = 2.1 * k
    // the beams' sources, as seen from the camera, for the glints (follow-spot lamp and the two beam rigs)
    GLINT.k.value = restyled ? 1.4 * k * (1 - 0.8 * show.cut) : 0
    GLINT_SRC.forEach((p, i) => GLINT.dirs.value[i].copy(p).sub(tmpV.setFromMatrixPosition(core.matrixWorld)).normalize().transformDirection(camera.matrixWorldInverse))
    ;(res.mats.bulb as THREE.MeshBasicMaterial).color.copy(BULB).multiplyScalar(k * (1 - 0.9 * show.cut))
  })

  // an abandoned ride that never stopped: it turns by itself, slowly, catching now and then
  const ride = useRef<THREE.Group>(null)
  const turn = useRef({ a: 0 })
  useFrame(({ clock }, dt) => {
    if (!ride.current || prefersReducedMotion()) return
    const t = clock.elapsedTime
    const catching = noise(t * 0.18 + 4.2)
    const speed = 0.07 * THREE.MathUtils.smoothstep(catching, 0.32, 0.62) + Math.max(0, Math.sin(t * 9)) * 0.004 * (catching > 0.3 && catching < 0.4 ? 1 : 0)
    turn.current.a += Math.min(dt, 1 / 20) * speed
    ride.current.rotation.y = turn.current.a
  })

  return (
    <group ref={ride}>
      <primitive object={core} />
    </group>
  )
}
