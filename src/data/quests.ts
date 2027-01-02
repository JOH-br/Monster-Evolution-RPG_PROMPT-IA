import type { BiomeId } from '../world/biomes';
import type { GearBaseId, Rarity } from './gear';
import type { ItemId } from './items';
import type { NpcId } from './npcs';
import type { TotemId, VillageId } from './places';
import type { WildSpeciesId } from './wild';
import type { GroundId } from '../systems/training';
import { VILLAGE_QUESTS, type VillageBoardId } from './villageLife';
import type { ReceitaId } from './receitas';
import type { FinalId } from './historia';
import { QUESTS_HISTORIA } from './historia';
import { QUESTS_PESSOAIS } from './moradores';
import { QUESTS_V4, type LugarNovoId } from './missoesV4';

import { L, ativarTextos } from '../i18n';
export type QuestKind = 'campanha' | 'lateral' | 'diaria';
/** Who gives or receives a quest: an NPC or the board in the clearing. */
export type QuestGiver = NpcId | 'quadro' | VillageBoardId;

export type Objective =
  | { type: 'cacar'; species?: WildSpeciesId; biome?: BiomeId; count: number; minLevel?: number }
  | { type: 'coletar'; item: ItemId; count: number }
  | { type: 'entregar'; item: ItemId; count: number }
  | { type: 'escoltar'; who: string; fromX: number; fromZ: number; to: VillageId | 'clareira' }
  | { type: 'explorar'; x: number; z: number; radius: number; label: string }
  | { type: 'totem'; totem: TotemId }
  | { type: 'treinar'; ground?: GroundId; medal: 1 | 2 | 3 }
  | { type: 'forjar'; count: number; minRarity?: Rarity }
  | { type: 'minerar'; count: number }
  | { type: 'falar'; npc: NpcId }
  | { type: 'chefe'; boss: string }
  | { type: 'nivel'; level: number }
  /** Phase 22: hold the village through waves of wilds. */
  | { type: 'defender'; village: VillageId; waves: number }
  /** Phase 22: bring the materials; on turn-in the village builds it. */
  | { type: 'construir'; village: VillageId; build: string; items: Array<[ItemId, number]> }
  /** Fase 36/37: cook a dish or potion (any when `receita` is missing). */
  | { type: 'cozinhar'; receita?: ReceitaId; count: number }
  /** Fase 36/37: help wilds in need (the companion path). */
  | { type: 'ajudar'; species?: WildSpeciesId; count: number }
  /** Fase 37: pages of the lore diary unlocked (total). */
  | { type: 'lore'; count: number }
  /** Fase 37: be at a place between two hours of the day (wraps around midnight when de > ate). */
  | { type: 'vigiar'; x: number; z: number; radius: number; label: string; de: number; ate: number }
  /** Fase 37: have a companion by your side. */
  | { type: 'companheiro' }
  /** Fase 37: win a Fenda of this tier or higher. */
  | { type: 'fenda'; tier: number }
  /** Fase 37: a place in the new biomes (the MAPA agent fills LUGARES_NOVOS). */
  | { type: 'lugarNovo'; lugar: LugarNovoId; radius: number };

export interface QuestRewards {
  xp: number;
  brilhos: number;
  items?: Array<[ItemId, number]>;
  skillPoints?: number;
  rep?: Partial<Record<VillageId, number>>;
  recipe?: GearBaseId;
  /** Fase 37: affinity points with villagers. */
  afinidade?: Partial<Record<NpcId, number>>;
  /** Fase 36: a cooking recipe learned. */
  receita?: ReceitaId;
}

/** Phase 32: an option may also set a build's style (an obra) in its village; the rewards (rep may be negative) apply too. */
export interface QuestChoiceOption {
  label: string;
  reply: string;
  rewards: QuestRewards;
  obra?: { village: VillageId; build: string; estilo: string };
  /** Fase 37: the option is open only when this condition holds (see systems/historia, CONDICOES). */
  cond?: string;
  /** Fase 37: choosing it ends the campaign with this ending. */
  final?: FinalId;
}

