import type { ItemId } from './items';
import type { VillagerId } from './npcs';
import type { VillageId } from './places';
import type { QuestDef } from './quests';

import { L, ativarTextos } from '../i18n';
/**
 * Village life (phase 22): each village has two villagers with a daily routine, three
 * upgrades built through its quest line (the last one is the festival), a request board and
 * a chain of six quests with a defense, two builds and a choice in the conversation.
 */

const CENTER: Record<VillageId, { x: number; z: number }> = {
  vale: { x: -78, z: 22 },
  geada: { x: 6, z: -156 },
  oasis: { x: -10, z: 120 },
};
const at = (v: VillageId, dx: number, dz: number) => ({ x: CENTER[v].x + dx, z: CENTER[v].z + dz });

export const VILLAGER_HOME: Record<VillagerId, VillageId> = {
  moleiro: 'vale',
  colmeia: 'vale',
  bruma: 'geada',
  tecela: 'geada',
  duna: 'oasis',
  ferrolho: 'oasis',
};

export type RoutineAct = 'trabalho' | 'praca' | 'casa';

/** Where each villager is from a given hour on (the list wraps around midnight). */
export const ROUTINES: Record<VillagerId, Array<{ from: number; act: RoutineAct; x: number; z: number }>> = {
  moleiro: [
    { from: 6, act: 'trabalho', ...at('vale', 4.5, 4.5) },
    { from: 18, act: 'praca', ...at('vale', 1.5, -1) },
    { from: 22, act: 'casa', ...at('vale', 6.4, 2.8) },
  ],
  colmeia: [
    { from: 7, act: 'trabalho', ...at('vale', -6, 4) },
    { from: 17, act: 'praca', ...at('vale', -1.5, 1.5) },
    { from: 21, act: 'casa', ...at('vale', -2.2, 7.2) },
  ],
  bruma: [
    { from: 5, act: 'trabalho', ...at('geada', 5, 5) },
    { from: 16, act: 'praca', ...at('geada', 1.5, -1) },
    { from: 21, act: 'casa', ...at('geada', 6.4, 2.8) },
  ],
  tecela: [
    { from: 8, act: 'trabalho', ...at('geada', -6, 4) },
    { from: 17, act: 'praca', ...at('geada', -1.5, 1.5) },
    { from: 20, act: 'casa', ...at('geada', -2.2, 7.2) },
  ],
  duna: [
    { from: 6, act: 'trabalho', ...at('oasis', 5, 5) },
    { from: 19, act: 'praca', ...at('oasis', 1.5, -1) },
    { from: 23, act: 'casa', ...at('oasis', 6.4, 2.8) },
  ],
  ferrolho: [
    { from: 7, act: 'trabalho', ...at('oasis', -6, 4) },
    { from: 18, act: 'praca', ...at('oasis', -1.5, 1.5) },
    { from: 22, act: 'casa', ...at('oasis', -2.2, 7.2) },
  ],
};

/** The routine stop for an hour of the day (0..24). */
export function routineAt(id: VillagerId, hour: number): { act: RoutineAct; x: number; z: number } {
  const list = ROUTINES[id];
  let cur = list[list.length - 1];
  for (const r of list) if (hour >= r.from) cur = r;
  return cur;
}

/** Each village's upgrades, in the order its quest line builds them. */
export const VILLAGE_BUILDS: Record<VillageId, readonly string[]> = {
  vale: ['celeiro', 'moinho', 'festa'],
  geada: ['forno', 'casas', 'festa'],
  oasis: ['cisterna', 'toldos', 'festa'],
};

/** Phase 32: the style an obra takes when a quest choice decides it. */
export const ESTILO_INFO: Record<string, { name: string; perk: string }> = {
  lanternas: { name: L('moradores.villageLife.estiloInfo.lanternas.name'), perk: L('moradores.villageLife.estiloInfo.lanternas.perk') },
  fogueira: { name: L('moradores.villageLife.estiloInfo.fogueira.name'), perk: L('moradores.villageLife.estiloInfo.fogueira.perk') },
};

