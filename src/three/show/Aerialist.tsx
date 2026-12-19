import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { PerformerId } from '../../data/pages/show'
import { prefersReducedMotion, aniso } from '../../lib/device'
import { smoother } from '../../lib/showTimeline'
import { PAL, mix } from '../../lib/palette'
import { actWorlds } from '../look'
import { useDisposable } from '../useDisposable'
import { paintRibbon } from './bannerArt'
import castLayers from './castLayers.json'
import { CUT, isCutout, makeShadow, ropeLook } from './castLook'
import { BEAM_AIM, BEAM_R, LAMP, RH, RW, beamFrag, beamVert, hash, layerFrag, layerVert, poolFrag, projectionLevel, SCAN, titleFrag, uvVert } from './PaintedBanner'
import { PERFORMER_R, show } from './state'
import { BitmapTextureLoader } from '../bitmapTexture'

/*
 * The third act: the aerialist jester, hanging upside down in a hoop high over his mark (the client's painting,
 * design-refs/cast/aerialist/aerialist-src.png, cut by scripts/build-aerialist.py). A projection like the others,
 * on a rope of light that runs up out of frame into the rigging.
 *
 * Nothing here is a looped keyframe: the motion is a few small springs pushed by the swing, so it never repeats
 * exactly and every part arrives a little after the part that moves it. The rope swings at a long pendulum's
 * pace and slowly winds and unwinds (a hung weight twists on its rope); the hoop rocks on the rope a beat behind
 * the swing; the head lags the hoop; the long arm that loops below him trails the swing and ripples like a ribbon;
 * the rope gives a little at the bottom of each swing. In his own act the swing grows, he turns further on the
 * rope, and every few seconds he drops on the rope and is caught by it, bouncing.
 */

type LayerMeta = { name: string; rect: [number, number, number, number]; z: number }
type Meta = { aspect: number; layers: LayerMeta[]; pivots: Record<'attach' | 'com' | 'neck', [number, number]>; swayY: number; hangTilt: number }
const META = (castLayers as unknown as Record<string, Meta>).aerialist

/** the painting's crop is this tall (hoop top to the bottom of the hanging arm) */
const H_ART = 3.75
/** where the rope ties on to the hoop, above the tub; the figure's lowest point ends up about half a metre up */
const ATTACH_Y = 4.25
/** the rope, from the hoop up to the rigging: its length sets the swing's pace */
const ROPE = 6
const G = 9.8
const OMEGA = Math.sqrt(G / ROPE)
/** he hangs higher than the others, so his title is thrown under him, just over the tub, where the close shot sees it */
const TITLE_Y = 0.42
const ORDER: Record<string, number> = { main: 12, head: 14 }
const { damp, clamp } = THREE.MathUtils
const clamp01 = (x: number) => clamp(x, 0, 1)

/** the projection's layer shader, with the free arm's trail and ripple added below the hinge */
const ribbonVert = layerVert
  .replace('uniform float uSeed;', 'uniform float uSeed;\n  uniform float uDrag;\n  uniform float uWave;\n  uniform float uStretch;')
  .replace(
    'vec4 wp = modelMatrix',
    `// below the hinge the arm hangs free: it trails the swing, ripples along its length and stretches as the rope gives
    p.x += uDrag * w * w + uWave * w * sin(uv.y * 11.0 - uTime * 2.3 + uSeed) + uWave * 0.5 * w * sin(uv.y * 23.0 - uTime * 3.7);
    p.y -= uStretch * w;
    vec4 wp = modelMatrix`,
  )

type Props = { id: PerformerId; index: number; angle: number; fine?: boolean; hiRes?: boolean }

/** the silhouette and the cut layers, in the order the component reads them (the stage preloads the same list) */
export const aerialistTextures = (hiRes: boolean) => ['/assets/cast/layers/aerialist/silhouette.webp', ...META.layers.map((l) => `/assets/cast/layers/aerialist/${l.name}-${hiRes ? 2048 : 1024}.webp`)]

