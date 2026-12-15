import * as THREE from 'three'

/*
 * How the ring's performers are drawn, switchable live so the two can be compared on the same scene:
 *   1  cut-out (the default, the user's pick): the painting itself, solid and clean, lit from above by the
 *      follow-spot, with a thin rim in the act's colour, a shadow on the tub and no beam (a paper theatre in the
 *      tent's light)
 *   0  projection: scanlines, flicker, tear, chromatic fringe, a haze towards the outline, riding a beam of light
 * Every performer's layer material shares this one uniform, so flipping it flips the whole cast.
 *
 * The switch: ?look=cutout or ?look=projection in the URL (remembered), and in dev a small button bottom left.
 * The storage key is new since cut-out became the default, so a projection picked while comparing is forgotten.
 */
const KEY = 'elan-cast-look-2'

function initial() {
  if (typeof window === 'undefined') return 1
  const q = new URLSearchParams(window.location.search).get('look')
  if (q === 'cutout' || q === 'projection') {
    try {
      localStorage.setItem(KEY, q)
    } catch {
      /* private mode */
    }
    return q === 'cutout' ? 1 : 0
  }
  try {
    return localStorage.getItem(KEY) === 'projection' ? 0 : 1
  } catch {
    return 1
  }
}

/** the shared uniform: 0 projection, 1 cut-out */
export const CUT = { value: initial() }
export const isCutout = () => CUT.value > 0.5

export function setCastLook(cut: boolean) {
  CUT.value = cut ? 1 : 0
  try {
    localStorage.setItem(KEY, cut ? 'cutout' : 'projection')
  } catch {
    /* private mode */
  }
  if (button) button.textContent = label()
}

const label = () => `Cast look: ${isCutout() ? 'Cut-out' : 'Projection'} ⇄`
let button: HTMLButtonElement | null = null
if (typeof document !== 'undefined' && (import.meta.env.DEV || new URLSearchParams(window.location.search).has('look')) && !new URLSearchParams(window.location.search).has('capture')) {
  button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('data-no-drag', '')
  button.textContent = label()
  Object.assign(button.style, {
    position: 'fixed',
    left: '16px',
    bottom: '16px',
    zIndex: '9999',
    padding: '8px 12px',
    font: '600 12px/1 system-ui, sans-serif',
    letterSpacing: '0.04em',
    color: '#f4ead8',
    background: 'rgba(20, 10, 14, 0.82)',
    border: '1px solid rgba(244, 234, 216, 0.35)',
    borderRadius: '6px',
    cursor: 'pointer',
  })
  button.addEventListener('click', (e) => {
    e.stopPropagation()
    setCastLook(!isCutout())
  })
  document.body.appendChild(button)
}

const shadowFrag = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float r = length((vUv - 0.5) * 2.0);
    float a = smoothstep(1.0, 0.15, r) * uOpacity;
    gl_FragColor = vec4(0.0, 0.0, 0.0, a);
  }
`
const shadowVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

/** a soft shadow on the tub for the cut-out look (w by d metres); set .opacity.value each frame (for useDisposable:
 * the mesh sits behind a no-op dispose so disposal never walks up into the scene) */
export function makeShadow(w: number, d: number) {
  const geo = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2)
  const opacity = { value: 0 }
  const mat = new THREE.ShaderMaterial({ vertexShader: shadowVert, fragmentShader: shadowFrag, uniforms: { uOpacity: opacity }, transparent: true, depthWrite: false })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.y = 0.025
  mesh.renderOrder = 9
  mesh.frustumCulled = false
  return { geo, mat, opacity, held: { mesh, dispose: () => {} } }
}

/** a hanging act's rope: a thread of light for the projection, a dark painted cord for the cut-out */
export function ropeLook(mat: THREE.MeshBasicMaterial, light: THREE.Color, lit: number) {
  const cut = isCutout()
  const blending = cut ? THREE.NormalBlending : THREE.AdditiveBlending
  if (mat.blending !== blending) {
    mat.blending = blending
    mat.needsUpdate = true
  }
  if (cut) mat.color.setRGB(0.09, 0.05, 0.05)
  else mat.color.copy(light).multiplyScalar(0.7)
  mat.opacity = (cut ? 0.92 : 0.55) * lit
}
