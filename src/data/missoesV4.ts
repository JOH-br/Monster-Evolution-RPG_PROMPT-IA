import { ARENAS_31, ENTRADAS_MASMORRA, NINHOS } from './lugares31';
import { TOTEMS } from './places';
import type { QuestDef } from './quests';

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
  pantanoLuzes: 'Pântano: um trecho de água rasa com luzes flutuando à noite.',
  pantanoRa: 'Pântano: uma pedra grande no meio do brejo, boa para uma rã cantar.',
  planaltoVento: 'Planalto de vento: o ponto mais alto, com pedras que assobiam.',
  planaltoPipas: 'Planalto de vento: uma borda de penhasco aberta, boa para soltar pipa.',
  masmorraPorta: 'Masmorra: a entrada (porta de pedra) da primeira masmorra.',
  masmorraEco: 'Masmorra: a sala mais funda de uma caverna com eco.',
};

/**
 * Preenchido na integração com os lugares do MAPA (fase 31): totens de `places.ts` e entradas, ninhos e arenas de
 * `lugares31.ts`. As masmorras são espaços à parte; as missões contam a chegada na entrada de cada uma.
 */
export const LUGARES_NOVOS: Record<LugarNovoId, LugarNovo | null> = {
  pantanoLuzes: { x: TOTEMS.brejo.x, z: TOTEMS.brejo.z, label: TOTEMS.brejo.name },
  pantanoRa: { x: ninho('ninho-juncal').x, z: ninho('ninho-juncal').z, label: 'Pedra do Juncal' },
  planaltoVento: { x: TOTEMS.planaltoVento.x, z: TOTEMS.planaltoVento.z, label: TOTEMS.planaltoVento.name },
  planaltoPipas: { x: ARENAS_31.arenaPlanalto.x, z: ARENAS_31.arenaPlanalto.z, label: ARENAS_31.arenaPlanalto.nome },
  masmorraPorta: { x: ENTRADAS_MASMORRA.grutaMusgo.x, z: ENTRADAS_MASMORRA.grutaMusgo.z, label: ENTRADAS_MASMORRA.grutaMusgo.nome },
  masmorraEco: { x: ENTRADAS_MASMORRA.fendaVentos.x, z: ENTRADAS_MASMORRA.fendaVentos.z, label: ENTRADAS_MASMORRA.fendaVentos.nome },
};

const q = (d: QuestDef): QuestDef => d;

