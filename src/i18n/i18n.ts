/**
 * Idiomas (fase 39): português do Brasil, inglês e espanhol.
 *
 * Todo texto visível mora nos arquivos `src/i18n/<idioma>/<area>.json`. O código só guarda chaves:
 *
 * - `t('interface.pausa.continuar')` devolve o texto no idioma atual. Serve para o que é montado na
 *   hora (telas que se redesenham, avisos, HUD). Parâmetros entram por nome: `t('k', { nome })` com
 *   `{nome}` no texto. Números viram texto no formato do idioma (1.234 / 1,234).
 * - Plural: a folha vira um objeto com as formas do CLDR (`one`, `other`, e `many` no espanhol) e a
 *   contagem vai em `n`: `t('k', { n: 3 })`.
 * - `L('k')` é a versão "preguiçosa", para textos criados uma vez só: tabelas de dados (nomes de
 *   itens, conquistas, falas) e elementos montados no construtor das telas. Devolve uma marca; no fim
 *   do módulo, `ativarTextos(...)` troca cada marca por um getter que lê o idioma atual. Assim os
 *   dados continuam com o mesmo formato (`ITEMS.erva.name` é um texto) e a troca de idioma vale na
 *   hora, sem recarregar. Numa tela, `el()` transforma a marca num texto vivo, atualizado na troca.
 *
 * Regra de arquitetura: este arquivo não importa `three` nem o DOM (o DOM vivo fica em `ui/dom.ts`).
 */

export type Idioma = 'pt-BR' | 'en' | 'es';
export const IDIOMAS: readonly Idioma[] = ['pt-BR', 'en', 'es'];
export const IDIOMA_PADRAO: Idioma = 'pt-BR';
/** Nome de cada idioma nele mesmo (não se traduz: quem não lê português precisa achar "English"). */
export const NOME_DO_IDIOMA: Record<Idioma, string> = { 'pt-BR': 'Português (Brasil)', en: 'English', es: 'Español' };
export const isIdioma = (v: unknown): v is Idioma => typeof v === 'string' && (IDIOMAS as readonly string[]).includes(v);

/** Formas de plural do CLDR. */
const FORMAS = ['zero', 'one', 'two', 'few', 'many', 'other'] as const;
type Forma = (typeof FORMAS)[number];
export type Plural = Partial<Record<Forma, string>> & { other: string };
type Folha = string | Plural;
export type Parametros = Record<string, string | number | null | undefined>;

/** Um arquivo de tradução: objetos aninhados, folhas de texto ou de plural. */
export type Arquivo = { [k: string]: string | Arquivo };

/** Caractere invisível que abre uma marca de `L()`. Se vazar para a tela, aparece só a chave. */
export const MARCA = '\u2063';

const tabelas = new Map<Idioma, Map<string, Folha>>();
let atual: Idioma = IDIOMA_PADRAO;
const ouvintes = new Set<(idioma: Idioma) => void>();
const faltando = new Set<string>();

const ehPlural = (v: unknown): v is Plural =>
  typeof v === 'object' && v !== null && 'other' in v && Object.keys(v).every((k) => (FORMAS as readonly string[]).includes(k));

/** Achata um arquivo (`{ a: { b: 'x' } }`) em chaves com ponto (`area.a.b`). */
export function achatar(area: string, arq: Arquivo, saida = new Map<string, Folha>()): Map<string, Folha> {
  const andar = (prefixo: string, no: string | Arquivo): void => {
    if (typeof no === 'string' || ehPlural(no)) {
      saida.set(prefixo, no as Folha);
      return;
    }
    for (const [k, v] of Object.entries(no)) andar(`${prefixo}.${k}`, v);
  };
  andar(area, arq);
  return saida;
}

/** Registra os arquivos de um idioma (área -> conteúdo). Substitui o que havia. */
export function registrarIdioma(idioma: Idioma, arquivos: Record<string, Arquivo>): void {
  const mapa = new Map<string, Folha>();
  for (const [area, arq] of Object.entries(arquivos)) achatar(area, arq, mapa);
  tabelas.set(idioma, mapa);
}

