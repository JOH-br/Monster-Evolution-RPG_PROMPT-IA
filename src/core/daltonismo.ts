/**
 * Modos para daltonismo (fase 39). Puro: sem DOM e sem three.
 *
 * Cada modo tem uma paleta para as cores que carregam sentido no jogo: barras de status, avisos
 * (bom, ruim, alerta), os três avisos de golpe dos chefes (aparável, esquivável, área), as marcas
 * de elemento e as marcas do mapa. A interface lê as cores por variáveis CSS (`--cor-vida`...), e os
 * efeitos 3D passam pela `trocarCor` (a mesma cor do modo normal vira a do modo escolhido).
 *
 * Para conferir, o teste simula como cada tipo de daltonismo enxerga a paleta (matrizes do modelo
 * fisiológico publicado na IEEE TVCG em 2009, severidade 1.0, aplicadas em RGB linear) e mede:
 * - contraste WCAG 2.x de cada cor contra o fundo dos painéis (mínimo 3:1, o de elementos gráficos);
 * - diferença de cor (ΔE em CIELAB) entre as cores de um mesmo grupo, já simuladas.
 */

export type ModoDaltonismo = 'nenhum' | 'protanopia' | 'deuteranopia' | 'tritanopia';
export const MODOS_DALTONISMO: readonly ModoDaltonismo[] = ['nenhum', 'protanopia', 'deuteranopia', 'tritanopia'];

export type CorSemantica =
  | 'vida'
  | 'xp'
  | 'fome'
  | 'sede'
  | 'energia'
  | 'folego'
  | 'bom'
  | 'ruim'
  | 'alerta'
  | 'aparavel'
  | 'esquivavel'
  | 'area'
  | 'fogo'
  | 'agua'
  | 'vento'
  | 'terra'
  | 'luz'
  | 'sombra'
  | 'mapaJogador'
  | 'mapaAlvo'
  | 'mapaChefe'
  | 'chefe';

export const CORES_SEMANTICAS: readonly CorSemantica[] = [
  'vida',
  'xp',
  'fome',
  'sede',
  'energia',
  'folego',
  'bom',
  'ruim',
  'alerta',
  'aparavel',
  'esquivavel',
  'area',
  'fogo',
  'agua',
  'vento',
  'terra',
  'luz',
  'sombra',
  'mapaJogador',
  'mapaAlvo',
  'mapaChefe',
  'chefe',
];

type Paleta = Record<CorSemantica, string>;

/** Fundo dos painéis e do HUD (o mais claro deles, o pior caso para contraste). */
export const FUNDO_PAINEL = '#1a2233';

/** As cores de sempre (modo normal): as mesmas que o jogo já usava. */
const NORMAL: Paleta = {
  vida: '#ff6b5e',
  xp: '#e8bf4a',
  fome: '#f0913a',
  sede: '#4aa3ee',
  energia: '#9a82ff',
  folego: '#5fd3c4',
  bom: '#9be27a',
  ruim: '#ff5b5b',
  alerta: '#ffb347',
  aparavel: '#ffd23a',
  esquivavel: '#ff3b30',
  area: '#ff8a1f',
  fogo: '#ff8a4c',
  agua: '#5fb8ff',
  vento: '#9be8d0',
  terra: '#c9a26b',
  luz: '#ffe27a',
  sombra: '#a98bff',
  mapaJogador: '#7fd1c7',
  mapaAlvo: '#ffb347',
  mapaChefe: '#ff8a7a',
  chefe: '#d0479a',
};

/**
 * Protanopia e deuteranopia (o vermelho e o verde se confundem): o sentido passa para o eixo azul ×
 * amarelo e para a claridade. Vida em laranja claro, perigo em magenta escuro contra amarelo, azul
 * forte para o esquivável e branco-azulado para a área.
 */
const PROTAN: Paleta = {
  vida: '#ffb000',
  xp: '#fff3a0',
  fome: '#c98a3a',
  sede: '#3d8bff',
  energia: '#b89cff',
  folego: '#8fd8ff',
  bom: '#64b5ff',
  ruim: '#ff9f1c',
  alerta: '#fff08a',
  aparavel: '#ffe14d',
  esquivavel: '#5a8cff',
  area: '#f0f0f0',
  fogo: '#ffa640',
  agua: '#3d8bff',
  vento: '#c8f0ff',
  terra: '#a8926e',
  luz: '#fff6c8',
  sombra: '#d4c2ff',
  mapaJogador: '#64b5ff',
  mapaAlvo: '#ffe14d',
  mapaChefe: '#ff9f1c',
  chefe: '#ffb000',
};

const DEUTAN: Paleta = {
  ...PROTAN,
  vida: '#ffa600',
  ruim: '#ff8c1a',
  fogo: '#ff9a2e',
  mapaAlvo: '#fff5b0',
  mapaChefe: '#ff8c1a',
};

/**
 * Tritanopia (o azul e o amarelo se confundem): o sentido fica no eixo vermelho × verde-azulado e na
 * claridade. Perigo em vermelho, aparável em rosa claro, área em ciano.
 */
const TRITAN: Paleta = {
  vida: '#ff4d6d',
  xp: '#ffd6e0',
  fome: '#ff9a8a',
  sede: '#35c4c4',
  energia: '#c98bd8',
  folego: '#a0e6e0',
  bom: '#2ed2b0',
  ruim: '#ff4d6d',
  alerta: '#ffc2cc',
  aparavel: '#ffd6e0',
  esquivavel: '#ff2e52',
  area: '#1fd1d1',
  fogo: '#ff5a5a',
  agua: '#2ec4c4',
  vento: '#c0fff4',
  terra: '#b0806a',
  luz: '#fff0f0',
  sombra: '#9f8fff',
  mapaJogador: '#2ed2b0',
  mapaAlvo: '#ffd6e0',
  mapaChefe: '#ff4d6d',
  chefe: '#ff4d6d',
};

