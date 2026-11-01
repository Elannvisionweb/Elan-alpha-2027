import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { stage } from '../lib/store'
import title from './art/title.json'
import { fibreNoise } from './textures'
import { bulb, flicker } from './dread'
import { Instances } from './Instances'
import { useDisposable } from './useDisposable'

/** letter height; the width follows the lettering's own proportions */
const SIZE = 1.62
const DEPTH = 0.3
const BULB_SPACING = 0.62
const HOME = new THREE.Vector3(0, 5.95, 2.35)
const TRUSS_Y = SIZE + 0.42
/** the ampersand hangs from one chain and swings */
const BROKEN = 4

const WIDTH = title.aspect * SIZE

/** A letter from the traced design lettering (scripts/prep-design-art.py), in sign space. */
function letterShape(l: (typeof title.letters)[number], ox = 0, oy = 0) {
  const pt = ([x, y]: number[]) => new THREE.Vector2(x * SIZE - WIDTH / 2 - ox, y * SIZE - oy)
  const s = new THREE.Shape(l.outer.map(pt))
  s.holes = l.holes.map((h) => new THREE.Path(h.map(pt)))
  return s
}

/**
 * Extrusion leaves a few zero-length normals on collapsed bevel corners. In the
 * shader those normalise to NaN, and a single NaN pixel under a light is smeared
 * by the bloom pass into a white rectangle. Point them forward instead.
 */
function fixDegenerateNormals(g: THREE.BufferGeometry) {
  const n = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < n.count; i++) {
    const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i))
    if (!(l > 1e-4)) n.setXYZ(i, 0, 0, 1)
  }
  n.needsUpdate = true
}

function extrude(shapes: THREE.Shape | THREE.Shape[]) {
  const g = new THREE.ExtrudeGeometry(shapes, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.016, bevelSegments: 2 })
  fixDegenerateNormals(g)
  g.translate(0, 0, -DEPTH / 2)
  return g
}

/** bulbs along a letter's outer edge, slightly proud of the face */
function outlineBulbs(shape: THREE.Shape) {
  const n = Math.max(4, Math.round(shape.getLength() / BULB_SPACING))
  return shape.getSpacedPoints(n).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, DEPTH / 2 + 0.05))
}

/**
 * The fest name as a physical marquee: the design's own lettering, traced and
 * extruded, with bulbs along every outline, hung from an iron truss on chains.
 * It is lowered from the fly after the curtains part.
 */
