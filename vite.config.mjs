import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  build: { license: { fileName: 'third-party-licenses.md' } },
  server: { proxy: { '/api': 'http://127.0.0.1:4317' } },
});
