import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { Quality } from '../../lib/device'
import { prefersReducedMotion, aniso, detectQuality } from '../../lib/device'
import { PAL, mix } from '../../lib/palette'
import { stage } from '../../lib/store'
import { GROUND_Y, OUT_Z, show } from './state'
import { LAYER, seesOutside } from './Zone'
import { onEvictLanding } from '../../lib/evict'

/*
 * The road's fairground, from the user's Blender layout (scripts/blender/midway-export.py): a carousel, a
 * swing ride and teacups that turn, a food truck, wagons, light poles wound with bulbs, bunting, barricades,
 * balloons, trunks and hay. The .blend was laid out in the site's own world, so it lands exactly where it
 * was placed.
 *
 * The models are low-poly kit pieces painted from one palette atlas. Lit by the scene's full light rig they
 * would pay for every spot in the tent per pixel; they light themselves instead, like the avenue's dirt:
 * a cold moon from behind the wheel, a dim night ambient, warm pools from their own bulbs and the avenue's
 * festoons, a soft contact shadow where they meet the ground, and a rim of moonlight on their edges. Their
 * bulbs are tungsten glass that chases round the rides and up the poles.
 */

const URL = '/models/midway.glb'
useGLTF.preload(URL)
onEvictLanding(() => useGLTF.clear(URL))

const MOON = new THREE.Vector3(355, 184, -411).sub(new THREE.Vector3(0, GROUND_Y + 2, OUT_Z)).normalize()
/** the bulb clusters that light the props, per pixel: on the low tier only the four biggest (the rides' crowns and
 *  the busiest poles), half the loop on ~220k triangles of double-sided props */
const N_PTS = detectQuality() === 'low' ? 4 : 8

/**
 * Where each ride stands (world x, z), with its base and its ring of barricades. Seen from the landing camera
 * the .blend's own spots put the swing ride square in front of the Pronite stage and the carousel over the
 * wheel; these keep the stage, the wheel and the door clear. (dev: ?rides=carousel:26,92;swing:-30,140)
 */
const RIDES: Record<string, [number, number]> = { carousel: [21.6, 149.4], swing: [-31, 148], teacups: [-20.7, 123.8] }
if (import.meta.env.DEV && typeof location !== 'undefined') {
  const q = new URLSearchParams(location.search).get('rides')
  q?.split(';').forEach((kv) => {
    const [k, v] = kv.split(':')
    const [x, z] = (v ?? '').split(',').map(Number)
    if (k && Number.isFinite(x) && Number.isFinite(z)) RIDES[k] = [x, z]
  })
}

const propVert = /* glsl */ `
  varying vec3 vW;
  varying vec3 vN;
  varying vec2 vUv;
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`
const propFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform float uHasMap;
  uniform vec3 uAmb;
  uniform vec3 uMoonC;
  uniform vec3 uMoonD;
  uniform vec3 uPtP[${N_PTS}];
  uniform vec3 uPtC[${N_PTS}];
  uniform float uGround;
  uniform float uLight;
  varying vec3 vW;
  varying vec3 vN;
  varying vec2 vUv;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    vec3 alb = uTint;
    if (uHasMap > 0.5) alb *= texture2D(uMap, vUv).rgb;
    vec3 N = normalize(vN);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vW);
    // night: a cold ambient from the sky, warmer from the lit dirt below
    float up = N.y * 0.5 + 0.5;
    vec3 E = uAmb * mix(vec3(1.25, 0.9, 0.75), vec3(0.8, 0.9, 1.25), up);
    E += uMoonC * max(dot(N, uMoonD), 0.0);
    for (int i = 0; i < ${N_PTS}; i++) {
      vec3 L = uPtP[i] - vW;
      float d2 = max(dot(L, L), 0.5);
      L *= inversesqrt(d2);
      // half-Lambert: the bulbs are all round these, so nothing near one goes fully black
      E += uPtC[i] * uLight * (max(dot(N, L), 0.0) * 0.75 + 0.25) / d2;
    }
    // contact shadow: the base of everything sinks into the ground
    float h = vW.y - uGround;
    float ao = mix(0.35, 1.0, smoothstep(0.0, 1.6, h));
    vec3 col = E * alb * ao * RECIPROCAL_PI;
    // the moon catches the silhouettes
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * max(dot(N, uMoonD) * 0.5 + 0.5, 0.0);
    col += uMoonC * rim * 0.05;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

