import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The UI is served from /ui/ on the same domain as the PHP API (/api/v1).
export default defineConfig({
  base: '/ui/',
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
});
