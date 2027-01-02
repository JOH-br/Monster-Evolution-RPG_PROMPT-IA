import { L, ativarTextos } from '../i18n';
/**
 * Superfícies de passo (fase 29). Dados puros: o desenho de cada superfície (impacto, grãos e
 * ressonância) e a superfície de cada bioma. Modelo inspirado na pesquisa de síntese de passos:
 * chão sólido = impacto + ressonância; chão agregado (neve, areia, grama) = nuvem de grãos.
 */

export type Surface = 'grama' | 'neve' | 'areia' | 'pedra' | 'madeira' | 'aguaRasa' | 'lama';
export const SURFACES: readonly Surface[] = ['grama', 'neve', 'areia', 'pedra', 'madeira', 'aguaRasa', 'lama'];

export interface SurfaceDef {
  nome: string;
  /** Impacto grave do pé (seno que cai). Frequência para peso 0 e para peso 1. */
  impacto: { freqLeve: number; freqPesado: number; ganho: number; dur: number } | null;
  /** Nuvem de grãos: quantos, em quanto tempo, filtro e faixa de frequência. */
  graos: {
    min: number;
    max: number;
    janela: number;
    filtro: 'bandpass' | 'highpass' | 'lowpass';
    freq: [number, number];
    q: number;
    ganho: number;
    dur: [number, number];
  } | null;
  /** Ressonância (madeira oca, estalo da pedra). */
  ressonancia: { freq: [number, number]; q: number; dur: number; ganho: number } | null;
  /** Bolhas (água e lama). */
  bolhas: { min: number; max: number; freq: [number, number]; subida: number; ganho: number } | null;
  /** Respingo ou esguicho (água e lama). */
  respingo: { freq: number; endFreq: number; q: number; dur: number; ganho: number } | null;
}

export const SURFACE_DEFS: Record<Surface, SurfaceDef> = {
  grama: {
    nome: L('mundo.footsteps.surfaceDefs.grama.nome'),
    impacto: { freqLeve: 140, freqPesado: 75, ganho: 0.14, dur: 0.07 },
    graos: { min: 6, max: 9, janela: 0.09, filtro: 'highpass', freq: [2500, 5000], q: 0.8, ganho: 0.07, dur: [0.01, 0.03] },
    ressonancia: null,
    bolhas: null,
    respingo: null,
  },
  neve: {
    nome: L('mundo.footsteps.surfaceDefs.neve.nome'),
    impacto: { freqLeve: 120, freqPesado: 65, ganho: 0.1, dur: 0.06 },
    // O "crec" da neve: muitos grãos médios, numa janela mais longa.
    graos: { min: 14, max: 20, janela: 0.14, filtro: 'bandpass', freq: [1200, 3000], q: 1.4, ganho: 0.11, dur: [0.006, 0.018] },
    ressonancia: null,
    bolhas: null,
    respingo: null,
  },
  areia: {
    nome: L('mundo.footsteps.surfaceDefs.areia.nome'),
    impacto: { freqLeve: 110, freqPesado: 60, ganho: 0.1, dur: 0.06 },
    graos: { min: 10, max: 14, janela: 0.11, filtro: 'lowpass', freq: [1200, 1800], q: 0.7, ganho: 0.08, dur: [0.02, 0.05] },
    ressonancia: null,
    bolhas: null,
    respingo: null,
  },
  pedra: {
    nome: L('mundo.footsteps.surfaceDefs.pedra.nome'),
    impacto: { freqLeve: 160, freqPesado: 85, ganho: 0.16, dur: 0.05 },
    graos: { min: 1, max: 3, janela: 0.04, filtro: 'bandpass', freq: [3000, 6000], q: 2, ganho: 0.08, dur: [0.005, 0.012] },
    ressonancia: { freq: [2200, 3200], q: 6, dur: 0.03, ganho: 0.08 },
    bolhas: null,
    respingo: null,
  },
  madeira: {
    nome: L('mundo.footsteps.surfaceDefs.madeira.nome'),
    impacto: { freqLeve: 150, freqPesado: 80, ganho: 0.12, dur: 0.06 },
    graos: { min: 1, max: 2, janela: 0.02, filtro: 'bandpass', freq: [1500, 2500], q: 1.5, ganho: 0.05, dur: [0.005, 0.01] },
    // Oco: passa-banda estreito no grave médio.
    ressonancia: { freq: [180, 260], q: 7, dur: 0.14, ganho: 0.22 },
    bolhas: null,
    respingo: null,
  },
  aguaRasa: {
    nome: L('mundo.footsteps.surfaceDefs.aguaRasa.nome'),
    impacto: null,
    graos: null,
    ressonancia: null,
    bolhas: { min: 2, max: 3, freq: [400, 900], subida: 1.8, ganho: 0.07 },
    respingo: { freq: 900, endFreq: 2000, q: 0.9, dur: 0.18, ganho: 0.16 },
  },
  lama: {
    nome: L('mundo.footsteps.surfaceDefs.lama.nome'),
    impacto: { freqLeve: 100, freqPesado: 55, ganho: 0.1, dur: 0.08 },
    graos: null,
    ressonancia: null,
    bolhas: { min: 2, max: 4, freq: [120, 260], subida: 1.6, ganho: 0.08 },
    // Esguicho: passa-baixas que fecha (a lama "chupa" o pé).
    respingo: { freq: 1400, endFreq: 300, q: 1.2, dur: 0.16, ganho: 0.12 },
  },
};

/** Superfície padrão de cada paisagem. */
export const BIOME_SURFACE: Record<string, Surface> = {
  verdejante: 'grama',
  gelido: 'neve',
  brasa: 'areia',
  pantano: 'lama',
  planalto: 'grama',
  caverna: 'pedra',
  aldeia: 'grama',
};

/** Altura (m) a partir da qual o planalto vira pedra. */
export const PLANALTO_ROCK_HEIGHT = 14;
/** Água até esta profundidade (m) é passo em água rasa; mais funda é nado (sem passo). */
export const SHALLOW_WATER = 0.6;

export interface SurfaceQuery {
  /** Id do bioma ou da paisagem (aceita os ids novos da fase 31, com ou sem acento). */
  bioma: string;
  /** Profundidade da água no pé (m); 0 ou ausente = seco. */
  profundidadeAgua?: number;
  /** Piso de construção sob o pé (casa, ponte, Toca). */
  piso?: 'madeira' | 'pedra' | null;
  /** Altura do chão (m), para o planalto rochoso. */
  altura?: number;
  /** Dentro de caverna ou masmorra. */
  subterraneo?: boolean;
}

const stripAccents = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * A superfície sob o pé, na ordem: água rasa, piso construído, subterrâneo, planalto alto,
 * bioma. Devolve null se a água for funda (o monstro nada, não pisa).
 */
export function superficieDe(q: SurfaceQuery): Surface | null {
  const agua = q.profundidadeAgua ?? 0;
  if (agua > SHALLOW_WATER) return null;
  if (agua > 0.02) return 'aguaRasa';
  if (q.piso) return q.piso;
  if (q.subterraneo) return 'pedra';
  const b = stripAccents(q.bioma);
  const key = b.startsWith('pant') ? 'pantano' : b.startsWith('planalt') ? 'planalto' : b;
  if (key === 'planalto' && (q.altura ?? 0) >= PLANALTO_ROCK_HEIGHT) return 'pedra';
  return BIOME_SURFACE[key] ?? 'grama';
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(SURFACES, SURFACE_DEFS, BIOME_SURFACE, PLANALTO_ROCK_HEIGHT, SHALLOW_WATER);
