import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: true,
    port: 5173
  },
  build: {
    target: 'chrome100',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900
  },
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts']
  }
});
