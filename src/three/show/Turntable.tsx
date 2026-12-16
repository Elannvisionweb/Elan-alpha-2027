import { useFrame, useLoader } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { showCards, type Suit } from '../../data/pages/show'
import { stage } from '../../lib/store'
import { albedoAo, planarUv, prepareAo, TURNTABLE_AO_SPAN } from '../bakedAo'
import { Instances, type Placement } from '../Instances'
import { useDisposable } from '../useDisposable'
import { weathered } from '../weathered'
import { CAROUSEL_CANOPY, CarouselCore } from './CarouselCore'
import { Aerialist } from './Aerialist'
import { Trapeze } from './Trapeze'
import { Balancer } from './Balancer'
import { PaintedBanner } from './PaintedBanner'
import { restyled } from '../look'
import { PAL, mix, rgba, shade } from '../../lib/palette'

/** restyled colours from the palette's roles (bone, rope, chip underlayer, lamp globes); the gilt look keeps its own */
const C = restyled
  ? { bone: mix(PAL.text, PAL.metal, 0.35), under: shade(PAL.surface, 0.9), rust: shade(PAL.surface, 1.1), rope: shade(PAL.curtain, 0.7), dead: shade(PAL.surface, 0.7), glow: [rgba(PAL.lightCore, 1), rgba(PAL.lightHalo, 0.42), rgba(PAL.lightHalo, 0)] }
  : { bone: '#c9bc9e', under: '#3a2618', rust: '#4a2410', rope: '#6a0c14', dead: '#1c1612', glow: ['rgba(255,214,150,1)', 'rgba(255,170,90,.42)', 'rgba(255,120,40,0)'] }
/** the rope posts' lamp globes, linear and over-bright */
const GLOBE = restyled ? new THREE.Color(mix(PAL.lightCore, PAL.lightHalo, 0.5)).multiplyScalar(1.1) : new THREE.Color(1.1, 0.72, 0.36)
import { curbFace, dirt, ringFloor, tubStripes } from './ringArt'
import { ChaseLights, StageCrown } from './StageCrown'
import { DECK_Y, MARK_ANGLE, PERFORMER_R, show } from './state'

/*
 * Radii and steps are unchanged from the gilt turntable this replaced: the performers' marks, the camera
 * path and the Blender AO bake (scripts/blender/turntable_ao.py, TURNTABLE_AO_SPAN) all depend on them.
 */
const R1 = 11
const R2 = 12.4
const R4 = 15.2
const STEP = 0.8
/** the earth bank from the foot of the curb down to the arena floor (BANK in scripts/blender/turntable_ao.py) */
const BANK: [[number, number], [number, number]] = [[R1 + 0.02, -0.58], [R4 + 0.4, -3 * STEP]]
const bankY = (r: number) => BANK[0][1] + ((BANK[1][1] - BANK[0][1]) * (r - BANK[0][0])) / (BANK[1][0] - BANK[0][0])
const POST_R = R2 - 0.42

const ANGLES = showCards.map((_, i) => (i * Math.PI) / 2)
const POSTS = 12
/** rope posts whose lamp has died */
const DEAD_LAMPS = new Set([2, 7, 8])

/** a rounded lip: an edge profile, from the wall up over the top, in (radius offset, height) */
function moulding(R: number, y: number, pts: [number, number][]) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([r, h]) => new THREE.Vector3(R + r, y + h, 0)), false, 'catmullrom', 0.2)
  return new THREE.LatheGeometry(curve.getPoints(pts.length * 6).map((p) => new THREE.Vector2(p.x, p.y)), 160)
}
/** the ring curb's rounded, padded top */
const CURB_TOP: [number, number][] = [[-0.02, -0.3], [0.05, -0.28], [0.12, -0.18], [0.14, -0.06], [0.1, 0.01], [0.0, 0.03], [-0.3, 0.03]]

