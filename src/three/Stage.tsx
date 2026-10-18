import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { pedestalStripes, stageFloor } from './textures'
import { flicker } from './dread'
import { Instances } from './Instances'
import { stage } from '../lib/store'
import { useDisposable } from './useDisposable'

export const STAGE_TOP = 1

function apronShape() {
  // drawn in XY then rotated flat: shape y = −world z
  const s = new THREE.Shape()
  s.moveTo(-7.4, 4.6)
  s.lineTo(7.4, 4.6)
  s.lineTo(7.4, -1.2)
  s.quadraticCurveTo(0, -4.4, -7.4, -1.2)
  s.lineTo(-7.4, 4.6)
  return s
}

/** front lip of the apron as a world-space curve, for trim and footlights */
function apronLip(y: number, inset = 0) {
  const c = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-7.4, y, 1.2 - inset),
    new THREE.Vector3(0, y, 4.4 - inset * 2),
    new THREE.Vector3(7.4, y, 1.2 - inset),
  )
  return c
}

/** Stage apron with a painted ring, footlights, ringmaster's drum, orchestra rail and audience seats. */
export function Stage({ shadows }: { shadows: boolean }) {
  const res = useDisposable(() => {
    const floorTex = stageFloor()
    const drumTex = pedestalStripes(16)
    const apron = new THREE.ExtrudeGeometry(apronShape(), { depth: STAGE_TOP, bevelEnabled: false, curveSegments: 48 })
    apron.rotateX(-Math.PI / 2)
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62, metalness: 0.05 })
    const fasciaMat = new THREE.MeshStandardMaterial({ color: '#1d0e09', roughness: 0.7 })
    const gold = new THREE.MeshStandardMaterial({ color: '#c9a45c', metalness: 1, roughness: 0.3 })
    const brass = new THREE.MeshStandardMaterial({ color: '#b48a46', metalness: 1, roughness: 0.4 })
    const black = new THREE.MeshStandardMaterial({ color: '#0e0b0a', roughness: 0.55 })
    const hatBand = new THREE.MeshStandardMaterial({ color: '#8e1a1f', roughness: 0.6 })
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 1.2), toneMapped: false })
    const lipTrim = new THREE.TubeGeometry(apronLip(STAGE_TOP), 80, 0.05, 8, false)
    const lipTrimLow = new THREE.TubeGeometry(apronLip(0.12), 80, 0.035, 6, false)
    const hood = new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    const bulb = new THREE.SphereGeometry(0.08, 10, 8)
    const drum = new THREE.CylinderGeometry(1.35, 1.4, 0.5, 48, 1)
    const drumTop = new THREE.CylinderGeometry(1.36, 1.36, 0.04, 48)
    const ring = new THREE.TorusGeometry(1.37, 0.045, 8, 64)
    const hatCrown = new THREE.CylinderGeometry(0.34, 0.31, 0.62, 32)
    const hatBrim = new THREE.CylinderGeometry(0.58, 0.58, 0.03, 32)
    const hatBandGeo = new THREE.CylinderGeometry(0.315, 0.315, 0.1, 32, 1, true)
    // orchestra rail
    const railCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(-9.5, 1.05, 5.2), new THREE.Vector3(0, 1.05, 5.9), new THREE.Vector3(9.5, 1.05, 5.2)])
    const rail = new THREE.TubeGeometry(railCurve, 64, 0.045, 8, false)
    const post = new THREE.CylinderGeometry(0.03, 0.03, 1.05, 8)
    const pitWall = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-9.5, 0.4, 5.25), new THREE.Vector3(0, 0.4, 5.95), new THREE.Vector3(9.5, 0.4, 5.25)]), 64, 0.42, 4, false)
    const seat = new RoundedBoxGeometry(0.62, 0.78, 0.16, 3, 0.07)
    const seatMat = new THREE.MeshPhysicalMaterial({ color: '#4a0a10', roughness: 0.85, sheen: 1, sheenColor: new THREE.Color('#ff6a5a'), sheenRoughness: 0.4 })
    const houseFloor = new THREE.CircleGeometry(30, 48)
    houseFloor.rotateX(-Math.PI / 2)
    const houseMat = new THREE.MeshStandardMaterial({ color: '#120a07', roughness: 0.95 })
    return { floorTex, drumTex, apron, floorMat, fasciaMat, gold, brass, black, hatBand, lamp, lipTrim, lipTrimLow, hood, bulb, drum, drumTop, ring, hatCrown, hatBrim, hatBandGeo, rail, post, pitWall, seat, seatMat, houseFloor, houseMat }
  })

  const drumMat = useDisposable(() => new THREE.MeshStandardMaterial({ map: res.drumTex, roughness: 0.5 }))

  const footlights = useMemo(() => apronLip(STAGE_TOP + 0.02, 0.35).getSpacedPoints(15).slice(1, -1), [])
  const railPosts = useMemo(
    () => new THREE.CatmullRomCurve3([new THREE.Vector3(-9.5, 0.52, 5.2), new THREE.Vector3(0, 0.52, 5.9), new THREE.Vector3(9.5, 0.52, 5.2)]).getSpacedPoints(24),
    [],
  )

  // audience seat backs — raked rows with a centre aisle, instanced
  const seats = useRef<THREE.InstancedMesh>(null)
  const seatLayout = useMemo(() => {
    const out: THREE.Matrix4[] = []
    const o = new THREE.Object3D()
    const rows = [
      { z: 7.6, y: 0.55, curve: 0.012 },
      { z: 9.1, y: 0.8, curve: 0.01 },
    ]
    for (const r of rows) {
      for (let x = -11; x <= 11; x += 0.74) {
        if (Math.abs(x) < 1.35) continue // centre aisle
        o.position.set(x, r.y, r.z + x * x * r.curve)
        o.rotation.set(-0.12, -x * 0.02, 0)
        o.updateMatrix()
        out.push(o.matrix.clone())
      }
    }
    return out
  }, [])
  useLayoutEffect(() => {
    const m = seats.current
    if (!m) return
    seatLayout.forEach((mat, i) => m.setMatrixAt(i, mat))
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [seatLayout])

  useFrame(({ clock }) => {
    const k = (0.25 + 0.75 * stage.lights) * (0.85 + 0.15 * flicker(3, clock.elapsedTime)) * (0.3 + 0.7 * stage.flicker)
    res.lamp.color.setRGB(3.2 * k, 2.2 * k, 1.2 * k)
  })

  return (
    <group>
      <mesh geometry={res.houseFloor} material={res.houseMat} receiveShadow />
      <mesh geometry={res.apron} material={[res.floorMat, res.fasciaMat]} receiveShadow castShadow={false} />
      <mesh geometry={res.lipTrim} material={res.gold} />
      <mesh geometry={res.lipTrimLow} material={res.gold} />

      <Instances geometry={res.hood} material={res.brass} items={footlights.map((p) => ({ p, r: [-Math.PI / 2 - 0.5, 0, 0] as [number, number, number], s: [1, 0.7, 1] as [number, number, number] }))} />
      <Instances geometry={res.bulb} material={res.lamp} items={footlights.map((p) => ({ p: [p.x, p.y + 0.08, p.z - 0.05] as [number, number, number] }))} />

      {/* ringmaster's drum + top hat at centre stage */}
      <group position={[0, STAGE_TOP, -1.7]}>
        <mesh geometry={res.drum} material={drumMat} position={[0, 0.25, 0]} castShadow={shadows} receiveShadow />
        <mesh geometry={res.drumTop} material={res.black} position={[0, 0.52, 0]} receiveShadow />
        <mesh geometry={res.ring} material={res.gold} position={[0, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={res.ring} material={res.gold} position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} scale={1.03} />
        <group position={[0.35, 0.56, 0.2]} rotation={[0.05, 0.6, -0.08]}>
          <mesh geometry={res.hatBrim} material={res.black} castShadow={shadows} />
          <mesh geometry={res.hatCrown} material={res.black} position={[0, 0.32, 0]} castShadow={shadows} />
          <mesh geometry={res.hatBandGeo} material={res.hatBand} position={[0, 0.08, 0]} />
        </group>
      </group>

      {/* orchestra pit rail */}
      <mesh geometry={res.pitWall} material={res.black} scale={[1, 1, 1]} />
      <mesh geometry={res.rail} material={res.brass} />
      <Instances geometry={res.post} material={res.brass} items={railPosts.map((p) => ({ p }))} />

      <instancedMesh ref={seats} args={[res.seat, res.seatMat, seatLayout.length]} />
    </group>
  )
}
