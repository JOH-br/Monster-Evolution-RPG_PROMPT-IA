import type { ItemId } from './items';
import type { VillagerId } from './npcs';
import type { VillageId } from './places';
import type { QuestDef } from './quests';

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
  lanternas: { name: 'Lanternas', perk: 'Luzes penduradas por toda a aldeia.' },
  fogueira: { name: 'Fogueira', perk: 'Roda de história ao redor do fogo.' },
};

export const BUILD_INFO: Record<string, { name: string; perk: string }> = {
  celeiro: { name: 'Celeiro', perk: 'Uma cesta de frutas por dia com o Grão.' },
  moinho: { name: 'Moinho', perk: 'O Vale fica mais bonito e a reputação sobe mais rápido.' },
  forno: { name: 'Forno comunal', perk: 'A Vila Geada inteira fica quentinha.' },
  casas: { name: 'Casas novas', perk: 'Duas casas novas na neve.' },
  cisterna: { name: 'Cisterna', perk: 'No Oásis a sede volta devagar.' },
  toldos: { name: 'Toldos do mercado', perk: 'Sombra no Oásis: menos calor lá dentro.' },
  festa: { name: 'Festa', perk: 'Bandeirolas e lanternas para sempre.' },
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
    title: 'O moinho e as abelhas',
    kind: 'lateral',
    village: 'vale',
    giver: 'moleiro',
    summary: 'Fale com a Tita Colmeia, a apicultora do Vale.',
    intro: 'Sem abelha não tem flor, sem flor não tem grão, sem grão meu moinho para. A Tita sabe o que houve. Vai lá?',
    done: 'Ah, então foi a seca cinzenta… Bom saber.',
    objective: { type: 'falar', npc: 'colmeia' },
    rewards: { xp: 40, brilhos: 30, rep: { vale: 4 } },
    requires: ['c1_vale'],
  }),
  q({
    id: 'v_flores',
    title: 'Flores para as abelhas',
    kind: 'lateral',
    village: 'vale',
    giver: 'colmeia',
    summary: 'Traga 6 Frutas-doces para a Tita.',
    intro: 'As abelhas estão fracas. Fruta madura dá um xarope que as põe de pé. Me traz seis?',
    done: 'Olha só como zumbem! Agora me diga…',
    objective: { type: 'entregar', item: 'frutaDoce', count: 6 },
    rewards: { xp: 60, brilhos: 20, rep: { vale: 6 } },
    requires: ['v_abelhas'],
    choice: {
      prompt: 'Prefere levar um pote de mel para vender ou uma erva que eu cultivo?',
      options: [
        { label: 'O mel (Brilhos)', reply: 'Vende bem na Fivela, pode apostar.', rewards: { xp: 0, brilhos: 60 } },
        { label: 'A erva', reply: 'Boa escolha. Ervas curam mais que mel.', rewards: { xp: 0, brilhos: 0, items: [['erva', 3]] } },
      ],
    },
  }),
  q({
    id: 'v_defesa',
    title: 'Noite dos Rasteiros',
    kind: 'lateral',
    village: 'vale',
    giver: 'trigal',
    summary: 'Defenda a Aldeia do Vale de 3 ondas de Rasteiros.',
    intro: 'Os Rasteiros vêm em bando quando a lua sobe. Fique na aldeia e segure as ondas. Eles vão entrar desta vez.',
    done: 'O Vale está de pé por sua causa.',
    objective: { type: 'defender', village: 'vale', waves: 3 },
    rewards: { xp: 140, brilhos: 70, rep: { vale: 10 } },
    requires: ['v_flores'],
    minLevel: 5,
  }),
  q({
    id: 'v_celeiro',
    title: 'Um celeiro para o Vale',
    kind: 'lateral',
    village: 'vale',
    giver: 'moleiro',
    summary: 'Traga 8 Fibras, 4 Couros e 3 Pedras-ferro para o celeiro.',
    intro: 'Com o trigal de volta, falta onde guardar. Junta o material e a gente levanta um celeiro.',
    done: 'Celeiro de pé! Passe aqui todo dia: sempre sobra uma cesta de frutas.',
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
    title: 'As pás do moinho',
    kind: 'lateral',
    village: 'vale',
    giver: 'moleiro',
    summary: 'Traga 6 Pedras-ferro e 6 Fibras para o moinho novo.',
    intro: 'O moinho velho rachou. Com pedra-ferro e fibra trançada eu faço um que gira até sem vento.',
    done: 'Ouve isso? Plac, plac, plac. Música para o Vale.',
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
    title: 'Festa da Colheita',
    kind: 'lateral',
    village: 'vale',
    giver: 'trigal',
    summary: 'Traga 10 Frutas-doces para a Festa da Colheita.',
    intro: 'Celeiro cheio, moinho girando… é hora de festa! Só falta fruta para as tortas.',
    done: 'Que festa! O Vale nunca vai esquecer.',
    objective: { type: 'construir', village: 'vale', build: 'festa', items: [['frutaDoce', 10]] },
    rewards: { xp: 220, brilhos: 150, rep: { vale: 15 } },
    requires: ['v_moinho'],
    choice: {
      prompt: 'E a festa, como vai ser? Lanternas a noite toda ou uma fogueira enorme?',
      options: [
        {
          label: 'Lanternas',
          reply: 'Lanternas! Vai ficar lindo de longe.',
          rewards: { xp: 40, brilhos: 0, rep: { oasis: 3 } },
          obra: { village: 'vale', build: 'festa', estilo: 'lanternas' },
        },
        {
          label: 'Fogueira',
          reply: 'Fogueira! Todo mundo em volta, contando história.',
          rewards: { xp: 0, brilhos: 40, rep: { geada: 3 } },
          obra: { village: 'vale', build: 'festa', estilo: 'fogueira' },
        },
      ],
    },
  }),
  // Ramificação: cada escolha da festa abre uma missão diferente.
  q({
    id: 'v_lanternas',
    title: 'Lanternas para a noite',
    kind: 'lateral',
    village: 'vale',
    giver: 'moleiro',
    summary: 'Traga 6 Fibras para fazer as lanternas da festa.',
    intro: 'Lanternas, então! Cada uma leva fibra trançada e um pouco de paciência. Seis fibras e a noite vai brilhar.',
    done: 'Olha as luzes subindo! O Oásis deve estar vendo também.',
    objective: { type: 'entregar', item: 'fibra', count: 6 },
    rewards: { xp: 60, brilhos: 30, rep: { vale: 4 } },
    requiresChoice: [{ quest: 'v_festa', option: 0 }],
  }),
  q({
    id: 'v_fogueira',
    title: 'Capas para a roda',
    kind: 'lateral',
    village: 'vale',
    giver: 'trigal',
    summary: 'Traga 4 Couros para as capas da roda da fogueira.',
    intro: 'Fogueira grande pede gente agasalhada em volta. Quatro couros para as capas, e a roda vai até de madrugada.',
    done: 'Que roda! A Mestra Trigal cantou até rouquejar.',
    objective: { type: 'entregar', item: 'couro', count: 4 },
    rewards: { xp: 60, brilhos: 30, rep: { vale: 4 } },
    requiresChoice: [{ quest: 'v_festa', option: 1 }],
  }),

  // ---------- Geada ----------
  q({
    id: 'g_peixe',
    title: 'Ladrões de peixe',
    kind: 'lateral',
    village: 'geada',
    giver: 'bruma',
    summary: 'Espante 4 Geadinhos do lago gelado.',
    intro: 'Abro um buraco no gelo, puxo o peixe, e vem um Geadinho e leva. Quatro deles. Me ajuda?',
    done: 'Hoje tem peixe na panela. Valeu!',
    objective: { type: 'cacar', species: 'geadinho', count: 4 },
    rewards: { xp: 80, brilhos: 40, rep: { geada: 5 } },
    requires: ['c2_geada'],
  }),
  q({
    id: 'g_la',
    title: 'Lã para o inverno',
    kind: 'lateral',
    village: 'geada',
    giver: 'tecela',
    summary: 'Traga 5 Couros para a Vovó Lã.',
    intro: 'Meus netos estão sem agasalho. Com couro eu forro os casacos. Cinco, querido.',
    done: 'Que coisa boa. Deixa eu te dar uma coisinha…',
    objective: { type: 'entregar', item: 'couro', count: 5 },
    rewards: { xp: 80, brilhos: 20, rep: { geada: 6 } },
    requires: ['g_peixe'],
    choice: {
      prompt: 'Um cachecol tricotado ou um chá daqueles que esquentam por dentro?',
      options: [
        { label: 'O chá', reply: 'Dois, porque um só não esquenta.', rewards: { xp: 0, brilhos: 0, items: [['chaQuente', 2]] } },
        { label: 'O cachecol', reply: 'Vende ele lá embaixo, que aqui todo mundo já tem.', rewards: { xp: 0, brilhos: 70 } },
      ],
    },
  }),
  q({
    id: 'g_forno',
    title: 'O forno comunal',
    kind: 'lateral',
    village: 'geada',
    giver: 'nevasco',
    summary: 'Traga 6 Pedras-ferro e 4 Cristais de gelo para o forno.',
    intro: 'Hm. Um forno grande, no meio da vila, para ninguém passar frio. Pedra-ferro para a boca, cristal para guardar o calor.',
    done: 'Hm. Quente. Muito bem.',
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
    title: 'Avalanche de Geadinhos',
    kind: 'lateral',
    village: 'geada',
    giver: 'bruma',
    summary: 'Defenda a Vila Geada de 3 ondas de Geadinhos.',
    intro: 'O forno chamou atenção. Tem um bando descendo a encosta. Segura comigo!',
    done: 'Eles correram! A vila te deve essa.',
    objective: { type: 'defender', village: 'geada', waves: 3 },
    rewards: { xp: 220, brilhos: 90, rep: { geada: 12 } },
    requires: ['g_forno'],
    minLevel: 12,
  }),
  q({
    id: 'g_casas',
    title: 'Casas na neve',
    kind: 'lateral',
    village: 'geada',
    giver: 'tecela',
    summary: 'Traga 6 Couros, 8 Fibras e 3 Cristais de gelo para as casas novas.',
    intro: 'Com a vila segura, as famílias querem voltar. Faltam duas casas.',
    done: 'Duas casas cheias de gente. Obrigada, querido.',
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
    title: 'Festa da Aurora',
    kind: 'lateral',
    village: 'geada',
    giver: 'nevasco',
    summary: 'Traga 4 Chás quentes para a Festa da Aurora.',
    intro: 'Hm. Quando a aurora aparece, a vila festeja. Este ano… quero chá para todos.',
    done: 'Hm. Que festa. Não sorria assim, eu sei que eu sorri.',
    objective: { type: 'construir', village: 'geada', build: 'festa', items: [['chaQuente', 4]] },
    rewards: { xp: 260, brilhos: 160, rep: { geada: 15 } },
    requires: ['g_casas'],
  }),

  // ---------- Oásis ----------
  q({
    id: 'o_caravana',
    title: 'A caravana atrasada',
    kind: 'lateral',
    village: 'oasis',
    giver: 'duna',
    summary: 'Ache as marcas da caravana nas dunas a sudeste.',
    intro: 'Minha caravana devia ter chegado ontem. As marcas somem rápido na areia. Vá olhar a sudeste antes do vento.',
    done: 'Marcas de quem fugiu de Escaldantes… Ao menos sei para onde foram.',
    objective: { type: 'explorar', x: 22, z: 146, radius: 10, label: 'Marcas da caravana' },
    rewards: { xp: 80, brilhos: 40, rep: { oasis: 5 } },
    requires: ['c2_oasis'],
  }),
  q({
    id: 'o_ferramentas',
    title: 'Ferramentas cegas',
    kind: 'lateral',
    village: 'oasis',
    giver: 'ferrolho',
    summary: 'Minere 4 veios para o Ferrolho.',
    intro: 'Minhas talhadeiras não cortam nem manteiga. Pedra boa dos veios afia tudo. Quatro veios, por favor.',
    done: 'Afiadas! Agora, o que você quer em troca?',
    objective: { type: 'minerar', count: 4 },
    rewards: { xp: 90, brilhos: 20, rep: { oasis: 6 } },
    requires: ['o_caravana'],
    choice: {
      prompt: 'Pago em Brilhos ou em âmbar, que eu tenho de sobra?',
      options: [
        { label: 'Brilhos', reply: 'Contados e recontados.', rewards: { xp: 0, brilhos: 70 } },
        { label: 'Âmbar', reply: 'O Malho faz milagre com isso.', rewards: { xp: 0, brilhos: 0, items: [['ambar', 2]] } },
      ],
    },
  }),
  q({
    id: 'o_cisterna',
    title: 'Água para todos',
    kind: 'lateral',
    village: 'oasis',
    giver: 'zaira',
    summary: 'Traga 5 Pedras-ferro e 5 Areias vítreas para a cisterna.',
    intro: 'O poço não dá conta. Uma cisterna de vidro e pedra guarda a água fresca. Traga o material.',
    done: 'Água fresca para quem chegar. O Oásis agradece.',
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
    title: 'Tempestade de Escaldantes',
    kind: 'lateral',
    village: 'oasis',
    giver: 'duna',
    summary: 'Defenda o Oásis Rubro de 3 ondas de Escaldantes.',
    intro: 'Os Escaldantes que espantaram a caravana sentiram o cheiro da água. Vêm aí! Fique comigo.',
    done: 'A areia baixou. E o Oásis continua aqui.',
    objective: { type: 'defender', village: 'oasis', waves: 3 },
    rewards: { xp: 220, brilhos: 90, rep: { oasis: 12 } },
    requires: ['o_cisterna'],
    minLevel: 12,
  }),
  q({
    id: 'o_toldos',
    title: 'Sombra no mercado',
    kind: 'lateral',
    village: 'oasis',
    giver: 'ferrolho',
    summary: 'Traga 8 Fibras e 4 Escamas para os toldos.',
    intro: 'Com a caravana de volta, o mercado vai encher. Toldos de fibra e escama aguentam qualquer sol.',
    done: 'Sombra fresquinha. Agora sim dá para vender.',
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
    title: 'Festa das Lanternas',
    kind: 'lateral',
    village: 'oasis',
    giver: 'zaira',
    summary: 'Traga 4 Sucos gelados para a Festa das Lanternas.',
    intro: 'Toda caravana que chega, o Oásis acende lanternas. Hoje acendemos todas. Traga suco para o povo.',
    done: 'As lanternas sobem, e o deserto inteiro vê.',
    objective: { type: 'construir', village: 'oasis', build: 'festa', items: [['sucoGelado', 4]] },
    rewards: { xp: 260, brilhos: 160, rep: { oasis: 15 } },
    requires: ['o_toldos'],
  }),
];

