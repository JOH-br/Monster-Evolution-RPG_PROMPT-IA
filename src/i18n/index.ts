import { IDIOMA_PADRAO, idiomaCarregado, registrarIdioma, usarIdioma, type Arquivo, type Idioma } from './i18n';

export * from './i18n';

/**
 * Carga dos arquivos de tradução. O pt-BR entra no pacote principal (é o recuo de toda chave);
 * inglês e espanhol viram pedaços separados, baixados só quando o idioma é escolhido. Depois da
 * primeira visita o service worker guarda os três (jogo sem rede).
 */
const PT = import.meta.glob<Arquivo>('./pt-BR/*.json', { eager: true, import: 'default' });
const OUTROS: Record<Exclude<Idioma, 'pt-BR'>, Record<string, () => Promise<Arquivo>>> = {
  en: import.meta.glob<Arquivo>('./en/*.json', { import: 'default' }),
  es: import.meta.glob<Arquivo>('./es/*.json', { import: 'default' }),
};

/** "./pt-BR/interface.json" -> "interface". */
const areaDe = (caminho: string): string => caminho.replace(/^.*\//, '').replace(/\.json$/, '');

const porArea = (mods: Record<string, Arquivo>): Record<string, Arquivo> => Object.fromEntries(Object.entries(mods).map(([k, v]) => [areaDe(k), v]));

registrarIdioma(IDIOMA_PADRAO, porArea(PT));

/** Baixa (uma vez) os arquivos de um idioma. */
export async function carregarIdioma(idioma: Idioma): Promise<void> {
  if (idiomaCarregado(idioma) || idioma === 'pt-BR') return;
  const lista = OUTROS[idioma];
  const pares = await Promise.all(Object.entries(lista).map(async ([k, f]) => [areaDe(k), await f()] as const));
  registrarIdioma(idioma, Object.fromEntries(pares));
}

/** Carrega e passa a usar um idioma; ajusta o `lang` da página (leitores de tela e hifenização). */
export async function definirIdioma(idioma: Idioma): Promise<void> {
  await carregarIdioma(idioma);
  usarIdioma(idioma);
  if (typeof document !== 'undefined') document.documentElement.lang = idioma;
}

/** Os três idiomas carregados (testes). */
export async function carregarTodos(): Promise<void> {
  await Promise.all((['en', 'es'] as const).map((i) => carregarIdioma(i)));
}
