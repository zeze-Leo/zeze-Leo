import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const archiveLicense = readFileSync(new URL('./node_modules/fflate/LICENSE', import.meta.url), 'utf-8');

export default defineConfig({
  root: '.',
  base: './',
  publicDir: false,
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        banner: `/*! fflate\n${archiveLicense.trim()}\n*/`,
      },
    },
  },
});
