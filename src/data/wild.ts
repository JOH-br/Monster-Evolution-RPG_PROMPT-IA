import type { BiomaId } from '../world/regioes';
import type { BaseId, PartId, PartSlot } from './body';
import type { ElementId } from './elements';
import type { ItemId } from './items';
import type { MonsterLook } from './species';

import { WILD31, WILD31_IDS, type WildId31 } from './wild31';

import { L, ativarTextos, comTextos } from '../i18n';
/** As 3 espécies da v1 e as 4 dos biomas novos da fase 31 (`src/data/wild31.ts`). */
export type WildSpeciesId = 'rasteiro' | 'geadinho' | 'escaldante' | WildId31;

export interface DropDef {
  id: ItemId;
  chance: number;
  min: number;
  max: number;
}

export interface WildSpeciesDef {
  id: WildSpeciesId;
  name: string;
  /** Bioma onde nasce (fase 31: também o pântano e o planalto). */
  biome: BiomaId;
  element: ElementId;
  /** Passive ones only fight back; aggressive ones chase whoever gets close. */
  temperament: 'passivo' | 'agressivo';
  /** Level 1 values; they grow with the level. */
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  /** Distance at which an aggressive one notices the player. */
  aggroRadius: number;
  size: number;
  xp: number;
  brilhos: [number, number];
  drops: DropDef[];
  look: MonsterLook;
  /** Body built with the same part system as the player (phase 7). */
  body: { base: BaseId; stage: number; parts: Partial<Record<PartSlot, PartId>> };
}

const ESPECIES_V1: Record<'rasteiro' | 'geadinho' | 'escaldante', WildSpeciesDef> = {
  rasteiro: {
    id: 'rasteiro',
    name: L('mundo.wild.especiesV1.rasteiro.name'),
    biome: 'verdejante',
    element: 'terra',
    temperament: 'passivo',
    hp: 30,
    attack: 6,
    defense: 4,
    speed: 3.2,
    aggroRadius: 0,
    size: 0.75,
    xp: 10,
    brilhos: [2, 5],
    drops: [
      { id: 'fibra', chance: 0.7, min: 1, max: 2 },
      { id: 'couro', chance: 0.35, min: 1, max: 1 },
      { id: 'frutaDoce', chance: 0.25, min: 1, max: 1 },
      // Fase 36: ingrediente da Poção olho-de-coruja.
      { id: 'cogumeloLume', chance: 0.15, min: 1, max: 1 },
    ],
    body: { base: 'quadrupede', stage: 2, parts: { cabeca: 'focinho', chifres: 'semChifre', bracos: 'patinhas', costas: 'lisa', cauda: 'curta' } },
    look: {
      body: 0x8a6b45,
      belly: 0xd8c59a,
      accent: 0x5d7a3a,
      core: 0xb9e27a,
      horns: 'nenhum',
      ears: 'orelha',
      earScale: 0.8,
      tailScale: 0.7,
      bodyScale: [1.15, 0.8, 1.2],
    },
  },
  geadinho: {
    id: 'geadinho',
    name: L('mundo.wild.especiesV1.geadinho.name'),
    biome: 'gelido',
    element: 'agua',
    temperament: 'agressivo',
    hp: 36,
    attack: 9,
    defense: 6,
    speed: 4,
    aggroRadius: 11,
    size: 0.85,
    xp: 16,
    brilhos: [4, 8],
    drops: [
      { id: 'cristalGelo', chance: 0.6, min: 1, max: 2 },
      { id: 'escama', chance: 0.3, min: 1, max: 1 },
      { id: 'couro', chance: 0.25, min: 1, max: 1 },
      // Fase 36: ingrediente do Peixe na brasa.
      { id: 'peixe', chance: 0.2, min: 1, max: 1 },
    ],
    body: {
      base: 'cauda',
      stage: 2,
      parts: { cabeca: 'redonda', chifres: 'crista', orelhas: 'barbatana', bracos: 'semBraco', costas: 'nadadeira', cauda: 'leque' },
    },
    look: {
      body: 0xbfe6ff,
      belly: 0xffffff,
      accent: 0x6fb2e8,
      core: 0x9ff3ff,
      horns: 'crista',
      ears: 'barbatana',
      earScale: 1,
      tailScale: 1,
      bodyScale: [0.95, 1.05, 1],
    },
  },
  escaldante: {
    id: 'escaldante',
    name: L('mundo.wild.especiesV1.escaldante.name'),
    biome: 'brasa',
    element: 'fogo',
    temperament: 'agressivo',
    hp: 34,
    attack: 10,
    defense: 5,
    speed: 4.4,
    aggroRadius: 12,
    size: 0.85,
    xp: 16,
    brilhos: [4, 9],
    drops: [
      { id: 'areiaVitrea', chance: 0.6, min: 1, max: 2 },
      { id: 'escama', chance: 0.4, min: 1, max: 1 },
      { id: 'carneTostada', chance: 0.2, min: 1, max: 1 },
    ],
    body: { base: 'bipede', stage: 3, parts: { cabeca: 'mandibula', chifres: 'chifres', bracos: 'garras', costas: 'espinhos', cauda: 'tocha' } },
    look: {
      body: 0xc8452c,
      belly: 0xffb15e,
      accent: 0x3a1d14,
      core: 0xffd23a,
      horns: 'chifres',
      ears: 'orelha',
      earScale: 0.7,
      tailScale: 1.2,
      bodyScale: [1, 0.95, 1.1],
    },
  },
};

