import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server runs on 5173, the origin the API allows through CORS_ORIGIN.
// /api is proxied to the Nest API on port 3000, so the browser sees a single origin during development.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
