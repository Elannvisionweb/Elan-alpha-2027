import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { gzipSync } from 'node:zlib'
import { PACKED_MODELS } from './src/three/packedList.ts'

/**
 * The Content-Security-Policy in public/_headers allows inline scripts only by hash. After the build this puts the
 * hash of every inline <script> in dist/index.html (the palette picker) in place of INLINE_SCRIPT_HASHES in
 * dist/_headers, so editing that script can never leave the policy blocking it. A missing placeholder fails the build.
 */
function cspInlineScriptHashes(): Plugin {
  let outDir = 'dist'
  return {
    name: 'csp-inline-script-hashes',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
      // hashed as the browser reads the script: the HTML parser turns CRLF / CR into LF before CSP checks the hash,
      // and a Windows checkout writes index.html with CRLF (a multi-line inline script would otherwise be blocked)
      const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
        ([, body]) => `'sha256-${createHash('sha256').update(body.replace(/\r\n?/g, '\n'), 'utf8').digest('base64')}'`,
      )
      const file = path.join(outDir, '_headers')
      const headers = fs.readFileSync(file, 'utf8')
      if (!headers.includes('INLINE_SCRIPT_HASHES')) throw new Error('public/_headers: the Content-Security-Policy has lost its INLINE_SCRIPT_HASHES placeholder')
      fs.writeFileSync(file, headers.replaceAll('INLINE_SCRIPT_HASHES', hashes.join(' ')))
    },
  }
}

// https://vite.dev/config/
/**
 * The theme reveal (src/data/fest.ts: THEME_REVEALED). Every `themed('revealed', 'hidden')` call is replaced by just
 * the text that applies, before bundling: left to the minifier, both strings shipped, and the unrevealed theme could
 * be read in the page's JavaScript. Both arguments must be plain string literals.
 */
function themeReveal(): Plugin {
  const revealed = () => /const THEME_REVEALED = true\b/.test(fs.readFileSync(path.resolve(__dirname, 'src/data/fest.ts'), 'utf8'))
  const lit = String.raw`('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")`
  const call = new RegExp(String.raw`\bthemed\(\s*` + lit + String.raw`\s*,\s*` + lit + String.raw`\s*,?\s*\)`, 'g')
  return {
    name: 'theme-reveal',
    enforce: 'pre',
    transform(code, id) {
      if (!/\/src\/.*\.tsx?$/.test(id.replace(/\\/g, '/')) || !code.includes('themed(')) return null
      const on = revealed()
      const out = code.replace(call, (_, a: string, b: string) => (on ? a : b))
      return out === code ? null : { code: out, map: null }
    },
  }
}

/**
 * three's DRACOLoader names its default decoders with `new URL('../libs/draco/…', import.meta.url)`, which makes Vite
 * copy all five of them (~1.3 MB: JS + WASM builds, glTF + full) into dist/_app. Nothing fetches them: the campus map
 * always calls setDecoderPath('/draco/') (public/draco, wrapper + .wasm), which replaces every default. The defaults
 * become that same folder, so the copies are no longer emitted and an unset path still finds the real decoder.
 */
function dracoDefaultsToPublic(): Plugin {
  return {
    name: 'draco-defaults-to-public',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replace(/\\/g, '/').endsWith('three/examples/jsm/loaders/DRACOLoader.js')) return null
      const out = code.replace(/new URL\(\s*'\.\.\/libs\/draco\/(?:gltf\/)?([\w.]+)',\s*import\.meta\.url\s*\)/g, (_, file: string) => `new URL('/draco/${file}', location.href)`)
      return out === code ? null : { code: out, map: null }
    },
  }
}

/**
 * The models in src/three/packedList.ts, written gzipped beside the originals in the build (`<file>.gz`), which the
 * page fetches and unpacks itself (src/three/packed.ts): Cloudflare compresses text but not .glb, and these models
 * shrink by 14-77% (2.1 MB less on the landing). The originals stay, for browsers without DecompressionStream.
 */
function packModels(): Plugin {
  let outDir = ''
  return {
    name: 'pack-models',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      for (const file of PACKED_MODELS) {
        const src = path.join(outDir, file)
        if (!fs.existsSync(src)) throw new Error(`packedList.ts: ${file} is not in the build`)
        fs.writeFileSync(`${src}.gz`, gzipSync(fs.readFileSync(src), { level: 9 }))
      }
    },
  }
}

export default defineConfig({
  plugins: [themeReveal(), dracoDefaultsToPublic(), react(), cspInlineScriptHashes(), packModels()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1300,
    // the build's own output (every name content-hashed) in a folder of its own, apart from public/assets (names
    // that stay the same across deploys), so public/_headers can mark exactly these immutable
    assetsDir: '_app',
    rollupOptions: {
      output: {
        // Split heavy vendor libraries into cache-friendly chunks so inner pages
        // never download three.js and Cloudflare's edge caches vendor bundles across deploys.
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          // three.js add-ons only the campus map imports stay in its lazy chunk, so three-vendor (landing) does not grow
          if (/three[\\/]examples[\\/]jsm[\\/](loaders[\\/](GLTFLoader|DRACOLoader)|controls[\\/](MapControls|OrbitControls)|environments[\\/]RoomEnvironment)\.js$/.test(id)) return
          if (id.includes('@react-three') || id.includes('postprocessing') || id.includes('/three/') || id.includes('\\three\\') || id.includes('three-stdlib')) return 'three-vendor'
          if (id.includes('gsap') || id.includes('lenis') || id.includes('@gsap')) return 'motion-vendor'
          if (id.includes('/react/') || id.includes('\\react\\') || id.includes('react-dom') || id.includes('zustand')) return 'react-vendor'
        },
      },
    },
  },
  // the project lives in a OneDrive folder: wait for writes to settle so the dev
  // server never transforms a half-synced file
  server: { watch: { awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 } } },
})
