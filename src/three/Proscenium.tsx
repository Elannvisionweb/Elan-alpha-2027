import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../lib/store'
import { OPENING } from './Curtains'
import { fibreNoise, pedestalStripes, prosceniumFace } from './textures'
import { bulb } from './dread'
import { useDisposable } from './useDisposable'

const OUTER = 8.3
const FRONT_Z = 0.15
const DEPTH = 0.55

function holePath(grow = 0) {
  const { halfWidth: hw, floor, top } = OPENING
  const archRise = 1.05
  const p = new THREE.Path()
  p.moveTo(-hw - grow, floor - 0.2)
  p.lineTo(hw + grow, floor - 0.2)
  p.lineTo(hw + grow, top - archRise)
  p.absellipse(0, top - archRise, hw + grow, archRise + grow, 0, Math.PI, false, 0)
  p.lineTo(-hw - grow, floor - 0.2)
  return p
}

function archShape() {
  const s = new THREE.Shape()
  s.moveTo(-OUTER, 0)
  s.lineTo(OUTER, 0)
  s.lineTo(OUTER, 9.6)
  s.quadraticCurveTo(4.2, 9.75, 0, 10.55)
  s.quadraticCurveTo(-4.2, 9.75, -OUTER, 9.6)
  s.lineTo(-OUTER, 0)
  s.holes.push(holePath(0))
  return s
}

/** a ring following the arch opening, used for the gilded trim */
function trimShape(inner: number, outer: number) {
  const s = new THREE.Shape(holePath(outer).getPoints(64))
  s.holes.push(new THREE.Path(holePath(inner).getPoints(64).reverse()))
  return s
}

function swag(x0: number, x1: number, yTop: number, drop: number, seg = 40) {
  const geo = new THREE.PlaneGeometry(1, 1, seg, 14)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const uv = geo.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i)
    const v = 1 - uv.getY(i) // 0 top → 1 lower edge
    const belly = Math.sin(Math.PI * u)
    const depth = drop * (0.3 + 0.7 * belly)
    const x = THREE.MathUtils.lerp(x0, x1, u)
    const y = yTop - v * depth
    const z = 0.32 * belly * v + 0.07 * Math.sin(v * Math.PI * 4.5) * belly + 0.05
    pos.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  return geo
}

function swagEdge(x0: number, x1: number, yTop: number, drop: number) {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 24; i++) {
    const u = i / 24
    const belly = Math.sin(Math.PI * u)
    pts.push(new THREE.Vector3(THREE.MathUtils.lerp(x0, x1, u), yTop - drop * (0.3 + 0.7 * belly), 0.32 * belly + 0.07 * Math.sin(Math.PI * 4.5) * belly + 0.06))
  }
  return new THREE.CatmullRomCurve3(pts)
}

