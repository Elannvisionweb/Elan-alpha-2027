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
import { CUT, isCutout, makeShadow } from './castLook'
import { ART_H, BEAM_AIM, BEAM_R, LAMP, RH, RW, TITLE_Y, beamFrag, beamVert, bump, hash, layerFrag, layerVert, poolFrag, projectionLevel, SCAN, titleFrag, uvVert } from './PaintedBanner'
import { PERFORMER_R, show } from './state'
import { BitmapTextureLoader } from '../bitmapTexture'

/*
 * The second act: the three-faced clown, upside down on one hand on a beach ball (the client's painting,
 * design-refs/cast/balancer/balancer.png, cut into layers by scripts/build-balancer.py). He is a projection like the
 * other three (the same light on haze: scanlines, flicker, tear bands, the act's colour along the edge, the beam and
 * its pool), but he does not throw: the Ringmaster is the only one who throws the card.
 *
 * What he does instead is balance. The ball rolls under him (rolling, not sliding: it travels its own radius times
 * the turn), he rides its top on his glove and leans against the roll a beat late, the legs scissor and kick to
 * catch the weight, the hat and its three faces wobble on the neck and the eyes blink. When his act comes up the
 * roll grows and every few seconds he pushes off the ball into a small hop and lands back on it, the ball giving
 * a little under him.
 */

type LayerMeta = { name: string; rect: [number, number, number, number]; z: number }
type Meta = { aspect: number; layers: LayerMeta[]; pivots: Record<'contact' | 'hips' | 'neck' | 'ball', [number, number]>; ballR: number; eyes: [number, number, number, number][] }
const META = (castLayers as unknown as Record<string, Meta>).balancer

const ORDER: Record<string, number> = { ball: 10, legBack: 11, legFront: 12, body: 13, head: 14 }
const { damp, clamp } = THREE.MathUtils
const clamp01 = (x: number) => clamp(x, 0, 1)

type Props = { id: PerformerId; index: number; angle: number; fine?: boolean; hiRes?: boolean }

/** the silhouette and the cut layers, in the order the component reads them (the stage preloads the same list) */
export const balancerTextures = (hiRes: boolean) => ['/assets/cast/layers/balancer/silhouette.webp', ...META.layers.map((l) => `/assets/cast/layers/balancer/${l.name}-${hiRes ? 2048 : 1024}.webp`)]

