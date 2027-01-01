/**
 * Exporta as receitas canônicas das 5 bases (esqueleto, corpo e peças) para o Blender.
 * Roda o código TypeScript do jogo pelo Vite (ssrLoadModule), sem duplicar a receita em Python.
 *
 * Uso: node tools/pipeline/exportar_receitas.mjs [saida.json]
 * Padrão: assets/modelos/build/receitas.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const saida = resolve(raiz, process.argv[2] ?? 'assets/modelos/build/receitas.json');
const vite = await createServer({
  root: raiz,
  logLevel: 'error',
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const kit = await vite.ssrLoadModule('/src/render/glb/glbKit.ts');
  const dados = { versao: 1, estagio: kit.CANON_STAGE, bases: kit.allKits() };
  mkdirSync(dirname(saida), { recursive: true });
  writeFileSync(saida, JSON.stringify(dados));
  const n = Object.values(dados.bases)
    .map((b) => `${b.base}: ${b.bones.length} ossos`)
    .join(', ');
  console.log(`receitas: ${saida.replace(raiz, '.')} (${n})`);
} finally {
  await vite.close();
}
