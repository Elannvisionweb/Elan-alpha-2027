import { useFrame, useLoader, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { Quality } from '../../lib/device'
import { prefersReducedMotion, aniso } from '../../lib/device'
import { useDisposable } from '../useDisposable'
import { restyled } from '../look'
import { LANDING_R } from '../show/layout'
import { LAYER } from '../show/Zone'
import { rakeY, show, TENT_R } from '../show/state'

/*
 * The house as the user drew it (design-refs/inside-layers/crowd.png, cut by scripts/inside-layers.py): a standing
 * crowd seen from behind. A band of heads and shoulders wraps round every tier, and the front of the crowd stands
 * between the camera and the ring, as in the key art, so the visitor walks in behind the audience and watches over
 * their heads. Heads bob a little out of step. It replaces the modelled seated figures (House keeps its benches);
 * `?house=3d` brings the lit 3D crowd back and `?house=ghosts` the ghost house, for comparison (dev only).
 */

const HOUSE_AB = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('house') : null
export const PAINTED_HOUSE = restyled && !HOUSE_AB
const calm = typeof window !== 'undefined' && prefersReducedMotion()
const seesInside = (camera: THREE.Camera) => camera.layers.isEnabled(LAYER.inside)

const AISLE = 2.7
const STAIR = 0.82
/** a row is this tall, and the band repeats every WRAP metres along it (the band's own proportions) */
const ROW_H = 2.1
const WRAP = ROW_H * (2048 / 508)

/** The tiers as curved ribbons, one per row, either side of the aisle and the stairs (as Audience.tsx lays them). */
function rows(step: number) {
  const pos: number[] = []
  const uv: number[] = []
  const seed: number[] = []
  const idx: number[] = []
  let n = 0
  // nearest rows first: the rows behind are then mostly rejected by depth before they shade
  for (let r = 18; r < TENT_R - 4; r += step) {
    if (Math.abs(r - LANDING_R) < 3.2) continue
    const rise = rakeY(r)
    const offset = (r * 7.31) % 1
    const gap = AISLE / r
    const stair = 0.9 / r
    const blocks: [number, number][] = [
      [gap, STAIR - stair],
      [STAIR + stair, 1.6],
      [-1.6, -STAIR - stair],
      [-STAIR + stair, -gap],
    ]
    for (const [a0, a1] of blocks) {
      const seg = Math.max(2, Math.ceil(((a1 - a0) * r) / 2.4))
      for (let i = 0; i <= seg; i++) {
        const a = a0 + ((a1 - a0) * i) / seg
        const sx = Math.sin(a) * r
        const cz = Math.cos(a) * r
        pos.push(sx, rise - 0.45, cz, sx, rise - 0.45 + ROW_H, cz)
        // alternate rows read the band mirrored and shifted, so no two neighbours repeat
        const u = ((a * r) / WRAP) * (Math.round(r / step) % 2 ? 1 : -1) + offset
        uv.push(u, 0, u, 1)
        seed.push(r, r)
        if (i < seg) idx.push(n, n + 2, n + 1, n + 1, n + 2, n + 3)
        n += 2
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aRow', new THREE.Float32BufferAttribute(seed, 1))
  g.setIndex(idx)
  return g
}

const tierVert = /* glsl */ `
  attribute float aRow;
  varying vec2 vUv;
  varying float vRow;
  varying vec3 vW;
  void main() {
    vUv = uv;
    vRow = aRow;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const crowdCommon = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uOn;
  uniform float uCheer;
  float h1(float n) { return fract(sin(n) * 43758.5453); }
  // each head-sized column of the band bobs on its own clock, and jumps when the house cheers
  vec2 bob(vec2 uv, float row, float cols) {
    float col = floor(uv.x * cols);
    float f = fract(uv.x * cols);
    float k = h1(col * 1.7 + row * 3.1);
    float b = sin(uTime * (1.4 + 1.2 * k) + k * 40.0) * 0.006 + uCheer * abs(sin(uTime * (6.0 + 3.0 * k) + k * 20.0)) * 0.03;
    // ease the offset to nothing at the column's edges so neighbours do not tear
    return uv - vec2(0.0, b * sin(3.14159 * f));
  }
`
const tierFrag = /* glsl */ `
  ${crowdCommon}
  varying vec2 vUv;
  varying float vRow;
  varying vec3 vW;
  void main() {
    vec2 uv = bob(vUv, vRow, 30.0);
    vec4 c = texture2D(uMap, uv);
    if (c.a < 0.35) discard;
    // the bulbs overhead light the house; the rows nearer the ring catch more of it
    float r = length(vW.xz);
    float reach = clamp(1.3 - r / 70.0, 0.25, 1.0);
    vec3 col = c.rgb * (0.85 + 0.9 * reach) * uOn;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`
const frontFrag = /* glsl */ `
  ${crowdCommon}
  varying vec2 vUv;
  void main() {
    vec2 uv = bob(vUv, 0.0, 22.0);
    vec4 c = texture2D(uMap, uv);
    if (c.a < 0.04) discard;
    gl_FragColor = vec4(c.rgb * uOn, c.a);
    #include <colorspace_fragment>
  }
`
const frontVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

/** how loud the house is: up when a card lands, as the House and Audience do */
const cheer = () => Math.sin(Math.PI * Math.min(1, show.beat.hold * 2.2)) * (show.beat.leave < 1 ? 1 : 0)

function Tiers({ step }: { step: number }) {
  const map = useLoader(THREE.TextureLoader, '/assets/inside/crowd-band.webp')
  const res = useDisposable(() => {
    const t = map.clone()
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.MirroredRepeatWrapping
    t.anisotropy = aniso(4)
    t.needsUpdate = true
    const mat = new THREE.ShaderMaterial({
      vertexShader: tierVert,
      fragmentShader: tierFrag,
      uniforms: { uMap: { value: t }, uTime: { value: 0 }, uOn: { value: 1 }, uCheer: { value: 0 } },
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    return { geo: rows(step), mat, t }
  })
  useFrame(({ clock, camera }) => {
    if (!seesInside(camera)) return
    const u = res.mat.uniforms
    u.uTime.value = calm ? 0 : clock.elapsedTime
    u.uOn.value = 1 - 0.3 * show.beat.close - 0.7 * show.cut
    u.uCheer.value = calm ? 0 : cheer()
  })
  return <mesh geometry={res.geo} material={res.mat} frustumCulled={false} renderOrder={1} />
}

/** distance of the front crowd from the lens, and where its top edge sits on screen (-1 bottom, +1 top) */
const FRONT_D = 7
const FRONT_TOP = -0.3

/** The front of the crowd, carried with the camera between it and the ring, as in the key art. */
function Front() {
  const map = useLoader(THREE.TextureLoader, '/assets/inside/crowd-front.webp')
  const { camera } = useThree()
  const res = useDisposable(() => {
    const t = map.clone()
    t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    const mat = new THREE.ShaderMaterial({
      vertexShader: frontVert,
      fragmentShader: frontFrag,
      uniforms: { uMap: { value: t }, uTime: { value: 0 }, uOn: { value: 1 }, uCheer: { value: 0 } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 627 / 2048), mat)
    mesh.renderOrder = 9
    mesh.frustumCulled = false
    mesh.layers.set(LAYER.inside)
    return { mesh, mat, t, v: new THREE.Vector3() }
  })
  useFrame(({ clock }) => {
    const m = res.mesh
    const b = show.beat
    // in through the door, the crowd is there; it ducks out of the way for each act's close-up
    const inside = THREE.MathUtils.smoothstep(b.aisle, 0.3, 0.5)
    const away = Math.max(b.close, show.cut)
    m.visible = seesInside(camera) && inside > 0.01 && away < 0.99
    if (!m.visible) return
    const cam = camera as THREE.PerspectiveCamera
    cam.updateMatrixWorld()
    const halfH = FRONT_D * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))
    const width = halfH * 2 * cam.aspect * 1.08
    const height = width * (627 / 2048)
    // its top edge at FRONT_TOP on screen, sinking with the walk in and out of frame for the close-ups
    const top = halfH * FRONT_TOP - halfH * 0.9 * (1 - inside) - halfH * 1.4 * away
    m.scale.set(width, width, 1)
    m.position.set(0, top - height / 2, -FRONT_D).applyMatrix4(cam.matrixWorld)
    m.quaternion.copy(cam.quaternion)
    const u = res.mat.uniforms
    u.uTime.value = calm ? 0 : clock.elapsedTime
    u.uOn.value = 0.95 - 0.5 * show.cut
    u.uCheer.value = calm ? 0 : cheer()
  })
  return <primitive object={res.mesh} />
}

export function PaintedHouse({ quality }: { quality: Quality }) {
  if (!PAINTED_HOUSE) return null
  return (
    <>
      <Tiers step={quality === 'low' ? 3.4 : 2.7} />
      <Front />
    </>
  )
}
