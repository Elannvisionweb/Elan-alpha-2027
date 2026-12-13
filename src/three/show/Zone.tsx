import { useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'

/*
 * The scene has two halves that never need drawing together: the inside of the tent and the midway
 * outside it. Their meshes go on their own camera layers, and the show camera (Direction.tsx) only looks
 * at the half it can see, with an overlap round the door. Lights are left on the default layer on purpose:
 * hiding a light changes the light count, and that would recompile every shader at the door.
 */
export const LAYER = { inside: 1, outside: 2 } as const

/** whether the show camera can see the midway right now: outside animation skips its work when it cannot */
export const seesOutside = (camera: THREE.Camera) => camera.layers.isEnabled(LAYER.outside)

export function Zone({ layer, children }: { layer: number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const n = useRef(0)
  useFrame(() => {
    // tag on frame 0 and once after late attachments settle (not continuously for 40 seconds)
    if (!g.current || n.current > 30) return
    const i = n.current++
    if (i !== 0 && i !== 30) return
    g.current.traverse((o) => {
      if (!(o as THREE.Light).isLight) o.layers.set(layer)
    })
  })
  return <group ref={g}>{children}</group>
}
