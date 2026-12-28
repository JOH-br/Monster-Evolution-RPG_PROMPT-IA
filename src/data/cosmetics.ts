import type { Palette } from './body';

/**
 * Cosmetic rewards of the achievements (phase 22). They change only looks: a title on the
 * card, a photo frame, a colour palette for the monster, or an extra emote. Never stats.
 */
export type RewardKind = 'titulo' | 'moldura' | 'paleta' | 'emote';

export interface Reward {
  kind: RewardKind;
  id: string;
}

export const TITLES: Record<string, string> = {
  cacador: 'Caçador',
  viajante: 'Viajante',
  lenda: 'Lenda dos Ermos',
  selador: 'Selador da Fenda',
  quebraGuardioes: 'Quebra-Guardiões',
  ancestral: 'Ancestral',
  herois: 'Herói das Três Aldeias',
  sobrevivente: 'Sobrevivente',
  magnata: 'Magnata dos Brilhos',
  mergulhador: 'Mergulhador de Fendas',
  cartografo: 'Cartógrafo',
  almaDaFesta: 'Alma da Festa',
  mestre: 'Mestre de Verdelume',
  construtor: 'Mão na Massa',
};

export interface FrameDef {
  name: string;
  /** Border colours, outside to inside. */
  colors: [string, string];
  /** Small marks drawn on the border. */
  ornament: 'nenhum' | 'folhas' | 'estrelas' | 'cristais' | 'chamas';
}

export const FRAMES: Record<string, FrameDef> = {
  simples: { name: 'Clara', colors: ['#f4efe2', '#d9cfb8'], ornament: 'nenhum' },
  dourada: { name: 'Dourada', colors: ['#f6d36b', '#b4832a'], ornament: 'nenhum' },
  folhas: { name: 'Folhagem', colors: ['#6fae4c', '#2f5e2a'], ornament: 'folhas' },
  geloBrasa: { name: 'Gelo e brasa', colors: ['#8fd3ff', '#ff8a4c'], ornament: 'cristais' },
  estrelas: { name: 'Estrelada', colors: ['#2a2f5e', '#7c6cff'], ornament: 'estrelas' },
  festa: { name: 'Festa', colors: ['#ff6b8a', '#ffd34d'], ornament: 'chamas' },
};

export const COSMETIC_PALETTES: Record<string, { name: string; palette: Palette }> = {
  aurora: { name: 'Aurora', palette: { body: 0x7fd8c4, belly: 0xe8fbf2, accent: 0xb48cff, core: 0x9ff0ff } },
  abismo: { name: 'Abismo', palette: { body: 0x2c2f4a, belly: 0x5d5f86, accent: 0x9a6cff, core: 0xc9a2ff } },
  ouro: { name: 'Ouro velho', palette: { body: 0xd9a93f, belly: 0xf6e3a6, accent: 0x8a5a1c, core: 0xfff0a0 } },
  prisma: { name: 'Prisma', palette: { body: 0xf2f4fa, belly: 0xffffff, accent: 0xff7bb5, core: 0x7fe0ff } },
  festa: { name: 'Festa', palette: { body: 0xff8a6b, belly: 0xffe2b8, accent: 0x5ac8a8, core: 0xffd34d } },
};

export function rewardLabel(r: Reward): string {
  if (r.kind === 'titulo') return `Título: ${TITLES[r.id] ?? r.id}`;
  if (r.kind === 'moldura') return `Moldura: ${FRAMES[r.id]?.name ?? r.id}`;
  if (r.kind === 'paleta') return `Cores: ${COSMETIC_PALETTES[r.id]?.name ?? r.id}`;
  return `Emote: ${r.id === 'rugir' ? 'Rugir' : r.id === 'girar' ? 'Girar' : r.id}`;
}
