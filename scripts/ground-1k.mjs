// Writes the 1k cut of the plaza's 2048² ground maps for phones and tablets (Outside.tsx plazaTextures):
// public/assets/ground/<set>_<kind>.webp -> <set>_<kind>_1k.webp. Rerun after repacking the maps
// (scripts/blender/ground/pack_web.py).   node scripts/ground-1k.mjs
import sharp from 'sharp'
import fs from 'node:fs'

const dir = 'public/assets/ground'
for (const set of ['plaza', 'path', 'medallion']) {
  for (const kind of ['albedo', 'normal', 'orm']) {
    const src = `${dir}/${set}_${kind}.webp`
    const out = `${dir}/${set}_${kind}_1k.webp`
    // data maps keep their exact channels: no colour management, no chroma subsampling
    const data = kind !== 'albedo'
    await sharp(src)
      .resize(1024, 1024, { kernel: 'lanczos3' })
      .webp({ quality: data ? 92 : 88, smartSubsample: !data, alphaQuality: 100, effort: 6 })
      .toFile(out)
    console.log(`${out}  ${(fs.statSync(src).size / 1024) | 0}k -> ${(fs.statSync(out).size / 1024) | 0}k`)
  }
}
