/**
 * Aviso de versão nova (fase 39). Funciona sem rede: compara a versão que veio no pacote do jogo
 * (package.json, posta no build) com a última versão que este aparelho abriu. No .exe e no Android,
 * isso avisa quando o jogador instalou uma versão nova; no navegador, o service worker avisa antes
 * (botão "Atualizar"). Consultar um servidor para saber de versões novas fica para quando houver um
 * endereço próprio aprovado pelo dono: nenhum dado sai do aparelho.
 */
import type { KeyValueStore } from '../core/storage';

export const CHAVE_VERSAO_VISTA = 'mer.versao.vista';

/** -1, 0 ou 1, comparando "4.0.0", "4.1.0-beta"... (o sufixo depois do hífen é ignorado). */
export function compararVersoes(a: string, b: string): number {
  const pa = a
    .split('-')[0]
    .split('.')
    .map((x) => Number(x) || 0);
  const pb = b
    .split('-')[0]
    .split('.')
    .map((x) => Number(x) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

export type AvisoDeVersao = 'primeira' | 'igual' | 'nova' | 'antiga';

export function avisoDeVersao(atual: string, vista: string | null): AvisoDeVersao {
  if (!vista) return 'primeira';
  const c = compararVersoes(atual, vista);
  return c > 0 ? 'nova' : c < 0 ? 'antiga' : 'igual';
}

/** Lê e grava a versão vista. Devolve o aviso a mostrar. */
export function conferirVersao(store: KeyValueStore, atual: string): AvisoDeVersao {
  const aviso = avisoDeVersao(atual, store.get(CHAVE_VERSAO_VISTA));
  if (aviso !== 'igual') store.set(CHAVE_VERSAO_VISTA, atual);
  return aviso;
}
