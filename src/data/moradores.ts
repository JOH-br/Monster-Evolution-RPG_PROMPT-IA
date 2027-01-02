import type { ItemId } from './items';
import type { NpcId } from './npcs';
import type { QuestDef } from './quests';
import type { ReceitaId } from './receitas';

import { L, ativarTextos } from '../i18n';
/**
 * Afinidade com os moradores (fase 37): gostos de presente, dia favorito, três trechos de história
 * (abertos com 1, 3 e 5 corações), o presente de cada marco e um pedido pessoal por morador.
 */

export const AFINIDADE_MAX = 100;
export const PONTOS_POR_CORACAO = 20;
export const CORACOES_MAX = 5;
/** Corações para o pedido pessoal aparecer. */
export const CORACOES_PEDIDO = 2;
/** Corações que abrem cada trecho de história. */
export const CORACOES_HISTORIA: readonly number[] = [1, 3, 5];

export const GANHO = { amado: 8, gosta: 4, neutro: 1, naoGosta: -2, conversa: 2, pedido: 15 } as const;
export type Reacao = 'amado' | 'gosta' | 'neutro' | 'naoGosta';
export const REACAO_LABEL: Record<Reacao, string> = {
  amado: L('moradores.moradores.reacaoLabel.amado'),
  gosta: L('moradores.moradores.reacaoLabel.gosta'),
  neutro: L('moradores.moradores.reacaoLabel.neutro'),
  naoGosta: L('moradores.moradores.reacaoLabel.naoGosta'),
};
/** Um item entre os últimos tantos presentes cai uma faixa. */
export const MEMORIA_PRESENTES = 3;

export const DIAS_SEMANA: readonly string[] = [
  L('moradores.moradores.diasSemana.0'),
  L('moradores.moradores.diasSemana.1'),
  L('moradores.moradores.diasSemana.2'),
  L('moradores.moradores.diasSemana.3'),
  L('moradores.moradores.diasSemana.4'),
  L('moradores.moradores.diasSemana.5'),
  L('moradores.moradores.diasSemana.6'),
];

export interface MoradorDef {
  id: NpcId;
  amados: ItemId[];
  gosta: ItemId[];
  naoGosta: ItemId[];
  /** Dia da semana do jogo (0 a 6) em que o presente vale o dobro. */
  diaFavorito: number;
  /** Três trechos, abertos com 1, 3 e 5 corações. */
  historias: [string, string, string];
  /** O que o morador dá com 3 corações (uma receita, ou um item se a receita já for conhecida). */
  marco3: { receita?: ReceitaId; item: [ItemId, number] };
  /** O presente dos 5 corações. */
  marco5: [ItemId, number];
  /** O que diz ao receber o presente amado. */
  obrigado: string;
}

const m = (d: MoradorDef): MoradorDef => d;

