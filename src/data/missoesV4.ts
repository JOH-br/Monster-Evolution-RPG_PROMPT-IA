import { ARENAS_31, ENTRADAS_MASMORRA, NINHOS } from './lugares31';
import { TOTEMS } from './places';
import type { QuestDef } from './quests';

import { L, ativarTextos } from '../i18n';
const ninho = (id: string) => NINHOS.find((n) => n.id === id)!;

/**
 * Missões novas da v4 (fase 37) que não são da campanha nem pedidos pessoais: quatro laterais que ensinam
 * os sistemas novos (companheiro, culinária, lore) e seis para os biomas novos do agente MAPA.
 */

/**
 * Lugares dos biomas novos (pântano, planalto e masmorras), que o agente MAPA preenche com { x, z, label }.
 * Enquanto um lugar for null, a missão que depende dele não é oferecida (systems/quests, questBlock).
 */
export type LugarNovoId = 'pantanoLuzes' | 'pantanoRa' | 'planaltoVento' | 'planaltoPipas' | 'masmorraPorta' | 'masmorraEco';
export const LUGAR_NOVO_IDS: readonly LugarNovoId[] = ['pantanoLuzes', 'pantanoRa', 'planaltoVento', 'planaltoPipas', 'masmorraPorta', 'masmorraEco'];

export interface LugarNovo {
  x: number;
  z: number;
  label: string;
}

/** O que cada lugar deve ser, para quem for preencher. */
export const LUGAR_NOVO_PEDIDO: Record<LugarNovoId, string> = {
  pantanoLuzes: L('missoes.missoesV4.lugarNovoPedido.pantanoLuzes'),
  pantanoRa: L('missoes.missoesV4.lugarNovoPedido.pantanoRa'),
  planaltoVento: L('missoes.missoesV4.lugarNovoPedido.planaltoVento'),
  planaltoPipas: L('missoes.missoesV4.lugarNovoPedido.planaltoPipas'),
  masmorraPorta: L('missoes.missoesV4.lugarNovoPedido.masmorraPorta'),
  masmorraEco: L('missoes.missoesV4.lugarNovoPedido.masmorraEco'),
};

/**
 * Preenchido na integração com os lugares do MAPA (fase 31): totens de `places.ts` e entradas, ninhos e arenas de
 * `lugares31.ts`. As masmorras são espaços à parte; as missões contam a chegada na entrada de cada uma.
 */
export const LUGARES_NOVOS: Record<LugarNovoId, LugarNovo | null> = {
  pantanoLuzes: {
    x: TOTEMS.brejo.x,
    z: TOTEMS.brejo.z,
    get label() {
      return TOTEMS.brejo.name;
    },
  },
  pantanoRa: { x: ninho('ninho-juncal').x, z: ninho('ninho-juncal').z, label: L('missoes.missoesV4.lugaresNovos.pantanoRa.label') },
  planaltoVento: {
    x: TOTEMS.planaltoVento.x,
    z: TOTEMS.planaltoVento.z,
    get label() {
      return TOTEMS.planaltoVento.name;
    },
  },
  planaltoPipas: {
    x: ARENAS_31.arenaPlanalto.x,
    z: ARENAS_31.arenaPlanalto.z,
    get label() {
      return ARENAS_31.arenaPlanalto.nome;
    },
  },
  masmorraPorta: {
    x: ENTRADAS_MASMORRA.grutaMusgo.x,
    z: ENTRADAS_MASMORRA.grutaMusgo.z,
    get label() {
      return ENTRADAS_MASMORRA.grutaMusgo.nome;
    },
  },
  masmorraEco: {
    x: ENTRADAS_MASMORRA.fendaVentos.x,
    z: ENTRADAS_MASMORRA.fendaVentos.z,
    get label() {
      return ENTRADAS_MASMORRA.fendaVentos.nome;
    },
  },
};

const q = (d: QuestDef): QuestDef => d;

