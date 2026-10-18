import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { stage } from '../lib/store'
import * as THREE from 'three'
import { bulb } from './dread'
import { tentStripes } from './textures'
import { useDisposable } from './useDisposable'

const CENTER_Z = -4
const RADIUS = 21
const WALL_H = 9
const ROOF_H = 13
const POLE_X = 10.6
const POLE_Z = -5

/** a sagging strand of bulbs between two anchors */
function catenary(a: THREE.Vector3, b: THREE.Vector3, sag: number, n: number) {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const p = a.clone().lerp(b, t)
    p.y -= sag * 4 * t * (1 - t)
    pts.push(p)
  }
  return pts
}

const STRANDS: [THREE.Vector3, THREE.Vector3, number][] = [
  [new THREE.Vector3(-POLE_X, 13.6, POLE_Z), new THREE.Vector3(POLE_X, 13.6, POLE_Z), 2.3],
  [new THREE.Vector3(-POLE_X, 14.2, POLE_Z), new THREE.Vector3(0, 20.5, CENTER_Z), 0.6],
  [new THREE.Vector3(POLE_X, 14.2, POLE_Z), new THREE.Vector3(0, 20.5, CENTER_Z), 0.6],
  [new THREE.Vector3(-POLE_X, 12.8, POLE_Z), new THREE.Vector3(-18.5, 8.6, 6), 1.3],
  [new THREE.Vector3(POLE_X, 12.8, POLE_Z), new THREE.Vector3(18.5, 8.6, 6), 1.3],
  [new THREE.Vector3(-POLE_X, 12.2, POLE_Z), new THREE.Vector3(-19, 8.6, -12), 1.1],
  [new THREE.Vector3(POLE_X, 12.2, POLE_Z), new THREE.Vector3(19, 8.6, -12), 1.1],
  [new THREE.Vector3(-17, 12.6, -13), new THREE.Vector3(17, 12.6, -13), 1.6],
]

/** Big-top interior: striped canvas wall and roof, king poles, festoon lights and banners. */
export function Tent({ bannerLeft, bannerRight }: { bannerLeft: THREE.Texture | null; bannerRight: THREE.Texture | null }) {
  const res = useDisposable(() => {
    const wallTex = tentStripes(24)
    wallTex.repeat.set(4, 1)
    const roofTex = tentStripes(24)
    roofTex.repeat.set(4, 1)
    const wall = new THREE.CylinderGeometry(RADIUS, RADIUS, WALL_H, 96, 1, true)
    const roof = new THREE.ConeGeometry(RADIUS, ROOF_H, 96, 6, true)
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, side: THREE.BackSide, roughness: 0.9 })
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, side: THREE.BackSide, roughness: 0.95, color: '#4e4a4c' })
    const pole = new THREE.CylinderGeometry(0.2, 0.26, 22, 20)
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.7 })
    const band = new THREE.CylinderGeometry(0.27, 0.27, 0.16, 20)
    const gold = new THREE.MeshStandardMaterial({ color: '#4c3e2a', metalness: 0.85, roughness: 0.6 })
    const bulbGeo = new THREE.SphereGeometry(0.075, 8, 6)
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })
    const wireMat = new THREE.MeshBasicMaterial({ color: '#1a1410' })
    const wires = STRANDS.map(([a, b, sag]) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(catenary(a, b, sag, 24)), 48, 0.012, 4, false))
    const banner = new THREE.PlaneGeometry(2.3, 2.3 * 1.36)
    const rod = new THREE.CylinderGeometry(0.035, 0.035, 2.6, 8)
    const rose = new THREE.MeshStandardMaterial({ map: bannerLeft, roughness: 0.75, color: bannerLeft ? '#d8d0c0' : '#3a0508', side: THREE.DoubleSide })
    const azure = new THREE.MeshStandardMaterial({ map: bannerRight, roughness: 0.75, color: bannerRight ? '#d8d0c0' : '#120a10', side: THREE.DoubleSide })
    return { wallTex, roofTex, wall, roof, wallMat, roofMat, pole, poleMat, band, gold, bulbGeo, bulbMat, wireMat, wires, banner, rod, rose, azure }
  })

  const bulbs = useMemo(() => STRANDS.flatMap(([a, b, sag]) => catenary(a, b, sag, Math.round(a.distanceTo(b) / 0.62)).slice(1, -1)), [])
  const inst = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = inst.current
    if (!m) return
    const o = new THREE.Object3D()
    const c = new THREE.Color()
    bulbs.forEach((p, i) => {
      o.position.copy(p)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
      m.setColorAt(i, c.setRGB(0, 0, 0))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [bulbs])

  const tmp = useMemo(() => new THREE.Color(), [])
  const lastT = useRef(-1)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    // the festoons up in the dark are mostly dead; update at ~20 fps, they are far away
    if (t - lastT.current < 0.05 || !inst.current) return
    lastT.current = t
    const m = inst.current
    const F = 0.1 + 0.9 * stage.flicker
    for (let i = 0; i < bulbs.length; i++) {
      const k = bulb(i + 1000, t, 0.45) * F * 0.75
      m.setColorAt(i, tmp.setRGB(1.1 * k, 0.6 * k, 0.36 * k))
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })

  return (
    <group>
      <mesh geometry={res.wall} material={res.wallMat} position={[0, WALL_H / 2, CENTER_Z]} />
      <mesh geometry={res.roof} material={res.roofMat} position={[0, WALL_H + ROOF_H / 2, CENTER_Z]} />

      {[-1, 1].map((s) => (
        <group key={s} position={[s * POLE_X, 0, POLE_Z]}>
          <mesh geometry={res.pole} material={res.poleMat} position={[0, 11, 0]} />
          {[2.5, 6, 9.5, 13].map((y) => (
            <mesh key={y} geometry={res.band} material={res.gold} position={[0, y, 0]} />
          ))}
          {/* harlequin banner hung from the pole, angled toward the audience */}
          <group position={[-s * 0.2, 7.4, 0.45]} rotation={[0, -s * 0.5, 0]}>
            <mesh geometry={res.banner} material={s < 0 ? res.rose : res.azure} />
            <mesh geometry={res.rod} material={res.gold} position={[0, 1.6, 0.02]} rotation={[0, 0, Math.PI / 2]} />
            <mesh geometry={res.rod} material={res.gold} position={[0, -1.6, 0.02]} rotation={[0, 0, Math.PI / 2]} />
          </group>
        </group>
      ))}

      {res.wires.map((g, i) => (
        <mesh key={i} geometry={g} material={res.wireMat} />
      ))}
      <instancedMesh ref={inst} args={[res.bulbGeo, res.bulbMat, bulbs.length]} />
    </group>
  )
}