export interface QuestDef {
  id: string;
  title: string;
  kind: QuestKind;
  act?: ActId;
  giver: QuestGiver;
  /** Who takes the quest back (defaults to the giver). */
  turnIn?: QuestGiver;
  /** One line in the journal and the tracker. */
  summary: string;
  /** What the giver says when offering it. */
  intro: string;
  /** What they say on turn-in. */
  done: string;
  objective: Objective;
  rewards: QuestRewards;
  requires?: string[];
  minLevel?: number;
  minRep?: [VillageId, number];
  /** Phase 22: the village whose quest line this belongs to. */
  village?: VillageId;
  /** Phase 22: a choice on turn-in; the chosen option's rewards come on top. */
  choice?: { prompt: string; options: QuestChoiceOption[] };
  /** Phase 32: only offered after these choices were made (quest id → option index). Branches of a quest line. */
  requiresChoice?: Array<{ quest: string; option: number }>;
  /** Fase 37: a personal request, offered from this many hearts of affinity with its giver. */
  minAfinidade?: number;
  /** Fase 37: camera scenes played when the quest is accepted and when it is turned in (ids of CENAS). */
  cena?: { inicio?: string; fim?: string };
}

export type ActId = 1 | 2 | 3 | 4 | 5;

const q = (d: QuestDef): QuestDef => d;

