import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { vendorChunkOutput } from './vite.chunking.ts';

// Local-only new-hand exhibition. Old website and sample candidate builds stay intact.
export default defineConfig({
  plugins: [react()],
  publicDir: 'public',
  server: { host: '127.0.0.1', port: 3528, strictPort: true, watch: { ignored: ['**/._*'] } },
  build: {
    outDir: 'exhibition-dist',
    copyPublicDir: false,
    rolldownOptions: {
      input: { exhibition: resolve('exhibition/index.html') },
      output: vendorChunkOutput,
    },
    commonjsOptions: { include: [/vendor\/cubejs/, /node_modules/] },
  },
  optimizeDeps: { include: ['cubejs'] },
});