export const QUESTS_V4: QuestDef[] = [
  // ---------- Laterais dos sistemas novos ----------
  q({
    id: 'l_amigo',
    title: 'Um amigo selvagem',
    kind: 'lateral',
    giver: 'guia',
    summary: 'Ajude um selvagem que precisa de ajuda.',
    intro: 'Nem todo selvagem quer briga. Às vezes um está ferido, com fome ou com sede. Dê o que ele precisa e veja o que acontece.',
    done: 'Ele te olhou diferente, não foi? Quem ajuda ganha amigo. Chame ele para andar com você, se quiser.',
    objective: { type: 'ajudar', count: 1 },
    rewards: { xp: 80, brilhos: 40, items: [['erva', 2]] },
    requires: ['c1_forja'],
  }),
  q({
    id: 'l_cozinha',
    title: 'Cozinha de campo',
    kind: 'lateral',
    giver: 'mercador',
    summary: 'Cozinhe 2 pratos ou poções.',
    intro: 'Comida pronta vende que é uma beleza. Cozinhe alguma coisa na fogueira ou no caldeirão do Tomo. Duas, para eu provar uma.',
    done: 'Hum! Tempero de aventureiro. Tome, uma receita que eu troquei com um mascate das dunas.',
    objective: { type: 'cozinhar', count: 2 },
    rewards: { xp: 70, brilhos: 50, receita: 'carnePimenta' },
    requires: ['c1_passos'],
  }),
  q({
    id: 'l_pedras',
    title: 'Pedras que falam',
    kind: 'lateral',
    giver: 'guia',
    summary: 'Tenha 3 páginas no diário de lore.',
    intro: 'O mundo conta histórias para quem presta atenção: nas ruínas, nos bichos, nos guardiões. Junte três no seu diário.',
    done: 'Três histórias. Logo você sabe mais de Verdelume que eu.',
    objective: { type: 'lore', count: 3 },
    rewards: { xp: 90, brilhos: 60, skillPoints: 1 },
    requires: ['c1_forja'],
  }),
  q({
    id: 'l_coruja',
    title: 'Olhos de coruja',
    kind: 'lateral',
    giver: 'colmeia',
    summary: 'Prepare uma Poção olho-de-coruja no caldeirão.',
    intro: 'As abelhas não voam de noite, mas eu preciso ver as colmeias. Dizem que cogumelo-lume com erva faz enxergar no escuro. Faz uma?',
    done: 'Tudo azulzinho e claro! Agora eu vejo até as abelhas roncando.',
    objective: { type: 'cozinhar', receita: 'pocaoCoruja', count: 1 },
    rewards: { xp: 90, brilhos: 50, items: [['mel', 2]], afinidade: { colmeia: 5 } },
    requires: ['c1_vale'],
  }),
  // ---------- Para os biomas novos (o lugar é dado a preencher) ----------
  q({
    id: 'n_luzes',
    title: 'Luzes no brejo',
    kind: 'lateral',
    giver: 'trigal',
    summary: 'Descubra de onde vêm as luzes do pântano.',
    intro: 'Os viajantes falam de luzinhas que dançam no pântano, de noite. Uns dizem que é alma perdida. Eu acho que é bicho. Vá ver.',
    done: 'Vaga-lumes do tamanho de uma maçã? Ah, eu sabia que era bicho!',
    objective: { type: 'lugarNovo', lugar: 'pantanoLuzes', radius: 12 },
    rewards: { xp: 200, brilhos: 110, rep: { vale: 6 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'n_ra',
    title: 'A rã cantora',
    kind: 'lateral',
    giver: 'colmeia',
    summary: 'Ache a pedra onde a rã cantora se apresenta, no pântano.',
    intro: 'Tem uma rã no pântano que canta tão bonito que as minhas abelhas fogem para ouvir. Ache a pedra dela!',
    done: 'Uma rã de coroa? Ela cantou para você? Que inveja boa.',
    objective: { type: 'lugarNovo', lugar: 'pantanoRa', radius: 8 },
    rewards: { xp: 200, brilhos: 110, afinidade: { colmeia: 5 } },
    requires: ['n_luzes'],
  }),
  q({
    id: 'n_vento',
    title: 'O vento que fala',
    kind: 'lateral',
    giver: 'nevasco',
    summary: 'Suba ao ponto mais alto do planalto de vento.',
    intro: 'Hm. No planalto, dizem, o vento fala. Meu pai ouviu uma vez. Nunca contou o quê. Suba e me diga.',
    done: 'Ele disse o seu nome? Hm. Com o meu pai foi igual.',
    objective: { type: 'lugarNovo', lugar: 'planaltoVento', radius: 10 },
    rewards: { xp: 220, brilhos: 120, rep: { geada: 6 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'n_pipas',
    title: 'Pipas do planalto',
    kind: 'lateral',
    giver: 'ferrolho',
    summary: 'Leve a pipa do Ferrolho até a borda do planalto.',
    intro: 'Fiz uma pipa medida duas vezes. Só falta vento de verdade. No planalto tem de sobra. Solta ela lá da beira?',
    done: 'Subiu reta! Medi daqui: uns cem metros. Próxima vez, duzentos.',
    objective: { type: 'lugarNovo', lugar: 'planaltoPipas', radius: 8 },
    rewards: { xp: 220, brilhos: 120, rep: { oasis: 6 } },
    requires: ['n_vento'],
  }),
  q({
    id: 'n_porta',
    title: 'A porta de pedra',
    kind: 'lateral',
    giver: 'ferreiro',
    summary: 'Ache a porta de pedra da primeira masmorra.',
    intro: 'Minha bigorna veio de uma ruína. Tem mais de onde ela veio: uma porta de pedra debaixo da terra. Ache a entrada.',
    done: 'Uma porta com desenhos de martelo? Meu avô falava dela! Vou pensar numa fechadura nova…',
    objective: { type: 'lugarNovo', lugar: 'masmorraPorta', radius: 8 },
    rewards: { xp: 240, brilhos: 130, items: [['pedraFerro', 5]] },
    requires: ['c1_guardiao'],
  }),
  q({
    id: 'n_eco',
    title: 'O eco na caverna',
    kind: 'lateral',
    giver: 'guia',
    summary: 'Chegue à boca da caverna do eco, a Fenda dos Ventos.',
    intro: 'Tem uma caverna onde o eco responde antes de você falar. Isso me lembra uma coisa que eu prefiro esquecer. Vá até o fundo.',
    done: 'Respondeu antes, foi? Então o Vazio passou por lá um dia. Bom saber.',
    objective: { type: 'lugarNovo', lugar: 'masmorraEco', radius: 8 },
    rewards: { xp: 260, brilhos: 140, skillPoints: 1 },
    requires: ['n_porta'],
  }),
];
