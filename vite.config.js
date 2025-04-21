
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    outDir: 'dist', // Output directory for the build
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
