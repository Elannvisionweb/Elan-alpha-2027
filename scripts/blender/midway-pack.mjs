// Pack the raw midway export (scripts/blender/midway-export.py) into public/models/midway.glb.
//   node scripts/blender/midway-pack.mjs <raw.glb> <textures-from.glb> <out.glb>
// The raw export carries 20 MB of PNG atlases and a second UV set nothing uses. The textures are taken,
// by name, from an already-packed midway (WebP, a few hundred KB in all), TEXCOORD_1 is dropped, and the
// geometry is meshopt-compressed with 8-bit normals: about 3 MB, the size the landing has always loaded.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [src, texFrom, dst] = process.argv.slice(2)
await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
const old = await io.read(texFrom)
const doc = await io.read(src)
const byName = new Map(old.getRoot().listTextures().map((t) => [t.getName(), t]))
for (const t of doc.getRoot().listTextures()) {
  const o = byName.get(t.getName())
  if (!o) continue
  t.setImage(o.getImage())
  t.setMimeType('image/webp')
  t.setURI(`${t.getName()}.webp`)
}
doc.createExtension(EXTTextureWebP).setRequired(true)
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('TEXCOORD_1', null)
// keepLeaves: RoadProps looks the rides up by node name
await doc.transform(dedup(), prune({ keepLeaves: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizeNormal: 8 }))
doc.createExtension(EXTMeshoptCompression).setRequired(true)
await io.write(dst, doc)
console.log(dst, (await import('node:fs')).statSync(dst).size, 'bytes')
