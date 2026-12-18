// Halve an equirectangular Radiance .hdr (box filter in linear float), re-encoded as run-length RGBE.
// The stage only uses its HDR for image-based lighting (no visible background), and three.js sizes the PMREM cube from
// the map's width (width / 4): a 512 map filters a 128 cube instead of 256 — about a quarter of the GGX work in the
// warm-up — and Cloudflare serves .hdr uncompressed, so every byte saved is a byte off the wire.
//   node scripts/hdr-half.mjs asset-src/unused-public/hdri/circus_arena_1k.hdr public/hdri/circus_arena_512.hdr
import fs from 'node:fs'
import { FloatType } from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'

const [src, out] = process.argv.slice(2)
if (!src || !out) throw new Error('usage: node scripts/hdr-half.mjs <in.hdr> <out.hdr>')
const buf = fs.readFileSync(src)
const loader = new HDRLoader().setDataType(FloatType)
const { data, width, height } = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
const W = width >> 1
const H = height >> 1
const half = new Float32Array(W * H * 3)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++)
    for (let c = 0; c < 3; c++) {
      let s = 0
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) s += data[((2 * y + dy) * width + (2 * x + dx)) * 4 + c]
      half[(y * W + x) * 3 + c] = s / 4
    }

/** float RGB -> RGBE (Greg Ward's shared exponent) */
function rgbe(r, g, b) {
  const v = Math.max(r, g, b)
  if (v < 1e-32) return [0, 0, 0, 0]
  const e = Math.ceil(Math.log2(v + 1e-38) + 1e-9)
  const f = 256 / 2 ** e
  return [Math.min(255, Math.floor(r * f)), Math.min(255, Math.floor(g * f)), Math.min(255, Math.floor(b * f)), e + 128]
}
/** one channel of one scanline, "new" RLE: runs of >2 identical bytes as (128+n, v), the rest as literal (n, ...) */
function rleChannel(bytes, outArr) {
  let i = 0
  while (i < bytes.length) {
    let run = 1
    while (i + run < bytes.length && run < 127 && bytes[i + run] === bytes[i]) run++
    if (run > 2) {
      outArr.push(128 + run, bytes[i])
      i += run
      continue
    }
    let start = i
    let n = 0
    while (i < bytes.length && n < 128) {
      let r = 1
      while (i + r < bytes.length && r < 3 && bytes[i + r] === bytes[i]) r++
      if (r > 2) break
      i++
      n++
    }
    outArr.push(n, ...bytes.subarray(start, start + n))
  }
}
const header = Buffer.from(`#?RADIANCE\n# halved from ${src.split(/[\\/]/).pop()} by scripts/hdr-half.mjs\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`, 'latin1')
const body = []
const ch = [new Uint8Array(W), new Uint8Array(W), new Uint8Array(W), new Uint8Array(W)]
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3
    const p = rgbe(half[i], half[i + 1], half[i + 2])
    for (let c = 0; c < 4; c++) ch[c][x] = p[c]
  }
  body.push(2, 2, (W >> 8) & 255, W & 255)
  for (let c = 0; c < 4; c++) rleChannel(ch[c], body)
}
fs.writeFileSync(out, Buffer.concat([header, Buffer.from(body)]))
// round-trip check: the written file parses to the same size and close to the same light
const back = new HDRLoader().setDataType(FloatType).parse(fs.readFileSync(out).buffer)
let err = 0
let sum = 0
for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) {
  err += Math.abs(back.data[i * 4 + c] - half[i * 3 + c])
  sum += half[i * 3 + c]
}
console.log(`${src} ${width}x${height} (${(buf.length / 1024).toFixed(0)} KB) -> ${out} ${back.width}x${back.height} (${(fs.statSync(out).size / 1024).toFixed(0)} KB), mean relative error ${((err / sum) * 100).toFixed(2)}%`)
