import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

export type Placement = { p: [number, number, number] | THREE.Vector3; r?: [number, number, number]; s?: number | [number, number, number] }

/**
 * Draws many copies of one mesh in a single draw call. Repeated props (chain
 * links, rail posts, pennants…) used to cost one draw call each, which is what
 * integrated GPUs choke on.
 */
export function Instances({ geometry, material, items, castShadow = false }: { geometry: THREE.BufferGeometry; material: THREE.Material; items: Placement[]; castShadow?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const o = useMemo(() => new THREE.Object3D(), [])
  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    items.forEach((it, i) => {
      if (it.p instanceof THREE.Vector3) o.position.copy(it.p)
      else o.position.set(...it.p)
      o.rotation.set(...(it.r ?? [0, 0, 0]))
      const s = it.s ?? 1
      if (typeof s === 'number') o.scale.setScalar(s)
      else o.scale.set(...s)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }, [items, o])
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={castShadow} />
}

/** chain links hanging straight down from the origin */
export function chainItems(length: number, pitch: number): Placement[] {
  return Array.from({ length: Math.max(1, Math.round(length / pitch)) }, (_, i) => ({ p: [0, -i * pitch, 0], r: [0, i % 2 ? Math.PI / 2 : 0, Math.PI / 2] }))
}
