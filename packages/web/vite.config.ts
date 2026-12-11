/// <reference types="vitest" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, allowedHosts: ['5173-isfmdrgkc5xnf31he54ze-75b847f3.us5.manus.computer'], proxy: { '/api': 'http://localhost:8787', '/og': 'http://localhost:8787', '/ws': { target: 'ws://localhost:8787', ws: true } } },
  build: { outDir: 'dist', sourcemap: false },
  test: { environment: 'jsdom', setupFiles: ['./test/setup.ts'], globals: true },
});
