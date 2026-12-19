import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { compactUrl, aniso } from '../../lib/device'
import { stage } from '../../lib/store'
import { useDisposable } from '../useDisposable'
import { show } from '../show/state'
import { BitmapTextureLoader } from '../bitmapTexture'

/*
 * The side illustrations of the key art (the saxophone monkeys, the elephant riders, the bear on its bike, the
 * jester on the cage, the acrobat), printed on velvet curtains hung either side of the ring and behind it. A print
 * on cloth reads as part of the room; a flat picture standing on the stage reads as a poster.
 *
 * The panels are one atlas (scripts/inside-curtains.py → public/assets/inside/curtains.webp, 3 × 2). The pleats,
 * the gather at the rod and the slow sway are in the vertex shader; the velvet's sheen on the ridges, the dark in
 * the valleys and the warm light thrown up from the ring are in the fragment shader. Unlit by scene lights, so
 * nothing recompiles at the door.
 */

export const curtainsUrl = () => compactUrl('/assets/inside/curtains.webp')
const COLS = 3
const ROWS = 2
const W = 9.5
const H = W * (1366 / 768)
const FOLDS = 7
/**
 * Where they hang, as the camera sees them from the ring: four either side of it, where the sheer curtains framed
 * the ring before (BigTop), turned in towards it, and two flanking the back drape behind the carousel.
 */
export const CURTAIN_SPOTS: { pos: [number, number, number]; rotY: number }[] = [
  ...[-1, 1].flatMap((side) =>
    [0, 1].map((k) => ({ pos: [side * (22 + k * 5), 13.8, -5 - k * 7] as [number, number, number], rotY: side * (-0.75 + k * 0.2) })),
  ),
  ...[-1, 1].map((side) => {
    const a = Math.PI + side * 0.62
    return { pos: [Math.sin(a) * 32.5, 13.2, Math.cos(a) * 32.5] as [number, number, number], rotY: a + Math.PI }
  }),
]

const vert = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  uniform vec2 uCell;
  varying vec2 vUv;
  varying float vFold;
  varying float vSlope;
  varying float vDown;
  void main() {
    vec3 p = position;
    float u = uv.x;
    float v = uv.y;
    float down = 1.0 - v;
    // pleats: gathered tight at the rod, falling deeper towards the hem, a little uneven
    float ph = u * ${FOLDS.toFixed(1)} * 6.2831853 + sin(u * 17.0 + uSeed) * 0.5;
    float depth = 0.16 + 0.36 * down;
    float f = sin(ph);
    // the hem breathes in the air moving round the tent
    float sway = sin(uTime * 0.55 + uSeed * 3.0 + u * 2.4) * 0.18 * down * down;
    p.z += f * depth + sway;
    // the cloth draws in a touch under the rod's gather
    p.x *= 1.0 - 0.035 * (1.0 - smoothstep(0.0, 0.18, down));
    vFold = f;
    vSlope = cos(ph);
    vDown = down;
    vUv = (vec2(u, v) + uCell) / vec2(${COLS.toFixed(1)}, ${ROWS.toFixed(1)});
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }
`

const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uLight;
  varying vec2 vUv;
  varying float vFold;
  varying float vSlope;
  varying float vDown;
  void main() {
    vec3 tex = texture2D(uMap, vUv).rgb;
    // valleys sink into shadow, ridges catch the light; velvet glows along the turning edge of each pleat
    float ridge = 0.5 + 0.5 * vFold;
    float shade = mix(0.42, 1.08, ridge);
    float sheen = pow(abs(vSlope), 8.0) * 0.22;
    // warm light thrown up from the ring, stronger at the hem
    vec3 warm = vec3(1.0, 0.62, 0.34);
    vec3 col = tex * shade * (0.55 + 0.45 * uLight) + tex * warm * vDown * vDown * 0.35 * uLight;
    col += vec3(0.42, 0.12, 0.14) * sheen * (0.5 + 0.5 * uLight);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function PrintedCurtains() {
  const map = useLoader(BitmapTextureLoader, curtainsUrl())
  const res = useDisposable(() => {
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = aniso(8)
    const geo = new THREE.PlaneGeometry(W, H, FOLDS * 10, 24)
    const shared = { uTime: { value: 0 }, uLight: { value: 1 }, uMap: { value: map } }
    const mats = CURTAIN_SPOTS.map((_, i) =>
      new THREE.ShaderMaterial({
        vertexShader: vert,
        fragmentShader: frag,
        // no scene fog: at this distance it would wash the print out to a flat grey card
        fog: false,
        side: THREE.DoubleSide,
        uniforms: {
          ...shared,
          uSeed: { value: i * 1.7 + 0.3 },
          uCell: { value: new THREE.Vector2(i % COLS, ROWS - 1 - Math.floor(i / COLS)) },
        },
      }),
    )
    const rod = new THREE.CylinderGeometry(0.16, 0.16, W + 1.2, 10)
    rod.rotateZ(Math.PI / 2)
    const knob = new THREE.SphereGeometry(0.36, 12, 8)
    const gold = new THREE.MeshBasicMaterial({ color: '#7a5420' })
    return { geo, shared, mats, rod, knob, gold }
  })
  useFrame(({ clock }) => {
    res.shared.uTime.value = clock.elapsedTime
    res.shared.uLight.value = stage.lights * (0.5 + 0.5 * stage.flicker) * (1 - 0.6 * show.cut)
  })
  return (
    <group>
      {CURTAIN_SPOTS.map((spot, i) => (
        <group key={i} position={spot.pos} rotation={[0, spot.rotY, 0]}>
          <mesh geometry={res.geo} material={res.mats[i]} />
          <mesh geometry={res.rod} material={res.gold} position={[0, H / 2 + 0.15, 0.1]} />
          <mesh geometry={res.knob} material={res.gold} position={[-(W / 2 + 0.6), H / 2 + 0.15, 0.1]} />
          <mesh geometry={res.knob} material={res.gold} position={[W / 2 + 0.6, H / 2 + 0.15, 0.1]} />
        </group>
      ))}
    </group>
  )
}
