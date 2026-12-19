import { useGLTF } from '@react-three/drei'
import { useLoader } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { FESTOON_C, FESTOON_GLSL, groundShared } from './Outside'
import { GROUND_Y } from './state'
import { LAYER } from './Zone'
import { onEvictLanding } from '../../lib/evict'
import { BitmapTextureLoader } from '../bitmapTexture'
import { aniso } from '../../lib/device'

/*
 * The plaza's antique-brass inlays (scripts/blender/ground/build_ground.py, export_inlays.py): the thin border
 * strips down both sides of the walk, the diamonds between the festoon poles, the bands at the gate and the
 * door, the medallions' rings and the rings round the rides. A few millimetres proud of the stone, so they
 * catch the light along their edges.
 *
 * They are lit exactly like the ground they sit in: the same night ambient, moon and midway lights, read off
 * the ground's own uniforms (useGroundLights fills them once a frame). Metal, so no diffuse, just its own
 * dull, tarnished highlight, with the ground's damp darkening the low spots.
 */

const URL = '/models/plaza-inlays.glb'
useGLTF.preload(URL)
onEvictLanding(() => useGLTF.clear(URL))

const vert = /* glsl */ `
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

const frag = /* glsl */ `
  uniform sampler2D uA;
  uniform sampler2D uO;
  uniform vec3 uAmb;
  uniform vec3 uDirC[2];
  uniform vec3 uDirD[2];
  uniform vec3 uPtP[2];
  uniform vec3 uPtC[2];
  uniform float uPtR[2];
  uniform float uGain;
  varying vec3 vW;
  varying vec3 vN;
  varying vec2 vUv;
  #include <common>
  #include <fog_pars_fragment>
  vec3 spec(vec3 N, vec3 L, vec3 V, float a) {
    vec3 H = normalize(L + V);
    float nh = max(dot(N, H), 0.0);
    float a2 = a * a;
    float d = nh * nh * (a2 - 1.0) + 1.0;
    return vec3(a2 / (PI * d * d)) * max(dot(N, L), 0.0) * 0.25;
  }
  #define FEST_SPEC(N, L, V, r) spec(N, L, V, r)
  ${FESTOON_GLSL}
  void main() {
    vec3 alb = texture2D(uA, vUv).rgb;
    vec3 orm = texture2D(uO, vUv).rgb;
    float rough = clamp(orm.g, 0.3, 1.0);
    float a = rough * rough;
    vec3 V = normalize(cameraPosition - vW);
    vec3 N = normalize(vN);
    N = dot(N, V) < 0.0 ? -N : N;
    // patina in the grooves stays dull: a little diffuse where the metal map says it is not bare brass
    vec3 E = uAmb;
    vec3 S = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      E += uDirC[i] * max(dot(N, uDirD[i]), 0.0);
      S += uDirC[i] * spec(N, uDirD[i], V, a);
    }
    for (int i = 0; i < 2; i++) {
      vec3 L = uPtP[i] - vW;
      float d = length(L);
      L /= d;
      vec3 c = uPtC[i] * (1.0 / max(d * d, 0.01)) * pow2(saturate(1.0 - pow4(d / uPtR[i])));
      E += c * max(dot(N, L), 0.0);
      S += c * spec(N, L, V, a);
    }
    festoon(vW, N, V, a, E, S);
    float metal = orm.b;
    vec3 col = E * alb * uGain * (1.0 - 0.4 * metal) * orm.r * RECIPROCAL_PI + S * alb * 7.0 * metal;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`

/** the brass's albedo and ORM; loaded through useLoader so the stage's warm-up uploads them (the stage preloads them) */
export const BRASS_TEXTURES = ['/assets/ground/brass_albedo.webp', '/assets/ground/brass_orm.webp']

function brassMaterial([albedo, orm]: THREE.Texture[]) {
  const load = (kind: string) => {
    const t = kind === 'albedo' ? albedo : orm
    t.colorSpace = kind === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = aniso(4)
    t.needsUpdate = true
    return t
  }
  // the ground's light uniforms, shared by reference so its per-frame update lights these too
  const g = groundShared.mat?.uniforms
  const own = {
    uAmb: { value: new THREE.Color(0.17, 0.15, 0.25) },
    uDirC: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
    uDirD: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] },
    uPtP: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uPtC: { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] },
    uPtR: { value: [1, 1] },
  }
  const lights = g ? { uAmb: g.uAmb, uDirC: g.uDirC, uDirD: g.uDirD, uPtP: g.uPtP, uPtC: g.uPtC, uPtR: g.uPtR } : own
  return new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...lights,
      uA: { value: load('albedo') },
      uO: { value: load('orm') },
      uGain: { value: 8.0 },
      uFestC: groundShared.mat?.uniforms.uFestC ?? { value: FESTOON_C },
      uFestH: groundShared.mat?.uniforms.uFestH ?? { value: GROUND_Y + 5.8 },
    },
    fog: true,
    side: THREE.DoubleSide,
    // 3 mm proud of the stone is too little for the depth buffer at the far end of the walk: pull them forward
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  })
}

export function PlazaInlays() {
  const { scene } = useGLTF(URL)
  const brass = useLoader(BitmapTextureLoader, BRASS_TEXTURES)
  const mat = useMemo(() => brassMaterial(brass), [brass])
  useLayoutEffect(() => {
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.material = mat
        m.receiveShadow = false
        m.castShadow = false
      }
      o.layers.set(LAYER.outside)
    })
  }, [scene, mat])
  useLayoutEffect(() => () => mat.dispose(), [mat])
  return <primitive object={scene} position={[0, GROUND_Y, 0]} />
}
