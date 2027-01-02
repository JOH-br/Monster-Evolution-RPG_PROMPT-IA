/**
 * Lugares da fase 31 no mundo aberto: entradas das 6 masmorras, arenas reservadas para os chefes
 * novos (agente RPG), a entrada da Toca do monstro e os ninhos. Os totens novos ficam em `places.ts`.
 * Todas as posições foram escolhidas por busca no campo (terra firme, pouca inclinação, bioma certo,
 * longe dos outros lugares) e são conferidas em `tests/mapa31.test.ts`.
 */
import type { BiomaId } from '../world/regioes';

import { L, ativarTextos } from '../i18n';
export type MasmorraId = 'grutaMusgo' | 'cavernaCristal' | 'fornoAntigo' | 'cisternaBrejo' | 'fendaVentos' | 'observatorio';
export const MASMORRA_IDS: readonly MasmorraId[] = ['grutaMusgo', 'cavernaCristal', 'fornoAntigo', 'cisternaBrejo', 'fendaVentos', 'observatorio'];
export const isMasmorraId = (v: unknown): v is MasmorraId => typeof v === 'string' && (MASMORRA_IDS as readonly string[]).includes(v);

export interface EntradaMasmorra {
  id: MasmorraId;
  nome: string;
  bioma: BiomaId;
  x: number;
  z: number;
  /** Círculo livre de cenário em volta da entrada (m). */
  raio: number;
}

export const ENTRADAS_MASMORRA: Record<MasmorraId, EntradaMasmorra> = {
  grutaMusgo: { id: 'grutaMusgo', nome: L('mundo.lugares31.entradasMasmorra.grutaMusgo.nome'), bioma: 'verdejante', x: -192, z: 10, raio: 6 },
  cavernaCristal: { id: 'cavernaCristal', nome: L('mundo.lugares31.entradasMasmorra.cavernaCristal.nome'), bioma: 'gelido', x: -157, z: -380, raio: 6 },
  fornoAntigo: { id: 'fornoAntigo', nome: L('mundo.lugares31.entradasMasmorra.fornoAntigo.nome'), bioma: 'brasa', x: -288, z: 357, raio: 6 },
  cisternaBrejo: { id: 'cisternaBrejo', nome: L('mundo.lugares31.entradasMasmorra.cisternaBrejo.nome'), bioma: 'pantano', x: 444, z: 18, raio: 6 },
  fendaVentos: { id: 'fendaVentos', nome: L('mundo.lugares31.entradasMasmorra.fendaVentos.nome'), bioma: 'planalto', x: -333, z: -150, raio: 6 },
  observatorio: { id: 'observatorio', nome: L('mundo.lugares31.entradasMasmorra.observatorio.nome'), bioma: 'gelido', x: 123, z: -403, raio: 6 },
};

/** Distância da entrada em que o jogo oferece "Entrar". */
export const ENTRADA_ALCANCE = 3;

export type Arena31Id = 'arenaPantano' | 'arenaPlanalto' | 'arenaForno' | 'arenaEstelar';
export const ARENA31_IDS: readonly Arena31Id[] = ['arenaPantano', 'arenaPlanalto', 'arenaForno', 'arenaEstelar'];

export interface Arena31 {
  id: Arena31Id;
  nome: string;
  /** No mundo aberto (coordenadas do mapa) ou dentro de uma masmorra (coordenadas locais do espaço). */
  onde: 'mundo' | 'masmorra';
  masmorra?: MasmorraId;
  bioma: BiomaId;
  x: number;
  z: number;
  raio: number;
}

/**
 * Arenas reservadas para o agente RPG: um chefe para cada bioma novo e dois chefes de masmorra.
 * As do mundo ficam numa área plana e livre de cenário; as das masmorras, na sala final (símbolo X).
 */
