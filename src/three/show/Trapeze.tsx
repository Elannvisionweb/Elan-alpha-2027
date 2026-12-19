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
 * The fourth act: the parrot-headed ringmistress sitting on a trapeze, cane in hand (the client's painting,
 * design-refs/cast/trapeze/trapeze-src.png, cut by scripts/build-trapeze.py). A projection like the others; the
 * painted ropes run on as threads of light to where they meet, and one rope goes on up into the rigging.
 *
 * As with the hanged fool, nothing is a looped keyframe: a few springs pushed by the swing. The trapeze swings on
 * its ropes at the pace their length gives; she pumps it with the outstretched leg (out on the way forward, back on
 * the way back); the hanging leg and the free arm trail the swing and settle a beat late; the head lags the body.
 * In her own act the swing grows and every few seconds she throws the free arm out in a flourish.
 */

type LayerMeta = { name: string; rect: [number, number, number, number]; z: number }
type PivotName = 'neck' | 'shoulder' | 'kickKnee' | 'dangleKnee' | 'pivot' | 'com' | 'ropeL' | 'ropeR'
type Meta = { aspect: number; layers: LayerMeta[]; pivots: Record<PivotName, [number, number]>; hangTilt: number }
const META = (castLayers as unknown as Record<string, Meta>).trapeze

/** the painting's crop is this tall (the cut ends of the ropes to the toe of the hanging boot) */
const H_ART = 4.25
/** where the ropes meet, above the tub: the hanging boot ends up a little over half a metre up */
const PIVOT_Y = 5.45
/** the single rope from where the two meet up out of frame */
const RIG = 6
const G = 9.8
/** the swing's pace is set by how far her weight hangs under the pivot */
const L = (META.pivots.com[1] - META.pivots.pivot[1]) * H_ART
const OMEGA = Math.sqrt(G / L)
/** she hangs high, so her title is thrown under her, just over the tub, where the close shot sees it */
const TITLE_Y = 0.42
const ORDER: Record<string, number> = { arm: 11, main: 12, dangleLeg: 13, kickLeg: 14, head: 15 }
const JOINT: Record<string, PivotName> = { arm: 'shoulder', dangleLeg: 'dangleKnee', kickLeg: 'kickKnee', head: 'neck' }
const { damp, clamp } = THREE.MathUtils
const clamp01 = (x: number) => clamp(x, 0, 1)

type Props = { id: PerformerId; index: number; angle: number; fine?: boolean; hiRes?: boolean }

/** the silhouette and the cut layers, in the order the component reads them (the stage preloads the same list) */
export const trapezeTextures = (hiRes: boolean) => ['/assets/cast/layers/trapeze/silhouette.webp', ...META.layers.map((l) => `/assets/cast/layers/trapeze/${l.name}-${hiRes ? 2048 : 1024}.webp`)]

