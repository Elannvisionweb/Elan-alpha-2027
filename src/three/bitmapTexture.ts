import * as THREE from 'three'

/**
 * A drop-in for THREE.TextureLoader (for R3F's useLoader) that decodes through createImageBitmap, off the main thread.
 * TextureLoader hands WebGL an <img>, and Chrome decodes it on the main thread at the moment of upload: for the
 * landing's ~25 big WebPs that was ~1 s of the warm-up's texture step, all of it on the thread the loader animates on.
 * A bitmap arrives decoded, so the upload is a copy.
 *
 * WebGL ignores UNPACK_FLIP_Y for an ImageBitmap, so the bitmap is decoded flipped and the texture says flipY false:
 * on the GPU it is the same texture TextureLoader made. Its `.image` is therefore upside down for a 2D canvas, so code
 * that draws a texture's image with drawImage (Turntable's ring floor, the old sideshow banners) keeps TextureLoader.
 * Browsers without a usable createImageBitmap (Safari < 17, Firefox < 98: three's GLTFLoader draws the same line)
 * get TextureLoader's path.
 */
const bitmapsOk = (() => {
  if (typeof createImageBitmap === 'undefined' || typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  const safari = /^((?!chrome|android).)*safari/i.test(ua) ? parseInt(ua.match(/Version\/(\d+)/)?.[1] ?? '0', 10) : -1
  const firefox = /firefox/i.test(ua) ? parseInt(ua.match(/Firefox\/(\d+)\./)?.[1] ?? '0', 10) : -1
  return !((safari >= 0 && safari < 17) || (firefox >= 0 && firefox < 98))
})()

export class BitmapTextureLoader extends THREE.Loader<THREE.Texture> {
  load(url: string, onLoad?: (t: THREE.Texture) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void): THREE.Texture {
    if (!bitmapsOk) return new THREE.TextureLoader(this.manager).setCrossOrigin(this.crossOrigin).setPath(this.path).load(url, onLoad, onProgress, onError)
    const texture = new THREE.Texture()
    const loader = new THREE.ImageBitmapLoader(this.manager)
    loader.setCrossOrigin(this.crossOrigin)
    loader.setPath(this.path)
    loader.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    loader.load(
      url,
      (bitmap) => {
        texture.image = bitmap
        texture.flipY = false
        texture.needsUpdate = true
        onLoad?.(texture)
      },
      onProgress,
      onError,
    )
    return texture
  }
}
