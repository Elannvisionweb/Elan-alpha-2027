// Optimises a Blender export for the web: welds, quantises and meshopt-compresses the geometry,
// and turns baked PNG maps into WebP next to the site's other stage textures.
//   node scripts/blender/pack-glb.mjs <in.glb> <out.glb> [--float-positions]
//     --keep-nodes: keep empty nodes (markers the code looks up by name)
//     --float-positions: for meshes the site re-instances, whose node transforms would otherwise carry the dequantisation
//   node scripts/blender/pack-glb.mjs --webp <in.png> <out.webp> [quality] [size]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

const args = process.argv.slice(2)
if (args[0] === '--webp') {
  const [, src, dst, q = '86', size] = args
  // a 3px median takes out the bake's sample noise, which WebP would otherwise spend most of its bytes on
  let img = sharp(src).greyscale().median(3)
  if (size) img = img.resize(+size, +size, { kernel: 'lanczos3' })
  const info = await img.webp({ quality: +q, effort: 6 }).toFile(dst)
  console.log(dst, info.size, 'bytes')
} else {
  const [src, dst] = args.filter((a) => !a.startsWith('--'))
  const floatPositions = args.includes('--float-positions')
  await MeshoptEncoder.ready
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  const doc = await io.read(src)
  await doc.transform(
    dedup(),
    // keep UVs: the AO and other maps are attached in code, so no material in the file "uses" them
    prune({ keepAttributes: true, keepLeaves: args.includes('--keep-nodes') }),
    weld(),
    // meshopt() quantises as part of compressing, so the precision is set there. Texture coordinates keep
    // 14 bits: the AO atlas needs sub-texel precision.
    meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10, ...(floatPositions ? { pattern: /^(NORMAL|TEXCOORD|COLOR)/ } : {}) }),
  )
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
  await io.write(dst, doc)
  const { size } = await import('node:fs').then((fs) => fs.statSync(dst))
  console.log(dst, size, 'bytes')
}
