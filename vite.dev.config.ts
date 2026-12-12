import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const adminTarget = process.env['ADMIN_BFF_URL'] ?? 'http://localhost:3002';
const authTarget = process.env['AUTH_BFF_URL'] ?? 'http://localhost:3001';

/** App de desarrollo standalone: monta el módulo en un host mínimo y proxea `/api/admin` al admin-bff. */
export default defineConfig({
  root: resolve(import.meta.dirname, 'dev'),
  plugins: [react(), tailwindcss()],
  define: { __ADMIN_WEB_VERSION__: JSON.stringify('0.0.0-dev') },
  server: {
    port: 5173,
    proxy: {
      '/api/admin': { target: adminTarget, changeOrigin: false, xfwd: true },
      '/api/auth': { target: authTarget, changeOrigin: false, xfwd: true },
    },
  },
});
