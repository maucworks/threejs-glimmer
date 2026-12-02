import { defineConfig } from 'vite'

// Separate build for the GitHub Pages demo site.
// Library publishing uses vite.config.mjs; this only builds demo/.
export default defineConfig({
  root: 'demo',
  base: '/threejs-glimmer/',
  publicDir: 'public',
  build: {
    outDir: '../dist-pages',
    emptyOutDir: true,
  },
})