export const MORADORES: Record<NpcId, MoradorDef> = {
  guia: m({
    id: 'guia',
    amados: ['chaQuente', 'tortaMel'],
    gosta: ['erva', 'mel', 'ensopado'],
    naoGosta: ['carnePimenta'],
    diaFavorito: 0,
    historias: [L('moradores.moradores.guia.historias.0'), L('moradores.moradores.guia.historias.1'), L('moradores.moradores.guia.historias.2')],
    marco3: { item: ['erva', 4] },
    marco5: ['runaMente3', 1],
    obrigado: L('moradores.moradores.guia.obrigado'),
  }),
  mercador: m({
    id: 'mercador',
    amados: ['ambar', 'mel'],
    gosta: ['frutaDoce', 'espetoFruta', 'areiaVitrea'],
    naoGosta: ['pedraFerro'],
    diaFavorito: 1,
    historias: [L('moradores.moradores.mercador.historias.0'), L('moradores.moradores.mercador.historias.1'), L('moradores.moradores.mercador.historias.2')],
    marco3: { item: ['mel', 3] },
    marco5: ['runaVento3', 1],
    obrigado: L('moradores.moradores.mercador.obrigado'),
  }),
  ferreiro: m({
    id: 'ferreiro',
    amados: ['carnePimenta', 'pedraFerro'],
    gosta: ['carneTostada', 'escama', 'ensopado'],
    naoGosta: ['fibra'],
    diaFavorito: 2,
    historias: [L('moradores.moradores.ferreiro.historias.0'), L('moradores.moradores.ferreiro.historias.1'), L('moradores.moradores.ferreiro.historias.2')],
    marco3: { receita: 'pocaoCasca', item: ['pedraFerro', 6] },
    marco5: ['runaForca3', 1],
    obrigado: L('moradores.moradores.ferreiro.obrigado'),
  }),
  trigal: m({
    id: 'trigal',
    amados: ['tortaMel', 'frutaDoce'],
    gosta: ['mel', 'fibra', 'espetoFruta'],
    naoGosta: ['escama'],
    diaFavorito: 3,
    historias: [L('moradores.moradores.trigal.historias.0'), L('moradores.moradores.trigal.historias.1'), L('moradores.moradores.trigal.historias.2')],
    marco3: { item: ['frutaDoce', 8] },
    marco5: ['runaCasca3', 1],
    obrigado: L('moradores.moradores.trigal.obrigado'),
  }),
  nevasco: m({
    id: 'nevasco',
    amados: ['ensopado', 'cristalGelo'],
    gosta: ['chaQuente', 'peixeBrasa', 'couro'],
    naoGosta: ['sucoGelado'],
    diaFavorito: 4,
    historias: [L('moradores.moradores.nevasco.historias.0'), L('moradores.moradores.nevasco.historias.1'), L('moradores.moradores.nevasco.historias.2')],
    marco3: { item: ['chaQuente', 4] },
    marco5: ['runaBrasa3', 1],
    obrigado: L('moradores.moradores.nevasco.obrigado'),
  }),
  zaira: m({
    id: 'zaira',
    amados: ['sucoGelado', 'saladaGelada'],
    gosta: ['ambar', 'areiaVitrea', 'cantil'],
    naoGosta: ['chaQuente'],
    diaFavorito: 5,
    historias: [L('moradores.moradores.zaira.historias.0'), L('moradores.moradores.zaira.historias.1'), L('moradores.moradores.zaira.historias.2')],
    marco3: { receita: 'pocaoOrvalho', item: ['sucoGelado', 4] },
    marco5: ['runaMare3', 1],
    obrigado: L('moradores.moradores.zaira.obrigado'),
  }),
  moleiro: m({
    id: 'moleiro',
    amados: ['ensopado', 'raizAssada'],
    gosta: ['fibra', 'carneTostada'],
    naoGosta: ['cristalGelo'],
    diaFavorito: 6,
    historias: [L('moradores.moradores.moleiro.historias.0'), L('moradores.moradores.moleiro.historias.1'), L('moradores.moradores.moleiro.historias.2')],
    marco3: { item: ['raizAssada', 5] },
    marco5: ['runaForca2', 2],
    obrigado: L('moradores.moradores.moleiro.obrigado'),
  }),
  colmeia: m({
    id: 'colmeia',
    amados: ['frutaDoce', 'tortaMel'],
    gosta: ['erva', 'fibra'],
    naoGosta: ['carnePimenta'],
    diaFavorito: 0,
    historias: [L('moradores.moradores.colmeia.historias.0'), L('moradores.moradores.colmeia.historias.1'), L('moradores.moradores.colmeia.historias.2')],
    marco3: { receita: 'tortaMel', item: ['mel', 3] },
    marco5: ['runaVento2', 2],
    obrigado: L('moradores.moradores.colmeia.obrigado'),
  }),
  bruma: m({
    id: 'bruma',
    amados: ['peixe', 'peixeBrasa'],
    gosta: ['chaQuente', 'cristalGelo'],
    naoGosta: ['areiaVitrea'],
    diaFavorito: 1,
    historias: [L('moradores.moradores.bruma.historias.0'), L('moradores.moradores.bruma.historias.1'), L('moradores.moradores.bruma.historias.2')],
    marco3: { receita: 'peixeBrasa', item: ['peixe', 4] },
    marco5: ['runaMare2', 2],
    obrigado: L('moradores.moradores.bruma.obrigado'),
  }),
  tecela: m({
    id: 'tecela',
    amados: ['couro', 'tonicoMente'],
    gosta: ['chaQuente', 'mel', 'fibra'],
    naoGosta: ['escama'],
    diaFavorito: 2,
    historias: [L('moradores.moradores.tecela.historias.0'), L('moradores.moradores.tecela.historias.1'), L('moradores.moradores.tecela.historias.2')],
    marco3: { receita: 'tonicoMente', item: ['chaQuente', 3] },
    marco5: ['runaCasca2', 2],
    obrigado: L('moradores.moradores.tecela.obrigado'),
  }),
  duna: m({
    id: 'duna',
    amados: ['areiaVitrea', 'cantil'],
    gosta: ['sucoGelado', 'couro', 'pocaoOrvalho'],
    naoGosta: ['cristalGelo'],
    diaFavorito: 3,
    historias: [L('moradores.moradores.duna.historias.0'), L('moradores.moradores.duna.historias.1'), L('moradores.moradores.duna.historias.2')],
    marco3: { receita: 'pocaoPluma', item: ['cantil', 4] },
    marco5: ['runaVento3', 1],
    obrigado: L('moradores.moradores.duna.obrigado'),
  }),
  ferrolho: m({
    id: 'ferrolho',
    amados: ['pedraFerro', 'carnePimenta'],
    gosta: ['ambar', 'areiaVitrea', 'raizAssada'],
    naoGosta: ['mel'],
    diaFavorito: 4,
    historias: [L('moradores.moradores.ferrolho.historias.0'), L('moradores.moradores.ferrolho.historias.1'), L('moradores.moradores.ferrolho.historias.2')],
    marco3: { item: ['pedraFerro', 8] },
    marco5: ['runaCasca3', 1],
    obrigado: L('moradores.moradores.ferrolho.obrigado'),
  }),
};

