
import { defineConfig } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

export default defineConfig({
  plugins: [
    viteStaticCopy({
      targets: [
        {
          src: 'assets/fonts/Inter/*',
          dest: 'assets/fonts/Inter'
        }
      ]
    })
  ],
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
        },
        assetFileNames: (assetInfo) => {
          // Place fonts in assets/fonts directory
          if (assetInfo.name && /\.(woff2?|ttf|otf|eot)$/.test(assetInfo.name)) {
            return 'assets/fonts/Inter/[name][extname]';
          }
          // Default for other assets (CSS, etc.)
          return 'assets/[name][extname]';
        },
      }
    },
    assetsInlineLimit: 0, // Don't inline assets, keep fonts as separate files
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
