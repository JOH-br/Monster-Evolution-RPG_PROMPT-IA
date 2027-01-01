/**
 * Reações entre elementos (fase 32, §14). Todo golpe com elemento deixa uma marca no alvo; um golpe de outro
 * elemento consome a marca e dispara a reação do par. Seis elementos dão 15 pares, todos aqui.
 * Só dados: a regra fica em systems/reacoes.
 */
import type { ElementId } from './elements';
import type { SpellEffect } from './spells';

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
    nome: 'Vapor',
    par: ['fogo', 'agua'],
    mult: 1.6,
    texto: 'Nuvem quente que cega quem está perto.',
    estados: [{ efeito: 'cegar', pilhas: 1, raio: 2.5 }],
    cor: 0xdfe8ee,
  }),
  labareda: r({
    id: 'labareda',
    nome: 'Labareda',
    par: ['fogo', 'vento'],
    mult: 1.3,
    texto: 'O vento espalha o fogo.',
    estados: [{ efeito: 'queimar', pilhas: 1, raio: 4 }],
    cor: 0xff7a2a,
  }),
  brasa: r({
    id: 'brasa',
    nome: 'Brasa',
    par: ['fogo', 'terra'],
    mult: 1.4,
    texto: 'Deixa um chão de brasas que queima.',
    estados: [{ efeito: 'queimar', pilhas: 1, raio: 0 }],
    campo: { id: 'brasas', raio: 2.5, ms: 3000 },
    cor: 0xff4a1a,
  }),
  clarao: r({
    id: 'clarao',
    nome: 'Clarão',
    par: ['fogo', 'luz'],
    mult: 1.5,
    texto: 'Luz forte que cega.',
    estados: [{ efeito: 'cegar', pilhas: 2, raio: 0 }],
    cor: 0xfff2b0,
  }),
  fogoFatuo: r({
    id: 'fogoFatuo',
    nome: 'Fogo-fátuo',
    par: ['fogo', 'sombra'],
    mult: 1.3,
    texto: 'Chama fria que queima e envenena.',
    estados: [
      { efeito: 'queimar', pilhas: 1, raio: 0 },
      { efeito: 'envenenar', pilhas: 1, raio: 0 },
    ],
    cor: 0x9a6bff,
  }),
  tempestade: r({
    id: 'tempestade',
    nome: 'Tempestade',
    par: ['agua', 'vento'],
    mult: 1.4,
    texto: 'Raio e chuva: atordoa e acerta em volta.',
    estados: [{ efeito: 'atordoar', pilhas: 1, raio: 0 }],
    area: { raio: 3.5, fracao: 0.5 },
    dissipa: true,
    cor: 0x7fb8ff,
  }),
  lama: r({
    id: 'lama',
    nome: 'Lama',
    par: ['agua', 'terra'],
    mult: 1.2,
    texto: 'Prende os pés e deixa uma poça de lama.',
    estados: [{ efeito: 'lento', pilhas: 2, raio: 0 }],
    campo: { id: 'lama', raio: 3, ms: 4000 },
    cor: 0x7a5a36,
  }),
  prisma: r({
    id: 'prisma',
    nome: 'Prisma',
    par: ['agua', 'luz'],
    mult: 1.3,
    texto: 'Arco de luz que cura quem acertou.',
    estados: [],
    curaAtacante: 0.08,
    cor: 0xb8f0ff,
  }),
  mareNegra: r({
    id: 'mareNegra',
    nome: 'Maré Negra',
    par: ['agua', 'sombra'],
    mult: 1.4,
    texto: 'Puxa os vizinhos para o alvo.',
    estados: [],
    puxa: 4,
    cor: 0x2c3a6e,
  }),
  tempestadeDeAreia: r({
    id: 'tempestadeDeAreia',
    nome: 'Tempestade de Areia',
    par: ['vento', 'terra'],
    mult: 1.2,
    texto: 'Areia nos olhos de quem está perto.',
    estados: [{ efeito: 'cegar', pilhas: 1, raio: 3.5 }],
    cor: 0xd8b27a,
  }),
  relampago: r({
    id: 'relampago',
    nome: 'Relâmpago',
    par: ['vento', 'luz'],
    mult: 1.7,
    texto: 'Um golpe de luz veloz que atordoa.',
    estados: [{ efeito: 'atordoar', pilhas: 1, raio: 0 }],
    cor: 0xfff7c2,
  }),
  uivo: r({
    id: 'uivo',
    nome: 'Uivo',
    par: ['vento', 'sombra'],
    mult: 1.2,
    texto: 'Abala a postura e empurra.',
    estados: [],
    postura: 40,
    empurra: 3,
    cor: 0x6a5a9e,
  }),
  cristal: r({
    id: 'cristal',
    nome: 'Cristal',
    par: ['terra', 'luz'],
    mult: 1.3,
    texto: 'Prende o alvo em cristal.',
    estados: [{ efeito: 'congelar', pilhas: 1, raio: 0 }],
    cor: 0xf2e6a8,
  }),
  areiaMovedica: r({
    id: 'areiaMovedica',
    nome: 'Areia Movediça',
    par: ['terra', 'sombra'],
    mult: 1.2,
    texto: 'O chão engole os pés de quem está perto.',
    estados: [{ efeito: 'atordoar', pilhas: 2, raio: 2.5 }],
    cor: 0x5a4632,
  }),
  eclipse: r({
    id: 'eclipse',
    nome: 'Eclipse',
    par: ['luz', 'sombra'],
    mult: 2,
    texto: 'Luz e sombra se anulam: dano enorme e apaga as marcas.',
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
  brasas: { nome: 'Brasas', efeito: 'queimar', tick: 500, cor: 0xff5a1a },
  lama: { nome: 'Lama', efeito: 'lento', tick: 500, cor: 0x6a4a2a },
};
