import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { PerformerId } from '../../data/pages/show'
import { noise } from '../dread'
import { drawSuit } from './cardArt'
import { clipFor, JOINTS, samplePose, type Joint } from './poses'
import { PERFORMER_R, show } from './state'
import { aniso } from '../../lib/device'

/**
 * The cast. scripts/build-cast.py inflates each character's artwork into a closed volume and
 * skins it to a skeleton, so the figures keep the artists' drawing while having real depth,
 * real joints and real light on them. Cloth carries an extra `aSway` weight: hems lag behind
 * when the stage moves, which is most of what makes them feel heavy.
 */
interface Meta {
  vertices: number
  front: number
  back: number
  bones: { name: Joint; parent: string | null; pos: [number, number, number] }[]
  tip: { L: [number, number, number]; R: [number, number, number] }
  /** a modelled 3D body (scripts/blender/cast3d.py) rather than the inflated drawing: no cut-out outline */
  solid?: boolean
}
type Uniforms = { uTime: THREE.IUniform; uSwing: THREE.IUniform; uRim: THREE.IUniform; uRimGain: THREE.IUniform; uAlpha?: THREE.IUniform }

/** how much of the painted art carries itself; pale figures need far less */
const GLOW: Record<PerformerId, number> = { ringmaster: 0.3, clown: 0.2, jester: 0.1, magician: 0.5 }
const RIM: Record<PerformerId, string> = { ringmaster: '#ffb468', clown: '#ff5a48', jester: '#c89aff', magician: '#58ffc8' }

function clothPatch(m: THREE.MeshStandardMaterial, u: Uniforms) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = `attribute float aSway;\nuniform float uTime;\nuniform float uSwing;\n${s.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float fold = sin(uTime * 1.1 + position.x * 5.0 + position.y * 2.6) * 0.5 + sin(uTime * 0.67 + position.x * 9.0 - position.y * 5.0) * 0.3;
      transformed.z += aSway * fold * 0.05;
      transformed.x += aSway * (fold * 0.022 - uSwing);
      transformed.z += aSway * abs(uSwing) * 0.5;`,
    )
    s.fragmentShader = `uniform vec3 uRim;\nuniform float uRimGain;\n${u.uAlpha ? 'uniform sampler2D uAlpha;\n' : ''}${s.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float rimLine = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 4.0);
      totalEmissiveRadiance += uRim * rimLine * uRimGain;`,
    )
    if (u.uAlpha) s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', 'if (texture2D(uAlpha, vMapUv).a < 0.5) discard;\n#include <alphatest_fragment>')
  }
}

function smallCardTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 180
  const x = c.getContext('2d')!
  x.fillStyle = '#efe7d6'
  x.fillRect(0, 0, 128, 180)
  x.strokeStyle = '#a8874a'
  x.lineWidth = 4
  x.strokeRect(8, 8, 112, 164)
  x.translate(64, 90)
  x.scale(70, 70)
  x.fillStyle = '#a30f1c'
  drawSuit(x, 'heart')
  x.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function useFigure(id: PerformerId, shadows: boolean) {
  // one FileLoader is shared per class, so both files come back as binary
  const binary = (l: THREE.Loader) => void (l as THREE.FileLoader).setResponseType('arraybuffer')
  const raw = useLoader(THREE.FileLoader, `/models/cast/${id}.json`, binary) as unknown as ArrayBuffer
  const bin = useLoader(THREE.FileLoader, `/models/cast/${id}.bin`, binary) as unknown as ArrayBuffer
  // a solid body is a little larger than the drawing from some angles, so it wears the edge-padded art
  const solid = useMemo(() => (JSON.parse(new TextDecoder().decode(raw)) as Meta).solid === true, [raw])
  const art = solid ? '-solid' : ''
  const [color, normal, back] = useLoader(THREE.TextureLoader, [`/assets/cast/${id}-color${art}.webp`, `/assets/cast/${id}-normal.webp`, `/assets/cast/${id}-back${art}.webp`])

  const built = useMemo(() => {
    const meta = JSON.parse(new TextDecoder().decode(raw)) as Meta
    const n = meta.vertices
    let o = 0
    const position = new Float32Array(bin, o, n * 3)
    o += n * 12
    const uv = new Float32Array(bin, o, n * 2)
    o += n * 8
    const weights = new Uint8Array(bin, o, n * 4)
    o += n * 4
    const joints = new Uint8Array(bin, o, n * 4)
    o += n * 4
    const sway = new Uint8Array(bin, o, n)
    o += n
    o += o % 2
    const index = new Uint16Array(bin, o, meta.front + meta.back)

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true))
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4))
    geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1, true))
    geo.setIndex(new THREE.BufferAttribute(index, 1))
    geo.computeVertexNormals()
    geo.addGroup(0, meta.front, 0)
    geo.addGroup(meta.front, meta.back, 1)

    color.colorSpace = THREE.SRGBColorSpace
    color.anisotropy = aniso(16)
    back.colorSpace = THREE.SRGBColorSpace
    const uniforms: Uniforms = { uTime: { value: 0 }, uSwing: { value: 0 }, uRim: { value: new THREE.Color(RIM[id]) }, uRimGain: { value: 0.9 } }
    // the art already carries its painted light: the emissive floor keeps it, the stage lights model the form
    // the flat figures' normal map fakes the volume a solid body has for real, so solid ones go without it
    const frontMat = new THREE.MeshStandardMaterial({ map: color, normalMap: solid ? null : normal, normalScale: new THREE.Vector2(0.8, 0.8), alphaTest: solid ? 0 : 0.5, roughness: 0.8, metalness: 0, emissive: '#ffffff', emissiveMap: color, emissiveIntensity: GLOW[id] })
    clothPatch(frontMat, uniforms)
    const backMat = new THREE.MeshStandardMaterial({ map: back, roughness: 0.7, emissive: '#ffffff', emissiveMap: back, emissiveIntensity: 0.22 })
    clothPatch(backMat, solid ? uniforms : { ...uniforms, uAlpha: { value: color } })

    const bones: Record<string, THREE.Bone> = {}
    const list = meta.bones.map((b) => (bones[b.name] = new THREE.Bone()))
    meta.bones.forEach((b, i) => {
      const p = b.parent ? meta.bones.find((x) => x.name === b.parent)!.pos : [0, 0, 0]
      list[i].position.set(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2])
      if (b.parent) bones[b.parent].add(list[i])
    })
    const mesh = new THREE.SkinnedMesh(geo, [frontMat, backMat])
    mesh.add(bones.hips)
    mesh.updateMatrixWorld(true)
    mesh.bind(new THREE.Skeleton(list))
    mesh.frustumCulled = false
    mesh.castShadow = shadows
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial(solid ? { depthPacking: THREE.RGBADepthPacking } : { depthPacking: THREE.RGBADepthPacking, map: color, alphaTest: 0.5 })

    const grip = new THREE.Object3D()
    const wr = meta.bones.find((b) => b.name === 'wrL')!.pos
    grip.position.set(meta.tip.L[0] - wr[0], meta.tip.L[1] - wr[1], 0.1)
    bones.wrL.add(grip)
    const rest = Object.fromEntries(list.map((b, i) => [meta.bones[i].name, b.position.clone()])) as Record<Joint, THREE.Vector3>
    return { mesh, bones: bones as Record<Joint, THREE.Bone>, rest, grip, uniforms, geo, frontMat, backMat }
  }, [raw, bin, color, normal, back, id, shadows, solid])

  useEffect(
    () => () => {
      built.geo.dispose()
      built.frontMat.dispose()
      built.backMat.dispose()
      built.mesh.skeleton.dispose()
      ;(built.mesh.customDepthMaterial as THREE.Material).dispose()
    },
    [built],
  )
  return built
}

