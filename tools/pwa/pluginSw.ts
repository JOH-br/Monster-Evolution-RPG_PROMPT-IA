// Plugin do Vite (fase 39): gera o service worker do jogo no build, com a lista exata dos arquivos
// gerados e um cache versionado (versão do package.json + um resumo do conteúdo). Só roda no build.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';
import { montarServiceWorker } from './swModelo';

/** Páginas de teste e de aprovação de arte: ficam fora do cache do jogo. */
const FORA = /^(gallery|sons|mundo|efeitos|voo|icon)\.html$/;

export function pluginServiceWorker(versao: string, publico = 'public'): Plugin {
  return {
    name: 'mer-service-worker',
    apply: 'build',
    // Depois do plugin de HTML do Vite: o index.html já está no pacote quando a lista é montada.
    enforce: 'post',
    generateBundle(_opcoes, bundle) {
      const arquivos = new Set<string>();
      for (const nome of Object.keys(bundle)) if (!FORA.test(nome) && !nome.endsWith('.map')) arquivos.add(nome);
      // Arquivos de public/ (ícones e modelos GLB) são copiados sem passar pelo bundle.
      const andar = (dir: string, rel = ''): void => {
        if (!fs.existsSync(dir)) return;
        for (const f of fs.readdirSync(dir)) {
          const abs = path.join(dir, f);
          const r = rel ? `${rel}/${f}` : f;
          if (fs.statSync(abs).isDirectory()) andar(abs, r);
          else if (f !== 'sw.js') arquivos.add(r);
        }
      };
      andar(path.resolve(publico));
      const lista = [...arquivos].sort();
      const resumo = createHash('sha256').update(lista.join('\n')).digest('hex').slice(0, 10);
      // O HTML do jogo entra pelo endereço "./" também (a primeira página que o navegador pede).
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: montarServiceWorker(`${versao}-${resumo}`, ['./', ...lista]) });
      this.emitFile({ type: 'asset', fileName: 'versao.json', source: `${JSON.stringify({ versao, cache: `${versao}-${resumo}` })}\n` });
    },
  };
}
