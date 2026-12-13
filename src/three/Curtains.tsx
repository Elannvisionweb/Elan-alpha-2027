import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { stage } from '../lib/store'
import { curtainDye, fibreNoise } from './textures'
import { noise, Omen } from './dread'
import { useDisposable } from './useDisposable'
import { restyled } from './look'
import { PAL, shade } from '../lib/palette'

/** Opening geometry shared with the proscenium */
export const OPENING = { halfWidth: 6.2, floor: 1, top: 8.85 }

const W = 6.55 // panel width (overlaps the seam and tucks behind the arch)
const H = 7.95
const SX = 120
const SY = 36
const FOLDS = 11
const Z = -0.5
const LAG = 0.16 // hem trails the track while travelling

const smooth = (x: number) => x * x * (3 - 2 * x)

/**
 * Traveller curtains: two velvet panels whose vertices are re-shaped on the
 * CPU from a single `open` value. As a panel gathers toward the wing its
 * folds deepen (fabric is conserved) and the hem lags the track, which reads
 * as weight and drag when the curtains part.
 */
export function Curtains({ material, castShadow, idle }: { material: THREE.Material; castShadow: boolean; idle: boolean }) {
  const res = useDisposable(() => ({
    left: new THREE.PlaneGeometry(1, 1, SX, SY),
    right: new THREE.PlaneGeometry(1, 1, SX, SY),
  }))

  const last = useRef({ open: -1, t: 0 })

  // every so often something walks along behind one of the curtains, pressing into the cloth
  const behind = useMemo(() => new Omen(9, 22, 3.2, 12), [])
  const walker = useRef({ side: 1 as -1 | 1, dir: 1 })

  const shape = (geo: THREE.PlaneGeometry, side: -1 | 1, open: number, t: number, idleAmt: number, press: number) => {
    const pos = geo.attributes.position as THREE.BufferAttribute
    const uv = geo.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const ux = uv.getX(i)
      const v = uv.getY(i) // 0 hem → 1 track
      const a = side === -1 ? 1 - ux : ux // 0 at seam → 1 at wing
      const o = smooth(THREE.MathUtils.clamp(open * (1 + LAG) - LAG * (1 - v), 0, 1))
      const wc = W * (1 - 0.8 * o)
      const x = side * (W - (1 - a) * wc) - side * 0.06 * (1 - o)
      const amp = 0.09 + 0.25 * o
      let z =
        Z +
        (side === -1 ? 0.03 : 0) +
        amp * Math.sin(a * FOLDS * Math.PI * 2 + side) +
        amp * 0.28 * Math.sin(a * FOLDS * 4.6 * Math.PI + 1.7)
      // hem kicks outward a touch; idle breathing strongest near the floor
      z += (1 - v) ** 6 * 0.08
      // no steady breeze in a closed tent: an uneven drift that comes and goes
      if (idleAmt > 0) z += idleAmt * 0.03 * (noise(t * 0.35 + a * 3.1 + side * 7) - 0.5) * 2 * (1 - v) * (0.4 + 0.6 * noise(t * 0.11 + side))
      if (press > 0 && side === walker.current.side) {
        // a body-height bulge sliding across the gathered folds
        const along = walker.current.dir > 0 ? press : 1 - press
        const da = a - (0.55 + along * 0.45)
        const dv = v - 0.27
        z += 0.22 * Math.sin(Math.PI * press) * Math.exp(-(da * da) / 0.006 - (dv * dv) / 0.03)
      }
      const y = OPENING.top - (1 - v) * H
      pos.setXYZ(i, x, y, z)
    }
    pos.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }

  useFrame(({ clock }) => {
    const open = stage.curtain * (1 - THREE.MathUtils.smoothstep(stage.scroll, 0.08, 0.62))
    const t = clock.elapsedTime
    const idleAmt = idle && open > 0.98 ? 1 : 0
    const p = behind.phase(t, idleAmt > 0)
    if (p === 0) walker.current = { side: Math.random() < 0.5 ? -1 : 1, dir: Math.random() < 0.5 ? -1 : 1 }
    const press = p >= 0 ? p : 0
    const changed = Math.abs(open - last.current.open) > 1e-4
    // idle sway is throttled to ~30fps; it is subtle and costs a normal recompute
    if (!changed && !(idleAmt && t - last.current.t > 1 / 30)) return
    last.current = { open, t }
    shape(res.left, -1, open, t, idleAmt, press)
    shape(res.right, 1, open, t, idleAmt, press)
  })

  return (
    <group>
      <mesh geometry={res.left} material={material} castShadow={castShadow} receiveShadow />
      <mesh geometry={res.right} material={material} castShadow={castShadow} receiveShadow />
    </group>
  )
}

/** Shared velvet: physical sheen gives the soft grazing-angle highlight of real velvet. */
export function createVelvet() {
  const dye = curtainDye()
  const bump = fibreNoise(256, 9)
  bump.repeat.set(10, 14)
  return new THREE.MeshPhysicalMaterial({
    map: dye,
    roughness: 0.82,
    sheen: 1,
    sheenColor: new THREE.Color(restyled ? shade(PAL.curtain, 1.35) : '#c0302a'),
    sheenRoughness: 0.35,
    bumpMap: bump,
    bumpScale: 0.6,
    side: THREE.DoubleSide,
  })
}
