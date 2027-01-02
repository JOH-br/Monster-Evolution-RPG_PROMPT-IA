import type { Palette } from './body';

import { t, L, ativarTextos } from '../i18n';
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
  cacador: L('itens.cosmetics.titles.cacador'),
  viajante: L('itens.cosmetics.titles.viajante'),
  lenda: L('itens.cosmetics.titles.lenda'),
  selador: L('itens.cosmetics.titles.selador'),
  quebraGuardioes: L('itens.cosmetics.titles.quebraGuardioes'),
  ancestral: L('itens.cosmetics.titles.ancestral'),
  herois: L('itens.cosmetics.titles.herois'),
  sobrevivente: L('itens.cosmetics.titles.sobrevivente'),
  magnata: L('itens.cosmetics.titles.magnata'),
  mergulhador: L('itens.cosmetics.titles.mergulhador'),
  cartografo: L('itens.cosmetics.titles.cartografo'),
  almaDaFesta: L('itens.cosmetics.titles.almaDaFesta'),
  mestre: L('itens.cosmetics.titles.mestre'),
  construtor: L('itens.cosmetics.titles.construtor'),
};

export interface FrameDef {
  name: string;
  /** Border colours, outside to inside. */
  colors: [string, string];
  /** Small marks drawn on the border. */
  ornament: 'nenhum' | 'folhas' | 'estrelas' | 'cristais' | 'chamas';
}

export const FRAMES: Record<string, FrameDef> = {
  simples: { name: L('itens.cosmetics.frames.simples.name'), colors: ['#f4efe2', '#d9cfb8'], ornament: 'nenhum' },
  dourada: { name: L('itens.cosmetics.frames.dourada.name'), colors: ['#f6d36b', '#b4832a'], ornament: 'nenhum' },
  folhas: { name: L('itens.cosmetics.frames.folhas.name'), colors: ['#6fae4c', '#2f5e2a'], ornament: 'folhas' },
  geloBrasa: { name: L('itens.cosmetics.frames.geloBrasa.name'), colors: ['#8fd3ff', '#ff8a4c'], ornament: 'cristais' },
  estrelas: { name: L('itens.cosmetics.frames.estrelas.name'), colors: ['#2a2f5e', '#7c6cff'], ornament: 'estrelas' },
  festa: { name: L('itens.cosmetics.frames.festa.name'), colors: ['#ff6b8a', '#ffd34d'], ornament: 'chamas' },
};

export const COSMETIC_PALETTES: Record<string, { name: string; palette: Palette }> = {
  aurora: { name: L('itens.cosmetics.cosmeticPalettes.aurora.name'), palette: { body: 0x7fd8c4, belly: 0xe8fbf2, accent: 0xb48cff, core: 0x9ff0ff } },
  abismo: { name: L('itens.cosmetics.cosmeticPalettes.abismo.name'), palette: { body: 0x2c2f4a, belly: 0x5d5f86, accent: 0x9a6cff, core: 0xc9a2ff } },
  ouro: { name: L('itens.cosmetics.cosmeticPalettes.ouro.name'), palette: { body: 0xd9a93f, belly: 0xf6e3a6, accent: 0x8a5a1c, core: 0xfff0a0 } },
  prisma: { name: L('itens.cosmetics.cosmeticPalettes.prisma.name'), palette: { body: 0xf2f4fa, belly: 0xffffff, accent: 0xff7bb5, core: 0x7fe0ff } },
  festa: { name: L('itens.cosmetics.cosmeticPalettes.festa.name'), palette: { body: 0xff8a6b, belly: 0xffe2b8, accent: 0x5ac8a8, core: 0xffd34d } },
};

export function rewardLabel(r: Reward): string {
  if (r.kind === 'titulo') return t('itens.cosmetics.rewardLabel.titulo', { valor: TITLES[r.id] ?? r.id });
  if (r.kind === 'moldura') return t('itens.cosmetics.rewardLabel.moldura', { valor: FRAMES[r.id]?.name ?? r.id });
  if (r.kind === 'paleta') return t('itens.cosmetics.rewardLabel.cores', { valor: COSMETIC_PALETTES[r.id]?.name ?? r.id });
  return t('itens.cosmetics.rewardLabel.emote', {
    valor: r.id === 'rugir' ? t('itens.cosmetics.rewardLabel.rugir') : r.id === 'girar' ? t('itens.cosmetics.rewardLabel.girar') : r.id,
  });
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TITLES, FRAMES, COSMETIC_PALETTES);