export const PALETAS: Record<ModoDaltonismo, Paleta> = { nenhum: NORMAL, protanopia: PROTAN, deuteranopia: DEUTAN, tritanopia: TRITAN };

/** Grupos de cores que o jogador precisa separar de olho, e a diferença mínima (ΔE CIELAB). */
export const GRUPOS_DE_COR: ReadonlyArray<{ id: string; cores: readonly CorSemantica[]; minimo: number }> = [
  { id: 'barras', cores: ['vida', 'fome', 'sede', 'energia'], minimo: 15 },
  { id: 'avisos', cores: ['bom', 'ruim', 'alerta'], minimo: 20 },
  { id: 'golpes', cores: ['aparavel', 'esquivavel', 'area'], minimo: 20 },
  { id: 'elementos', cores: ['fogo', 'agua', 'terra', 'sombra'], minimo: 15 },
  { id: 'elementosClaros', cores: ['vento', 'luz'], minimo: 6 },
  { id: 'mapa', cores: ['mapaJogador', 'mapaAlvo', 'mapaChefe'], minimo: 20 },
];

/** Contraste mínimo de cada cor contra o fundo (WCAG 2.x, elementos gráficos). */
export const CONTRASTE_MINIMO = 3;

// ---------- Cor ----------

export type Rgb = [number, number, number];

export function hexParaRgb(hex: string): Rgb {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbParaHex = (c: Rgb): string =>
  `#${c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
export const numeroParaHex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
export const hexParaNumero = (hex: string): number => parseInt(hex.replace('#', ''), 16);

const paraLinear = (v: number): number => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const paraSrgb = (v: number): number => {
  const c = Math.min(1, Math.max(0, v));
  return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
};

/** Matrizes de simulação (severidade 1.0), em RGB linear. */
const MATRIZES: Record<Exclude<ModoDaltonismo, 'nenhum'>, readonly number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

/** Como alguém com esse tipo de daltonismo vê a cor. */
export function simular(hex: string, tipo: ModoDaltonismo): string {
  if (tipo === 'nenhum') return hex;
  const m = MATRIZES[tipo];
  const [r, g, b] = hexParaRgb(hex).map(paraLinear) as Rgb;
  return rgbParaHex([paraSrgb(m[0] * r + m[1] * g + m[2] * b), paraSrgb(m[3] * r + m[4] * g + m[5] * b), paraSrgb(m[6] * r + m[7] * g + m[8] * b)]);
}

/** Luminância relativa (WCAG). */
export function luminancia(hex: string): number {
  const [r, g, b] = hexParaRgb(hex).map(paraLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste WCAG (1 a 21). */
export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** CIELAB (D65). */
export function lab(hex: string): Rgb {
  const [r, g, b] = hexParaRgb(hex).map(paraLinear) as Rgb;
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** Diferença de cor ΔE (CIE76). */
export function deltaE(a: string, b: string): number {
  const p = lab(a);
  const q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** Cor do modo, por sentido. */
export const corDoModo = (modo: ModoDaltonismo, cor: CorSemantica): string => PALETAS[modo][cor];

/** Variáveis CSS do modo (`--cor-vida: #...`). */
export function variaveisCss(modo: ModoDaltonismo): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of CORES_SEMANTICAS) out[`--cor-${c.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`] = PALETAS[modo][c];
  return out;
}

// ---------- Troca de cor nos efeitos 3D ----------

let modoAtual: ModoDaltonismo = 'nenhum';
/** Cor (número) do modo normal -> cor do modo atual. Inclui as cores antigas dos efeitos e avisos. */
let troca = new Map<number, number>();

/** Cores que o jogo usa hoje fora da paleta (efeitos 3D e avisos de golpe), com o sentido delas. */
export const CORES_ANTIGAS: ReadonlyArray<[number, CorSemantica]> = [
  [0xffd23a, 'aparavel'],
  [0xff3b30, 'esquivavel'],
  [0xff8a1f, 'area'],
  [0xff8a4c, 'fogo'],
  [0x5fb8ff, 'agua'],
  [0x9be8d0, 'vento'],
  [0xc9a26b, 'terra'],
  [0xffe27a, 'luz'],
  [0xa98bff, 'sombra'],
  [0xff6a2a, 'fogo'],
  [0x3aa0ff, 'agua'],
  [0x9fe8ff, 'vento'],
  [0xc29a5a, 'terra'],
  [0xfff2a0, 'luz'],
  [0x8a5ad8, 'sombra'],
];

export function usarModoDaltonismo(modo: ModoDaltonismo): void {
  modoAtual = modo;
  troca = new Map();
  if (modo === 'nenhum') return;
  for (const [antiga, sentido] of CORES_ANTIGAS) troca.set(antiga, hexParaNumero(PALETAS[modo][sentido]));
}
export const modoDaltonismoAtual = (): ModoDaltonismo => modoAtual;

/** Efeitos 3D: a cor de sentido vira a do modo atual; as outras passam iguais. */
export const trocarCor = (cor: number): number => troca.get(cor) ?? cor;

/** Cor CSS de uma cor de sentido no modo atual. */
export const corAtual = (cor: CorSemantica): string => PALETAS[modoAtual][cor];
