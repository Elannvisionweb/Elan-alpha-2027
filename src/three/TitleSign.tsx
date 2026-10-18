import { useFrame, useLoader } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js'
import { fest } from '../data/fest'
import { stage } from '../lib/store'
import { fibreNoise } from './textures'
import { bulb, flicker } from './dread'
import { Instances } from './Instances'
import { useDisposable } from './useDisposable'

const SIZE = 1.75
const DEPTH = 0.34
const GAP = 0.16
const BULB_SPACING = 0.42
const HOME = new THREE.Vector3(0, 6.05, 2.35)
const BROKEN = 2 // this letter hangs from one chain and swings

/**
 * Text extrusion leaves a few zero-length normals on collapsed bevel corners.
 * In the shader those normalise to NaN, and a single NaN pixel under a light is
 * smeared by the bloom pass into a white rectangle. Point them forward instead.
 */
function fixDegenerateNormals(g: THREE.BufferGeometry) {
  const n = g.attributes.normal as THREE.BufferAttribute
  for (let i = 0; i < n.count; i++) {
    const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i))
    if (!(l > 1e-4)) n.setXYZ(i, 0, 0, 1)
  }
  n.needsUpdate = true
}

/**
 * The fest name as a physical, extruded marquee: bone-white letters with
 * dried-blood returns, bulbs traced along every outline, hung from an iron
 * truss on chains. It is lowered from the fly after the curtains part.
 */
