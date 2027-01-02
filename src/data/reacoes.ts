/**
 * Reações entre elementos (fase 32, §14). Todo golpe com elemento deixa uma marca no alvo; um golpe de outro
 * elemento consome a marca e dispara a reação do par. Seis elementos dão 15 pares, todos aqui.
 * Só dados: a regra fica em systems/reacoes.
 */
import type { ElementId } from './elements';
import type { SpellEffect } from './spells';

import { L, ativarTextos } from '../i18n';
export type ReacaoId =
  | 'vapor'
  | 'labareda'
  | 'brasa'
  | 'clarao'
  | 'fogoFatuo'
  | 'tempestade'
  | 'lama'
  | 'prisma'
  | 'mareNegra'
  | 'tempestadeDeAreia'
  | 'relampago'
  | 'uivo'
  | 'cristal'
  | 'areiaMovedica'
  | 'eclipse';

/** Um estado que a reação põe: no alvo (raio 0) ou em todos a até `raio` metros. */
export interface EstadoReacao {
  efeito: SpellEffect;
  pilhas: number;
  raio: number;
}

export type CampoId = 'brasas' | 'lama';

export interface ReacaoDef {
  id: ReacaoId;
  nome: string;
  par: readonly [ElementId, ElementId];
  /** Dano do golpe que disparou, multiplicado. */
  mult: number;
  /** Texto curto para o diário e para o balão. */
  texto: string;
  estados: EstadoReacao[];
  /** Acerta também os vizinhos com esta fração do dano. */
  area?: { raio: number; fracao: number };
  /** Deixa um campo no chão. */
  campo?: { id: CampoId; raio: number; ms: number };
  /** Puxa os vizinhos até o alvo / empurra para longe, em metros de raio. */
  puxa?: number;
  empurra?: number;
  /** Postura que tira do alvo. */
  postura?: number;
  /** Cura quem disparou, em fração do dano. */
  curaAtacante?: number;
  /** Tira todas as marcas em volta (raio). */
  limpaMarcas?: number;
  /** Dissipa névoa (chefe do pântano). */
  dissipa?: boolean;
  /** Cor do efeito (hex), para EFEITOS. */
  cor: number;
}

/** Quanto tempo a marca fica no alvo. */
export const MARCA_MS = 4000;

const r = (d: ReacaoDef): ReacaoDef => d;

