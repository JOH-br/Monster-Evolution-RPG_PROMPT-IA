import type { ItemId } from './items';

export type NpcId = 'guia' | 'mercador';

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
};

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
  'Runas mudam quem você é. Equipe duas de cada vez pela bolsa.',
  'Dizem que o jeito como um monstro vive muda no que ele se torna. Força, magia, cuidado… tudo conta.',
];

export const MERCHANT_GREETING = [
  'Bem-vindo à banca da Fivela! Compro de tudo, vendo o que presta.',
  'Voltou! Tenho comida fresca e runas novas.',
];
