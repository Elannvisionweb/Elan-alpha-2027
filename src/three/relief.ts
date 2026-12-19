import * as THREE from 'three'
import { aniso } from '../lib/device'

export interface ReliefOptions {
  /** world width; height follows the image aspect */
  width: number
  /** how far the silhouette puffs out at its thickest point */
  inflate: number
  /** extra depth taken from the painting's own shading (bright = forward) */
  detail?: number
  /** a spherical bulge added on top, e.g. for a face */
  dome?: number
  /** cut pixels darker than this (inside the silhouette) into holes — eyes, mouths */
  cutDarkBelow?: number
  /** only cut holes inside this uv box [u0, v0, u1, v1] (v measured from the top) */
  holeRegion?: [number, number, number, number]
  segments?: number
}

export interface Relief {
  geometry: THREE.BufferGeometry
  map: THREE.Texture
  height: number
  dispose: () => void
}

const lum = (d: Uint8ClampedArray, i: number) => (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255

/**
 * Turn a cut-out image into a sculpted relief mesh. The silhouette is inflated
 * from a distance field (thick in the middle, thin at the edges), the painted
 * shading adds surface detail, and very dark pockets can be cut out as real
 * holes so you see through the eyes of a mask.
 */
export function reliefFromImage(img: HTMLImageElement, o: ReliefOptions): Relief {
  const aspect = img.naturalHeight / img.naturalWidth
  const W = 128
  const H = Math.round(W * aspect)
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, W, H)
  const px = ctx.getImageData(0, 0, W, H).data

  // inside mask + chamfer distance transform
  const inside = new Uint8Array(W * H)
  const dist = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) inside[i] = px[i * 4 + 3] > 120 ? 1 : 0
  const BIG = 1e6
  for (let i = 0; i < W * H; i++) dist[i] = inside[i] ? BIG : 0
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : dist[y * W + x])
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (!inside[i]) continue
      dist[i] = Math.min(dist[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414)
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x
      if (!inside[i]) continue
      dist[i] = Math.min(dist[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414)
    }
  let maxD = 1
  for (let i = 0; i < W * H; i++) maxD = Math.max(maxD, dist[i])

  // blurred luminance for surface detail
  const L = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) L[i] = lum(px, i * 4)
  const blur = (src: Float32Array) => {
    const out = new Float32Array(W * H)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let s = 0
        let n = 0
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx
            const yy = y + dy
            if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue
            s += src[yy * W + xx]
            n++
          }
        out[y * W + x] = s / n
      }
    return out
  }
  const Lb = blur(blur(L))

  // holes: dark pockets well inside the silhouette (judged on blurred luminance so fine cracks survive)
  const hole = new Uint8Array(W * H)
  if (o.cutDarkBelow !== undefined) {
    const [u0, v0, u1, v1] = o.holeRegion ?? [0, 0, 1, 1]
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        const u = x / W
        const v = y / H
        if (u < u0 || u > u1 || v < v0 || v > v1) continue
        if (inside[i] && dist[i] > maxD * 0.1 && Lb[i] < o.cutDarkBelow) hole[i] = 1
      }
  }

  const height = new Float32Array(W * H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (!inside[i]) continue
      const pillow = Math.sqrt(dist[i] / maxD)
      const u = x / W - 0.5
      const v = y / H - 0.5
      const dome = (o.dome ?? 0) * Math.max(0, 1 - (u * u + v * v) * 3.2)
      const det = (o.detail ?? 0) * (Lb[i] - 0.5)
      height[i] = (hole[i] ? 0.3 : 1) * (o.inflate * pillow + dome + det * pillow)
    }

  const sample = (u: number, v: number) => {
    const fx = u * (W - 1)
    const fy = v * (H - 1)
    const x0 = Math.floor(fx)
    const y0 = Math.floor(fy)
    const x1 = Math.min(W - 1, x0 + 1)
    const y1 = Math.min(H - 1, y0 + 1)
    const tx = fx - x0
    const ty = fy - y0
    const h = (x: number, y: number) => height[y * W + x]
    return (h(x0, y0) * (1 - tx) + h(x1, y0) * tx) * (1 - ty) + (h(x0, y1) * (1 - tx) + h(x1, y1) * tx) * ty
  }

  const segX = o.segments ?? 110
  const segY = Math.round(segX * aspect)
  const wWorld = o.width
  const hWorld = o.width * aspect
  const geometry = new THREE.PlaneGeometry(wWorld, hWorld, segX, segY)
  const pos = geometry.attributes.position as THREE.BufferAttribute
  const uv = geometry.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) pos.setZ(i, sample(uv.getX(i), 1 - uv.getY(i)))
  geometry.computeVertexNormals()

  // full-resolution colour map; punch the holes into its alpha
  const fc = document.createElement('canvas')
  const FW = Math.min(1024, img.naturalWidth)
  const FH = Math.round(FW * aspect)
  fc.width = FW
  fc.height = FH
  const fctx = fc.getContext('2d', { willReadFrequently: true })!
  fctx.drawImage(img, 0, 0, FW, FH)
  if (o.cutDarkBelow !== undefined) {
    const full = fctx.getImageData(0, 0, FW, FH)
    const d = full.data
    for (let y = 0; y < FH; y++)
      for (let x = 0; x < FW; x++) {
        const gi = Math.min(H - 1, Math.floor((y / FH) * H)) * W + Math.min(W - 1, Math.floor((x / FW) * W))
        const i = (y * FW + x) * 4
        if (hole[gi] && lum(d, i) < o.cutDarkBelow + 0.08) d[i + 3] = 0
      }
    fctx.putImageData(full, 0, 0)
  }
  const map = new THREE.CanvasTexture(fc)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = aniso(4)

  return {
    geometry,
    map,
    height: hWorld,
    dispose: () => {
      geometry.dispose()
      map.dispose()
    },
  }
}