export function TitleSign({ shadows }: { shadows: boolean }) {
  const font = useLoader(FontLoader, '/fonts/rye.typeface.json')

  const res = useDisposable(() => {
    const chars = fest.name.toUpperCase().split('')
    const letters = chars.map((ch) => {
      const g = new TextGeometry(ch, { font, size: SIZE, depth: DEPTH, curveSegments: 5, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.022, bevelSegments: 2 })
      fixDegenerateNormals(g)
      g.computeBoundingBox()
      const bb = g.boundingBox!
      const w = bb.max.x - bb.min.x
      g.translate(-bb.min.x - w / 2, 0, -DEPTH / 2)
      // bulbs along the outline, slightly proud of the face
      const pts: THREE.Vector3[] = []
      for (const shape of font.generateShapes(ch, SIZE)) {
        // outer contours only — bulbs inside counters made the letters unreadable
        for (const path of [shape]) {
          const n = Math.max(4, Math.round(path.getLength() / BULB_SPACING))
          path.getSpacedPoints(n).slice(0, -1).forEach((p) => pts.push(new THREE.Vector3(p.x - bb.min.x - w / 2, p.y, DEPTH / 2 + 0.06)))
        }
      }
      return { ch, g, w, h: bb.max.y, pts }
    })
    const total = letters.reduce((s, l) => s + l.w, 0) + GAP * (letters.length - 1)
    let x = -total / 2
    const layout = letters.map((l) => {
      const cx = x + l.w / 2
      x += l.w + GAP
      return { ...l, cx }
    })
    const grime = fibreNoise(256, 91)
    grime.repeat.set(2, 2)
    const face = new THREE.MeshStandardMaterial({ color: '#d8ccb0', roughness: 0.6, metalness: 0.05, bumpMap: grime, bumpScale: 1.4, emissive: '#2a1a10', emissiveIntensity: 0.35 })
    const side = new THREE.MeshStandardMaterial({ color: '#3e050a', roughness: 0.45, metalness: 0.35 })
    const iron = new THREE.MeshStandardMaterial({ color: '#17110f', roughness: 0.55, metalness: 0.8 })
    const bulbGeo = new THREE.SphereGeometry(0.05, 10, 8)
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    const truss = new THREE.BoxGeometry(total + 0.9, 0.12, 0.12)
    const rod = new THREE.CylinderGeometry(0.018, 0.018, 1, 6)
    const link = new THREE.TorusGeometry(0.07, 0.018, 6, 12)
    return { layout, total, grime, face, side, iron, bulbGeo, bulbMat, truss, rod, link, letters: letters.map((l) => l.g) }
  })

  const insts = useRef<(THREE.InstancedMesh | null)[]>([])
  const group = useRef<THREE.Group>(null)
  const letterRefs = useRef<(THREE.Group | null)[]>([])
  const color = useMemo(() => new THREE.Color(), [])
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const topY = Math.max(...res.layout.map((l) => l.h)) + 0.45

  useLayoutEffect(() => {
    // each letter carries its own bulbs, so the broken letter swings with its lights
    res.layout.forEach((l, li) => {
      const m = insts.current[li]
      if (!m) return
      l.pts.forEach((p, i) => m.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)))
      m.instanceMatrix.needsUpdate = true
    })
  }, [res, m4])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const g = group.current
    if (!g) return
    const drop = stage.signDrop
    g.position.set(HOME.x, HOME.y + (1 - drop) * 7.5, HOME.z)
    // a heavy sign still sways a little on its chains
    g.rotation.z = Math.sin(t * 0.55) * 0.012 + (1 - drop) * Math.sin(t * 3) * 0.04
    const broken = letterRefs.current[BROKEN]
    if (broken) broken.rotation.z = -0.2 + Math.sin(t * 0.9) * 0.05

    const power = Math.pow(THREE.MathUtils.clamp((drop - 0.6) / 0.4, 0, 1), 2) * (0.1 + 0.9 * stage.flicker)
    let n = 0
    res.layout.forEach((l, li) => {
      const m = insts.current[li]
      if (!m) return
      for (let i = 0; i < l.pts.length; i++, n++) {
        let k = bulb(n + 500, t, 0.1) * (0.75 + 0.35 * Math.sin(n * 0.4 - t * 2.2))
        if (li === BROKEN) k *= flicker(9, t) // the broken letter's wiring keeps cutting out
        k *= power
        m.setColorAt(i, color.setRGB(2.2 * k, 1.1 * k, 0.45 * k))
      }
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    })
  })

  const chainLinks = (len: number) => Array.from({ length: Math.ceil(len / 0.11) }, (_, i) => i)
  const chainLen = 11.6 - (HOME.y + topY)

  return (
    <group ref={group} position={[HOME.x, HOME.y + 7.5, HOME.z]}>
      <mesh geometry={res.truss} material={res.iron} position={[0, topY, 0]} castShadow={shadows} />
      <Instances
        geometry={res.link}
        material={res.iron}
        items={[-res.total / 2 - 0.2, res.total / 2 + 0.2].flatMap((x) =>
          chainLinks(chainLen).map((i) => ({ p: [x, topY + 0.1 + i * 0.11, 0] as [number, number, number], r: [0, i % 2 ? Math.PI / 2 : 0, Math.PI / 2] as [number, number, number] })),
        )}
      />
      {res.layout.map((l, i) => (
        <group key={i} ref={(el) => void (letterRefs.current[i] = el)} position={[l.cx, i === BROKEN ? l.h : 0, 0]}>
          {/* letters hang from the truss on two rods (the broken one from a single rod at its corner) */}
          <group position={[0, i === BROKEN ? -l.h : 0, 0]}>
            <mesh geometry={l.g} material={[res.face, res.side]} castShadow={shadows} receiveShadow />
            <instancedMesh ref={(el) => void (insts.current[i] = el)} args={[res.bulbGeo, res.bulbMat, l.pts.length]} frustumCulled={false} />
          </group>
          {(i === BROKEN ? [0] : [-l.w * 0.3, l.w * 0.3]).map((x) => {
            const len = i === BROKEN ? topY - l.h : topY - l.h * 0.85
            return <mesh key={x} geometry={res.rod} material={res.iron} position={[x, (i === BROKEN ? 0 : l.h * 0.85) + len / 2, 0]} scale={[1, len, 1]} />
          })}
        </group>
      ))}
    </group>
  )
}