export function Aerialist({ id, index, angle, fine = true, hiRes = true }: Props) {
  const meta = META
  const size = hiRes ? 2048 : 1024
  const [sil, ...maps] = useLoader(BitmapTextureLoader, aerialistTextures(hiRes))
  const camera = useThree((s) => s.camera)
  const calm = useMemo(() => prefersReducedMotion(), [])

  const res = useDisposable(() => {
    const world = actWorlds(PAL)[index] ?? actWorlds(PAL)[0]
    const artW = H_ART * meta.aspect
    const [au, av] = meta.pivots.attach
    /** layer uv (x right, y down) to the rig's space: the rope's tie at the origin */
    const at = (u: number, v: number) => new THREE.Vector2((u - au) * artW, (av - v) * H_ART)

    const time = { value: 0 }
    const opacity = { value: 0 }
    const gain = { value: 1.05 }
    const rimK = { value: 0.55 }
    const rim = { value: new THREE.Color(world.key) }
    const band = { value: new THREE.Vector3(0, 0, 0) }
    const drag = { value: 0 }
    const wave = { value: 0 }
    const stretch = { value: 0 }
    const noEye = new THREE.Vector4(0, 0, 0, 0)
    sil.colorSpace = THREE.NoColorSpace

    const geos: THREE.BufferGeometry[] = []
    const mats: THREE.ShaderMaterial[] = []
    const meshes: Record<string, { mesh: THREE.Mesh; centre: THREE.Vector2; z: number }> = {}
    meta.layers.forEach((l, i) => {
      const map = maps[i]
      map.colorSpace = THREE.NoColorSpace
      map.anisotropy = aniso(8)
      const [r0, r1, r2, r3] = l.rect
      const w = (r2 - r0) * artW
      const h = (r3 - r1) * H_ART
      const free = l.name === 'main'
      const geo = new THREE.PlaneGeometry(w, h, free ? 6 : 1, free ? 48 : 1)
      const mat = new THREE.ShaderMaterial({
        vertexShader: free ? ribbonVert : layerVert,
        fragmentShader: layerFrag,
        uniforms: {
          uMap: { value: map },
          uSil: { value: sil },
          uRect: { value: new THREE.Vector4(r0, r1, r2, r3) },
          uTexel: { value: new THREE.Vector2(1 / ((r2 - r0) * size * meta.aspect), 1 / ((r3 - r1) * size)) },
          uTime: time,
          uSwayAmp: { value: 0 },
          uSwayHinge: { value: free ? clamp01((r3 - meta.swayY) / (r3 - r1)) : 0 },
          uSeed: { value: index * 2.3 + i },
          uRim: rim,
          uRimK: rimK,
          uOpacity: opacity,
          uGain: gain,
          uEye0: { value: noEye },
          uEye1: { value: noEye },
          uBlink: { value: 0 },
          uLayerW: { value: w },
          uBand: band,
          uCut: CUT,
          uScan: SCAN,
          ...(free ? { uDrag: drag, uWave: wave, uStretch: stretch } : {}),
        },
        transparent: true,
        premultipliedAlpha: true,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.renderOrder = ORDER[l.name] ?? 12
      mesh.frustumCulled = false
      geos.push(geo)
      mats.push(mat)
      meshes[l.name] = { mesh, centre: at((r0 + r2) / 2, (r1 + r3) / 2), z: l.z }
    })

    // the swing hangs from the rigging; the rig (hoop, figure) hangs from the rope's end, turned so that his weight
    // sits right under the rope, the way a hung weight comes to rest
    const pend = new THREE.Group()
    pend.position.set(0, ATTACH_Y + ROPE, 0)
    const rig = new THREE.Group()
    rig.position.set(0, -ROPE, 0)
    const hangTilt = -meta.hangTilt
    pend.add(rig)
    const main = meshes.main
    main.mesh.position.set(main.centre.x, main.centre.y, main.z)
    rig.add(main.mesh)
    const neck = at(meta.pivots.neck[0], meta.pivots.neck[1])
    const head = new THREE.Group()
    head.position.set(neck.x, neck.y, meshes.head.z)
    meshes.head.mesh.position.set(meshes.head.centre.x - neck.x, meshes.head.centre.y - neck.y, 0)
    head.add(meshes.head.mesh)
    rig.add(head)

    // the rope: a thread of the projector's light from the hoop up out of frame
    const light = mix(PAL.lightCore, world.key, 0.3)
    const ropeGeo = new THREE.PlaneGeometry(0.035, ROPE)
    ropeGeo.translate(0, -ROPE / 2, 0)
    const ropeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(light).multiplyScalar(0.7), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide })
    const rope = new THREE.Mesh(ropeGeo, ropeMat)
    rope.renderOrder = 11
    rope.frustumCulled = false
    pend.add(rope)

    const beamGeo = new THREE.CylinderGeometry(0.06, 1, 1, 28, 1, true)
    beamGeo.translate(0, -0.5, 0)
    const beamLevel = { value: 0 }
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      uniforms: { uColor: { value: new THREE.Color(light) }, uLevel: beamLevel, uTime: time },
      defines: fine ? { DUST: 1 } : {},
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
    const beam = new THREE.Mesh(beamGeo, beamMat)
    const aim = BEAM_AIM.clone().setY(ATTACH_Y - H_ART * 0.45)
    const dir = aim.clone().sub(LAMP)
    beam.position.copy(LAMP)
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize())
    beam.scale.set(BEAM_R, dir.length(), BEAM_R)
    beam.renderOrder = 8
    beam.frustumCulled = false
    const poolGeo = new THREE.PlaneGeometry(4.2, 2.6).rotateX(-Math.PI / 2)
    const poolMat = new THREE.ShaderMaterial({ vertexShader: uvVert, fragmentShader: poolFrag, uniforms: { uColor: { value: new THREE.Color(light) }, uLevel: beamLevel }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    const pool = new THREE.Mesh(poolGeo, poolMat)
    pool.position.set(0, 0.02, 0.2)
    pool.scale.set(0.6, 1, 1)
    pool.renderOrder = 8
    const titleGeo = new THREE.PlaneGeometry(RW, RH)
    const titleOpacity = { value: 0 }
    const titleMat = new THREE.ShaderMaterial({ vertexShader: uvVert, fragmentShader: titleFrag, uniforms: { uMap: { value: paintRibbon(id, RW, RH) }, uOpacity: titleOpacity, uScan: SCAN }, transparent: true, premultipliedAlpha: true, depthWrite: false })
    const title = new THREE.Mesh(titleGeo, titleMat)
    title.position.set(0, TITLE_Y, 0.3)
    title.renderOrder = 19

    return {
      scene: { pend, rig, head, rope, beam, pool, title, hangTilt, dispose: () => {} },
      geos: [...geos, ropeGeo, beamGeo, poolGeo, titleGeo],
      mats: [...mats, ropeMat, beamMat, poolMat, titleMat],
      ropeMat,
      ropeLight: new THREE.Color(light),
      beamLevel,
      titleOpacity,
      time,
      opacity,
      rimK,
      band,
      drag,
      wave,
      stretch,
    }
  })

  /** the cut-out look's shadow on the tub (castLook.ts) */
  const shadow = useDisposable(() => makeShadow(2.2, 1.4))
  const root = useRef<THREE.Group>(null)
  const turn = useRef<THREE.Group>(null)
  const st = useRef({ yaw: 0, init: false, shown: 0, act: 0, nextTear: 4.3, tearT: -10, tearY: 1, tearShift: 0 })
  /** the springs: rope swing (angle, speed), the hoop's rock on the rope, the head on the neck, the rope's give */
  const sim = useRef({ th: 0.05, thV: 0, rock: 0, rockV: 0, nod: 0, nodV: 0, drop: 0, dropV: 0, phase: 0, nextDrop: 6 + index })
  const world = useMemo(() => new THREE.Vector3(), [])

  useFrame(({ clock }, dt) => {
    const r = root.current
    const tn = turn.current
    if (!r || !tn) return
    const t = clock.elapsedTime
    const d = Math.min(dt, 1 / 20)
    const b = show.beat
    const s = st.current
    const sc = res.scene
    const me = b.act === index && b.arrive > 0.99 && b.outro < 1

    const { level, focus } = projectionLevel(index)
    s.shown = calm ? level : damp(s.shown, level, 14, d)
    let lit = s.shown
    if (!calm && !isCutout() && lit > 0.01 && lit < 0.97) lit *= hash(Math.floor(t * 22) + index * 13.1) < lit * 1.1 ? 1 : 0.25
    if (!calm && !isCutout()) lit *= 0.95 + 0.05 * Math.sin(t * 7.3 + index * 2) * Math.sin(t * 2.1 + index)
    lit *= 1 - 0.85 * show.cut
    r.visible = lit > 0.004
    if (!r.visible) return

    s.act = damp(s.act, me ? 1 : 0, 2, d)
    const big = 1 + 0.8 * s.act
    const live = calm ? 0 : clamp01(s.shown * 1.2)

    // the springs, in small steps so they stay stable at any frame rate
    const m = sim.current
    if (!calm) {
      const steps = Math.ceil(d / (1 / 120))
      const h = d / steps
      for (let i = 0; i < steps; i++) {
        m.phase += h
        // the swing: a pendulum kept going by small pushes in time with it (as he pumps his weight), never quite even
        const want = 0.07 * big * (0.8 + 0.2 * Math.sin(m.phase * 0.13 + index))
        const pump = (want - Math.abs(m.th) * 1.1) * 0.9 * Math.sign(m.thV || 1) + 0.04 * Math.sin(m.phase * 0.71 + 2)
        const thA = -OMEGA * OMEGA * Math.sin(m.th) - 0.25 * m.thV + pump
        m.thV += thA * h
        m.th += m.thV * h
        // the hoop rocks on the rope's end, pushed by the swing's acceleration; the head on the neck by the hoop's
        const rockA = -11 * m.rock - 1.6 * m.rockV - thA * 1.15
        m.rockV += rockA * h
        m.rock += m.rockV * h
        const nodA = -26 * m.nod - 3.2 * m.nodV - (thA + rockA) * 0.55
        m.nodV += nodA * h
        m.nod += m.nodV * h
        // the rope's give: a stiff spring he settles on (in his act he drops on it every few seconds)
        const dropA = -38 * m.drop - 2.6 * m.dropV
        m.dropV += dropA * h
        m.drop += m.dropV * h
      }
      if (s.act > 0.6 && m.phase > m.nextDrop) {
        m.dropV -= 3.4
        m.nodV += 1.2
        m.nextDrop = m.phase + 4.5 + 2 * hash(m.phase)
      } else if (s.act <= 0.6 && m.phase > m.nextDrop) m.nextDrop = m.phase + 3
    }

    // face the camera, with weight, and the slow wind and unwind of a body on a rope
    const yawWorld = angle + show.angle
    world.set(Math.sin(yawWorld) * PERFORMER_R, 0, Math.cos(yawWorld) * PERFORMER_R)
    const want = Math.atan2(camera.position.x - world.x, camera.position.z - world.z) - yawWorld
    const diff = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw))
    if (!s.init || calm) {
      s.yaw = want
      s.init = true
    } else s.yaw += diff * (1 - Math.exp(-d * 3))
    const twist = (0.26 * Math.sin(t * 0.37 + index) + 0.1 * Math.sin(t * 0.83 + 1.3)) * (1 + 0.9 * s.act) * live
    tn.rotation.y = s.yaw + twist

    sc.pend.rotation.z = m.th * live
    sc.rig.rotation.z = sc.hangTilt + m.rock * live
    sc.rig.position.y = -ROPE + m.drop * live + 0.015 * Math.sin(t * 1.1 + index) * live
    sc.head.rotation.z = clamp(m.nod, -0.07, 0.07) * live + 0.025 * Math.sin(t * 0.6 + 1) * live
    // the free arm trails the swing's speed, ripples more when it moves, and stretches as the rope catches him
    res.drag.value = clamp(-(m.thV * ROPE * 0.06 + m.rockV * 0.25), -0.35, 0.35) * live
    res.wave.value = (0.025 + 0.05 * Math.min(1, Math.abs(m.thV) * 2 + Math.abs(m.rockV))) * live
    res.stretch.value = clamp(-m.drop * 0.4, -0.05, 0.12) * live

    res.time.value = calm ? 0 : t
    res.opacity.value = lit
    ropeLook(res.ropeMat, res.ropeLight, lit)
    res.beamLevel.value = lit * (1 - 0.85 * focus)
    // the cut-out look: no beam (the pool stays as the follow-spot), a shadow under the figure instead
    res.scene.beam.visible = !isCutout()
    shadow.opacity.value = isCutout() ? 0.3 * lit : 0
    shadow.held.mesh.position.x = Math.sin(m.th * live) * (ROPE + H_ART * 0.5)
    res.titleOpacity.value = lit * smoother((focus - 0.35) / 0.5)
    res.rimK.value = 0.5 + 0.25 * focus

    if (!calm && t > s.nextTear) {
      s.tearT = t
      s.tearY = 0.6 + Math.random() * (H_ART - 0.6)
      s.tearShift = (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.06)
      s.nextTear = t + (s.shown < 0.97 ? 0.25 : 3 + Math.random() * 5)
    }
    tn.updateWorldMatrix(true, false)
    res.band.value.set(tn.matrixWorld.elements[13] + s.tearY, 0.05 + 0.04 * hash(s.tearT), t - s.tearT < 0.11 ? s.tearShift : 0)
  })

  return (
    <group rotation={[0, angle, 0]} position={[Math.sin(angle) * PERFORMER_R, 0, Math.cos(angle) * PERFORMER_R]}>
      <group ref={root} visible={false}>
        <primitive object={res.scene.beam} />
        <primitive object={res.scene.pool} />
        <group ref={turn}>
          <primitive object={shadow.held.mesh} />
          <primitive object={res.scene.pend} />
          <primitive object={res.scene.title} />
        </group>
      </group>
    </group>
  )
}