export const idiomaAtual = (): Idioma => atual;
export const idiomaCarregado = (idioma: Idioma): boolean => tabelas.has(idioma);
/** Todas as chaves de um idioma carregado (para os testes de paridade). */
export const chavesDe = (idioma: Idioma): Map<string, Folha> => tabelas.get(idioma) ?? new Map();

/** Troca o idioma (que já precisa estar registrado) e avisa quem ouve. */
export function usarIdioma(idioma: Idioma): void {
  if (!tabelas.has(idioma)) throw new Error(`idioma não carregado: ${idioma}`);
  if (idioma === atual) return;
  atual = idioma;
  pluralCache = null;
  numeroCache = null;
  for (const f of [...ouvintes]) f(idioma);
}

/** Ouve a troca de idioma. Devolve a função que para de ouvir. */
export function aoTrocarIdioma(f: (idioma: Idioma) => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

/**
 * Idioma do sistema, para a primeira vez: o primeiro da lista do navegador que o jogo tem.
 * "pt-PT" e qualquer "pt" ficam com pt-BR; "es-MX" com es; "en-GB" com en. Sem nenhum, pt-BR.
 */
export function idiomaDoSistema(preferidos: readonly string[] | undefined): Idioma {
  for (const p of preferidos ?? []) {
    const base = p.toLowerCase().split(/[-_]/)[0];
    if (base === 'pt') return 'pt-BR';
    if (base === 'en') return 'en';
    if (base === 'es') return 'es';
  }
  return IDIOMA_PADRAO;
}

let pluralCache: Intl.PluralRules | null = null;
let numeroCache: { inteiro: Intl.NumberFormat; decimal: Intl.NumberFormat } | null = null;

function formaDe(n: number): Forma {
  pluralCache ??= new Intl.PluralRules(atual);
  return pluralCache.select(n) as Forma;
}

/** Número no formato do idioma: 1.234,5 (pt, es) ou 1,234.5 (en). Até 2 casas decimais. */
export function fmtNum(n: number, opcoes?: Intl.NumberFormatOptions): string {
  if (opcoes) return new Intl.NumberFormat(atual, opcoes).format(n);
  numeroCache ??= {
    inteiro: new Intl.NumberFormat(atual, { maximumFractionDigits: 0 }),
    decimal: new Intl.NumberFormat(atual, { maximumFractionDigits: 2 }),
  };
  return (Number.isInteger(n) ? numeroCache.inteiro : numeroCache.decimal).format(n);
}

/** Lista com "e" no fim, no jeito do idioma: "a, b e c" / "a, b and c" / "a, b y c". */
export function fmtLista(itens: readonly string[]): string {
  if (itens.length < 2) return itens[0] ?? '';
  try {
    return new Intl.ListFormat(atual, { style: 'long', type: 'conjunction' }).format(itens);
  } catch {
    return `${itens.slice(0, -1).join(', ')} & ${itens[itens.length - 1]}`;
  }
}

/** Lista com "ou" no fim: "a, b ou c" / "a, b or c" / "a, b o c". */
export function fmtListaOu(itens: readonly string[]): string {
  if (itens.length < 2) return itens[0] ?? '';
  try {
    return new Intl.ListFormat(atual, { style: 'long', type: 'disjunction' }).format(itens);
  } catch {
    return itens.join(' / ');
  }
}

function procurar(chave: string): Folha | undefined {
  return tabelas.get(atual)?.get(chave) ?? tabelas.get(IDIOMA_PADRAO)?.get(chave);
}

function interpolar(texto: string, params?: Parametros): string {
  if (!params || !texto.includes('{')) return texto;
  return texto.replace(/\{(\w+)\}/g, (inteiro, nome: string) => {
    if (!(nome in params)) return inteiro;
    const v = params[nome];
    if (v === undefined || v === null) return '';
    return typeof v === 'number' ? fmtNum(v) : v;
  });
}

/** O texto de uma chave no idioma atual (com recuo para o pt-BR e, por fim, a própria chave). */
export function t(chave: string, params?: Parametros): string {
  const folha = procurar(chave);
  if (folha === undefined) {
    if (!faltando.has(chave)) {
      faltando.add(chave);
      if (tabelas.size > 0) console.warn(`[i18n] chave sem texto: ${chave}`);
    }
    return chave;
  }
  if (typeof folha === 'string') return interpolar(folha, params);
  const n = Number(params?.n ?? 0);
  return interpolar(folha[formaDe(n)] ?? folha.other, params);
}

/** Diz se a chave existe (no idioma atual ou no pt-BR). */
export const temChave = (chave: string): boolean => procurar(chave) !== undefined;

/** Marca preguiçosa: vira texto vivo em `ativarTextos` (dados) ou em `el()` (telas). */
export const L = (chave: string): string => MARCA + chave;
export const ehMarca = (v: unknown): v is string => typeof v === 'string' && v.charCodeAt(0) === 0x2063;
/** Se for uma marca, o texto dela no idioma atual; senão, o próprio valor. */
export const resolver = (v: string): string => (ehMarca(v) ? t(v.slice(1)) : v);

const ehObjetoSimples = (v: unknown): v is Record<string, unknown> => {
  if (typeof v !== 'object' || v === null) return false;
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null || Array.isArray(v);
};

/**
 * Troca, em profundidade, cada marca de `L()` por um getter que devolve o texto no idioma atual.
 * Anda só por objetos simples e listas (não entra em classes). Roda no fim de cada módulo de dados.
 */
export function ativarTextos(...raizes: unknown[]): void {
  const vistos = new WeakSet<object>();
  const andar = (no: unknown): void => {
    if (!ehObjetoSimples(no) || vistos.has(no)) return;
    vistos.add(no);
    const congelado = Object.isFrozen(no);
    for (const k of Object.keys(no)) {
      const d = Object.getOwnPropertyDescriptor(no, k);
      if (!d || !('value' in d)) continue;
      const v = d.value as unknown;
      if (ehMarca(v)) {
        if (congelado) throw new Error(`ativarTextos: objeto congelado com texto (${v.slice(1)})`);
        const chave = v.slice(1);
        Object.defineProperty(no, k, { get: () => t(chave), enumerable: true, configurable: true });
      } else andar(v);
    }
  };
  for (const r of raizes) andar(r);
}

/**
 * Como `{ ...origem, ...extra }`, mas os textos vivos (getters de `ativarTextos`) continuam vivos na
 * cópia: o espalhar comum leria o texto uma vez só, no idioma da hora do carregamento.
 */
export function comTextos<T extends object, U extends object>(origem: T, extra: U): Omit<T, keyof U> & U {
  const copia = Object.defineProperties({}, Object.getOwnPropertyDescriptors(origem));
  return Object.defineProperties(copia, Object.getOwnPropertyDescriptors(extra)) as Omit<T, keyof U> & U;
}

/** Procura marcas que ficaram sem ativar (teste: nenhuma pode chegar à tela). */
export function marcasSoltas(raiz: unknown, caminho = '', vistos = new WeakSet<object>()): string[] {
  if (ehMarca(raiz)) return [caminho];
  if (typeof raiz !== 'object' || raiz === null || vistos.has(raiz)) return [];
  vistos.add(raiz);
  const out: string[] = [];
  if (raiz instanceof Map) {
    for (const [k, v] of raiz) out.push(...marcasSoltas(v, `${caminho}[${String(k)}]`, vistos));
    return out;
  }
  if (!ehObjetoSimples(raiz)) return out;
  for (const k of Object.keys(raiz)) {
    const d = Object.getOwnPropertyDescriptor(raiz, k);
    if (d && 'value' in d) out.push(...marcasSoltas(d.value, `${caminho}.${k}`, vistos));
  }
  return out;
}

/** Chaves pedidas que não existem (teste e depuração). */
export const chavesFaltando = (): string[] => [...faltando];