/** Gilded proscenium arch with marquee bulbs, barber-pole columns and a velvet valance. */
export function Proscenium({ velvet }: { velvet: THREE.Material }) {
  const res = useDisposable(() => {
    const face = prosceniumFace()
    face.repeat.set(0.28, 0.28)
    const stripes = pedestalStripes(10, '#8e1a1f', '#e8d6b0')
    stripes.repeat.set(1, 6)
    stripes.rotation = 0.5
    const bump = fibreNoise(128, 77)
    const arch = new THREE.ExtrudeGeometry(archShape(), { depth: DEPTH, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 48 })
    const trim = new THREE.ExtrudeGeometry(trimShape(0, 0.32), { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 48 })
    const trimOuter = new THREE.ExtrudeGeometry(trimShape(0.72, 0.86), { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 48 })
    const faceMat = new THREE.MeshStandardMaterial({ map: face, roughness: 0.55, metalness: 0.15, bumpMap: bump, bumpScale: 0.3 })
    const sideMat = new THREE.MeshStandardMaterial({ color: '#2a0709', roughness: 0.6 })
    const gold = new THREE.MeshStandardMaterial({ color: '#9c7b40', metalness: 1, roughness: 0.42 })
    const goldDark = new THREE.MeshStandardMaterial({ color: '#5e4620', metalness: 1, roughness: 0.55 })
    const pole = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.45, metalness: 0.05 })
    const bulb = new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false })
    const bulbGeo = new THREE.SphereGeometry(0.075, 10, 8)
    const poleGeo = new THREE.CylinderGeometry(0.34, 0.38, 9.2, 32, 1)
    const ringGeo = new THREE.TorusGeometry(0.4, 0.06, 10, 32)
    const finialGeo = new THREE.SphereGeometry(0.42, 32, 16)
    const capGeo = new THREE.CylinderGeometry(0.55, 0.42, 0.45, 32)
    const medallionGeo = new THREE.CylinderGeometry(0.85, 0.85, 0.16, 48)
    const starShape = new THREE.Shape()
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.PI / 2
      const r = i % 2 ? 0.25 : 0.62
      if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    const starGeo = new THREE.ExtrudeGeometry(starShape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 2 })
    // valance swags across the top of the opening
    const n = 5
    const span = (OPENING.halfWidth + 0.4) * 2
    const swags: THREE.BufferGeometry[] = []
    const fringes: THREE.BufferGeometry[] = []
    for (let i = 0; i < n; i++) {
      const x0 = -span / 2 + (span / n) * i - 0.12
      const x1 = x0 + span / n + 0.24
      const yTop = OPENING.top + 0.15
      const drop = i === 2 ? 1.25 : 1.05
      swags.push(swag(x0, x1, yTop, drop))
      fringes.push(new THREE.TubeGeometry(swagEdge(x0, x1, yTop, drop), 40, 0.05, 6, false))
    }
    return { face, stripes, bump, arch, trim, trimOuter, faceMat, sideMat, gold, goldDark, pole, bulb, bulbGeo, poleGeo, ringGeo, finialGeo, capGeo, medallionGeo, starGeo, swags, fringes }
  })

  // marquee bulbs follow the arch opening
  const bulbs = useMemo(() => {
    const curve = holePath(0.16)
    const pts = curve.getSpacedPoints(120)
    const out: THREE.Vector3[] = []
    for (const p of pts) {
      if (p.y < OPENING.floor + 0.2) continue // skip the hidden bottom edge
      out.push(new THREE.Vector3(p.x, p.y, FRONT_Z + DEPTH + 0.2))
    }
    return out
  }, [])

  const inst = useRef<THREE.InstancedMesh>(null)
  const tmpColor = useMemo(() => new THREE.Color(), [])
  const initialised = useRef(false)

  useFrame(({ clock }) => {
    const m = inst.current
    if (!m) return
    if (!initialised.current) {
      const o = new THREE.Object3D()
      bulbs.forEach((p, i) => {
        o.position.copy(p)
        o.updateMatrix()
        m.setMatrixAt(i, o.matrix)
      })
      m.instanceMatrix.needsUpdate = true
      initialised.current = true
    }
    // no chase: a dying string where bulbs drop out and come back on their own clock
    const t = clock.elapsedTime
    const L = (0.15 + stage.lights * 0.85) * (0.1 + 0.9 * stage.flicker)
    for (let i = 0; i < bulbs.length; i++) {
      // a slow chase around the arch; a handful of bulbs are dead or stuttering
      const wave = 0.5 + 0.5 * Math.sin(i * 0.55 - t * 1.6)
      const k = bulb(i, t, 0.08) * (0.7 + wave * 0.9) * L
      tmpColor.setRGB(2.1 * k, 1.15 * k, 0.5 * k)
      m.setColorAt(i, tmpColor)
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })

  const pillarX = OUTER - 0.95
  return (
    <group>
      <mesh geometry={res.arch} material={[res.faceMat, res.sideMat]} position={[0, 0, FRONT_Z]} receiveShadow />
      <mesh geometry={res.trim} material={res.gold} position={[0, 0, FRONT_Z + DEPTH + 0.02]} />
      <mesh geometry={res.trimOuter} material={res.goldDark} position={[0, 0, FRONT_Z + DEPTH + 0.02]} />
      <instancedMesh ref={inst} args={[res.bulbGeo, res.bulb, bulbs.length]} frustumCulled={false} />

      {/* crest medallion */}
      <group position={[0, 9.85, FRONT_Z + DEPTH + 0.1]}>
        <mesh geometry={res.medallionGeo} material={res.goldDark} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={res.starGeo} material={res.gold} position={[0, 0, 0.05]} />
      </group>

      {/* barber-pole columns in front of the arch */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * pillarX, 0, FRONT_Z + DEPTH + 0.45]}>
          <mesh geometry={res.poleGeo} material={res.pole} position={[0, 4.6, 0]} castShadow receiveShadow />
          {[0.25, 1.1, 8.2, 9.05].map((y) => (
            <mesh key={y} geometry={res.ringGeo} material={res.gold} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} />
          ))}
          <mesh geometry={res.capGeo} material={res.goldDark} position={[0, 9.4, 0]} />
          <mesh geometry={res.finialGeo} material={res.gold} position={[0, 9.95, 0]} />
        </group>
      ))}

      {/* valance */}
      <group position={[0, 0, -0.18]}>
        {res.swags.map((g, i) => (
          <mesh key={i} geometry={g} material={velvet} />
        ))}
        {res.fringes.map((g, i) => (
          <mesh key={i} geometry={g} material={res.gold} />
        ))}
      </group>
    </group>
  )
}