/** What villagers say when there is nothing to hand out, by time of day. */
export const VILLAGER_LINES: Record<VillagerId, { trabalho: string; praca: string; casa: string }> = {
  moleiro: {
    trabalho: 'Grão por grão se enche o saco. E o moinho.',
    praca: 'Fim de dia é para prosa, não para farinha.',
    casa: 'Zzz… quem é a essa hora? Volte de dia.',
  },
  colmeia: {
    trabalho: 'Devagar perto das colmeias, que elas te sentem.',
    praca: 'As abelhas dormem cedo. Eu, nem tanto.',
    casa: 'Shh, as abelhas e eu estamos dormindo.',
  },
  bruma: {
    trabalho: 'Silêncio, que o peixe escuta.',
    praca: 'Um peixe assado e um forno quente. Precisa de mais?',
    casa: 'Pescador dorme cedo. Amanhã tem gelo para furar.',
  },
  tecela: {
    trabalho: 'Uma volta, outra volta… pronto, mais um gorro.',
    praca: 'Senta, conta uma história para a vovó.',
    casa: 'A vovó já está de pijama, querido.',
  },
  duna: {
    trabalho: 'A areia conta quem passou. É só saber ler.',
    praca: 'Lá vem a noite fresca. Melhor hora do deserto.',
    casa: 'Caravaneira descansa quando pode.',
  },
  ferrolho: { trabalho: 'Pedra torta, parede torta. Tem que medir.', praca: 'Parede pronta, dia ganho.', casa: 'Até as pedras dormem. Volta amanhã.' },
};
