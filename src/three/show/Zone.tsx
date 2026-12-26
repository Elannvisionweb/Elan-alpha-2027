import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, type ReactNode } from 'react'
import { useStepAt } from '../steps'
import * as THREE from 'three'
import { restyled } from '../look'
import { TENT_R } from './state'

/*
 * The scene has two halves that never need drawing together: the inside of the tent and the midway
 * outside it. Their meshes go on their own camera layers, and the show camera (Direction.tsx) only looks
 * at the half it can see, with an overlap round the door. Zone leaves lights alone: a light's layer decides which
 * light set a lit shader is built for, so that is chosen light by light (OUTSIDE_LIGHT below).
 */
export const LAYER = { inside: 1, outside: 2 } as const

/**
 * The layer for a light only the midway needs (its lamps, its moon, the intro's seam spot). Every light is paid for
 * on every lit pixel, so the camera inside the tent, which looks at layers 0 and 1 only, is spared them: that makes
 * the inside a second light set, a second variant of each lit shader. StageScene compiles and draws both sets before
 * the reveal, and three.js keeps every variant on its material, so crossing the door compiles nothing.
 */
export const OUTSIDE_LIGHT = restyled ? LAYER.outside : 0
/** the camera's mask inside the tent (Direction: past the door's overlap): the inside light set is built for it */
export const INSIDE_VIEW = (1 << 0) | (1 << LAYER.inside)

/**
 * 1 outside, falling to 0 through the doorway (only while the camera can see in): an outside light that reaches
 * through the door fades on this, so it is already dark when the inside light set drops it — no pop at the switch.
 */
export function outsideFade(camera: THREE.Camera) {
  if (!camera.layers.isEnabled(LAYER.inside)) return 1
  return THREE.MathUtils.smoothstep(camera.position.z, TENT_R - 12, TENT_R)
}

/** whether the show camera can see the midway right now: outside animation skips its work when it cannot */
export const seesOutside = (camera: THREE.Camera) => camera.layers.isEnabled(LAYER.outside)

export function Zone({ layer, children }: { layer: number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const n = useRef(0)
  // and again as each later piece of the world mounts into it (three/steps.tsx)
  const at = useStepAt()
  useEffect(() => {
    n.current = 0
  }, [at])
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