export const MORADOR_IDS = Object.keys(MORADORES) as NpcId[];

// ---------- Pedidos pessoais (um por morador, com 2 corações) ----------

const q = (d: QuestDef): QuestDef => d;
const pedido = (npc: NpcId, d: Omit<QuestDef, 'kind' | 'giver' | 'minAfinidade'> & { xp: number; brilhos: number }): QuestDef => {
  const { xp, brilhos, ...rest } = d;
  return q({
    ...rest,
    kind: 'lateral',
    giver: npc,
    minAfinidade: CORACOES_PEDIDO,
    rewards: { ...rest.rewards, xp, brilhos, afinidade: { ...rest.rewards.afinidade, [npc]: GANHO.pedido } },
  });
};

export const QUESTS_PESSOAIS: QuestDef[] = [
  pedido('guia', {
    id: 'p_tomo',
    title: L('moradores.moradores.questsPessoais.guia.p_tomo.title'),
    summary: L('moradores.moradores.questsPessoais.guia.p_tomo.summary'),
    intro: L('moradores.moradores.questsPessoais.guia.p_tomo.intro'),
    done: L('moradores.moradores.questsPessoais.guia.p_tomo.done'),
    objective: { type: 'explorar', x: -30, z: -62, radius: 8, label: L('moradores.moradores.questsPessoais.guia.p_tomo.objective.label') },
    rewards: { xp: 0, brilhos: 0, items: [['chaQuente', 2]] },
    requires: ['c1_passos'],
    xp: 140,
    brilhos: 80,
  }),
  pedido('mercador', {
    id: 'p_fivela',
    title: L('moradores.moradores.questsPessoais.mercador.p_fivela.title'),
    summary: L('moradores.moradores.questsPessoais.mercador.p_fivela.summary'),
    intro: L('moradores.moradores.questsPessoais.mercador.p_fivela.intro'),
    done: L('moradores.moradores.questsPessoais.mercador.p_fivela.done'),
    objective: { type: 'vigiar', x: -7, z: -6, radius: 6, label: L('moradores.moradores.questsPessoais.mercador.p_fivela.objective.label'), de: 22, ate: 2 },
    rewards: { xp: 0, brilhos: 0, items: [['mel', 2]] },
    requires: ['c1_passos'],
    xp: 130,
    brilhos: 90,
  }),
  pedido('ferreiro', {
    id: 'p_malho',
    title: L('moradores.moradores.questsPessoais.ferreiro.p_malho.title'),
    summary: L('moradores.moradores.questsPessoais.ferreiro.p_malho.summary'),
    intro: L('moradores.moradores.questsPessoais.ferreiro.p_malho.intro'),
    done: L('moradores.moradores.questsPessoais.ferreiro.p_malho.done'),
    objective: { type: 'forjar', count: 1, minRarity: 'epico' },
    rewards: { xp: 0, brilhos: 0, items: [['ambar', 3]] },
    requires: ['c1_forja'],
    xp: 220,
    brilhos: 120,
  }),
  pedido('trigal', {
    id: 'p_trigal',
    title: L('moradores.moradores.questsPessoais.trigal.p_trigal.title'),
    summary: L('moradores.moradores.questsPessoais.trigal.p_trigal.summary'),
    intro: L('moradores.moradores.questsPessoais.trigal.p_trigal.intro'),
    done: L('moradores.moradores.questsPessoais.trigal.p_trigal.done'),
    objective: { type: 'ajudar', count: 2 },
    rewards: { xp: 0, brilhos: 0, items: [['frutaDoce', 6]] },
    requires: ['c1_vale'],
    xp: 160,
    brilhos: 90,
  }),
  pedido('nevasco', {
    id: 'p_nevasco',
    title: L('moradores.moradores.questsPessoais.nevasco.p_nevasco.title'),
    summary: L('moradores.moradores.questsPessoais.nevasco.p_nevasco.summary'),
    intro: L('moradores.moradores.questsPessoais.nevasco.p_nevasco.intro'),
    done: L('moradores.moradores.questsPessoais.nevasco.p_nevasco.done'),
    objective: { type: 'falar', npc: 'bruma' },
    rewards: { xp: 0, brilhos: 0, afinidade: { bruma: 6 } },
    requires: ['c2_geada'],
    xp: 160,
    brilhos: 90,
  }),
  pedido('zaira', {
    id: 'p_zaira',
    title: L('moradores.moradores.questsPessoais.zaira.p_zaira.title'),
    summary: L('moradores.moradores.questsPessoais.zaira.p_zaira.summary'),
    intro: L('moradores.moradores.questsPessoais.zaira.p_zaira.intro'),
    done: L('moradores.moradores.questsPessoais.zaira.p_zaira.done'),
    objective: { type: 'vigiar', x: 40, z: 108, radius: 8, label: L('moradores.moradores.questsPessoais.zaira.p_zaira.objective.label'), de: 21, ate: 3 },
    rewards: { xp: 0, brilhos: 0, items: [['sucoGelado', 3]] },
    requires: ['c2_oasis'],
    xp: 180,
    brilhos: 100,
  }),
  pedido('moleiro', {
    id: 'p_grao',
    title: L('moradores.moradores.questsPessoais.moleiro.p_grao.title'),
    summary: L('moradores.moradores.questsPessoais.moleiro.p_grao.summary'),
    intro: L('moradores.moradores.questsPessoais.moleiro.p_grao.intro'),
    done: L('moradores.moradores.questsPessoais.moleiro.p_grao.done'),
    objective: { type: 'cozinhar', receita: 'ensopado', count: 1 },
    rewards: { xp: 0, brilhos: 0, items: [['raizAssada', 4]] },
    requires: ['c1_vale'],
    xp: 150,
    brilhos: 80,
  }),
  pedido('colmeia', {
    id: 'p_tita',
    title: L('moradores.moradores.questsPessoais.colmeia.p_tita.title'),
    summary: L('moradores.moradores.questsPessoais.colmeia.p_tita.summary'),
    intro: L('moradores.moradores.questsPessoais.colmeia.p_tita.intro'),
    done: L('moradores.moradores.questsPessoais.colmeia.p_tita.done'),
    objective: { type: 'escoltar', who: L('moradores.moradores.questsPessoais.colmeia.p_tita.objective.who'), fromX: -104, fromZ: 44, to: 'vale' },
    rewards: { xp: 0, brilhos: 0, items: [['mel', 3]] },
    requires: ['c1_vale'],
    xp: 160,
    brilhos: 90,
  }),
  pedido('bruma', {
    id: 'p_bruma',
    title: L('moradores.moradores.questsPessoais.bruma.p_bruma.title'),
    summary: L('moradores.moradores.questsPessoais.bruma.p_bruma.summary'),
    intro: L('moradores.moradores.questsPessoais.bruma.p_bruma.intro'),
    done: L('moradores.moradores.questsPessoais.bruma.p_bruma.done'),
    objective: { type: 'treinar', ground: 'mente', medal: 2 },
    rewards: { xp: 0, brilhos: 0, items: [['peixe', 3]] },
    requires: ['c2_geada'],
    xp: 170,
    brilhos: 90,
  }),
  pedido('tecela', {
    id: 'p_la',
    title: L('moradores.moradores.questsPessoais.tecela.p_la.title'),
    summary: L('moradores.moradores.questsPessoais.tecela.p_la.summary'),
    intro: L('moradores.moradores.questsPessoais.tecela.p_la.intro'),
    done: L('moradores.moradores.questsPessoais.tecela.p_la.done'),
    objective: { type: 'companheiro' },
    rewards: { xp: 0, brilhos: 0, items: [['couro', 4]] },
    requires: ['c2_geada'],
    xp: 180,
    brilhos: 90,
  }),
  pedido('duna', {
    id: 'p_duna',
    title: L('moradores.moradores.questsPessoais.duna.p_duna.title'),
    summary: L('moradores.moradores.questsPessoais.duna.p_duna.summary'),
    intro: L('moradores.moradores.questsPessoais.duna.p_duna.intro'),
    done: L('moradores.moradores.questsPessoais.duna.p_duna.done'),
    objective: { type: 'totem', totem: 'dunasLeste' },
    rewards: { xp: 0, brilhos: 0, items: [['areiaVitrea', 5]] },
    requires: ['c2_oasis'],
    xp: 200,
    brilhos: 110,
  }),
  pedido('ferrolho', {
    id: 'p_ferrolho',
    title: L('moradores.moradores.questsPessoais.ferrolho.p_ferrolho.title'),
    summary: L('moradores.moradores.questsPessoais.ferrolho.p_ferrolho.summary'),
    intro: L('moradores.moradores.questsPessoais.ferrolho.p_ferrolho.intro'),
    done: L('moradores.moradores.questsPessoais.ferrolho.p_ferrolho.done'),
    objective: { type: 'fenda', tier: 3 },
    rewards: { xp: 0, brilhos: 0, items: [['pedraFerro', 6]] },
    requires: ['c2_oasis'],
    xp: 220,
    brilhos: 120,
  }),
];

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(
  AFINIDADE_MAX,
  PONTOS_POR_CORACAO,
  CORACOES_MAX,
  CORACOES_PEDIDO,
  CORACOES_HISTORIA,
  GANHO,
  REACAO_LABEL,
  MEMORIA_PRESENTES,
  DIAS_SEMANA,
  MORADORES,
  MORADOR_IDS,
  QUESTS_PESSOAIS,
);
