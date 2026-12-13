// Exports the big top (outside and inside) from the running dev site as one .glb, for Blender.
//   node scripts/export-tent.mjs <out.glb> [port=5189]
// The tent is built in code (Outside.tsx TentExterior, BigTop.tsx BigTop). Its striped canvas is painted by a
// shader Blender cannot read, so those materials go out as plain ones named "STRIPES|<red>|<bone>|<gores>|<part>"
// (linear RGB read from the live shader); scripts/blender/tent_blend.py rebuilds the stripes from that.
// Additive glows (light pools, haze) and lights are effects, not objects, and are left out.
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
const [out, port = '5189'] = process.argv.slice(2)
if (!out) throw new Error('usage: node scripts/export-tent.mjs <out.glb> [port]')
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] })
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
p.on('pageerror', (e) => console.log('PAGEERR', String(e)))
await p.goto(`http://localhost:${port}/?quality=high`)
await p.waitForFunction(() => window.__elan?.r3f?.scene && window.__elan.useApp.getState().sceneReady, null, { timeout: 150000 })
await p.waitForTimeout(1500)
const res = await p.evaluate(async () => {
  const { GLTFExporter } = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js')
  const scene = window.__elan.r3f.scene
  // the app's own three.js classes, taken from objects it already made
  let Mesh = null
  let Standard = null
  scene.traverse((o) => {
    if (o.isMesh && !o.isInstancedMesh && !Mesh) Mesh = o.constructor
    if (o.isMesh && o.material?.isMeshStandardMaterial && !Standard) Standard = o.material.constructor
  })
  const Group = scene.getObjectByName('tent-exterior').constructor
  const vec = (src, name) => {
    const m = src.match(new RegExp(`vec3 ${name} = vec3\\(([^)]*)\\)`))
    return m ? m[1].split(',').map((x) => (+x).toFixed(4)).join(',') : '0.5,0.1,0.1'
  }
  const root = new Group()
  root.name = 'BigTop'
  const report = []
  for (const name of ['tent-exterior', 'tent-interior']) {
    const g = scene.getObjectByName(name)
    if (!g) {
      report.push(`missing ${name}`)
      continue
    }
    g.updateWorldMatrix(true, true)
    const copy = g.clone(true)
    copy.name = name
    g.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale)
    const drop = []
    const add = []
    copy.traverse((o) => {
      if (o.isLight || o.isPoints || o.isLine) return drop.push(o)
      if (!o.isMesh) return
      if (o.isInstancedMesh) {
        // bulbs: one plain mesh per instance, so any glTF importer takes them
        for (let i = 0; i < o.count; i++) {
          const mesh = new Mesh(o.geometry, o.material)
          o.getMatrixAt(i, mesh.matrix)
          mesh.matrix.premultiply(o.matrix)
          mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale)
          mesh.name = `bulb_${i}`
          add.push([o.parent, mesh])
        }
        return drop.push(o)
      }
      const m = o.material
      if (!m?.isShaderMaterial) return
      const src = m.fragmentShader || ''
      if (!src.includes('float stripe = step(0.5, g);')) return drop.push(o)
      const gores = parseFloat((src.match(/a \/ 6\.28318 \* ([0-9.]+)/) || [0, '32'])[1])
      const part = m.uniforms?.uRoof?.value > 0.5 ? 'roof' : 'wall'
      const red = vec(src, 'red')
      const std = new Standard({ roughness: 0.9, metalness: 0 })
      std.color.setRGB(...red.split(',').map(Number))
      std.name = `STRIPES|${red}|${vec(src, 'bone')}|${gores}|${part}`
      o.material = std
    })
    drop.forEach((o) => o.parent?.remove(o))
    add.forEach(([parent, mesh]) => parent.add(mesh))
    root.add(copy)
  }
  let n = 0
  root.traverse((o) => {
    if (!o.isMesh) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && !m.name) m.name = `${m.type.replace('Material', '')}_${n++}`
  })
  const glb = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true, maxTextureSize: 2048 })
  const bytes = new Uint8Array(glb)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return { data: btoa(s), report }
})
if (res.report.length) console.log(res.report.join('\n'))
writeFileSync(out, Buffer.from(res.data, 'base64'))
console.log(`wrote ${out} (${(Buffer.byteLength(res.data, 'base64') / 1e6).toFixed(1)} MB)`)
await b.close()