const bulbVert = /* glsl */ `
  uniform float uPx; // one render pixel's size in metres, one metre from the lens
  varying vec3 vW;
  varying vec3 vL;
  varying vec3 vN;
  #include <fog_pars_vertex>
  void main() {
    vL = position;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    // the neon wound up the poles is a tube far thinner than a pixel from the road, so it broke into a crawling
    // dashed line: every tube and bulb grows by half a pixel, which keeps it whole and is nothing up close
    w.xyz += vN * (0.5 * uPx * max(-(viewMatrix * w).z, 0.0));
    vW = w.xyz;
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`
const bulbFrag = /* glsl */ `
  uniform vec3 uCore;
  uniform vec3 uHalo;
  uniform float uTime;
  uniform float uLight;
  uniform float uSpin;
  varying vec3 vW;
  varying vec3 vL;
  varying vec3 vN;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    // a chase: round the rides (by angle about their axis), up the poles' spirals (by height)
    float phase = uSpin > 0.5 ? atan(vL.z, vL.x) * 7.0 : vW.y * 2.6 + vW.x * 0.3 + vW.z * 0.3;
    float chase = 0.55 + 0.45 * smoothstep(0.2, 0.9, sin(phase - uTime * 3.2));
    // glass: a hot core where it faces you, a warmer rim
    vec3 V = normalize(cameraPosition - vW);
    float face = abs(dot(normalize(vN), V));
    vec3 c = mix(uHalo, uCore, smoothstep(0.35, 0.95, face));
    gl_FragColor = vec4(c * chase * uLight * 2.6, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

type Spinner = { node: THREE.Object3D; speed: number }
const pxSize = new THREE.Vector2()

export function RoadProps({ quality }: { quality: Quality }) {
  const { scene } = useGLTF(URL)
  const calm = useMemo(() => prefersReducedMotion(), [])
  const res = useMemo(() => {
    const root = scene.clone(true)
    const core = new THREE.Color(PAL.lightCore)
    const halo = new THREE.Color(mix(PAL.lightCore, PAL.lightHalo, 0.7))
    const bulbs: THREE.ShaderMaterial[] = []
    const px = { value: 0.002 }
    const props: THREE.ShaderMaterial[] = []
    const cache = new Map<string, THREE.ShaderMaterial>()
    // the warm pools: where the bulbs crowd together (found from the bulbs' own vertices)
    const cells = new Map<string, { n: number; p: THREE.Vector3 }>()
    const v = new THREE.Vector3()
    for (const [r, [x, z]] of Object.entries(RIDES))
      for (const n of [r, `${r}_base`]) {
        const node = root.getObjectByName(n)
        if (node) node.position.set(x, node.position.y, z)
      }
    root.updateMatrixWorld(true)
    const shared = {
      uAmb: { value: new THREE.Color(0.13, 0.11, 0.2) },
      uMoonC: { value: new THREE.Color(PAL.fill).multiplyScalar(0.55) },
      uMoonD: { value: MOON.clone() },
      uPtP: { value: Array.from({ length: N_PTS }, () => new THREE.Vector3(0, -999, 0)) },
      uPtC: { value: Array.from({ length: N_PTS }, () => new THREE.Color(0, 0, 0)) },
      uGround: { value: GROUND_Y },
      uLight: { value: 1 },
    }
    const spinMats = new Set<string>()
    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const src = m.material as THREE.MeshStandardMaterial
      const isBulb = /neon/i.test(src.name)
      const spin = Object.keys(RIDES).some((n) => o.parent?.name === n || o.name === n)
      if (isBulb) {
        const pos = m.geometry.getAttribute('position')
        for (let i = 0; i < pos.count; i += 3) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
          const k = `${Math.round(v.x / 7)},${Math.round(v.z / 7)}`
          const c = cells.get(k) ?? { n: 0, p: new THREE.Vector3() }
          c.n++
          c.p.add(v)
          cells.set(k, c)
        }
      }
      const key = `${src.uuid}${isBulb && spin ? ':spin' : ''}`
      let mat = cache.get(key)
      if (!mat) {
        if (isBulb) {
          mat = new THREE.ShaderMaterial({
            vertexShader: bulbVert,
            fragmentShader: bulbFrag,
            uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCore: { value: core }, uHalo: { value: halo }, uTime: { value: 0 }, uLight: { value: 1 }, uSpin: { value: spin ? 1 : 0 } }]), uPx: px },
            fog: true,
          })
          bulbs.push(mat)
          if (spin) spinMats.add(key)
        } else {
          const map = src.map
          if (map) {
            map.anisotropy = aniso(16)
            // nearest-filtering a 256px atlas turns close-ups into big blocks; filter it smoothly
            map.magFilter = THREE.LinearFilter
            map.minFilter = THREE.LinearMipmapLinearFilter
            map.generateMipmaps = true
            map.needsUpdate = true
          }
          // glass reads as dark windows; everything else takes its paint from the atlas
          const glass = /glass/i.test(src.name)
          mat = new THREE.ShaderMaterial({
            vertexShader: propVert,
            fragmentShader: propFrag,
            uniforms: {
              ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
              ...shared,
              uMap: { value: map ?? null },
              uHasMap: { value: map && !glass ? 1 : 0 },
              uTint: { value: glass ? new THREE.Color(0.04, 0.05, 0.07) : new THREE.Color(1, 1, 1) },
            },
            fog: true,
            side: THREE.DoubleSide,
          })
          props.push(mat)
        }
        cache.set(key, mat)
      }
      m.material = mat
      m.layers.set(LAYER.outside)
      m.frustumCulled = true
    })
    const pts = [...cells.values()].sort((a, b) => b.n - a.n).slice(0, N_PTS)
    const warm = new THREE.Color(PAL.lightHalo)
    pts.forEach((c, i) => {
      shared.uPtP.value[i].copy(c.p.multiplyScalar(1 / c.n)).y += 0.8
      // bigger clusters (a ride's crown) throw more light than a single pole
      shared.uPtC.value[i].copy(warm).multiplyScalar(40 + Math.min(c.n, 600) * 0.12)
    })
    const spinners: Spinner[] = []
    const add = (name: string, speed: number) => {
      const n = root.getObjectByName(name)
      if (n) spinners.push({ node: n, speed })
    }
    add('carousel', 0.32)
    add('swing', -0.55)
    add('teacups', 0.7)
    return { root, bulbs, props, shared, spinners, px }
  }, [scene])

  useLayoutEffect(() => {
    // the kit's ground mounds stood in for the road in the .blend: the site's own dirt, re-tinted, does it better
    const ground = res.root.getObjectByName('ground')
    if (ground) ground.visible = false
  }, [res, quality])

  useLayoutEffect(
    () => () => {
      res.bulbs.forEach((m) => m.dispose())
      res.props.forEach((m) => m.dispose())
    },
    [res],
  )

  useFrame(({ clock, camera, gl }, dt) => {
    if (!seesOutside(camera)) return
    const cam = camera as THREE.PerspectiveCamera
    res.px.value = (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / Math.max(gl.getDrawingBufferSize(pxSize).y, 1)
    const t = calm ? 0 : clock.elapsedTime
    const o = show.beat.outro
    const lamp = (0.2 + 0.8 * stage.lights) * (0.4 + 0.6 * stage.flicker) * (1 - 0.5 * o)
    res.shared.uLight.value = lamp
    for (const m of res.bulbs) {
      m.uniforms.uTime.value = t
      m.uniforms.uLight.value = lamp
    }
    if (!calm) for (const s of res.spinners) s.node.rotation.y += s.speed * Math.min(dt, 0.1)
  })

  return <primitive object={res.root} />
}
