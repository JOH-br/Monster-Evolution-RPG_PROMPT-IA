import type { ItemId } from './items';

export type NpcId = 'guia' | 'mercador' | 'ferreiro' | 'trigal' | 'nevasco' | 'zaira' | VillagerId;
/** Phase 22: two villagers per village, with names, faces and a daily routine. */
export type VillagerId = 'moleiro' | 'colmeia' | 'bruma' | 'tecela' | 'duna' | 'ferrolho';
export const VILLAGER_IDS: readonly VillagerId[] = ['moleiro', 'colmeia', 'bruma', 'tecela', 'duna', 'ferrolho'];
export const isVillager = (id: string): id is VillagerId => (VILLAGER_IDS as readonly string[]).includes(id);

export interface NpcDef {
  id: NpcId;
  name: string;
  role: string;
  x: number;
  z: number;
  /** Yaw the NPC faces (towards the spawn). */
  facing: number;
}

export const NPCS: Record<NpcId, NpcDef> = {
  guia: { id: 'guia', name: 'Velho Tomo', role: 'Guia', x: 7, z: -7, facing: -2.3 },
  mercador: { id: 'mercador', name: 'Dona Fivela', role: 'Mercadora', x: -7, z: -6, facing: 2.3 },
  ferreiro: { id: 'ferreiro', name: 'Seu Malho', role: 'Ferreiro', x: -8, z: -14, facing: 0.42 },
  trigal: { id: 'trigal', name: 'Mestra Trigal', role: 'Chefe do Vale', x: -81, z: 19, facing: 0.8 },
  nevasco: { id: 'nevasco', name: 'Nevasco', role: 'Chefe da Geada', x: 3, z: -159, facing: 0.8 },
  zaira: { id: 'zaira', name: 'Zaira', role: 'Chefe do Oásis', x: -13, z: 117, facing: 0.8 },
  // Phase 22 villagers: x/z is where they stand by day (see villageLife.ts for the routine).
  moleiro: { id: 'moleiro', name: 'Grão', role: 'Moleiro do Vale', x: -73.5, z: 26.5, facing: 2.4 },
  colmeia: { id: 'colmeia', name: 'Tita Colmeia', role: 'Apicultora do Vale', x: -84, z: 26, facing: -2.2 },
  bruma: { id: 'bruma', name: 'Bruma', role: 'Pescador da Geada', x: 11, z: -151, facing: 2.4 },
  tecela: { id: 'tecela', name: 'Vovó Lã', role: 'Tecelã da Geada', x: 0, z: -152, facing: -2.2 },
  duna: { id: 'duna', name: 'Duna', role: 'Caravaneira do Oásis', x: -5, z: 125, facing: 2.4 },
  ferrolho: { id: 'ferrolho', name: 'Ferrolho', role: 'Pedreiro do Oásis', x: -16, z: 124, facing: -2.2 },
};

/** The smith's anvil and workbench: the forge opens here. */
export const FORGE = { x: -5.4, z: -15.4 };

/** Campfire next to the NPCs: warms anyone standing close. */
export const CAMPFIRE = { x: 0, z: -9, radius: 8, warmth: 20 };

export const GUIDE_GIFT: { items: Array<[ItemId, number]>; brilhos: number } = {
  items: [
    ['frutaDoce', 3],
    ['cantil', 2],
    ['erva', 1],
  ],
  brilhos: 40,
};

export const GUIDE_INTRO: string[] = [
  'Ora, ora… um recém-nascido! Eu sou o Tomo. Cuido desta clareira há mais tempo do que lembro.',
  'Aqui você é livre, mas o mundo cobra: fome, sede, frio e calor. Cuide de você, e você vai crescer forte.',
  'Tome, um presentinho para começar. Frutas, água e uma erva para machucados. E alguns Brilhos, a moeda daqui.',
];

export const GUIDE_TIPS: string[] = [
  'Os arbustos com frutinhas vermelhas dão Fruta-doce. Depois de colhidos, voltam a dar fruto em pouco tempo.',
  'Com sede? Entre num lago. Ou leve um cantil, que a Fivela vende.',
  'No norte faz um frio de rachar. Chá quente, uma Runa de Brasa ou a minha fogueira ajudam a aguentar.',
  'No sul o sol castiga. Suco gelado e a Runa de Maré são seus amigos por lá.',
  'Runas mudam quem você é. Equipe duas de cada vez pela bolsa, ou encaixe nos equipamentos do Malho.',
  'O Malho forja peças com o que você trouxer: couro, fibra e pedra-ferro dos veios cinzentos. Monstros às vezes deixam moldes novos.',
  'Dizem que o jeito como um monstro vive muda no que ele se torna. Força, magia, cuidado… tudo conta.',
];

export const MERCHANT_GREETING = ['Bem-vindo à banca da Fivela! Compro de tudo, vendo o que presta.', 'Voltou! Tenho comida fresca e runas novas.'];

export const SMITH_GREETING = [
  'Opa! Malho, ferreiro da clareira. Traga couro, fibra e pedra-ferro que eu transformo em equipamento.',
  'De volta? A bigorna está quente.',
];

export const SMITH_TIPS = [
  'Os veios de pedra brilham quando estão prontos. Nos campos sai pedra-ferro, no norte cristal, no sul âmbar.',
  'Três runas iguais viram uma mais forte. Eu fundo pra você na bancada.',
  'Runas na ordem certa formam palavras rúnicas. Brasa e Força juntas fazem a Fornalha, por exemplo.',
  'Monstros dos ermos e das dunas às vezes deixam moldes. Me traga e eu aprendo a peça.',
];

/** What each village chief says first (reputation and quests come after). */
export const CHIEF_GREETING: Partial<Record<NpcId, string>> = {
  trigal: 'Bem-vindo ao Vale. Aqui a gente planta, colhe e cuida de quem cuida da terra.',
  nevasco: 'Hm. Pouca gente sobe até a Geada. Se veio ajudar, o frio não espera.',
  zaira: 'O Oásis recebe quem chega com sede. Beba, descanse, e depois me ajude.',
};
