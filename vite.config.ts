import fs from 'node:fs';
import { defineConfig } from 'vitest/config';
import { pluginServiceWorker } from './tools/pwa/pluginSw';

// Fase 39: a versão do pacote entra no jogo (aviso de versão nova) e no nome do cache do service worker.
const VERSAO: string = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

export default defineConfig({
  base: './',
  define: { __VERSAO__: JSON.stringify(VERSAO) },
  plugins: [pluginServiceWorker(VERSAO)],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: { input: { main: 'index.html', gallery: 'gallery.html', sons: 'sons.html', mundo: 'mundo.html', efeitos: 'efeitos.html', voo: 'voo.html' } },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