export function Trapeze({ id, index, angle, fine = true, hiRes = true }: Props) {
  const meta = META
  const size = hiRes ? 2048 : 1024
  const [sil, ...maps] = useLoader(BitmapTextureLoader, trapezeTextures(hiRes))
  const camera = useThree((s) => s.camera)
  const calm = useMemo(() => prefersReducedMotion(), [])

  const res = useDisposable(() => {
    const world = actWorlds(PAL)[index] ?? actWorlds(PAL)[0]
    const artW = H_ART * meta.aspect
    const [pu, pv] = meta.pivots.pivot
    /** layer uv (x right, y down) to the rig's space: where the ropes meet at the origin */
    const at = (u: number, v: number) => new THREE.Vector2((u - pu) * artW, (pv - v) * H_ART)

    const time = { value: 0 }
    const opacity = { value: 0 }
    const gain = { value: 1.05 }
    const rimK = { value: 0.55 }
    const rim = { value: new THREE.Color(world.key) }
    const band = { value: new THREE.Vector3(0, 0, 0) }
    const noEye = new THREE.Vector4(0, 0, 0, 0)
    sil.colorSpace = THREE.NoColorSpace

    const pend = new THREE.Group()
    pend.position.set(0, PIVOT_Y, 0)
    const rig = new THREE.Group()
    pend.add(rig)
    const joints: Partial<Record<string, THREE.Group>> = {}

    const geos: THREE.BufferGeometry[] = []
    const mats: THREE.ShaderMaterial[] = []
    meta.layers.forEach((l, i) => {
      const map = maps[i]
      map.colorSpace = THREE.NoColorSpace
      map.anisotropy = aniso(8)
      const [r0, r1, r2, r3] = l.rect
      const w = (r2 - r0) * artW
      const h = (r3 - r1) * H_ART
      const geo = new THREE.PlaneGeometry(w, h)
      const mat = new THREE.ShaderMaterial({
        vertexShader: layerVert,
        fragmentShader: layerFrag,
        uniforms: {
          uMap: { value: map },
          uSil: { value: sil },
          uRect: { value: new THREE.Vector4(r0, r1, r2, r3) },
          uTexel: { value: new THREE.Vector2(1 / ((r2 - r0) * size * meta.aspect), 1 / ((r3 - r1) * size)) },
          uTime: time,
          uSwayAmp: { value: 0 },
          uSwayHinge: { value: 0 },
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
        },
        transparent: true,
        premultipliedAlpha: true,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.renderOrder = ORDER[l.name] ?? 12
      mesh.frustumCulled = false
      geos.push(geo)
      mats.push(mat)
      const centre = at((r0 + r2) / 2, (r1 + r3) / 2)
      const joint = JOINT[l.name]
      if (joint) {
        // a moving part turns about its joint: a group at the joint, the picture offset inside it
        const j = at(meta.pivots[joint][0], meta.pivots[joint][1])
        const g = new THREE.Group()
        g.position.set(j.x, j.y, l.z)
        mesh.position.set(centre.x - j.x, centre.y - j.y, 0)
        g.add(mesh)
        rig.add(g)
        joints[l.name] = g
      } else {
        mesh.position.set(centre.x, centre.y, l.z)
        rig.add(mesh)
      }
    })

    // the ropes: threads of the projector's light from the painted ropes' cut ends to where they meet, and on up
    const light = mix(PAL.lightCore, world.key, 0.3)
    const ropeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(light).multiplyScalar(0.7), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide })
    const ropeGeos: THREE.BufferGeometry[] = []
    const thread = (from: THREE.Vector2, to: THREE.Vector2, z: number) => {
      const len = from.distanceTo(to)
      const geo = new THREE.PlaneGeometry(0.035, len)
      ropeGeos.push(geo)
      const m = new THREE.Mesh(geo, ropeMat)
      m.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, z)
      m.rotation.z = Math.atan2(to.y - from.y, to.x - from.x) - Math.PI / 2
      m.renderOrder = 11
      m.frustumCulled = false
      rig.add(m)
    }
    const origin = new THREE.Vector2(0, 0)
    thread(at(meta.pivots.ropeL[0], 0), origin, 0.2)
    thread(at(meta.pivots.ropeR[0], 0), origin, 0.2)
    const upGeo = new THREE.PlaneGeometry(0.04, RIG)
    upGeo.translate(0, RIG / 2, 0)
    ropeGeos.push(upGeo)
    const up = new THREE.Mesh(upGeo, ropeMat)
    up.renderOrder = 11
    up.frustumCulled = false
    pend.add(up)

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
    const aim = BEAM_AIM.clone().setY(PIVOT_Y - L)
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
      scene: { pend, rig, joints, beam, pool, title, hangTilt: -meta.hangTilt, dispose: () => {} },
      geos: [...geos, ...ropeGeos, beamGeo, poolGeo, titleGeo],
      mats: [...mats, ropeMat, beamMat, poolMat, titleMat],
      ropeMat,
      ropeLight: new THREE.Color(light),
      beamLevel,
      titleOpacity,
      time,
      opacity,
      rimK,
      band,
    }
  })

  /** the cut-out look's shadow on the tub (castLook.ts) */
  const shadow = useDisposable(() => makeShadow(2.2, 1.4))
  const root = useRef<THREE.Group>(null)
  const turn = useRef<THREE.Group>(null)
  const st = useRef({ yaw: 0, init: false, shown: 0, act: 0, nextTear: 4.7, tearT: -10, tearY: 1, tearShift: 0 })
  /** the springs: the swing (angle, speed), the pumping leg, the hanging leg, the free arm, the head */
  const sim = useRef({ th: -0.06, thV: 0, kick: 0, kickV: 0, dang: 0, dangV: 0, arm: 0, armV: 0, nod: 0, nodV: 0, phase: 0, flourish: 0, nextFlourish: 5 + index })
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
    const big = 1 + 0.9 * s.act
    const live = calm ? 0 : clamp01(s.shown * 1.2)

    // the springs, in small steps so they stay stable at any frame rate
    const m = sim.current
    if (!calm) {
      const steps = Math.ceil(d / (1 / 120))
      const h = d / steps
      for (let i = 0; i < steps; i++) {
        m.phase += h
        // the swing: a pendulum kept going by her pumping, never quite even
        const want = 0.09 * big * (0.8 + 0.2 * Math.sin(m.phase * 0.11 + index))
        const pump = (want - Math.abs(m.th) * 1.1) * 0.8 * Math.sign(m.thV || 1) + 0.03 * Math.sin(m.phase * 0.67 + 1)
        const thA = -OMEGA * OMEGA * Math.sin(m.th) - 0.22 * m.thV + pump
        m.thV += thA * h
        m.th += m.thV * h
        // the pumping leg reaches out as she swings forward (to the right) and folds back on the way back
        const kickTo = clamp(m.thV * 0.55 * big, -0.16, 0.2)
        const kickA = -34 * (m.kick - kickTo) - 6 * m.kickV
        m.kickV += kickA * h
        m.kick += m.kickV * h
        // the hanging leg and the free arm are dead weight: the swing's acceleration leaves them behind
        const dangA = -20 * m.dang - 2.4 * m.dangV - thA * 0.7
        m.dangV += dangA * h
        m.dang += m.dangV * h
        const flourish = m.flourish > 0 ? Math.sin(Math.min(1, m.flourish / 1.6) * Math.PI) : 0
        m.flourish = Math.max(0, m.flourish - h)
        const armA = -14 * (m.arm + 0.55 * flourish) - 1.8 * m.armV - thA * 0.9
        m.armV += armA * h
        m.arm += m.armV * h
        const nodA = -26 * m.nod - 3.2 * m.nodV - thA * 0.5
        m.nodV += nodA * h
        m.nod += m.nodV * h
      }
      // in her act she throws the free arm out every few seconds, timed for the top of a swing
      if (s.act > 0.6 && m.phase > m.nextFlourish && Math.abs(m.thV) < 0.05) {
        m.flourish = 1.6
        m.nodV += 0.8
        m.nextFlourish = m.phase + 4.5 + 2.5 * hash(m.phase)
      } else if (s.act <= 0.6 && m.phase > m.nextFlourish) m.nextFlourish = m.phase + 3
    }

    // face the camera, with weight; two ropes let her turn a little on them
    const yawWorld = angle + show.angle
    world.set(Math.sin(yawWorld) * PERFORMER_R, 0, Math.cos(yawWorld) * PERFORMER_R)
    const want = Math.atan2(camera.position.x - world.x, camera.position.z - world.z) - yawWorld
    const diff = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw))
    if (!s.init || calm) {
      s.yaw = want
      s.init = true
    } else s.yaw += diff * (1 - Math.exp(-d * 3))
    const twist = (0.12 * Math.sin(t * 0.31 + index) + 0.05 * Math.sin(t * 0.77 + 2.1)) * (1 + 0.6 * s.act) * live
    tn.rotation.y = s.yaw + twist

    sc.pend.rotation.z = m.th * live
    sc.rig.rotation.z = sc.hangTilt
    const j = sc.joints
    if (j.kickLeg) j.kickLeg.rotation.z = m.kick * live
    if (j.dangleLeg) j.dangleLeg.rotation.z = clamp(m.dang, -0.16, 0.16) * live
    if (j.arm) j.arm.rotation.z = (clamp(m.arm, -0.7, 0.3) + 0.03 * Math.sin(t * 0.9 + 2)) * live
    if (j.head) j.head.rotation.z = (clamp(m.nod, -0.07, 0.07) + 0.03 * Math.sin(t * 0.5 + 1)) * live

    res.time.value = calm ? 0 : t
    res.opacity.value = lit
    ropeLook(res.ropeMat, res.ropeLight, lit)
    res.beamLevel.value = lit * (1 - 0.85 * focus)
    // the cut-out look: no beam (the pool stays as the follow-spot), a shadow under the figure instead
    res.scene.beam.visible = !isCutout()
    shadow.opacity.value = isCutout() ? 0.3 * lit : 0
    shadow.held.mesh.position.x = Math.sin(m.th * live) * L
    res.titleOpacity.value = lit * smoother((focus - 0.35) / 0.5)
    res.rimK.value = 0.5 + 0.25 * focus

    if (!calm && t > s.nextTear) {
      s.tearT = t
      s.tearY = PIVOT_Y - H_ART * (0.3 + Math.random() * 0.8)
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
