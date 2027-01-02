import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rollupOptions: { input: { main: 'index.html', gallery: 'gallery.html', sons: 'sons.html', mundo: 'mundo.html', efeitos: 'efeitos.html', voo: 'voo.html' } } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
