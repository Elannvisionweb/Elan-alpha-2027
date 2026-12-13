import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1300,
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
