import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { prefersReducedMotion } from '../../lib/device'
import { PAL, mix } from '../../lib/palette'
import { useDisposable } from '../useDisposable'
import { DECK_Y, markPoint, show } from './state'
import { actLight } from './Atmosphere'

const RINGS: [number, number][] = [
  // radius, height above the deck
  [2.35, 5.5],
  [3.05, 5.95],
]
const BULBS = 72
/** bulb colour (linear, over-bright for bloom): the palette's bulb light, not tungsten */
const BULB = new THREE.Color(mix(PAL.lightCore, PAL.lightHalo, 0.45)).multiplyScalar(1.6)
const HALO = new THREE.Color(PAL.lightHalo)

const coneVert = /* glsl */ `
varying float vH;
varying vec3 vN;
varying vec3 vV;
void main() {
  vH = uv.y;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(transpose(inverse(mat3(modelMatrix))) * normal); // the cones are scaled along their length: normals need the inverse transpose
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const coneFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uAmt;
varying float vH;
varying vec3 vN;
varying vec3 vV;
void main() {
  // brightest along the axis as seen from the camera, fading to the floor
  float edge = pow(1.0 - abs(dot(normalize(vN), vV)), 1.6);
  float body = (1.0 - edge) * smoothstep(0.0, 0.85, vH) * (0.35 + 0.65 * vH);
  gl_FragColor = vec4(uColor * body * uAmt, 1.0);
}`

/**
 * Over the performer on the mark: two metal halo rings of light hung in the dark, studded with
 * chasing bulbs, and violet spot beams falling from them. They burn up as the camera closes on
 * an act and go out as it leaves.
 */
export function Halos({ fine = true }: { fine?: boolean }) {
  const calm = prefersReducedMotion()
  const res = useDisposable(() => {
    const core = RINGS.map(([r]) => new THREE.TorusGeometry(r, 0.028, 8, 200))
    const halo = RINGS.map(([r]) => new THREE.TorusGeometry(r, 0.16, 8, 160))
    const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(mix(PAL.metal, PAL.lightCore, 0.35)).multiplyScalar(2.6), transparent: true, opacity: 0, fog: false, toneMapped: false })
    const haloMat = new THREE.MeshBasicMaterial({ color: PAL.lightHalo, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })
    const bulbGeo = new THREE.BufferGeometry()
    const pos = new Float32Array(RINGS.length * BULBS * 3)
    RINGS.forEach(([r, y], k) => {
      for (let i = 0; i < BULBS; i++) {
        const a = (i / BULBS) * Math.PI * 2
        pos.set([Math.cos(a) * r, y, Math.sin(a) * r], (k * BULBS + i) * 3)
      }
    })
    bulbGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    bulbGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(RINGS.length * BULBS * 3), 3))
    const bulbMat = new THREE.PointsMaterial({ size: 0.11, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })
    const cone = new THREE.CylinderGeometry(0.35, 1.9, 1, 32, 1, true)
    cone.translate(0, 0.5, 0)
    const coneMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(PAL.lightHalo) }, uAmt: { value: 0 } },
      vertexShader: coneVert,
      fragmentShader: coneFrag,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    return { core, halo, coreMat, haloMat, bulbGeo, bulbMat, cone, coneMat }
  })
  const group = useRef<THREE.Group>(null)
  const mark = markPoint()

  useFrame(({ clock }) => {
    const g = group.current
    if (!g) return
    const b = show.beat
    const on = b.close * (1 - b.outro)
    g.visible = on > 0.005
    if (!g.visible) return
    const t = calm ? 0 : clock.elapsedTime
    // a slow breath in the glow, and the bulbs chasing round
    res.coreMat.opacity = on
    res.haloMat.opacity = on * (0.16 + 0.04 * Math.sin(t * 1.3))
    res.bulbMat.opacity = on
    res.coneMat.uniforms.uAmt.value = on * 0.075 * (1 + 0.8 * actLight.lift)
    // the practicals take the act's colour: the beams from the rings and the glow round them
    const c = res.coneMat.uniforms.uColor.value as THREE.Color
    c.copy(actLight.key).multiplyScalar(1 / Math.max(actLight.key.r, actLight.key.g, actLight.key.b, 1e-4)).lerp(HALO, 0.25)
    res.haloMat.color.copy(c)
    const col = res.bulbGeo.attributes.color as THREE.BufferAttribute
    for (let k = 0; k < RINGS.length; k++) {
      for (let i = 0; i < BULBS; i++) {
        const chase = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin((i / BULBS) * Math.PI * 12 - t * 2.4 * (k ? -1 : 1)), 3)
        col.setXYZ(k * BULBS + i, BULB.r * chase, BULB.g * chase, BULB.b * chase)
      }
    }
    col.needsUpdate = true
    g.rotation.y = t * 0.03
  })

  return (
    <group ref={group} position={[mark.x, DECK_Y, mark.z]} visible={false}>
      {RINGS.map(([, y], k) => (
        <group key={k} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh geometry={res.core[k]} material={res.coreMat} />
          {fine && <mesh geometry={res.halo[k]} material={res.haloMat} />}
        </group>
      ))}
      <points geometry={res.bulbGeo} material={res.bulbMat} frustumCulled={false} />
      {/* violet spot beams, falling from the rings on to the performer */}
      {fine && [-1, 1].map((s) => (
        <mesh key={s} geometry={res.cone} material={res.coneMat} position={[s * 1.3, 0, -0.6]} scale={[1, 5.6, 1]} rotation={[0.05, 0, s * 0.18]} />
      ))}
    </group>
  )
}
