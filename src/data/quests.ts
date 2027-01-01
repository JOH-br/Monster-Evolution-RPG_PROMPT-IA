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
    title: 'Primeiros passos',
    kind: 'campanha',
    act: 1,
    giver: 'guia',
    summary: 'Fale com Dona Fivela, a mercadora da clareira.',
    intro: 'Antes de ir longe, conheça quem vive aqui. A Fivela vende o que você vai precisar.',
    done: 'Ótimo. Quem conhece a clareira não passa fome.',
    objective: { type: 'falar', npc: 'mercador' },
    rewards: { xp: 20, brilhos: 20 },
  }),
  q({
    id: 'c1_forja',
    title: 'Ferro e fogo',
    kind: 'campanha',
    act: 1,
    giver: 'guia',
    summary: 'Forje uma peça de equipamento com o Malho.',
    intro: 'O mundo lá fora morde. O Malho forja peças com couro, fibra e pedra-ferro. Faça a sua primeira.',
    done: 'Agora sim, parece um aventureiro. Tome um ponto de habilidade.',
    objective: { type: 'forjar', count: 1 },
    rewards: { xp: 30, brilhos: 10, skillPoints: 1 },
    requires: ['c1_passos'],
  }),
  q({
    id: 'c1_vale',
    title: 'Rumo ao Vale',
    kind: 'campanha',
    act: 1,
    giver: 'guia',
    summary: 'Chegue à Aldeia do Vale, a oeste da clareira.',
    intro: 'A oeste fica a Aldeia do Vale. A Mestra Trigal anda preocupada: o trigal está secando. Vá ver.',
    done: 'Você achou o Vale. A Trigal vai gostar de ajuda.',
    objective: { type: 'explorar', x: -78, z: 22, radius: 14, label: 'Aldeia do Vale' },
    rewards: { xp: 40, brilhos: 15, rep: { vale: 10 } },
    requires: ['c1_forja'],
  }),
  q({
    id: 'c1_praga',
    title: 'Praga no trigal',
    kind: 'campanha',
    act: 1,
    giver: 'trigal',
    summary: 'Derrote 5 Rasteiros nos campos.',
    intro: 'Os Rasteiros estão roendo as raízes. Eles não eram assim… algo cinzento os deixa famintos. Espante cinco.',
    done: 'Já dá para ouvir o trigal respirar de novo. Obrigada.',
    objective: { type: 'cacar', species: 'rasteiro', count: 5 },
    rewards: { xp: 60, brilhos: 40, skillPoints: 1, rep: { vale: 15 } },
    requires: ['c1_vale'],
  }),
  q({
    id: 'c1_pipo',
    title: 'O mascate perdido',
    kind: 'campanha',
    act: 1,
    giver: 'trigal',
    turnIn: 'mercador',
    summary: 'Leve o mascate Pipo do Vale até a clareira, perto da Fivela.',
    intro: 'O Pipo, mascate da Fivela, se perdeu aqui. Ele tem medo de andar sozinho. Leve-o de volta à clareira?',
    done: 'Pipo! Eu já achava que você tinha virado comida. Obrigada, viu? Leve isso.',
    objective: { type: 'escoltar', who: 'Pipo', fromX: -74, fromZ: 18, to: 'clareira' },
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
    title: 'O Guardião do Vale',
    kind: 'campanha',
    act: 1,
    giver: 'trigal',
    summary: 'Derrote o Guardião do Vale no bosque a oeste.',
    intro: 'O velho Guardião do bosque protegia o Vale. Agora tem os olhos cinzentos. Liberte-o, por favor.',
    done: 'O bosque voltou a cantar. O Vale nunca vai esquecer.',
    objective: { type: 'chefe', boss: 'guardiaoVale' },
    rewards: { xp: 220, brilhos: 150, skillPoints: 2, rep: { vale: 25 } },
    requires: ['c1_pipo'],
    minLevel: 8,
  }),
  // ---------- Act 2: ice and sand ----------
  q({
    id: 'c2_geada',
    title: 'Frio que queima',
    kind: 'campanha',
    act: 2,
    giver: 'guia',
    summary: 'Chegue à Vila Geada, no norte gelado.',
    intro: 'O Guardião do Vale não caiu sozinho. No norte, a Vila Geada mandou um corvo: o lago congelou ao contrário.',
    done: 'Você aguentou o frio. O Nevasco espera.',
    objective: { type: 'explorar', x: 6, z: -156, radius: 14, label: 'Vila Geada' },
    rewards: { xp: 80, brilhos: 30, rep: { geada: 10 } },
    requires: ['c1_guardiao'],
  }),
  q({
    id: 'c2_cristais',
    title: 'Cristais para o inverno',
    kind: 'campanha',
    act: 2,
    giver: 'nevasco',
    summary: 'Entregue 6 Cristais de gelo ao Nevasco.',
    intro: 'Hum. Precisamos de cristais para as lamparinas. Seis. Os veios azuis dão, e os Geadinhos também.',
    done: 'Lamparinas acesas. A vila vai dormir quente.',
    objective: { type: 'entregar', item: 'cristalGelo', count: 6 },
    rewards: { xp: 90, brilhos: 60, rep: { geada: 20 }, skillPoints: 1 },
    requires: ['c2_geada'],
  }),
  q({
    id: 'c2_oasis',
    title: 'Areias inquietas',
    kind: 'campanha',
    act: 2,
    giver: 'guia',
    summary: 'Chegue ao Oásis Rubro, nas dunas do sul.',
    intro: 'Do sul também vêm notícias: a cratera de brasa está fervendo. A Zaira cuida do Oásis Rubro.',
    done: 'As dunas te deixaram passar. Bom sinal.',
    objective: { type: 'explorar', x: -10, z: 120, radius: 14, label: 'Oásis Rubro' },
    rewards: { xp: 80, brilhos: 30, rep: { oasis: 10 } },
    requires: ['c1_guardiao'],
  }),
  q({
    id: 'c2_escaldantes',
    title: 'Escamas quentes',
    kind: 'campanha',
    act: 2,
    giver: 'zaira',
    summary: 'Derrote 6 Escaldantes de nível 6 ou mais.',
    intro: 'Os Escaldantes estão rondando a água. Só os fortes vêm até aqui. Mostre a eles quem manda: seis.',
    done: 'O oásis respira. Você tem o sangue quente, pequeno.',
    objective: { type: 'cacar', species: 'escaldante', count: 6, minLevel: 6 },
    rewards: { xp: 110, brilhos: 70, rep: { oasis: 20 }, skillPoints: 1 },
    requires: ['c2_oasis'],
  }),
  q({
    id: 'c2_gelo',
    title: 'O lago ao contrário',
    kind: 'campanha',
    act: 2,
    giver: 'nevasco',
    summary: 'Derrote o Guardião do Gelo no lago congelado.',
    intro: 'O Guardião do lago gela tudo o que toca. Liberte-o antes que a vila vire estátua.',
    done: 'O gelo voltou a ser gelo. Herói da Geada, é o que você é.',
    objective: { type: 'chefe', boss: 'guardiaoGelo' },
    rewards: { xp: 300, brilhos: 200, skillPoints: 2, rep: { geada: 25 } },
    requires: ['c2_cristais'],
    minLevel: 14,
  }),
  q({
    id: 'c2_brasa',
    title: 'A cratera ferve',
    kind: 'campanha',
    act: 2,
    giver: 'zaira',
    summary: 'Derrote o Guardião de Brasa na cratera.',
    intro: 'Na cratera mora o Guardião de Brasa. Ele está queimando o próprio lar. Acabe com isso.',
    done: 'A cratera dorme de novo. O Oásis é seu.',
    objective: { type: 'chefe', boss: 'guardiaoBrasa' },
    rewards: { xp: 300, brilhos: 200, skillPoints: 2, rep: { oasis: 25 } },
    requires: ['c2_escaldantes'],
    minLevel: 14,
  }),
  // ---------- Act 3: the Fenda ----------
  q({
    id: 'c3_fenda',
    title: 'A Fenda',
    kind: 'campanha',
    act: 3,
    giver: 'guia',
    summary: 'Ache o totem da Ruína do Norte, perto da Fenda.',
    intro: 'Três guardiões, três correntes cinzentas. Todas puxam para o nordeste, para a velha ruína. A Fenda está lá.',
    done: 'Então é verdade… a Fenda se abriu. Prepare-se.',
    objective: { type: 'totem', totem: 'ruinaNorte' },
    rewards: { xp: 150, brilhos: 80 },
    requires: ['c2_gelo', 'c2_brasa'],
  }),
  q({
    id: 'c3_ancestral',
    title: 'Força ancestral',
    kind: 'campanha',
    act: 3,
    giver: 'guia',
    summary: 'Chegue ao nível 22.',
    intro: 'O que mora na Fenda é antigo. Só um corpo que mesclou tudo o que viveu aguenta encará-lo. Cresça.',
    done: 'Você virou algo que eu nunca vi. Está pronto.',
    objective: { type: 'nivel', level: 22 },
    rewards: { xp: 100, brilhos: 100, skillPoints: 1 },
    requires: ['c3_fenda'],
  }),
  q({
    id: 'c3_vazio',
    title: 'O Vazio',
    kind: 'campanha',
    act: 3,
    giver: 'guia',
    summary: 'Feche a Fenda: derrote o Vazio.',
    intro: 'Entre na Fenda e derrote o Vazio. Volte vivo. É tudo o que eu peço.',
    done: 'Os elementos voltaram. Verdelume respira. E foi você, pequeno monstro.',
    objective: { type: 'chefe', boss: 'vazio' },
    rewards: { xp: 800, brilhos: 600, skillPoints: 3, rep: { vale: 10, geada: 10, oasis: 10 } },
    requires: ['c3_ancestral'],
    minLevel: 22,
  }),

  // ---------- Side quests ----------
  q({
    id: 'l_frutas',
    title: 'Doce de fruta',
    kind: 'lateral',
    giver: 'mercador',
    summary: 'Entregue 8 Frutas-doces à Fivela.',
    intro: 'Quero fazer doce para vender, mas não saio da banca. Me traz oito frutas-doces?',
    done: 'Que cheiro! Tome, para você e para a viagem.',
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
    title: 'Veio bom',
    kind: 'lateral',
    giver: 'ferreiro',
    summary: 'Minere 5 veios de pedra.',
    intro: 'Quero saber se você aguenta trabalho de verdade. Minere cinco veios, de qualquer lugar.',
    done: 'Braço firme! Tome um molde que eu guardava: Escudo de couro.',
    objective: { type: 'minerar', count: 5 },
    rewards: { xp: 40, brilhos: 30, recipe: 'escudoCouro' },
    requires: ['c1_forja'],
  }),
  q({
    id: 'l_disciplina',
    title: 'Disciplina',
    kind: 'lateral',
    giver: 'guia',
    summary: 'Ganhe uma medalha de prata em qualquer campo de treino.',
    intro: 'Os campos de treino em volta da clareira não estão aí de enfeite. Traga uma prata.',
    done: 'Disciplina é metade da força. Tome um ponto de habilidade.',
    objective: { type: 'treinar', medal: 2 },
    rewards: { xp: 40, brilhos: 20, skillPoints: 1 },
    requires: ['c1_passos'],
  }),
  q({
    id: 'l_couro',
    title: 'Couro para o celeiro',
    kind: 'lateral',
    giver: 'trigal',
    summary: 'Entregue 6 Couros leves à Mestra Trigal.',
    intro: 'O telhado do celeiro rasgou. Seis couros leves resolvem.',
    done: 'Celeiro seco, trigo seguro. Muito obrigada.',
    objective: { type: 'entregar', item: 'couro', count: 6 },
    rewards: { xp: 45, brilhos: 50, rep: { vale: 15 } },
    requires: ['c1_vale'],
  }),
  q({
    id: 'l_ruinaOeste',
    title: 'A ruína do oeste',
    kind: 'lateral',
    giver: 'trigal',
    summary: 'Ache o totem da Ruína do Oeste.',
    intro: 'Bem a oeste tem uma ruína com um totem antigo. Dizem que quem acende o totem volta lá num piscar de olhos.',
    done: 'Você acendeu! Agora dá para viajar até lá pelo mapa.',
    objective: { type: 'totem', totem: 'ruinaOeste' },
    rewards: { xp: 50, brilhos: 40, rep: { vale: 10 } },
    requires: ['c1_vale'],
  }),
  q({
    id: 'l_geadinhos',
    title: 'Geadinhos famintos',
    kind: 'lateral',
    giver: 'nevasco',
    summary: 'Derrote 6 Geadinhos.',
    intro: 'Os Geadinhos estão rondando a vila à noite. Seis a menos já ajuda.',
    done: 'Agora a gente dorme. Bom trabalho.',
    objective: { type: 'cacar', species: 'geadinho', count: 6 },
    rewards: { xp: 80, brilhos: 60, rep: { geada: 15 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'l_pele',
    title: 'Pele dura',
    kind: 'lateral',
    giver: 'nevasco',
    summary: 'Ganhe uma medalha de ouro na Cachoeira (Defesa).',
    intro: 'Aqui no norte só fica quem aguenta pancada. Volte com ouro na Cachoeira da clareira.',
    done: 'Pele de rocha. Tome, um ponto de habilidade.',
    objective: { type: 'treinar', ground: 'defesa', medal: 3 },
    rewards: { xp: 90, brilhos: 60, skillPoints: 1, rep: { geada: 10 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'l_ambar',
    title: 'Âmbar raro',
    kind: 'lateral',
    giver: 'zaira',
    summary: 'Entregue 4 Âmbares de brasa à Zaira.',
    intro: 'Âmbar de brasa guarda o calor das dunas. Os veios laranja dão. Quatro, por favor.',
    done: 'Lindo. Vou fazer amuletos para as crianças.',
    objective: { type: 'entregar', item: 'ambar', count: 4 },
    rewards: { xp: 90, brilhos: 80, rep: { oasis: 15 } },
    requires: ['c2_oasis'],
  }),
  q({
    id: 'l_lamina',
    title: 'Lâmina do deserto',
    kind: 'lateral',
    giver: 'zaira',
    summary: 'Forje uma peça rara ou melhor.',
    intro: 'Quero ver do que o seu ferreiro é capaz. Traga uma peça rara, épica ou lendária forjada por você.',
    done: 'Boa forja. Fale com o Malho que eu mandei lembranças.',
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
  1: 'Ato 1: O Vale',
  2: 'Ato 2: Gelo e Brasa',
  3: 'Ato 3: A Fenda',
  4: 'Ato 4: Os Ecos',
  5: 'Ato 5: O Coração de Verdelume',
};
export const ACT_IDS: readonly ActId[] = [1, 2, 3, 4, 5];
