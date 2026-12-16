// Half-size cuts of the landing's largest file textures for compact devices (phones, touch screens and the low tier:
// see compactTextures() in src/lib/device.ts). On the GPU every texture is uncompressed RGBA: the four tent ghosts
// (~1500x2048) hold ~62 MB and the inside curtains (2304x2732) 32 MB; at half size they hold a quarter of that, and
// on a phone or an integrated laptop GPU, which share memory with the whole browser, that is what keeps the tab alive.
// (The ground maps have their own 1k cut: scripts/ground-1k.mjs.)
//   node scripts/compact-textures.mjs
import sharp from 'sharp'
import fs from 'node:fs'

const jobs = [
  ...['clown', 'jester', 'magician', 'ringmaster'].map((p) => `public/assets/cast/${p}-ghost.webp`),
  'public/assets/inside/curtains.webp',
]
for (const src of jobs) {
  const out = src.replace(/\.webp$/, '-half.webp')
  const { width, height } = await sharp(src).metadata()
  await sharp(src)
    .resize(Math.round(width / 2), Math.round(height / 2), { kernel: 'lanczos3' })
    .webp({ quality: 88, alphaQuality: 92, smartSubsample: true, effort: 6 })
    .toFile(out)
  console.log(`${src} ${width}x${height} ${(fs.statSync(src).size / 1024).toFixed(0)}k -> ${out} ${Math.round(width / 2)}x${Math.round(height / 2)} ${(fs.statSync(out).size / 1024).toFixed(0)}k`)
}