export const QUESTS_V4: QuestDef[] = [
  // ---------- Laterais dos sistemas novos ----------
  q({
    id: 'l_amigo',
    title: L('missoes.missoesV4.questsV4.l_amigo.title'),
    kind: 'lateral',
    giver: 'guia',
    summary: L('missoes.missoesV4.questsV4.l_amigo.summary'),
    intro: L('missoes.missoesV4.questsV4.l_amigo.intro'),
    done: L('missoes.missoesV4.questsV4.l_amigo.done'),
    objective: { type: 'ajudar', count: 1 },
    rewards: { xp: 80, brilhos: 40, items: [['erva', 2]] },
    requires: ['c1_forja'],
  }),
  q({
    id: 'l_cozinha',
    title: L('missoes.missoesV4.questsV4.l_cozinha.title'),
    kind: 'lateral',
    giver: 'mercador',
    summary: L('missoes.missoesV4.questsV4.l_cozinha.summary'),
    intro: L('missoes.missoesV4.questsV4.l_cozinha.intro'),
    done: L('missoes.missoesV4.questsV4.l_cozinha.done'),
    objective: { type: 'cozinhar', count: 2 },
    rewards: { xp: 70, brilhos: 50, receita: 'carnePimenta' },
    requires: ['c1_passos'],
  }),
  q({
    id: 'l_pedras',
    title: L('missoes.missoesV4.questsV4.l_pedras.title'),
    kind: 'lateral',
    giver: 'guia',
    summary: L('missoes.missoesV4.questsV4.l_pedras.summary'),
    intro: L('missoes.missoesV4.questsV4.l_pedras.intro'),
    done: L('missoes.missoesV4.questsV4.l_pedras.done'),
    objective: { type: 'lore', count: 3 },
    rewards: { xp: 90, brilhos: 60, skillPoints: 1 },
    requires: ['c1_forja'],
  }),
  q({
    id: 'l_coruja',
    title: L('missoes.missoesV4.questsV4.l_coruja.title'),
    kind: 'lateral',
    giver: 'colmeia',
    summary: L('missoes.missoesV4.questsV4.l_coruja.summary'),
    intro: L('missoes.missoesV4.questsV4.l_coruja.intro'),
    done: L('missoes.missoesV4.questsV4.l_coruja.done'),
    objective: { type: 'cozinhar', receita: 'pocaoCoruja', count: 1 },
    rewards: { xp: 90, brilhos: 50, items: [['mel', 2]], afinidade: { colmeia: 5 } },
    requires: ['c1_vale'],
  }),
  // ---------- Para os biomas novos (o lugar é dado a preencher) ----------
  q({
    id: 'n_luzes',
    title: L('missoes.missoesV4.questsV4.n_luzes.title'),
    kind: 'lateral',
    giver: 'trigal',
    summary: L('missoes.missoesV4.questsV4.n_luzes.summary'),
    intro: L('missoes.missoesV4.questsV4.n_luzes.intro'),
    done: L('missoes.missoesV4.questsV4.n_luzes.done'),
    objective: { type: 'lugarNovo', lugar: 'pantanoLuzes', radius: 12 },
    rewards: { xp: 200, brilhos: 110, rep: { vale: 6 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'n_ra',
    title: L('missoes.missoesV4.questsV4.n_ra.title'),
    kind: 'lateral',
    giver: 'colmeia',
    summary: L('missoes.missoesV4.questsV4.n_ra.summary'),
    intro: L('missoes.missoesV4.questsV4.n_ra.intro'),
    done: L('missoes.missoesV4.questsV4.n_ra.done'),
    objective: { type: 'lugarNovo', lugar: 'pantanoRa', radius: 8 },
    rewards: { xp: 200, brilhos: 110, afinidade: { colmeia: 5 } },
    requires: ['n_luzes'],
  }),
  q({
    id: 'n_vento',
    title: L('missoes.missoesV4.questsV4.n_vento.title'),
    kind: 'lateral',
    giver: 'nevasco',
    summary: L('missoes.missoesV4.questsV4.n_vento.summary'),
    intro: L('missoes.missoesV4.questsV4.n_vento.intro'),
    done: L('missoes.missoesV4.questsV4.n_vento.done'),
    objective: { type: 'lugarNovo', lugar: 'planaltoVento', radius: 10 },
    rewards: { xp: 220, brilhos: 120, rep: { geada: 6 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'n_pipas',
    title: L('missoes.missoesV4.questsV4.n_pipas.title'),
    kind: 'lateral',
    giver: 'ferrolho',
    summary: L('missoes.missoesV4.questsV4.n_pipas.summary'),
    intro: L('missoes.missoesV4.questsV4.n_pipas.intro'),
    done: L('missoes.missoesV4.questsV4.n_pipas.done'),
    objective: { type: 'lugarNovo', lugar: 'planaltoPipas', radius: 8 },
    rewards: { xp: 220, brilhos: 120, rep: { oasis: 6 } },
    requires: ['n_vento'],
  }),
  q({
    id: 'n_porta',
    title: L('missoes.missoesV4.questsV4.n_porta.title'),
    kind: 'lateral',
    giver: 'ferreiro',
    summary: L('missoes.missoesV4.questsV4.n_porta.summary'),
    intro: L('missoes.missoesV4.questsV4.n_porta.intro'),
    done: L('missoes.missoesV4.questsV4.n_porta.done'),
    objective: { type: 'lugarNovo', lugar: 'masmorraPorta', radius: 8 },
    rewards: { xp: 240, brilhos: 130, items: [['pedraFerro', 5]] },
    requires: ['c1_guardiao'],
  }),
  q({
    id: 'n_eco',
    title: L('missoes.missoesV4.questsV4.n_eco.title'),
    kind: 'lateral',
    giver: 'guia',
    summary: L('missoes.missoesV4.questsV4.n_eco.summary'),
    intro: L('missoes.missoesV4.questsV4.n_eco.intro'),
    done: L('missoes.missoesV4.questsV4.n_eco.done'),
    objective: { type: 'lugarNovo', lugar: 'masmorraEco', radius: 8 },
    rewards: { xp: 260, brilhos: 140, skillPoints: 1 },
    requires: ['n_porta'],
  }),
];

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(LUGAR_NOVO_IDS, LUGAR_NOVO_PEDIDO, LUGARES_NOVOS, QUESTS_V4);