export const BUILD_INFO: Record<string, { name: string; perk: string }> = {
  celeiro: { name: L('moradores.villageLife.buildInfo.celeiro.name'), perk: L('moradores.villageLife.buildInfo.celeiro.perk') },
  moinho: { name: L('moradores.villageLife.buildInfo.moinho.name'), perk: L('moradores.villageLife.buildInfo.moinho.perk') },
  forno: { name: L('moradores.villageLife.buildInfo.forno.name'), perk: L('moradores.villageLife.buildInfo.forno.perk') },
  casas: { name: L('moradores.villageLife.buildInfo.casas.name'), perk: L('moradores.villageLife.buildInfo.casas.perk') },
  cisterna: { name: L('moradores.villageLife.buildInfo.cisterna.name'), perk: L('moradores.villageLife.buildInfo.cisterna.perk') },
  toldos: { name: L('moradores.villageLife.buildInfo.toldos.name'), perk: L('moradores.villageLife.buildInfo.toldos.perk') },
  festa: { name: L('moradores.villageLife.buildInfo.festa.name'), perk: L('moradores.villageLife.buildInfo.festa.perk') },
};

/** Where things are built in each village (relative to its centre). */
export const BUILD_SPOT: Record<string, { dx: number; dz: number }> = {
  celeiro: { dx: 4, dz: -4.5 },
  moinho: { dx: -5.5, dz: -4 },
  forno: { dx: 4, dz: -4.5 },
  casas: { dx: -5.5, dz: -4 },
  cisterna: { dx: 4, dz: -4.5 },
  toldos: { dx: -5.5, dz: -4 },
  festa: { dx: 0, dz: 0 },
};

/** The request board of each village. */
export type VillageBoardId = 'quadroVale' | 'quadroGeada' | 'quadroOasis';
export const BOARD_OF: Record<VillageId, VillageBoardId> = { vale: 'quadroVale', geada: 'quadroGeada', oasis: 'quadroOasis' };
export const VILLAGE_OF_BOARD: Record<VillageBoardId, VillageId> = { quadroVale: 'vale', quadroGeada: 'geada', quadroOasis: 'oasis' };
export const isVillageBoard = (g: string): g is VillageBoardId => g in VILLAGE_OF_BOARD;
export const BOARD_SPOT: Record<VillageId, { x: number; z: number }> = { vale: at('vale', 2, 8), geada: at('geada', 2, 8), oasis: at('oasis', 2, 8) };

/** What each village asks for on its board (one hunt and one delivery a day). */
export const BOARD_ITEMS: Record<VillageId, ItemId[]> = {
  vale: ['frutaDoce', 'fibra', 'couro'],
  geada: ['cristalGelo', 'couro', 'chaQuente'],
  oasis: ['ambar', 'areiaVitrea', 'escama'],
};

const q = (d: QuestDef): QuestDef => d;

