import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const archiveLicense = readFileSync(new URL('./node_modules/fflate/LICENSE', import.meta.url), 'utf-8');

export default defineConfig({
  root: '.',
  base: './',
  publicDir: false,
  plugins: [{
    name: 'fflate-license',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'assets/fflate-LICENSE.txt', source: archiveLicense });
    },
  }],
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        assetFileNames: (asset) => asset.names.includes('LICENSE')
          ? 'assets/[name]-[hash].txt'
          : 'assets/[name]-[hash][extname]',
        manualChunks(id) {
          if (id.endsWith('/three/build/three.core.js')) return 'three-core';
          if (id.endsWith('/three/build/three.module.js')) return 'three-renderer';
        },
      },
    },
  },
});