/** One cast member. Stands on the turntable and rides it. */
export function Performer({ id, index, angle, shadows }: { id: PerformerId; index: number; angle: number; shadows: boolean }) {
  const f = useFigure(id, shadows)
  const clip = useMemo(() => clipFor(id), [id])
  const seed = index * 2.7 + 1
  const pose = useRef<Record<string, number>>({})
  const stand = useRef<THREE.Group>(null)
  const orbit = useRef<THREE.Group>(null)
  const swing = useRef({ last: 0, lag: 0 })
  const camera = useThree((st) => st.camera)
  const worldPos = useMemo(() => new THREE.Vector3(), [])
  const cards = useMemo(() => {
    if (id !== 'magician') return null
    const map = smallCardTexture()
    return { map, geo: new THREE.PlaneGeometry(0.2, 0.28), mat: new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.55, roughness: 0.5, side: THREE.DoubleSide }) }
  }, [id])

  useFrame(({ clock }, dt) => {
    const b = show.beat
    const t = clock.elapsedTime
    const me = b.act === index
    const tau = me ? b.tau : 0
    samplePose(clip, tau, pose.current)
    const v = pose.current
    const j = f.bones
    for (const name of JOINTS) j[name].rotation.set(v[`${name}0`], v[`${name}1`], v[`${name}2`])

    // the weight sits differently in each of them, and nobody breathes the same way
    const breathe = Math.sin(t * (id === 'clown' ? 2.1 : id === 'magician' ? 0.8 : 1.3) + seed)
    j.chest.rotation.x += breathe * (id === 'clown' ? 0.02 : 0.01)
    j.chest.position.y = f.rest.chest.y + breathe * 0.004
    j.spine.rotation.z += Math.sin(t * 0.5 + seed) * 0.016
    j.head.rotation.y += (noise(t * 0.22 + seed) - 0.5) * (me ? 0.06 : 0.3)
    j.head.rotation.x += (noise(t * 0.17 + seed * 3) - 0.5) * 0.08
    if (id === 'clown') {
      const twitch = Math.pow(noise(t * 1.3 + seed), 7) * 9
      j.head.rotation.z += Math.min(0.4, twitch) * Math.sin(t * 27)
      j.wrL.rotation.z += Math.sin(t * 7) * 0.03
      j.wrR.rotation.z += Math.sin(t * 6.1) * 0.03
    }
    let bounce = 0
    if (id === 'jester' && !me) {
      const bob = Math.abs(Math.sin(t * 2.1 + seed))
      bounce = bob * 0.05
      j.anR.rotation.x -= bob * 0.2
      j.head.rotation.y += Math.sin(t * 0.8) * 0.5
    }

    // cloth drags behind the stage's motion, and swings on past when it stops
    const d = Math.max(dt, 1 / 120)
    const speed = (show.angle - swing.current.last) / d
    swing.current.last = show.angle
    swing.current.lag = THREE.MathUtils.damp(swing.current.lag, THREE.MathUtils.clamp(speed * 0.28, -0.32, 0.32), 3.2, d)
    f.uniforms.uSwing.value = swing.current.lag
    f.uniforms.uTime.value = t + seed
    f.uniforms.uRimGain.value = 0.2 + (me ? 0.16 * b.close : 0)

    const s = stand.current!
    s.position.set(v.slide, (v.hop + bounce) * 0.5, v.push)
    // turning from facing out of the ring to face the camera, just ahead of the camera's arrival
    const world = angle + show.angle
    worldPos.set(Math.sin(world) * PERFORMER_R, 0, Math.cos(world) * PERFORMER_R)
    const toCamera = Math.atan2(camera.position.x - worldPos.x, camera.position.z - worldPos.z)
    const off = Math.atan2(Math.sin(toCamera - world), Math.cos(toCamera - world))
    // they never quite finish the turn, so the stage's rotation still reads on them
    const follow = me ? THREE.MathUtils.lerp(0.72, 1, Math.min(1, b.approach * 1.4) * (1 - b.leave)) : 0.72
    s.rotation.y = v.spin + off * follow
    if (orbit.current) {
      orbit.current.rotation.y = t * 0.3 + tau * 1.4
      orbit.current.rotation.z = Math.sin(t * 0.2) * 0.08
    }
    if (me) {
      f.grip.updateWorldMatrix(true, false)
      show.grip.setFromMatrixPosition(f.grip.matrixWorld)
    }
  })

  return (
    <group rotation={[0, angle, 0]} position={[Math.sin(angle) * PERFORMER_R, 0, Math.cos(angle) * PERFORMER_R]}>
      <group ref={stand}>
        <primitive object={f.mesh} />
        {cards && (
          <group ref={orbit} position={[0, 1.7, 0]}>
            {Array.from({ length: 9 }, (_, i) => {
              const a = (i / 9) * Math.PI * 2
              const r = 1.05 + (i % 3) * 0.2
              return <mesh key={i} geometry={cards.geo} material={cards.mat} position={[Math.sin(a) * r, Math.sin(i * 2.3) * 0.95, Math.cos(a) * r]} rotation={[i * 1.1, i * 0.7, i * 0.5]} />
            })}
          </group>
        )}
      </group>
    </group>
  )
}