export const VILLAGE_QUESTS: QuestDef[] = [
  // ---------- Vale ----------
  q({
    id: 'v_abelhas',
    title: L('moradores.villageLife.villageQuests.v_abelhas.title'),
    kind: 'lateral',
    village: 'vale',
    giver: 'moleiro',
    summary: L('moradores.villageLife.villageQuests.v_abelhas.summary'),
    intro: L('moradores.villageLife.villageQuests.v_abelhas.intro'),
    done: L('moradores.villageLife.villageQuests.v_abelhas.done'),
    objective: { type: 'falar', npc: 'colmeia' },
    rewards: { xp: 40, brilhos: 30, rep: { vale: 4 } },
    requires: ['c1_vale'],
  }),
  q({
    id: 'v_flores',
    title: L('moradores.villageLife.villageQuests.v_flores.title'),
    kind: 'lateral',
    village: 'vale',
    giver: 'colmeia',
    summary: L('moradores.villageLife.villageQuests.v_flores.summary'),
    intro: L('moradores.villageLife.villageQuests.v_flores.intro'),
    done: L('moradores.villageLife.villageQuests.v_flores.done'),
    objective: { type: 'entregar', item: 'frutaDoce', count: 6 },
    rewards: { xp: 60, brilhos: 20, rep: { vale: 6 } },
    requires: ['v_abelhas'],
    choice: {
      prompt: L('moradores.villageLife.villageQuests.v_flores.choice.prompt'),
      options: [
        {
          label: L('moradores.villageLife.villageQuests.v_flores.choice.options.0.label'),
          reply: L('moradores.villageLife.villageQuests.v_flores.choice.options.0.reply'),
          rewards: { xp: 0, brilhos: 60 },
        },
        {
          label: L('moradores.villageLife.villageQuests.v_flores.choice.options.1.label'),
          reply: L('moradores.villageLife.villageQuests.v_flores.choice.options.1.reply'),
          rewards: { xp: 0, brilhos: 0, items: [['erva', 3]] },
        },
      ],
    },
  }),
  q({
    id: 'v_defesa',
    title: L('moradores.villageLife.villageQuests.v_defesa.title'),
    kind: 'lateral',
    village: 'vale',
    giver: 'trigal',
    summary: L('moradores.villageLife.villageQuests.v_defesa.summary'),
    intro: L('moradores.villageLife.villageQuests.v_defesa.intro'),
    done: L('moradores.villageLife.villageQuests.v_defesa.done'),
    objective: { type: 'defender', village: 'vale', waves: 3 },
    rewards: { xp: 140, brilhos: 70, rep: { vale: 10 } },
    requires: ['v_flores'],
    minLevel: 5,
  }),
  q({
    id: 'v_celeiro',
    title: L('moradores.villageLife.villageQuests.v_celeiro.title'),
    kind: 'lateral',
    village: 'vale',
    giver: 'moleiro',
    summary: L('moradores.villageLife.villageQuests.v_celeiro.summary'),
    intro: L('moradores.villageLife.villageQuests.v_celeiro.intro'),
    done: L('moradores.villageLife.villageQuests.v_celeiro.done'),
    objective: {
      type: 'construir',
      village: 'vale',
      build: 'celeiro',
      items: [
        ['fibra', 8],
        ['couro', 4],
        ['pedraFerro', 3],
      ],
    },
    rewards: { xp: 120, brilhos: 40, rep: { vale: 10 } },
    requires: ['v_defesa'],
  }),
  q({
    id: 'v_moinho',
    title: L('moradores.villageLife.villageQuests.v_moinho.title'),
    kind: 'lateral',
    village: 'vale',
    giver: 'moleiro',
    summary: L('moradores.villageLife.villageQuests.v_moinho.summary'),
    intro: L('moradores.villageLife.villageQuests.v_moinho.intro'),
    done: L('moradores.villageLife.villageQuests.v_moinho.done'),
    objective: {
      type: 'construir',
      village: 'vale',
      build: 'moinho',
      items: [
        ['pedraFerro', 6],
        ['fibra', 6],
      ],
    },
    rewards: { xp: 160, brilhos: 60, rep: { vale: 12 } },
    requires: ['v_celeiro'],
    minRep: ['vale', 30],
  }),
  q({
    id: 'v_festa',
    title: L('moradores.villageLife.villageQuests.v_festa.title'),
    kind: 'lateral',
    village: 'vale',
    giver: 'trigal',
    summary: L('moradores.villageLife.villageQuests.v_festa.summary'),
    intro: L('moradores.villageLife.villageQuests.v_festa.intro'),
    done: L('moradores.villageLife.villageQuests.v_festa.done'),
    objective: { type: 'construir', village: 'vale', build: 'festa', items: [['frutaDoce', 10]] },
    rewards: { xp: 220, brilhos: 150, rep: { vale: 15 } },
    requires: ['v_moinho'],
    choice: {
      prompt: L('moradores.villageLife.villageQuests.v_festa.choice.prompt'),
      options: [
        {
          label: L('moradores.villageLife.villageQuests.v_festa.choice.options.0.label'),
          reply: L('moradores.villageLife.villageQuests.v_festa.choice.options.0.reply'),
          rewards: { xp: 40, brilhos: 0, rep: { oasis: 3 } },
          obra: { village: 'vale', build: 'festa', estilo: 'lanternas' },
        },
        {
          label: L('moradores.villageLife.villageQuests.v_festa.choice.options.1.label'),
          reply: L('moradores.villageLife.villageQuests.v_festa.choice.options.1.reply'),
          rewards: { xp: 0, brilhos: 40, rep: { geada: 3 } },
          obra: { village: 'vale', build: 'festa', estilo: 'fogueira' },
        },
      ],
    },
  }),
  // Ramificação: cada escolha da festa abre uma missão diferente.
  q({
    id: 'v_lanternas',
    title: L('moradores.villageLife.villageQuests.v_lanternas.title'),
    kind: 'lateral',
    village: 'vale',
    giver: 'moleiro',
    summary: L('moradores.villageLife.villageQuests.v_lanternas.summary'),
    intro: L('moradores.villageLife.villageQuests.v_lanternas.intro'),
    done: L('moradores.villageLife.villageQuests.v_lanternas.done'),
    objective: { type: 'entregar', item: 'fibra', count: 6 },
    rewards: { xp: 60, brilhos: 30, rep: { vale: 4 } },
    requiresChoice: [{ quest: 'v_festa', option: 0 }],
  }),
  q({
    id: 'v_fogueira',
    title: L('moradores.villageLife.villageQuests.v_fogueira.title'),
    kind: 'lateral',
    village: 'vale',
    giver: 'trigal',
    summary: L('moradores.villageLife.villageQuests.v_fogueira.summary'),
    intro: L('moradores.villageLife.villageQuests.v_fogueira.intro'),
    done: L('moradores.villageLife.villageQuests.v_fogueira.done'),
    objective: { type: 'entregar', item: 'couro', count: 4 },
    rewards: { xp: 60, brilhos: 30, rep: { vale: 4 } },
    requiresChoice: [{ quest: 'v_festa', option: 1 }],
  }),

  // ---------- Geada ----------
  q({
    id: 'g_peixe',
    title: L('moradores.villageLife.villageQuests.g_peixe.title'),
    kind: 'lateral',
    village: 'geada',
    giver: 'bruma',
    summary: L('moradores.villageLife.villageQuests.g_peixe.summary'),
    intro: L('moradores.villageLife.villageQuests.g_peixe.intro'),
    done: L('moradores.villageLife.villageQuests.g_peixe.done'),
    objective: { type: 'cacar', species: 'geadinho', count: 4 },
    rewards: { xp: 80, brilhos: 40, rep: { geada: 5 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'g_la',
    title: L('moradores.villageLife.villageQuests.g_la.title'),
    kind: 'lateral',
    village: 'geada',
    giver: 'tecela',
    summary: L('moradores.villageLife.villageQuests.g_la.summary'),
    intro: L('moradores.villageLife.villageQuests.g_la.intro'),
    done: L('moradores.villageLife.villageQuests.g_la.done'),
    objective: { type: 'entregar', item: 'couro', count: 5 },
    rewards: { xp: 80, brilhos: 20, rep: { geada: 6 } },
    requires: ['g_peixe'],
    choice: {
      prompt: L('moradores.villageLife.villageQuests.g_la.choice.prompt'),
      options: [
        {
          label: L('moradores.villageLife.villageQuests.g_la.choice.options.0.label'),
          reply: L('moradores.villageLife.villageQuests.g_la.choice.options.0.reply'),
          rewards: { xp: 0, brilhos: 0, items: [['chaQuente', 2]] },
        },
        {
          label: L('moradores.villageLife.villageQuests.g_la.choice.options.1.label'),
          reply: L('moradores.villageLife.villageQuests.g_la.choice.options.1.reply'),
          rewards: { xp: 0, brilhos: 70 },
        },
      ],
    },
  }),
  q({
    id: 'g_forno',
    title: L('moradores.villageLife.villageQuests.g_forno.title'),
    kind: 'lateral',
    village: 'geada',
    giver: 'nevasco',
    summary: L('moradores.villageLife.villageQuests.g_forno.summary'),
    intro: L('moradores.villageLife.villageQuests.g_forno.intro'),
    done: L('moradores.villageLife.villageQuests.g_forno.done'),
    objective: {
      type: 'construir',
      village: 'geada',
      build: 'forno',
      items: [
        ['pedraFerro', 6],
        ['cristalGelo', 4],
      ],
    },
    rewards: { xp: 160, brilhos: 60, rep: { geada: 10 } },
    requires: ['g_la'],
  }),
  q({
    id: 'g_defesa',
    title: L('moradores.villageLife.villageQuests.g_defesa.title'),
    kind: 'lateral',
    village: 'geada',
    giver: 'bruma',
    summary: L('moradores.villageLife.villageQuests.g_defesa.summary'),
    intro: L('moradores.villageLife.villageQuests.g_defesa.intro'),
    done: L('moradores.villageLife.villageQuests.g_defesa.done'),
    objective: { type: 'defender', village: 'geada', waves: 3 },
    rewards: { xp: 220, brilhos: 90, rep: { geada: 12 } },
    requires: ['g_forno'],
    minLevel: 12,
  }),
  q({
    id: 'g_casas',
    title: L('moradores.villageLife.villageQuests.g_casas.title'),
    kind: 'lateral',
    village: 'geada',
    giver: 'tecela',
    summary: L('moradores.villageLife.villageQuests.g_casas.summary'),
    intro: L('moradores.villageLife.villageQuests.g_casas.intro'),
    done: L('moradores.villageLife.villageQuests.g_casas.done'),
    objective: {
      type: 'construir',
      village: 'geada',
      build: 'casas',
      items: [
        ['couro', 6],
        ['fibra', 8],
        ['cristalGelo', 3],
      ],
    },
    rewards: { xp: 200, brilhos: 70, rep: { geada: 12 } },
    requires: ['g_defesa'],
    minRep: ['geada', 30],
  }),
  q({
    id: 'g_festa',
    title: L('moradores.villageLife.villageQuests.g_festa.title'),
    kind: 'lateral',
    village: 'geada',
    giver: 'nevasco',
    summary: L('moradores.villageLife.villageQuests.g_festa.summary'),
    intro: L('moradores.villageLife.villageQuests.g_festa.intro'),
    done: L('moradores.villageLife.villageQuests.g_festa.done'),
    objective: { type: 'construir', village: 'geada', build: 'festa', items: [['chaQuente', 4]] },
    rewards: { xp: 260, brilhos: 160, rep: { geada: 15 } },
    requires: ['g_casas'],
  }),

  // ---------- Oásis ----------
  q({
    id: 'o_caravana',
    title: L('moradores.villageLife.villageQuests.o_caravana.title'),
    kind: 'lateral',
    village: 'oasis',
    giver: 'duna',
    summary: L('moradores.villageLife.villageQuests.o_caravana.summary'),
    intro: L('moradores.villageLife.villageQuests.o_caravana.intro'),
    done: L('moradores.villageLife.villageQuests.o_caravana.done'),
    objective: { type: 'explorar', x: 22, z: 146, radius: 10, label: L('moradores.villageLife.villageQuests.o_caravana.objective.label') },
    rewards: { xp: 80, brilhos: 40, rep: { oasis: 5 } },
    requires: ['c2_oasis'],
  }),
  q({
    id: 'o_ferramentas',
    title: L('moradores.villageLife.villageQuests.o_ferramentas.title'),
    kind: 'lateral',
    village: 'oasis',
    giver: 'ferrolho',
    summary: L('moradores.villageLife.villageQuests.o_ferramentas.summary'),
    intro: L('moradores.villageLife.villageQuests.o_ferramentas.intro'),
    done: L('moradores.villageLife.villageQuests.o_ferramentas.done'),
    objective: { type: 'minerar', count: 4 },
    rewards: { xp: 90, brilhos: 20, rep: { oasis: 6 } },
    requires: ['o_caravana'],
    choice: {
      prompt: L('moradores.villageLife.villageQuests.o_ferramentas.choice.prompt'),
      options: [
        {
          label: L('moradores.villageLife.villageQuests.o_ferramentas.choice.options.0.label'),
          reply: L('moradores.villageLife.villageQuests.o_ferramentas.choice.options.0.reply'),
          rewards: { xp: 0, brilhos: 70 },
        },
        {
          label: L('moradores.villageLife.villageQuests.o_ferramentas.choice.options.1.label'),
          reply: L('moradores.villageLife.villageQuests.o_ferramentas.choice.options.1.reply'),
          rewards: { xp: 0, brilhos: 0, items: [['ambar', 2]] },
        },
      ],
    },
  }),
  q({
    id: 'o_cisterna',
    title: L('moradores.villageLife.villageQuests.o_cisterna.title'),
    kind: 'lateral',
    village: 'oasis',
    giver: 'zaira',
    summary: L('moradores.villageLife.villageQuests.o_cisterna.summary'),
    intro: L('moradores.villageLife.villageQuests.o_cisterna.intro'),
    done: L('moradores.villageLife.villageQuests.o_cisterna.done'),
    objective: {
      type: 'construir',
      village: 'oasis',
      build: 'cisterna',
      items: [
        ['pedraFerro', 5],
        ['areiaVitrea', 5],
      ],
    },
    rewards: { xp: 160, brilhos: 60, rep: { oasis: 10 } },
    requires: ['o_ferramentas'],
  }),
  q({
    id: 'o_defesa',
    title: L('moradores.villageLife.villageQuests.o_defesa.title'),
    kind: 'lateral',
    village: 'oasis',
    giver: 'duna',
    summary: L('moradores.villageLife.villageQuests.o_defesa.summary'),
    intro: L('moradores.villageLife.villageQuests.o_defesa.intro'),
    done: L('moradores.villageLife.villageQuests.o_defesa.done'),
    objective: { type: 'defender', village: 'oasis', waves: 3 },
    rewards: { xp: 220, brilhos: 90, rep: { oasis: 12 } },
    requires: ['o_cisterna'],
    minLevel: 12,
  }),
  q({
    id: 'o_toldos',
    title: L('moradores.villageLife.villageQuests.o_toldos.title'),
    kind: 'lateral',
    village: 'oasis',
    giver: 'ferrolho',
    summary: L('moradores.villageLife.villageQuests.o_toldos.summary'),
    intro: L('moradores.villageLife.villageQuests.o_toldos.intro'),
    done: L('moradores.villageLife.villageQuests.o_toldos.done'),
    objective: {
      type: 'construir',
      village: 'oasis',
      build: 'toldos',
      items: [
        ['fibra', 8],
        ['escama', 4],
      ],
    },
    rewards: { xp: 200, brilhos: 70, rep: { oasis: 12 } },
    requires: ['o_defesa'],
    minRep: ['oasis', 30],
  }),
  q({
    id: 'o_festa',
    title: L('moradores.villageLife.villageQuests.o_festa.title'),
    kind: 'lateral',
    village: 'oasis',
    giver: 'zaira',
    summary: L('moradores.villageLife.villageQuests.o_festa.summary'),
    intro: L('moradores.villageLife.villageQuests.o_festa.intro'),
    done: L('moradores.villageLife.villageQuests.o_festa.done'),
    objective: { type: 'construir', village: 'oasis', build: 'festa', items: [['sucoGelado', 4]] },
    rewards: { xp: 260, brilhos: 160, rep: { oasis: 15 } },
    requires: ['o_toldos'],
  }),
];

/** What villagers say when there is nothing to hand out, by time of day. */
export const VILLAGER_LINES: Record<VillagerId, { trabalho: string; praca: string; casa: string }> = {
  moleiro: {
    trabalho: L('moradores.villageLife.villagerLines.moleiro.trabalho'),
    praca: L('moradores.villageLife.villagerLines.moleiro.praca'),
    casa: L('moradores.villageLife.villagerLines.moleiro.casa'),
  },
  colmeia: {
    trabalho: L('moradores.villageLife.villagerLines.colmeia.trabalho'),
    praca: L('moradores.villageLife.villagerLines.colmeia.praca'),
    casa: L('moradores.villageLife.villagerLines.colmeia.casa'),
  },
  bruma: {
    trabalho: L('moradores.villageLife.villagerLines.bruma.trabalho'),
    praca: L('moradores.villageLife.villagerLines.bruma.praca'),
    casa: L('moradores.villageLife.villagerLines.bruma.casa'),
  },
  tecela: {
    trabalho: L('moradores.villageLife.villagerLines.tecela.trabalho'),
    praca: L('moradores.villageLife.villagerLines.tecela.praca'),
    casa: L('moradores.villageLife.villagerLines.tecela.casa'),
  },
  duna: {
    trabalho: L('moradores.villageLife.villagerLines.duna.trabalho'),
    praca: L('moradores.villageLife.villagerLines.duna.praca'),
    casa: L('moradores.villageLife.villagerLines.duna.casa'),
  },
  ferrolho: {
    trabalho: L('moradores.villageLife.villagerLines.ferrolho.trabalho'),
    praca: L('moradores.villageLife.villagerLines.ferrolho.praca'),
    casa: L('moradores.villageLife.villagerLines.ferrolho.casa'),
  },
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(
  CENTER,
  VILLAGER_HOME,
  ROUTINES,
  VILLAGE_BUILDS,
  ESTILO_INFO,
  BUILD_INFO,
  BUILD_SPOT,
  BOARD_OF,
  VILLAGE_OF_BOARD,
  BOARD_SPOT,
  BOARD_ITEMS,
  VILLAGE_QUESTS,
  VILLAGER_LINES,
);
