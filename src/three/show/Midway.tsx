import { useGLTF } from '@react-three/drei'
import { useLoader } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { PAL, mix, shade } from '../../lib/palette'
import { albedoAo, prepareAo } from '../bakedAo'
import { weathered } from '../weathered'
import { useDisposable } from '../useDisposable'
import { onEvictLanding } from '../../lib/evict'

const URL = '/models/props.glb'
useGLTF.preload(URL)
onEvictLanding(() => useGLTF.clear(URL))

/**
 * The midway on the cross-aisle landing: ticket booth, popcorn cart, high-striker, cage wagon,
 * knife-thrower's wheel and the DO NOT FEED crates. Built in place in Blender (scripts/blender/props.py)
 * with its ambient occlusion baked in, so it needs no lights of its own: the house light and the
 * moon find it. One mesh, one draw call per material.
 */
export function Midway() {
  const { scene } = useGLTF(URL)
  const ao = useLoader(THREE.TextureLoader, '/assets/stage/props-ao.webp')
  const mats = useDisposable(() => {
    prepareAo(ao, false)
    const std = (color: string, roughness: number, metalness = 0) => albedoAo(new THREE.MeshStandardMaterial({ color, roughness, metalness }), ao, 0.85)
    // bare wood under the paint
    const wood = mix(PAL.surface, PAL.metal, 0.2)
    return {
      boards: weathered(std(mix(PAL.surface, PAL.metal, 0.12), 0.86), { scale: 0.8, mottle: 0.45 }),
      // the material names come from the Blender file: 'paint_red' is the stall's main paint, canvasA
      paint_red: weathered(std(shade(PAL.canvasA, 0.85), 0.62), { scale: 0.6, chips: 0.18, under: wood }),
      bone: weathered(std(shade(PAL.canvasB, 0.9), 0.72), { scale: 0.5, chips: 0.14, under: wood }),
      brass: weathered(std(shade(PAL.metal, 0.6), 0.58, 0.5), { scale: 0.4, chips: 0.2, under: shade(PAL.surface, 1.2) }),
      iron: weathered(std(PAL.bg, 0.62, 0.6), { scale: 0.5, chips: 0.25, under: shade(PAL.metal, 0.35) }),
      // dirty glass: dark, a little see-through
      glass: new THREE.MeshStandardMaterial({ color: mix(PAL.bg, PAL.fill, 0.08), roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.55, depthWrite: false }),
    } as Record<string, THREE.Material>
  })
  const root = useMemo(() => {
    const r = scene.clone(true)
    r.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const name = (m.material as THREE.Material).name
      m.material = mats[name] ?? mats.boards
      m.userData.lookSkip = true
      if (name === 'glass') m.renderOrder = 2
    })
    return r
  }, [scene, mats])
  return <primitive object={root} />
}
