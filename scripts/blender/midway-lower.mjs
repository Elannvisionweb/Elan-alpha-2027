// Apply a vertical move made in elan-world.blend to parts of the packed midway (public/models/midway.glb), without
// going back to the raw export: decode, shift the named node's primitives of the given materials, repack with the
// same meshopt settings as midway-pack.mjs.
//   node scripts/blender/midway-lower.mjs <in.glb> <out.glb> <node> <material>=<metres down> [...]
// 2026-12-19: static PolygonHorrorCarnival_Mat_01_A=0.782 Signs_01=0.838 (the designer's lowering in elan-world.blend)
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { dequantize, meshopt, prune } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { Matrix4, Vector3 } from 'three'

const [src, dst, nodeName, ...moves] = process.argv.slice(2)
const down = new Map(moves.map((m) => { const [k, v] = m.split('='); return [k, Number(v)] }))
await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const doc = await io.read(src)
await doc.transform(dequantize())
const node = doc.getRoot().listNodes().find((n) => n.getName() === nodeName)
if (!node?.getMesh()) throw new Error(`no mesh node ${nodeName}`)
const inv = new Matrix4().fromArray(node.getWorldMatrix()).invert()
let done = 0
for (const p of node.getMesh().listPrimitives()) {
  const d = down.get(p.getMaterial()?.getName() ?? '')
  if (d === undefined) continue
  // a world move straight down, in the node's own space
  const v3 = new Vector3(0, -d, 0).applyMatrix4(inv).sub(new Vector3().applyMatrix4(inv))
  const dl = [v3.x, v3.y, v3.z]
  const pos = p.getAttribute('POSITION').clone() // never move a buffer another primitive shares
  const v = [0, 0, 0]
  for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); pos.setElement(i, [v[0] + dl[0], v[1] + dl[1], v[2] + dl[2]]) }
  p.setAttribute('POSITION', pos)
  console.log(nodeName, p.getMaterial().getName(), `-${d} m`, pos.getCount(), 'verts')
  done++
}
if (done !== down.size) throw new Error(`moved ${done} of ${down.size} materials`)
await doc.transform(prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizeNormal: 8 }))
doc.createExtension(EXTMeshoptCompression).setRequired(true)
await io.write(dst, doc)
console.log(dst, (await import('node:fs')).statSync(dst).size, 'bytes')