export function Balancer({ id, index, angle, fine = true, hiRes = true }: Props) {
  const meta = META
  const size = hiRes ? 2048 : 1024
  const [sil, ...maps] = useLoader(BitmapTextureLoader, balancerTextures(hiRes))
  const camera = useThree((s) => s.camera)
  const calm = useMemo(() => prefersReducedMotion(), [])

  const res = useDisposable(() => {
    const world = actWorlds(PAL)[index] ?? actWorlds(PAL)[0]
    const artW = ART_H * meta.aspect
    const cx = meta.pivots.ball[0]
    /** layer uv (x right, y down) to the performer's space: the ball centred on the mark, its foot on the tub */
    const at = (u: number, v: number) => new THREE.Vector2((u - cx) * artW, (1 - v) * ART_H)
    const piv = (k: keyof Meta['pivots']) => at(meta.pivots[k][0], meta.pivots[k][1])

    const time = { value: 0 }
    const opacity = { value: 0 }
    const gain = { value: 1.05 }
    const rimK = { value: 0.55 }
    const rim = { value: new THREE.Color(world.key) }
    const blink = { value: 0 }
    const band = { value: new THREE.Vector3(0, 0, 0) }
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
      const h = (r3 - r1) * ART_H
      const geo = new THREE.PlaneGeometry(w, h)
      const eye = (k: number) => {
        const e = l.name === 'head' ? meta.eyes[k] : undefined
        if (!e) return noEye
        return new THREE.Vector4((e[0] - r0) / (r2 - r0), 1 - (e[1] - r1) / (r3 - r1), e[2] / (r2 - r0), e[3] / (r3 - r1))
      }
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
          uEye0: { value: eye(0) },
          uEye1: { value: eye(1) },
          uBlink: l.name === 'head' ? blink : { value: 0 },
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
      meshes[l.name] = { mesh, centre: at((r0 + r2) / 2, (r1 + r3) / 2), z: l.z }
    })
    /** a layer hung on a pivot: the group sits at the pivot (relative to `parent`), the picture offset inside it */
    const hang = (name: string, pivot: THREE.Vector2, parent: THREE.Vector2, z: number) => {
      const g = new THREE.Group()
      g.position.set(pivot.x - parent.x, pivot.y - parent.y, z)
      const m = meshes[name]
      if (m) {
        m.mesh.position.set(m.centre.x - pivot.x, m.centre.y - pivot.y, m.z - z)
        g.add(m.mesh)
      }
      return g
    }

    // the ball turns on its own centre; the figure turns on the glove at the top of the ball
    const origin = new THREE.Vector2(0, 0)
    const ballC = piv('ball')
    const contact = piv('contact')
    const ball = hang('ball', ballC, origin, 0)
    const fig = hang('body', contact, origin, 0)
    const legBack = hang('legBack', piv('hips'), contact, 0)
    const legFront = hang('legFront', piv('hips'), contact, 0)
    const head = hang('head', piv('neck'), contact, 0)
    fig.add(legBack, legFront, head)
    const figure = new THREE.Group()
    figure.add(ball, fig)

    // the projector: its beam from the rigging, the pool where it lands, the title it throws above the head
    const beamGeo = new THREE.CylinderGeometry(0.06, 1, 1, 28, 1, true)
    beamGeo.translate(0, -0.5, 0)
    const beamLevel = { value: 0 }
    const light = mix(PAL.lightCore, world.key, 0.3)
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
    const dir = BEAM_AIM.clone().sub(LAMP)
    beam.position.copy(LAMP)
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize())
    beam.scale.set(BEAM_R, dir.length(), BEAM_R)
    beam.renderOrder = 8
    beam.frustumCulled = false
    const poolGeo = new THREE.PlaneGeometry(4.2, 2.6).rotateX(-Math.PI / 2)
    const poolMat = new THREE.ShaderMaterial({ vertexShader: uvVert, fragmentShader: poolFrag, uniforms: { uColor: { value: new THREE.Color(light) }, uLevel: beamLevel }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    const pool = new THREE.Mesh(poolGeo, poolMat)
    pool.position.set(0, 0.02, 0.2)
    pool.scale.set(0.8, 1, 1)
    pool.renderOrder = 8
    const titleGeo = new THREE.PlaneGeometry(RW, RH)
    const titleOpacity = { value: 0 }
    const titleMat = new THREE.ShaderMaterial({ vertexShader: uvVert, fragmentShader: titleFrag, uniforms: { uMap: { value: paintRibbon(id, RW, RH) }, uOpacity: titleOpacity, uScan: SCAN }, transparent: true, premultipliedAlpha: true, depthWrite: false })
    const title = new THREE.Mesh(titleGeo, titleMat)
    title.position.set(0, TITLE_Y, 0.3)
    title.renderOrder = 19

    return {
      scene: { figure, ball, fig, legBack, legFront, head, beam, pool, title, ballC, contact, ballR: meta.ballR * ART_H, dispose: () => {} },
      geos: [...geos, beamGeo, poolGeo, titleGeo],
      mats: [...mats, beamMat, poolMat, titleMat],
      beamLevel,
      titleOpacity,
      time,
      opacity,
      rimK,
      blink,
      band,
    }
  })

  /** the cut-out look's shadow on the tub (castLook.ts) */
  const shadow = useDisposable(() => makeShadow(1.5, 0.95))
  const root = useRef<THREE.Group>(null)
  const turn = useRef<THREE.Group>(null)
  const st = useRef({ yaw: 0, init: false, shown: 0, act: 0, nextBlink: 2.2, blinkT: -10, nextTear: 3.1, tearT: -10, tearY: 1, tearShift: 0 })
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

    // face the camera, with weight
    const yawWorld = angle + show.angle
    world.set(Math.sin(yawWorld) * PERFORMER_R, 0, Math.cos(yawWorld) * PERFORMER_R)
    const want = Math.atan2(camera.position.x - world.x, camera.position.z - world.z) - yawWorld
    const diff = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw))
    if (!s.init || calm) {
      s.yaw = want
      s.init = true
    } else s.yaw += diff * (1 - Math.exp(-d * 3))
    tn.rotation.y = s.yaw

    res.time.value = calm ? 0 : t
    res.opacity.value = lit
    res.beamLevel.value = lit * (1 - 0.85 * focus)
    // the cut-out look: no beam (the pool stays as the follow-spot), a shadow under the figure instead
    res.scene.beam.visible = !isCutout()
    shadow.opacity.value = isCutout() ? 0.55 * lit : 0
    res.titleOpacity.value = lit * smoother((focus - 0.35) / 0.5)
    res.rimK.value = 0.5 + 0.25 * focus
    const live = calm ? 0 : clamp01(s.shown * 1.2)

    if (!calm && t > s.nextTear) {
      s.tearT = t
      s.tearY = 0.4 + Math.random() * (ART_H - 0.6)
      s.tearShift = (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.06)
      s.nextTear = t + (s.shown < 0.97 ? 0.25 : 3 + Math.random() * 5)
    }
    tn.updateWorldMatrix(true, false)
    res.band.value.set(tn.matrixWorld.elements[13] + s.tearY, 0.05 + 0.04 * hash(s.tearT), t - s.tearT < 0.11 ? s.tearShift : 0)

    // the act: his own turn on the ring makes the roll bigger and brings in the hop
    s.act = damp(s.act, me ? 1 : 0, 2.5, d)
    const big = 1 + 0.7 * s.act
    // the roll: two slow swells and a quick correction, never the same twice
    const roll = (0.15 * Math.sin(t * 0.85 + index) + 0.05 * Math.sin(t * 2.3 + 1.7) + 0.02 * Math.sin(t * 5.1)) * big * live
    const rollV = (0.15 * 0.85 * Math.cos(t * 0.85 + index) + 0.05 * 2.3 * Math.cos(t * 2.3 + 1.7)) * big * live
    // he leans against it a beat late, and leans harder the faster it goes
    const lean = (-0.55 * (0.15 * Math.sin(t * 0.85 + index - 0.6)) * big - 0.06 * rollV + 0.012 * Math.sin(t * 6.7)) * live
    // every few seconds in his act: a push off the ball, a hang in the air, a landing the ball gives under
    const hopT = (t % 3.6) / 3.6
    const hop = s.act * live * Math.pow(bump((hopT - 0.55) / 0.3), 1.6)
    const land = s.act * live * bump((hopT - 0.84) / 0.1)

    const R = sc.ballR
    const dx = -roll * R
    shadow.held.mesh.position.x = sc.ballC.x + dx
    sc.ball.position.set(sc.ballC.x + dx, sc.ballC.y * (1 - 0.05 * land), 0)
    sc.ball.rotation.z = roll
    sc.ball.scale.set(1 + 0.05 * land, 1 - 0.05 * land, 1)
    sc.fig.position.set(sc.contact.x + dx, sc.contact.y - 0.1 * R * land + 0.22 * hop, 0)
    sc.fig.rotation.z = lean
    // the legs scissor and kick to catch the weight; in the hop they snap together and open again
    sc.legFront.rotation.z = (0.14 * Math.sin(t * 0.85 + index - 0.3) + 0.05 * Math.sin(t * 3.1) - lean * 1.4) * big * live + 0.35 * hop
    sc.legBack.rotation.z = (-0.11 * Math.sin(t * 0.85 + index + 0.5) - 0.04 * Math.sin(t * 2.7 + 2) - lean * 1.1) * big * live - 0.3 * hop
    // the hat and its three faces wobble on the neck, a moment behind the body
    sc.head.rotation.z = (0.07 * Math.sin(t * 1.7 + 0.4) + 0.035 * Math.sin(t * 3.9) + lean * 0.8) * live - 0.12 * hop

    if (!calm && t > s.nextBlink) {
      s.blinkT = t
      s.nextBlink = t + 2.4 + Math.random() * 3.6
    }
    res.blink.value = bump((t - s.blinkT) / 0.17) * live
  })

  return (
    <group rotation={[0, angle, 0]} position={[Math.sin(angle) * PERFORMER_R, 0, Math.cos(angle) * PERFORMER_R]}>
      <group ref={root} visible={false}>
        <primitive object={res.scene.beam} />
        <primitive object={res.scene.pool} />
        <group ref={turn}>
          <primitive object={shadow.held.mesh} />
          <primitive object={res.scene.figure} />
          <primitive object={res.scene.title} />
        </group>
      </group>
    </group>
  )
}