/** Original story: a grey Fenda is draining the elements of Verdelume, and its guardians fell under it. */
export const QUESTS: QuestDef[] = [
  // ---------- Act 1: the fields ----------
  q({
    id: 'c1_passos',
    title: L('missoes.quests.c1_passos.title'),
    kind: 'campanha',
    act: 1,
    giver: 'guia',
    summary: L('missoes.quests.c1_passos.summary'),
    intro: L('missoes.quests.c1_passos.intro'),
    done: L('missoes.quests.c1_passos.done'),
    objective: { type: 'falar', npc: 'mercador' },
    rewards: { xp: 20, brilhos: 20 },
  }),
  q({
    id: 'c1_forja',
    title: L('missoes.quests.c1_forja.title'),
    kind: 'campanha',
    act: 1,
    giver: 'guia',
    summary: L('missoes.quests.c1_forja.summary'),
    intro: L('missoes.quests.c1_forja.intro'),
    done: L('missoes.quests.c1_forja.done'),
    objective: { type: 'forjar', count: 1 },
    rewards: { xp: 30, brilhos: 10, skillPoints: 1 },
    requires: ['c1_passos'],
  }),
  q({
    id: 'c1_vale',
    title: L('missoes.quests.c1_vale.title'),
    kind: 'campanha',
    act: 1,
    giver: 'guia',
    summary: L('missoes.quests.c1_vale.summary'),
    intro: L('missoes.quests.c1_vale.intro'),
    done: L('missoes.quests.c1_vale.done'),
    objective: { type: 'explorar', x: -78, z: 22, radius: 14, label: L('missoes.quests.c1_vale.objective.label') },
    rewards: { xp: 40, brilhos: 15, rep: { vale: 10 } },
    requires: ['c1_forja'],
  }),
  q({
    id: 'c1_praga',
    title: L('missoes.quests.c1_praga.title'),
    kind: 'campanha',
    act: 1,
    giver: 'trigal',
    summary: L('missoes.quests.c1_praga.summary'),
    intro: L('missoes.quests.c1_praga.intro'),
    done: L('missoes.quests.c1_praga.done'),
    objective: { type: 'cacar', species: 'rasteiro', count: 5 },
    rewards: { xp: 60, brilhos: 40, skillPoints: 1, rep: { vale: 15 } },
    requires: ['c1_vale'],
  }),
  q({
    id: 'c1_pipo',
    title: L('missoes.quests.c1_pipo.title'),
    kind: 'campanha',
    act: 1,
    giver: 'trigal',
    turnIn: 'mercador',
    summary: L('missoes.quests.c1_pipo.summary'),
    intro: L('missoes.quests.c1_pipo.intro'),
    done: L('missoes.quests.c1_pipo.done'),
    objective: { type: 'escoltar', who: L('missoes.quests.c1_pipo.objective.who'), fromX: -74, fromZ: 18, to: 'clareira' },
    rewards: {
      xp: 70,
      brilhos: 60,
      items: [
        ['erva', 2],
        ['runaVento', 1],
      ],
      rep: { vale: 10 },
    },
    requires: ['c1_praga'],
  }),
  q({
    id: 'c1_guardiao',
    title: L('missoes.quests.c1_guardiao.title'),
    kind: 'campanha',
    act: 1,
    giver: 'trigal',
    summary: L('missoes.quests.c1_guardiao.summary'),
    intro: L('missoes.quests.c1_guardiao.intro'),
    done: L('missoes.quests.c1_guardiao.done'),
    objective: { type: 'chefe', boss: 'guardiaoVale' },
    rewards: { xp: 220, brilhos: 150, skillPoints: 2, rep: { vale: 25 } },
    requires: ['c1_pipo'],
    minLevel: 8,
  }),
  // ---------- Act 2: ice and sand ----------
  q({
    id: 'c2_geada',
    title: L('missoes.quests.c2_geada.title'),
    kind: 'campanha',
    act: 2,
    giver: 'guia',
    summary: L('missoes.quests.c2_geada.summary'),
    intro: L('missoes.quests.c2_geada.intro'),
    done: L('missoes.quests.c2_geada.done'),
    objective: { type: 'explorar', x: 6, z: -156, radius: 14, label: L('missoes.quests.c2_geada.objective.label') },
    rewards: { xp: 80, brilhos: 30, rep: { geada: 10 } },
    requires: ['c1_guardiao'],
  }),
  q({
    id: 'c2_cristais',
    title: L('missoes.quests.c2_cristais.title'),
    kind: 'campanha',
    act: 2,
    giver: 'nevasco',
    summary: L('missoes.quests.c2_cristais.summary'),
    intro: L('missoes.quests.c2_cristais.intro'),
    done: L('missoes.quests.c2_cristais.done'),
    objective: { type: 'entregar', item: 'cristalGelo', count: 6 },
    rewards: { xp: 90, brilhos: 60, rep: { geada: 20 }, skillPoints: 1 },
    requires: ['c2_geada'],
  }),
  q({
    id: 'c2_oasis',
    title: L('missoes.quests.c2_oasis.title'),
    kind: 'campanha',
    act: 2,
    giver: 'guia',
    summary: L('missoes.quests.c2_oasis.summary'),
    intro: L('missoes.quests.c2_oasis.intro'),
    done: L('missoes.quests.c2_oasis.done'),
    objective: { type: 'explorar', x: -10, z: 120, radius: 14, label: L('missoes.quests.c2_oasis.objective.label') },
    rewards: { xp: 80, brilhos: 30, rep: { oasis: 10 } },
    requires: ['c1_guardiao'],
  }),
  q({
    id: 'c2_escaldantes',
    title: L('missoes.quests.c2_escaldantes.title'),
    kind: 'campanha',
    act: 2,
    giver: 'zaira',
    summary: L('missoes.quests.c2_escaldantes.summary'),
    intro: L('missoes.quests.c2_escaldantes.intro'),
    done: L('missoes.quests.c2_escaldantes.done'),
    objective: { type: 'cacar', species: 'escaldante', count: 6, minLevel: 6 },
    rewards: { xp: 110, brilhos: 70, rep: { oasis: 20 }, skillPoints: 1 },
    requires: ['c2_oasis'],
  }),
  q({
    id: 'c2_gelo',
    title: L('missoes.quests.c2_gelo.title'),
    kind: 'campanha',
    act: 2,
    giver: 'nevasco',
    summary: L('missoes.quests.c2_gelo.summary'),
    intro: L('missoes.quests.c2_gelo.intro'),
    done: L('missoes.quests.c2_gelo.done'),
    objective: { type: 'chefe', boss: 'guardiaoGelo' },
    rewards: { xp: 300, brilhos: 200, skillPoints: 2, rep: { geada: 25 } },
    requires: ['c2_cristais'],
    minLevel: 14,
  }),
  q({
    id: 'c2_brasa',
    title: L('missoes.quests.c2_brasa.title'),
    kind: 'campanha',
    act: 2,
    giver: 'zaira',
    summary: L('missoes.quests.c2_brasa.summary'),
    intro: L('missoes.quests.c2_brasa.intro'),
    done: L('missoes.quests.c2_brasa.done'),
    objective: { type: 'chefe', boss: 'guardiaoBrasa' },
    rewards: { xp: 300, brilhos: 200, skillPoints: 2, rep: { oasis: 25 } },
    requires: ['c2_escaldantes'],
    minLevel: 14,
  }),
  // ---------- Act 3: the Fenda ----------
  q({
    id: 'c3_fenda',
    title: L('missoes.quests.c3_fenda.title'),
    kind: 'campanha',
    act: 3,
    giver: 'guia',
    summary: L('missoes.quests.c3_fenda.summary'),
    intro: L('missoes.quests.c3_fenda.intro'),
    done: L('missoes.quests.c3_fenda.done'),
    objective: { type: 'totem', totem: 'ruinaNorte' },
    rewards: { xp: 150, brilhos: 80 },
    requires: ['c2_gelo', 'c2_brasa'],
  }),
  q({
    id: 'c3_ancestral',
    title: L('missoes.quests.c3_ancestral.title'),
    kind: 'campanha',
    act: 3,
    giver: 'guia',
    summary: L('missoes.quests.c3_ancestral.summary'),
    intro: L('missoes.quests.c3_ancestral.intro'),
    done: L('missoes.quests.c3_ancestral.done'),
    objective: { type: 'nivel', level: 22 },
    rewards: { xp: 100, brilhos: 100, skillPoints: 1 },
    requires: ['c3_fenda'],
  }),
  q({
    id: 'c3_vazio',
    title: L('missoes.quests.c3_vazio.title'),
    kind: 'campanha',
    act: 3,
    giver: 'guia',
    summary: L('missoes.quests.c3_vazio.summary'),
    intro: L('missoes.quests.c3_vazio.intro'),
    done: L('missoes.quests.c3_vazio.done'),
    objective: { type: 'chefe', boss: 'vazio' },
    rewards: { xp: 800, brilhos: 600, skillPoints: 3, rep: { vale: 10, geada: 10, oasis: 10 } },
    requires: ['c3_ancestral'],
    minLevel: 22,
  }),

  // ---------- Side quests ----------
  q({
    id: 'l_frutas',
    title: L('missoes.quests.l_frutas.title'),
    kind: 'lateral',
    giver: 'mercador',
    summary: L('missoes.quests.l_frutas.summary'),
    intro: L('missoes.quests.l_frutas.intro'),
    done: L('missoes.quests.l_frutas.done'),
    objective: { type: 'entregar', item: 'frutaDoce', count: 8 },
    rewards: {
      xp: 25,
      brilhos: 45,
      items: [
        ['chaQuente', 1],
        ['sucoGelado', 1],
      ],
    },
    requires: ['c1_passos'],
  }),
  q({
    id: 'l_veios',
    title: L('missoes.quests.l_veios.title'),
    kind: 'lateral',
    giver: 'ferreiro',
    summary: L('missoes.quests.l_veios.summary'),
    intro: L('missoes.quests.l_veios.intro'),
    done: L('missoes.quests.l_veios.done'),
    objective: { type: 'minerar', count: 5 },
    rewards: { xp: 40, brilhos: 30, recipe: 'escudoCouro' },
    requires: ['c1_forja'],
  }),
  q({
    id: 'l_disciplina',
    title: L('missoes.quests.l_disciplina.title'),
    kind: 'lateral',
    giver: 'guia',
    summary: L('missoes.quests.l_disciplina.summary'),
    intro: L('missoes.quests.l_disciplina.intro'),
    done: L('missoes.quests.l_disciplina.done'),
    objective: { type: 'treinar', medal: 2 },
    rewards: { xp: 40, brilhos: 20, skillPoints: 1 },
    requires: ['c1_passos'],
  }),
  q({
    id: 'l_couro',
    title: L('missoes.quests.l_couro.title'),
    kind: 'lateral',
    giver: 'trigal',
    summary: L('missoes.quests.l_couro.summary'),
    intro: L('missoes.quests.l_couro.intro'),
    done: L('missoes.quests.l_couro.done'),
    objective: { type: 'entregar', item: 'couro', count: 6 },
    rewards: { xp: 45, brilhos: 50, rep: { vale: 15 } },
    requires: ['c1_vale'],
  }),
  q({
    id: 'l_ruinaOeste',
    title: L('missoes.quests.l_ruinaOeste.title'),
    kind: 'lateral',
    giver: 'trigal',
    summary: L('missoes.quests.l_ruinaOeste.summary'),
    intro: L('missoes.quests.l_ruinaOeste.intro'),
    done: L('missoes.quests.l_ruinaOeste.done'),
    objective: { type: 'totem', totem: 'ruinaOeste' },
    rewards: { xp: 50, brilhos: 40, rep: { vale: 10 } },
    requires: ['c1_vale'],
  }),
  q({
    id: 'l_geadinhos',
    title: L('missoes.quests.l_geadinhos.title'),
    kind: 'lateral',
    giver: 'nevasco',
    summary: L('missoes.quests.l_geadinhos.summary'),
    intro: L('missoes.quests.l_geadinhos.intro'),
    done: L('missoes.quests.l_geadinhos.done'),
    objective: { type: 'cacar', species: 'geadinho', count: 6 },
    rewards: { xp: 80, brilhos: 60, rep: { geada: 15 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'l_pele',
    title: L('missoes.quests.l_pele.title'),
    kind: 'lateral',
    giver: 'nevasco',
    summary: L('missoes.quests.l_pele.summary'),
    intro: L('missoes.quests.l_pele.intro'),
    done: L('missoes.quests.l_pele.done'),
    objective: { type: 'treinar', ground: 'defesa', medal: 3 },
    rewards: { xp: 90, brilhos: 60, skillPoints: 1, rep: { geada: 10 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'l_ambar',
    title: L('missoes.quests.l_ambar.title'),
    kind: 'lateral',
    giver: 'zaira',
    summary: L('missoes.quests.l_ambar.summary'),
    intro: L('missoes.quests.l_ambar.intro'),
    done: L('missoes.quests.l_ambar.done'),
    objective: { type: 'entregar', item: 'ambar', count: 4 },
    rewards: { xp: 90, brilhos: 80, rep: { oasis: 15 } },
    requires: ['c2_oasis'],
  }),
  q({
    id: 'l_lamina',
    title: L('missoes.quests.l_lamina.title'),
    kind: 'lateral',
    giver: 'zaira',
    summary: L('missoes.quests.l_lamina.summary'),
    intro: L('missoes.quests.l_lamina.intro'),
    done: L('missoes.quests.l_lamina.done'),
    objective: { type: 'forjar', count: 1, minRarity: 'raro' },
    rewards: { xp: 100, brilhos: 90, items: [['runaBrasa2', 1]], rep: { oasis: 10 } },
    requires: ['c2_oasis'],
  }),
  ...VILLAGE_QUESTS,
  // Fase 37: atos 4 e 5, pedidos pessoais dos moradores e missões novas.
  ...QUESTS_HISTORIA,
  ...QUESTS_PESSOAIS,
  ...QUESTS_V4,
];

export const QUEST_MAP = new Map(QUESTS.map((d) => [d.id, d]));
export const ACT_NAMES: Record<ActId, string> = {
  1: L('missoes.quests.actNames.1'),
  2: L('missoes.quests.actNames.2'),
  3: L('missoes.quests.actNames.3'),
  4: L('missoes.quests.actNames.4'),
  5: L('missoes.quests.actNames.5'),
};
export const ACT_IDS: readonly ActId[] = [1, 2, 3, 4, 5];

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(QUESTS, QUEST_MAP, ACT_NAMES, ACT_IDS);