export function TitleSign({ shadows }: { shadows: boolean }) {
  const res = useDisposable(() => {
    const steady = title.letters.filter((_, i) => i !== BROKEN).map((l) => letterShape(l))
    // the swinging letter is built around its own hanging point, so it pivots there
    const amp = title.letters[BROKEN]
    const ampX = (Math.min(...amp.outer.map((p) => p[0])) + Math.max(...amp.outer.map((p) => p[0]))) / 2
    const pivot = new THREE.Vector2(ampX * SIZE - WIDTH / 2, SIZE)
    const loose = letterShape(amp, pivot.x, pivot.y)

    const steadyGeo = extrude(steady)
    const looseGeo = extrude(loose)
    const grime = fibreNoise(256, 91)
    grime.repeat.set(2, 2)
    const face = new THREE.MeshStandardMaterial({ color: '#a98a74', roughness: 0.95, metalness: 0, envMapIntensity: 0, bumpMap: grime, bumpScale: 0.4, emissive: '#8a5a40', emissiveIntensity: 0.42 })
    const side = new THREE.MeshStandardMaterial({ color: '#42060c', roughness: 0.45, metalness: 0.35 })
    const iron = new THREE.MeshStandardMaterial({ color: '#17110f', roughness: 0.55, metalness: 0.8 })
    const bulbGeo = new THREE.SphereGeometry(0.034, 10, 8)
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    const truss = new THREE.BoxGeometry(WIDTH + 0.8, 0.12, 0.12)
    const link = new THREE.TorusGeometry(0.07, 0.018, 6, 12)

    // every letter hangs from the truss on two rods — one merged mesh, not two dozen
    const rods = title.letters.flatMap((l, i) => {
      if (i === BROKEN) return []
      const xs = l.outer.map((p) => p[0] * SIZE - WIDTH / 2)
      const x0 = Math.min(...xs)
      const x1 = Math.max(...xs)
      return [x0 + (x1 - x0) * 0.2, x0 + (x1 - x0) * 0.8].map((x) => {
        const near = l.outer.filter((p) => Math.abs(p[0] * SIZE - WIDTH / 2 - x) < 0.14)
        const top = (near.length ? Math.max(...near.map((p) => p[1])) : 1) * SIZE
        const rod = new THREE.CylinderGeometry(0.016, 0.016, TRUSS_Y - top + 0.1, 6)
        rod.translate(x, (TRUSS_Y + top - 0.1) / 2, 0)
        return rod
      })
    })
    const rodGeo = mergeGeometries(rods)!
    rods.forEach((r) => r.dispose())
    const looseRod = new THREE.CylinderGeometry(0.016, 0.016, TRUSS_Y - SIZE + 0.14, 6)

    return {
      steadyGeo,
      looseGeo,
      pivot,
      steadyPts: steady.flatMap(outlineBulbs),
      loosePts: outlineBulbs(loose),
      grime,
      face,
      side,
      iron,
      bulbGeo,
      bulbMat,
      truss,
      link,
      rodGeo,
      looseRod,
    }
  })

  const steadyBulbs = useRef<THREE.InstancedMesh>(null)
  const looseBulbs = useRef<THREE.InstancedMesh>(null)
  const group = useRef<THREE.Group>(null)
  const loose = useRef<THREE.Group>(null)
  const color = useMemo(() => new THREE.Color(), [])
  const m4 = useMemo(() => new THREE.Matrix4(), [])

  useLayoutEffect(() => {
    const place = (m: THREE.InstancedMesh | null, pts: THREE.Vector3[]) => {
      if (!m) return
      pts.forEach((p, i) => m.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)))
      m.instanceMatrix.needsUpdate = true
    }
    place(steadyBulbs.current, res.steadyPts)
    place(looseBulbs.current, res.loosePts)
  }, [res, m4])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const g = group.current
    if (!g) return
    const drop = stage.signDrop
    g.position.set(HOME.x, HOME.y + (1 - drop) * 7.5, HOME.z)
    // a heavy sign still sways a little on its chains
    g.rotation.z = Math.sin(t * 0.55) * 0.008 + (1 - drop) * Math.sin(t * 3) * 0.03
    if (loose.current) loose.current.rotation.z = -0.13 + Math.sin(t * 0.9) * 0.05

    const power = Math.pow(THREE.MathUtils.clamp((drop - 0.6) / 0.4, 0, 1), 2) * (0.1 + 0.9 * stage.flicker)
    const light = (m: THREE.InstancedMesh | null, count: number, seed: number, broken: boolean) => {
      if (!m) return
      for (let i = 0; i < count; i++) {
        let k = bulb(i + seed, t, 0.1) * (0.75 + 0.35 * Math.sin(i * 0.4 - t * 2.2))
        if (broken) k *= flicker(9, t) // its wiring keeps cutting out
        k *= power
        m.setColorAt(i, color.setRGB(1.7 * k, 0.9 * k, 0.4 * k))
      }
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    light(steadyBulbs.current, res.steadyPts.length, 500, false)
    light(looseBulbs.current, res.loosePts.length, 900, true)
  })

  const chainLen = 11.6 - (HOME.y + TRUSS_Y)
  const links = Array.from({ length: Math.ceil(chainLen / 0.11) }, (_, i) => i)

  return (
    <group ref={group} position={[HOME.x, HOME.y + 7.5, HOME.z]}>
      <mesh geometry={res.truss} material={res.iron} position={[0, TRUSS_Y, 0]} castShadow={shadows} />
      <Instances
        geometry={res.link}
        material={res.iron}
        items={[-WIDTH / 2 - 0.2, WIDTH / 2 + 0.2].flatMap((x) => links.map((i) => ({ p: [x, TRUSS_Y + 0.1 + i * 0.11, 0] as [number, number, number], r: [0, i % 2 ? Math.PI / 2 : 0, Math.PI / 2] as [number, number, number] })))}
      />
      <mesh geometry={res.rodGeo} material={res.iron} />
      <mesh geometry={res.steadyGeo} material={[res.face, res.side]} />
      <instancedMesh ref={steadyBulbs} args={[res.bulbGeo, res.bulbMat, res.steadyPts.length]} frustumCulled={false} />
      <mesh geometry={res.looseRod} material={res.iron} position={[res.pivot.x, (TRUSS_Y + SIZE) / 2, 0]} />
      <group ref={loose} position={[res.pivot.x, res.pivot.y, 0]}>
        <mesh geometry={res.looseGeo} material={[res.face, res.side]} />
        <instancedMesh ref={looseBulbs} args={[res.bulbGeo, res.bulbMat, res.loosePts.length]} frustumCulled={false} />
      </group>
    </group>
  )
}