// Fase 31: as espécies do pântano e do planalto entram na mesma tabela (o campo `bioma` vira `biome`).
const ESPECIES_31 = Object.fromEntries(WILD31_IDS.map((id) => [id, comTextos(WILD31[id], { id, biome: WILD31[id].bioma })])) as unknown as Record<
  WildId31,
  WildSpeciesDef
>;

export const WILD_SPECIES: Record<WildSpeciesId, WildSpeciesDef> = { ...ESPECIES_V1, ...ESPECIES_31 };

export const WILD_IDS = Object.keys(WILD_SPECIES) as WildSpeciesId[];

/**
 * Dureza (fase 32): multiplica a vida e a mordida de nível 1 de cada espécie. Sem isto, o monstro vencia 100% das
 * trocas de golpes e a luta durava cerca de 1 s. Com isto, a simulação do contrato (1000 lutas, troca de golpes sem
 * esquiva) fica entre 40% e 70% em todos os níveis; esquiva, aparar, equipamento e o modo assistido sobem essa
 * taxa em jogo (docs/QA.md, seção da fase 32). O Rasteiro tem a mordida base mais fraca e luta no nível mais baixo,
 * por isso o fator dele é maior.
 */
export const WILD_TUNING: Record<WildSpeciesId, { hp: number; attack: number }> = {
  rasteiro: { hp: 5, attack: 6.2 },
  geadinho: { hp: 5, attack: 2.7 },
  escaldante: { hp: 5, attack: 4 },
  // Fase 31: a mesma dureza das espécies dos biomas antigos.
  lodoso: { hp: 5, attack: 3.2 },
  brumeiro: { hp: 5, attack: 3.6 },
  ventania: { hp: 5, attack: 3.4 },
  rochedo: { hp: 3.8, attack: 2.8 },
};

/** Crescimento por nível acima do 1 (antes: vida +22%, mordida +16%, defesa +1,2, rápido demais para o monstro). */
export const WILD_GROWTH = { hp: 0.12, attack: 0.08, defense: 0.6 } as const;

/**
 * Começo gentil (fase 32, integração): a mordida no nível 1 (índice = nível - 1). Sem isto, o primeiro
 * Rasteiro era o ponto mais duro da curva dele (49% na troca de golpes, contra 55% a 68% do nível 3 ao 16) e o
 * jogador novo perdia metade das primeiras lutas; com 0,92 fica em 59% (o bioma inteiro, 65%, dentro dos 40% a 70%
 * do contrato). Do nível 2 em diante vale a dureza inteira. A outra metade da ajuda é a dica de aparar na primeira
 * mordida (src/jogo/combate2.ts).
 */
export const WILD_COMECO: readonly number[] = [0.92];

export const wildOfBiome = (biome: BiomaId): WildSpeciesDef => WILD_IDS.map((id) => WILD_SPECIES[id]).find((w) => w.biome === biome) ?? WILD_SPECIES.rasteiro;

/** Todas as espécies de um bioma (o pântano e o planalto têm duas). */
export const wildsOfBiome = (biome: BiomaId): WildSpeciesDef[] => {
  const todas = WILD_IDS.map((id) => WILD_SPECIES[id]).filter((w) => w.biome === biome);
  return todas.length ? todas : [WILD_SPECIES.rasteiro];
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(ESPECIES_V1, ESPECIES_31, WILD_SPECIES, WILD_IDS, WILD_TUNING, WILD_GROWTH, WILD_COMECO);