/** A bank of trodden earth, lumpy and rutted, with a top-down second UV set for the baked AO. */
function bankGeometry() {
  const segs = 192
  const rows = 14
  const pts = Array.from({ length: rows + 1 }, (_, k) => {
    const r = BANK[0][0] + ((BANK[1][0] - BANK[0][0]) * k) / rows
    return new THREE.Vector2(r, bankY(r))
  })
  const g = new THREE.LatheGeometry(pts, segs)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const r = Math.hypot(x, z)
    const a = Math.atan2(x, z)
    const edge = Math.min(r - BANK[0][0], BANK[1][0] - r)
    if (edge < 0.05) continue
    p.setY(i, p.getY(i) + Math.min(1, edge) * (0.07 * Math.sin(a * 23 + r * 2.1) + 0.05 * Math.sin(a * 61 - r * 5.3)))
  }
  g.computeVertexNormals()
  return planarUv(g)
}

function ring(n: number, r: number, y: number, skip: (i: number) => boolean = () => false): Placement[] {
  const out: Placement[] = []
  for (let i = 0; i < n; i++) {
    if (skip(i)) continue
    const a = (i / n) * Math.PI * 2
    out.push({ p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [0, a, 0] })
  }
  return out
}

function softGlow() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 64)
  g.addColorStop(0, C.glow[0])
  g.addColorStop(0.16, C.glow[1])
  g.addColorStop(1, C.glow[2])
  x.fillStyle = g
  x.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function contactTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(128, 128, 10, 128, 128, 128)
  g.addColorStop(0, 'rgba(0,0,0,.92)')
  g.addColorStop(0.5, 'rgba(0,0,0,.6)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}

/** The rope between the posts: one merged tube, sagging between each pair. */
function ropeGeometry(r: number, y: number) {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < POSTS; i++) {
    // one span has come down and lies in the dirt
    const slack = i === 4 ? 0.95 : 0.22 + 0.06 * Math.sin(i * 3.1)
    const a0 = (i / POSTS) * Math.PI * 2
    const a1 = ((i + 1) / POSTS) * Math.PI * 2
    const pts = Array.from({ length: 13 }, (_, k) => {
      const t = k / 12
      const a = a0 + (a1 - a0) * t
      return new THREE.Vector3(Math.sin(a) * r, y - slack * 4 * t * (1 - t), Math.cos(a) * r)
    })
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 6, false))
  }
  const merged = mergeAll(parts)
  parts.forEach((p) => p.dispose())
  return merged
}

