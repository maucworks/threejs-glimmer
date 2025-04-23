
import { defineConfig } from 'vite';
export default defineConfig({
  build: {
    outDir: 'dist/vite',
    lib: {
      entry: './src/index.ts',
      name: 'Glimmer',
      fileName: 'glimmer',
      formats: ['es', 'umd']
    },
    rollupOptions: {
      external: ['three'],
      output: {
        globals: {
          three: 'THREE'
        }
      }
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        // You can include global SCSS files here, for example:
        // additionalData: `@import "./src/styles/variables.scss";`
      },
    },
  },

});