export const REACOES: Record<ReacaoId, ReacaoDef> = {
  vapor: r({
    id: 'vapor',
    nome: L('combate.reacoes.vapor.nome'),
    par: ['fogo', 'agua'],
    mult: 1.6,
    texto: L('combate.reacoes.vapor.texto'),
    estados: [{ efeito: 'cegar', pilhas: 1, raio: 2.5 }],
    cor: 0xdfe8ee,
  }),
  labareda: r({
    id: 'labareda',
    nome: L('combate.reacoes.labareda.nome'),
    par: ['fogo', 'vento'],
    mult: 1.3,
    texto: L('combate.reacoes.labareda.texto'),
    estados: [{ efeito: 'queimar', pilhas: 1, raio: 4 }],
    cor: 0xff7a2a,
  }),
  brasa: r({
    id: 'brasa',
    nome: L('combate.reacoes.brasa.nome'),
    par: ['fogo', 'terra'],
    mult: 1.4,
    texto: L('combate.reacoes.brasa.texto'),
    estados: [{ efeito: 'queimar', pilhas: 1, raio: 0 }],
    campo: { id: 'brasas', raio: 2.5, ms: 3000 },
    cor: 0xff4a1a,
  }),
  clarao: r({
    id: 'clarao',
    nome: L('combate.reacoes.clarao.nome'),
    par: ['fogo', 'luz'],
    mult: 1.5,
    texto: L('combate.reacoes.clarao.texto'),
    estados: [{ efeito: 'cegar', pilhas: 2, raio: 0 }],
    cor: 0xfff2b0,
  }),
  fogoFatuo: r({
    id: 'fogoFatuo',
    nome: L('combate.reacoes.fogoFatuo.nome'),
    par: ['fogo', 'sombra'],
    mult: 1.3,
    texto: L('combate.reacoes.fogoFatuo.texto'),
    estados: [
      { efeito: 'queimar', pilhas: 1, raio: 0 },
      { efeito: 'envenenar', pilhas: 1, raio: 0 },
    ],
    cor: 0x9a6bff,
  }),
  tempestade: r({
    id: 'tempestade',
    nome: L('combate.reacoes.tempestade.nome'),
    par: ['agua', 'vento'],
    mult: 1.4,
    texto: L('combate.reacoes.tempestade.texto'),
    estados: [{ efeito: 'atordoar', pilhas: 1, raio: 0 }],
    area: { raio: 3.5, fracao: 0.5 },
    dissipa: true,
    cor: 0x7fb8ff,
  }),
  lama: r({
    id: 'lama',
    nome: L('combate.reacoes.lama.nome'),
    par: ['agua', 'terra'],
    mult: 1.2,
    texto: L('combate.reacoes.lama.texto'),
    estados: [{ efeito: 'lento', pilhas: 2, raio: 0 }],
    campo: { id: 'lama', raio: 3, ms: 4000 },
    cor: 0x7a5a36,
  }),
  prisma: r({
    id: 'prisma',
    nome: L('combate.reacoes.prisma.nome'),
    par: ['agua', 'luz'],
    mult: 1.3,
    texto: L('combate.reacoes.prisma.texto'),
    estados: [],
    curaAtacante: 0.08,
    cor: 0xb8f0ff,
  }),
  mareNegra: r({
    id: 'mareNegra',
    nome: L('combate.reacoes.mareNegra.nome'),
    par: ['agua', 'sombra'],
    mult: 1.4,
    texto: L('combate.reacoes.mareNegra.texto'),
    estados: [],
    puxa: 4,
    cor: 0x2c3a6e,
  }),
  tempestadeDeAreia: r({
    id: 'tempestadeDeAreia',
    nome: L('combate.reacoes.tempestadeDeAreia.nome'),
    par: ['vento', 'terra'],
    mult: 1.2,
    texto: L('combate.reacoes.tempestadeDeAreia.texto'),
    estados: [{ efeito: 'cegar', pilhas: 1, raio: 3.5 }],
    cor: 0xd8b27a,
  }),
  relampago: r({
    id: 'relampago',
    nome: L('combate.reacoes.relampago.nome'),
    par: ['vento', 'luz'],
    mult: 1.7,
    texto: L('combate.reacoes.relampago.texto'),
    estados: [{ efeito: 'atordoar', pilhas: 1, raio: 0 }],
    cor: 0xfff7c2,
  }),
  uivo: r({
    id: 'uivo',
    nome: L('combate.reacoes.uivo.nome'),
    par: ['vento', 'sombra'],
    mult: 1.2,
    texto: L('combate.reacoes.uivo.texto'),
    estados: [],
    postura: 40,
    empurra: 3,
    cor: 0x6a5a9e,
  }),
  cristal: r({
    id: 'cristal',
    nome: L('combate.reacoes.cristal.nome'),
    par: ['terra', 'luz'],
    mult: 1.3,
    texto: L('combate.reacoes.cristal.texto'),
    estados: [{ efeito: 'congelar', pilhas: 1, raio: 0 }],
    cor: 0xf2e6a8,
  }),
  areiaMovedica: r({
    id: 'areiaMovedica',
    nome: L('combate.reacoes.areiaMovedica.nome'),
    par: ['terra', 'sombra'],
    mult: 1.2,
    texto: L('combate.reacoes.areiaMovedica.texto'),
    estados: [{ efeito: 'atordoar', pilhas: 2, raio: 2.5 }],
    cor: 0x5a4632,
  }),
  eclipse: r({
    id: 'eclipse',
    nome: L('combate.reacoes.eclipse.nome'),
    par: ['luz', 'sombra'],
    mult: 2,
    texto: L('combate.reacoes.eclipse.texto'),
    estados: [],
    limpaMarcas: 3,
    cor: 0x1a1428,
  }),
};

export const REACAO_IDS = Object.keys(REACOES) as ReacaoId[];

/** A reação de um par de elementos diferentes (a ordem não importa). */
export function reacaoDoPar(a: ElementId, b: ElementId): ReacaoDef | null {
  if (a === b) return null;
  return REACAO_IDS.map((id) => REACOES[id]).find((d) => (d.par[0] === a && d.par[1] === b) || (d.par[0] === b && d.par[1] === a)) ?? null;
}

/** Campos deixados no chão: o que fazem a quem fica dentro, a cada `tick` ms. */
export const CAMPOS: Record<CampoId, { nome: string; efeito: SpellEffect; tick: number; cor: number }> = {
  brasas: { nome: L('combate.reacoes.campos.brasas.nome'), efeito: 'queimar', tick: 500, cor: 0xff5a1a },
  lama: { nome: L('combate.reacoes.campos.lama.nome'), efeito: 'lento', tick: 500, cor: 0x6a4a2a },
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(MARCA_MS, REACOES, REACAO_IDS, CAMPOS);
