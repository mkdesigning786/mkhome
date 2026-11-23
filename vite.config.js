import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Keep Vite development under /ui/, while production is served from the domain root.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/' : '/ui/',
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api/v1': {
        target: 'https://iot.mkdesigning.in',
        changeOrigin: true,
      },
    },
  },
  build: { outDir: '../ui-dist', emptyOutDir: true },
}));