export const ARENAS_31: Record<Arena31Id, Arena31> = {
  arenaPantano: { id: 'arenaPantano', nome: L('mundo.lugares31.arenas31.arenaPantano.nome'), onde: 'mundo', bioma: 'pantano', x: 420, z: -142, raio: 18 },
  arenaPlanalto: { id: 'arenaPlanalto', nome: L('mundo.lugares31.arenas31.arenaPlanalto.nome'), onde: 'mundo', bioma: 'planalto', x: -400, z: 10, raio: 18 },
  arenaForno: {
    id: 'arenaForno',
    nome: L('mundo.lugares31.arenas31.arenaForno.nome'),
    onde: 'masmorra',
    masmorra: 'fornoAntigo',
    bioma: 'brasa',
    x: 0,
    z: -10,
    raio: 7,
  },
  arenaEstelar: {
    id: 'arenaEstelar',
    nome: L('mundo.lugares31.arenas31.arenaEstelar.nome'),
    onde: 'masmorra',
    masmorra: 'observatorio',
    bioma: 'gelido',
    x: 0,
    z: -8,
    raio: 7,
  },
};

/** Entrada da Toca do monstro: uma gruta a leste da Clareira. */
export const TOCA_ENTRADA = { x: 53, z: -3, raio: 4 } as const;

export type NinhoId = `ninho-${string}`;

export interface NinhoDef {
  id: string;
  nome: string;
  bioma: BiomaId;
  x: number;
  z: number;
}

/** Dois ninhos por bioma. Os do pântano ficam em ilhas secas (`ILHAS_PANTANO`). */
export const NINHOS: readonly NinhoDef[] = [
  { id: 'ninho-campo', nome: L('mundo.lugares31.ninhos.ninho-campo.nome'), bioma: 'verdejante', x: 117, z: 34 },
  { id: 'ninho-colina', nome: L('mundo.lugares31.ninhos.ninho-colina.nome'), bioma: 'verdejante', x: -339, z: 95 },
  { id: 'ninho-crista', nome: L('mundo.lugares31.ninhos.ninho-crista.nome'), bioma: 'gelido', x: -57, z: -259 },
  { id: 'ninho-geleira', nome: L('mundo.lugares31.ninhos.ninho-geleira.nome'), bioma: 'gelido', x: 294, z: -406 },
  { id: 'ninho-duna', nome: L('mundo.lugares31.ninhos.ninho-duna.nome'), bioma: 'brasa', x: 147, z: 188 },
  { id: 'ninho-cratera', nome: L('mundo.lugares31.ninhos.ninho-cratera.nome'), bioma: 'brasa', x: 60, z: 400 },
  { id: 'ninho-juncal', nome: L('mundo.lugares31.ninhos.ninho-juncal.nome'), bioma: 'pantano', x: 362, z: -172 },
  { id: 'ninho-lodo', nome: L('mundo.lugares31.ninhos.ninho-lodo.nome'), bioma: 'pantano', x: 462, z: -78 },
  { id: 'ninho-rochedo', nome: L('mundo.lugares31.ninhos.ninho-rochedo.nome'), bioma: 'planalto', x: -430, z: -60 },
  { id: 'ninho-vendaval', nome: L('mundo.lugares31.ninhos.ninho-vendaval.nome'), bioma: 'planalto', x: -350, z: 36 },
];
export const NINHO_RAIO = 4;

export interface LugarReservado {
  id: string;
  tipo: 'masmorra' | 'arena' | 'toca' | 'ninho';
  x: number;
  z: number;
  raio: number;
}

/** Todos os círculos da fase 31 no mundo aberto (o cenário dos blocos não nasce dentro deles). */
export function lugaresFase31(): LugarReservado[] {
  return [
    ...MASMORRA_IDS.map((id) => ({ id, tipo: 'masmorra' as const, x: ENTRADAS_MASMORRA[id].x, z: ENTRADAS_MASMORRA[id].z, raio: ENTRADAS_MASMORRA[id].raio })),
    ...ARENA31_IDS.filter((id) => ARENAS_31[id].onde === 'mundo').map((id) => ({
      id,
      tipo: 'arena' as const,
      x: ARENAS_31[id].x,
      z: ARENAS_31[id].z,
      raio: ARENAS_31[id].raio,
    })),
    { id: 'toca', tipo: 'toca', x: TOCA_ENTRADA.x, z: TOCA_ENTRADA.z, raio: TOCA_ENTRADA.raio },
    ...NINHOS.map((n) => ({ id: n.id, tipo: 'ninho' as const, x: n.x, z: n.z, raio: NINHO_RAIO })),
  ];
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(MASMORRA_IDS, ENTRADAS_MASMORRA, ENTRADA_ALCANCE, ARENA31_IDS, ARENAS_31, TOCA_ENTRADA, NINHOS, NINHO_RAIO);
