
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],

  server: {
    host: '0.0.0.0',
    port: 8787,
    strictPort: true
  },

  preview: {
    host: '0.0.0.0',
    port: 8787,
    strictPort: true
  },

  resolve: {
    dedupe: ['react', 'react-dom']
  },

  optimizeDeps: {
    include: ['react', 'react-dom']
  },

  build: {
    outDir: 'dist',
    emptyOutDir: true,

    target: 'es2022',
    minify: 'esbuild',
    cssMinify: 'esbuild',

    sourcemap: false,
    reportCompressedSize: false,

    cssCodeSplit: true,
    assetsInlineLimit: 4096,

    modulePreload: {
      polyfill: true
    },

    chunkSizeWarningLimit: 700
  }
});
