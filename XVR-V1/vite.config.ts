
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react()
  ],

  clearScreen: false,

  server: {
    host: '0.0.0.0',
    port: 8787,
    strictPort: true,

    headers: {
      'Cache-Control': 'no-store'
    },

    watch: {
      ignored: [
        '**/node_modules/**',
        '**/dist/**',
        '**/.wrangler/**',
        '**/.cloudflare/**'
      ]
    }
  },

  preview: {
    host: '0.0.0.0',
    port: 8787,
    strictPort: true,

    headers: {
      'Cache-Control': 'public, max-age=0, must-revalidate'
    }
  },

  resolve: {
    dedupe: [
      'react',
      'react-dom'
    ]
  },

  optimizeDeps: {
    include: [
      'react',
      'react-dom'
    ]
  },

  esbuild: {
    legalComments: 'none'
  },

  build: {
    target: 'es2022',

    outDir: 'dist',
    emptyOutDir: true,

    minify: 'esbuild',
    cssMinify: 'esbuild',

    sourcemap: false,
    reportCompressedSize: false,

    cssCodeSplit: true,
    assetsInlineLimit: 4096,

    modulePreload: {
      polyfill: true
    },

    chunkSizeWarningLimit: 700,

    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
        },

        entryFileNames: 'assets/js/[name]-[hash].js',
        chunkFileNames: 'assets/js/[name]-[hash].js',

        assetFileNames(assetInfo) {
          const name = assetInfo.name || '';

          if (name.endsWith('.css')) {
            return 'assets/css/[name]-[hash][extname]';
          }

          return 'assets/[name]-[hash][extname]';
        }
      }
    }
  }
});
