import type { BiomeId } from '../world/biomes';
import type { GearBaseId } from './gear';
import type { NpcId } from './npcs';

import { L, ativarTextos } from '../i18n';
/** The three villages (phase 11): each with a chief, huts, a totem and its reputation. */
export type VillageId = 'vale' | 'geada' | 'oasis';
export const VILLAGE_IDS: readonly VillageId[] = ['vale', 'geada', 'oasis'];

export interface VillageDef {
  id: VillageId;
  name: string;
  biome: BiomeId;
  x: number;
  z: number;
  /** Wilds stay out of this circle. */
  radius: number;
  chief: NpcId;
  /** Hut roof colour. */
  roof: number;
  /** Pattern the chief gives at "Amigo". */
  gift: GearBaseId;
}

export const VILLAGES: Record<VillageId, VillageDef> = {
  vale: {
    id: 'vale',
    name: L('mundo.places.villages.vale.name'),
    biome: 'verdejante',
    x: -78,
    z: 22,
    radius: 16,
    chief: 'trigal',
    roof: 0xc9a25a,
    gift: 'couracaCouro',
  },
  geada: {
    id: 'geada',
    name: L('mundo.places.villages.geada.name'),
    biome: 'gelido',
    x: 6,
    z: -156,
    radius: 16,
    chief: 'nevasco',
    roof: 0x8fb8d8,
    gift: 'mantoNeve',
  },
  oasis: {
    id: 'oasis',
    name: L('mundo.places.villages.oasis.name'),
    biome: 'brasa',
    x: -10,
    z: 120,
    radius: 16,
    chief: 'zaira',
    roof: 0xd9803a,
    gift: 'sandaliasAreia',
  },
};

/**
 * Totem fires: found by walking close, then the map can travel between them. From `cumeNorte` on they
 * are on the land beyond the v3 map (fase 31); the last two are in the new biomes (pântano e planalto).
 */
export type TotemId =
  'clareira' | 'vale' | 'geada' | 'oasis' | 'ruinaNorte' | 'ruinaOeste' | 'cumeNorte' | 'dunasLeste' | 'ruinaSul' | 'margemOeste' | 'brejo' | 'planaltoVento';
export const TOTEM_IDS: readonly TotemId[] = [
  'clareira',
  'vale',
  'geada',
  'oasis',
  'ruinaNorte',
  'ruinaOeste',
  'cumeNorte',
  'dunasLeste',
  'ruinaSul',
  'margemOeste',
  'brejo',
  'planaltoVento',
];

export interface TotemDef {
  id: TotemId;
  name: string;
  x: number;
  z: number;
}

export const TOTEMS: Record<TotemId, TotemDef> = {
  clareira: { id: 'clareira', name: L('mundo.places.totems.clareira.name'), x: 5, z: -13 },
  vale: { id: 'vale', name: L('mundo.places.totems.vale.name'), x: -72, z: 28 },
  geada: { id: 'geada', name: L('mundo.places.totems.geada.name'), x: 12, z: -150 },
  oasis: { id: 'oasis', name: L('mundo.places.totems.oasis.name'), x: -4, z: 126 },
  ruinaNorte: { id: 'ruinaNorte', name: L('mundo.places.totems.ruinaNorte.name'), x: 146, z: -96 },
  ruinaOeste: { id: 'ruinaOeste', name: L('mundo.places.totems.ruinaOeste.name'), x: -160, z: 50 },
  cumeNorte: { id: 'cumeNorte', name: L('mundo.places.totems.cumeNorte.name'), x: 340, z: -298 },
  dunasLeste: { id: 'dunasLeste', name: L('mundo.places.totems.dunasLeste.name'), x: 440, z: 80 },
  ruinaSul: { id: 'ruinaSul', name: L('mundo.places.totems.ruinaSul.name'), x: 288, z: 336 },
  margemOeste: { id: 'margemOeste', name: L('mundo.places.totems.margemOeste.name'), x: -440, z: -218 },
  brejo: { id: 'brejo', name: L('mundo.places.totems.brejo.name'), x: 398, z: -32 },
  planaltoVento: { id: 'planaltoVento', name: L('mundo.places.totems.planaltoVento.name'), x: -374, z: -106 },
};

export const TOTEM_FIND = 9;
export const TOTEM_REACH = 3;
/** No fast travel with a hostile wild this close. */
export const TRAVEL_SAFE = 22;

/** The daily board in the clearing. */
export const BOARD = { x: -6, z: 2 };

/** Reputation ranks. */
export const REP_RANKS: Array<{ min: number; name: string }> = [
  { min: 0, name: L('mundo.places.repRanks.0.name') },
  { min: 10, name: L('mundo.places.repRanks.1.name') },
  { min: 30, name: L('mundo.places.repRanks.2.name') },
  { min: 60, name: L('mundo.places.repRanks.3.name') },
  { min: 90, name: L('mundo.places.repRanks.4.name') },
];
export const REP_MAX = 100;
export const REP_FRIEND = 30;
export const REP_HERO = 90;
export const repRank = (v: number): string => [...REP_RANKS].reverse().find((r) => v >= r.min)!.name;

/** Where each boss fights (phase 12 uses these). */
export const BOSS_ARENAS: Record<string, { x: number; z: number; name: string }> = {
  guardiaoVale: { x: -120, z: -20, name: L('mundo.places.bossArenas.guardiaoVale.name') },
  guardiaoGelo: { x: 60, z: -175, name: L('mundo.places.bossArenas.guardiaoGelo.name') },
  guardiaoBrasa: { x: 70, z: 165, name: L('mundo.places.bossArenas.guardiaoBrasa.name') },
  vazio: { x: 146, z: -140, name: L('mundo.places.bossArenas.vazio.name') },
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(VILLAGE_IDS, VILLAGES, TOTEM_IDS, TOTEMS, TOTEM_FIND, TOTEM_REACH, TRAVEL_SAFE, BOARD, REP_RANKS, REP_MAX, REP_FRIEND, REP_HERO, BOSS_ARENAS);
