import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from https://<user>.github.io/synopsify/
export default defineConfig({
  base: '/synopsify/',
  plugins: [react()],
  // ExcelJS (~0.9 MB) is loaded only when the user exports.
  build: { chunkSizeWarningLimit: 1000 },
  // workers are ES modules: the manuscript reader loads its engine on demand
  worker: { format: 'es' },
});
