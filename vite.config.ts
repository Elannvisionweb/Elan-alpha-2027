import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // the three.js scene is a single lazy chunk (~350 kB gzip) fetched in parallel with the intro loader
  build: { chunkSizeWarningLimit: 1300 },
  // the project lives in a OneDrive folder: wait for writes to settle so the dev
  // server never transforms a half-synced file
  server: { watch: { awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 } } },
})
