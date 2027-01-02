import type { ItemId } from './items';

import { L, ativarTextos } from '../i18n';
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
  guia: { id: 'guia', name: L('moradores.npcs.guia.name'), role: L('moradores.npcs.guia.role'), x: 7, z: -7, facing: -2.3 },
  mercador: { id: 'mercador', name: L('moradores.npcs.mercador.name'), role: L('moradores.npcs.mercador.role'), x: -7, z: -6, facing: 2.3 },
  ferreiro: { id: 'ferreiro', name: L('moradores.npcs.ferreiro.name'), role: L('moradores.npcs.ferreiro.role'), x: -8, z: -14, facing: 0.42 },
  trigal: { id: 'trigal', name: L('moradores.npcs.trigal.name'), role: L('moradores.npcs.trigal.role'), x: -81, z: 19, facing: 0.8 },
  nevasco: { id: 'nevasco', name: L('moradores.npcs.nevasco.name'), role: L('moradores.npcs.nevasco.role'), x: 3, z: -159, facing: 0.8 },
  zaira: { id: 'zaira', name: L('moradores.npcs.zaira.name'), role: L('moradores.npcs.zaira.role'), x: -13, z: 117, facing: 0.8 },
  // Phase 22 villagers: x/z is where they stand by day (see villageLife.ts for the routine).
  moleiro: { id: 'moleiro', name: L('moradores.npcs.moleiro.name'), role: L('moradores.npcs.moleiro.role'), x: -73.5, z: 26.5, facing: 2.4 },
  colmeia: { id: 'colmeia', name: L('moradores.npcs.colmeia.name'), role: L('moradores.npcs.colmeia.role'), x: -84, z: 26, facing: -2.2 },
  bruma: { id: 'bruma', name: L('moradores.npcs.bruma.name'), role: L('moradores.npcs.bruma.role'), x: 11, z: -151, facing: 2.4 },
  tecela: { id: 'tecela', name: L('moradores.npcs.tecela.name'), role: L('moradores.npcs.tecela.role'), x: 0, z: -152, facing: -2.2 },
  duna: { id: 'duna', name: L('moradores.npcs.duna.name'), role: L('moradores.npcs.duna.role'), x: -5, z: 125, facing: 2.4 },
  ferrolho: { id: 'ferrolho', name: L('moradores.npcs.ferrolho.name'), role: L('moradores.npcs.ferrolho.role'), x: -16, z: 124, facing: -2.2 },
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

export const GUIDE_INTRO: string[] = [L('moradores.npcs.guideIntro.0'), L('moradores.npcs.guideIntro.1'), L('moradores.npcs.guideIntro.2')];

export const GUIDE_TIPS: string[] = [
  L('moradores.npcs.guideTips.0'),
  L('moradores.npcs.guideTips.1'),
  L('moradores.npcs.guideTips.2'),
  L('moradores.npcs.guideTips.3'),
  L('moradores.npcs.guideTips.4'),
  L('moradores.npcs.guideTips.5'),
  L('moradores.npcs.guideTips.6'),
];

export const MERCHANT_GREETING = [L('moradores.npcs.merchantGreeting.0'), L('moradores.npcs.merchantGreeting.1')];

export const SMITH_GREETING = [L('moradores.npcs.smithGreeting.0'), L('moradores.npcs.smithGreeting.1')];

export const SMITH_TIPS = [L('moradores.npcs.smithTips.0'), L('moradores.npcs.smithTips.1'), L('moradores.npcs.smithTips.2'), L('moradores.npcs.smithTips.3')];

/** What each village chief says first (reputation and quests come after). */
export const CHIEF_GREETING: Partial<Record<NpcId, string>> = {
  trigal: L('moradores.npcs.chiefGreeting.trigal'),
  nevasco: L('moradores.npcs.chiefGreeting.nevasco'),
  zaira: L('moradores.npcs.chiefGreeting.zaira'),
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(VILLAGER_IDS, NPCS, FORGE, CAMPFIRE, GUIDE_GIFT, GUIDE_INTRO, GUIDE_TIPS, MERCHANT_GREETING, SMITH_GREETING, SMITH_TIPS, CHIEF_GREETING);