function mergeAll(geos: THREE.BufferGeometry[]) {
  const count = geos.reduce((n, g) => n + g.getAttribute('position').count, 0)
  const pos = new Float32Array(count * 3)
  const nor = new Float32Array(count * 3)
  const index: number[] = []
  let off = 0
  for (const g of geos) {
    pos.set(g.getAttribute('position').array as Float32Array, off * 3)
    nor.set(g.getAttribute('normal').array as Float32Array, off * 3)
    for (const i of g.getIndex()!.array) index.push(i + off)
    off += g.getAttribute('position').count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  out.setIndex(index)
  return out
}

/**
 * The ring. Sawdust inside a red-and-bone curb, with the performers on striped tubs and the broken
 * carousel at the centre; outside it, trodden earth over painted risers and a sagging rope on iron posts.
 * The inner disc and the first step turn with the performers; the outer steps hold still.
 */
export const TURNTABLE_AO = '/assets/stage/turntable-ao.webp'

export function Turntable({ shadows, fine = true, hiRes = true }: { shadows: boolean; reflect?: boolean; fine?: boolean; hiRes?: boolean }) {
  const tableAo = useLoader(THREE.TextureLoader, TURNTABLE_AO)

  const res = useDisposable(() => {
    const marks = showCards.map((card, i) => ({ angle: ANGLES[i], suit: card.suit as Suit }))
    const floorMap = ringFloor(R1, PERFORMER_R, marks, tableAo.image as HTMLImageElement, TURNTABLE_AO_SPAN)
    const floor = new THREE.MeshStandardMaterial({ map: floorMap, roughness: 0.95 })
    const curb = weathered(new THREE.MeshStandardMaterial({ map: curbFace(), roughness: 0.68 }), { scale: 0.5, mottle: 0.2 })
    const dirtMap = dirt()
    dirtMap.repeat.set(60, 3)
    const earth = albedoAo(new THREE.MeshStandardMaterial({ map: dirtMap, roughness: 0.96 }), prepareAo(tableAo, true), 0.9, 1)
    const bone = weathered(new THREE.MeshStandardMaterial({ color: C.bone, roughness: 0.66 }), { scale: 0.4, chips: 0.15, under: C.under })
    const iron = weathered(new THREE.MeshStandardMaterial({ color: '#151315', roughness: 0.6, metalness: 0.6 }), { scale: 0.3, chips: 0.25, under: C.rust })
    const ropeMat = new THREE.MeshStandardMaterial({ color: C.rope, roughness: 0.9 })
    const tub = weathered(new THREE.MeshStandardMaterial({ map: tubStripes(), roughness: 0.6 }), { scale: 0.35, chips: 0.12, under: C.under })
    const disc = new THREE.CircleGeometry(R1, 128)
    disc.rotateX(-Math.PI / 2)
    const wall = (r: number, h: number, seg = 160) => new THREE.CylinderGeometry(r, r, h, seg, 1, true)
    // iron posts for the rope, a lamp on top
    const post = new THREE.LatheGeometry(
      new THREE.CatmullRomCurve3(([[0.12, 0], [0.1, 0.08], [0.05, 0.14], [0.05, 0.96], [0.09, 1.02], [0.04, 1.08]] as [number, number][]).map(([r, y]) => new THREE.Vector3(r, y, 0))).getPoints(32).map((p) => new THREE.Vector2(p.x, p.y)),
      10,
    )
    const globe = new THREE.SphereGeometry(0.11, 14, 10)
    const globeMat = new THREE.MeshBasicMaterial({ color: GLOBE.clone(), toneMapped: false })
    const deadGlobe = new THREE.MeshStandardMaterial({ color: C.dead, roughness: 0.25 })
    const rope = ropeGeometry(POST_R, bankY(POST_R) + 0.98)
    const bank = bankGeometry()
    const glowMap = softGlow()
    const glow = new THREE.SpriteMaterial({ map: glowMap, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55, fog: false })
    // footlights at the foot of the steps: iron hoods, open towards the ring
    const hood = new THREE.SphereGeometry(0.17, 16, 10, -Math.PI / 2, Math.PI, 0, Math.PI / 2)
    hood.scale(1, 0.9, 1.4)
    hood.rotateY(Math.PI)
    const contact = contactTexture()
    const contactMat = new THREE.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    const contactGeo = new THREE.PlaneGeometry(4.2, 4.2).rotateX(-Math.PI / 2)
    // a circus tub: a short drum with a rolled rim
    const plinth = new THREE.LatheGeometry(
      new THREE.CatmullRomCurve3(([[1.84, 0], [1.86, 0.05], [1.8, 0.12], [1.84, 0.15], [1.78, 0.18], [0.01, 0.17]] as [number, number][]).map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'catmullrom', 0.2).getPoints(32).map((p) => new THREE.Vector2(p.x, p.y)),
      96,
    )
    return {
      floor, floorMap, curb, earth, dirtMap, bone, iron, ropeMat, tub, disc, tableAo,
      w1: wall(R1 - 0.02, STEP - 0.4), c1: moulding(R1, 0, CURB_TOP), bank,
      post, globe, globeMat, deadGlobe, rope, glowMap, glow, hood, contact, contactMat, contactGeo, plinth,
    }
  })

  const posts = useMemo(() => ring(POSTS, POST_R, bankY(POST_R) - 0.04), [])
  const globes = useMemo(() => ring(POSTS, POST_R, bankY(POST_R) + 1.12, (i) => DEAD_LAMPS.has(i)), [])
  const deadGlobes = useMemo(() => ring(POSTS, POST_R, bankY(POST_R) + 1.12, (i) => !DEAD_LAMPS.has(i)), [])
  const hoods = useMemo(() => ring(24, R4 + 0.2, -STEP * 3 + 0.02), [])

  const rotor = useRef<THREE.Group>(null)
  const idle = useRef(0)

  useFrame(({ clock }) => {
    const b = show.beat
    const angle = MARK_ANGLE - b.turn * (Math.PI / 2)
    // the machine is never quite at rest: it breathes before the first scroll reaches it
    idle.current = Math.sin(clock.elapsedTime * 0.18) * 0.006 * (1 - b.close)
    show.angle = angle + idle.current
    if (rotor.current) rotor.current.rotation.y = show.angle
    const k = (0.15 + 0.85 * stage.lights) * (0.5 + 0.5 * stage.flicker) * (1 - 0.9 * show.cut)
    res.globeMat.color.copy(GLOBE).multiplyScalar(k)
    res.glow.opacity = 0.55 * k
  })

  return (
    <group position={[0, DECK_Y, 0]}>
      {/* what holds still: the bank, its rope and lamps, the footlights at its foot */}
      <mesh geometry={res.bank} material={res.earth} receiveShadow />
      <Instances geometry={res.post} material={res.iron} items={posts} />
      <mesh geometry={res.rope} material={res.ropeMat} />
      <Instances geometry={res.globe} material={res.globeMat} items={globes} />
      <Instances geometry={res.globe} material={res.deadGlobe} items={deadGlobes} />
      {globes.map((g, i) => (
        <sprite key={i} material={res.glow} position={g.p as [number, number, number]} scale={1.3} />
      ))}
      <Instances geometry={res.hood} material={res.iron} items={hoods} />
      {hoods.filter((_, i) => i % 3 === 0).map((h, i) => (
        <sprite key={i} material={res.glow} position={[(h.p as number[])[0] * 0.985, (h.p as number[])[1] + 0.12, (h.p as number[])[2] * 0.985]} scale={0.9} />
      ))}

      {/* everything that turns with the performers: the ring inside its curb */}
      <group ref={rotor}>
        <mesh geometry={res.w1} material={res.curb} position={[0, -0.38, 0]} />
        <mesh geometry={res.c1} material={res.bone} />
        <mesh geometry={res.disc} material={res.floor} receiveShadow />

        {/* the machine at the centre, modelled in Blender */}
        <CarouselCore shadows={shadows} capture={fine} />
        <StageCrown y={CAROUSEL_CANOPY} />
        <ChaseLights radius={R1 + 0.2} y={-0.08} />

        {showCards.map((card, i) => {
          const px = Math.sin(ANGLES[i]) * PERFORMER_R
          const pz = Math.cos(ANGLES[i]) * PERFORMER_R
          return (
            <group key={card.performer}>
              <mesh geometry={res.plinth} material={res.tub} position={[px, 0, pz]} />
              <mesh geometry={res.contactGeo} material={res.contactMat} position={[px, 0.18, pz]} />
              <group position={[0, 0.17, 0]}>
                {/* act II is the three-faced clown on his ball (Balancer.tsx), act III the jester hanging in his hoop
                    (Aerialist.tsx), act IV the parrot ringmistress on her trapeze (Trapeze.tsx); the ringmaster is a
                    cut-out projection */}
                {card.performer === 'clown' ? (
                  <Balancer id={card.performer} index={i} angle={ANGLES[i]} fine={fine} hiRes={hiRes} />
                ) : card.performer === 'jester' ? (
                  <Aerialist id={card.performer} index={i} angle={ANGLES[i]} fine={fine} hiRes={hiRes} />
                ) : card.performer === 'magician' ? (
                  <Trapeze id={card.performer} index={i} angle={ANGLES[i]} fine={fine} hiRes={hiRes} />
                ) : (
                  <PaintedBanner id={card.performer} index={i} angle={ANGLES[i]} fine={fine} hiRes={hiRes} />
                )}
              </group>
            </group>
          )
        })}
      </group>
    </group>
  )
}
