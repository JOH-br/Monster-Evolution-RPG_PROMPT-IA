import type { BiomeId } from '../world/biomes';
import type { GearBaseId } from './gear';
import type { NpcId } from './npcs';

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
  vale: { id: 'vale', name: 'Aldeia do Vale', biome: 'verdejante', x: -78, z: 22, radius: 16, chief: 'trigal', roof: 0xc9a25a, gift: 'couracaCouro' },
  geada: { id: 'geada', name: 'Vila Geada', biome: 'gelido', x: 6, z: -156, radius: 16, chief: 'nevasco', roof: 0x8fb8d8, gift: 'mantoNeve' },
  oasis: { id: 'oasis', name: 'Oásis Rubro', biome: 'brasa', x: -10, z: 120, radius: 16, chief: 'zaira', roof: 0xd9803a, gift: 'sandaliasAreia' },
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
  clareira: { id: 'clareira', name: 'Clareira', x: 5, z: -13 },
  vale: { id: 'vale', name: 'Aldeia do Vale', x: -72, z: 28 },
  geada: { id: 'geada', name: 'Vila Geada', x: 12, z: -150 },
  oasis: { id: 'oasis', name: 'Oásis Rubro', x: -4, z: 126 },
  ruinaNorte: { id: 'ruinaNorte', name: 'Ruína do Norte', x: 146, z: -96 },
  ruinaOeste: { id: 'ruinaOeste', name: 'Ruína do Oeste', x: -160, z: 50 },
  cumeNorte: { id: 'cumeNorte', name: 'Cume Gélido', x: 340, z: -298 },
  dunasLeste: { id: 'dunasLeste', name: 'Dunas do Leste', x: 440, z: 80 },
  ruinaSul: { id: 'ruinaSul', name: 'Ruína do Sul', x: 288, z: 336 },
  margemOeste: { id: 'margemOeste', name: 'Margem Oeste', x: -440, z: -218 },
  brejo: { id: 'brejo', name: 'Brejo das Brumas', x: 398, z: -32 },
  planaltoVento: { id: 'planaltoVento', name: 'Planalto dos Ventos', x: -374, z: -106 },
};

export const TOTEM_FIND = 9;
export const TOTEM_REACH = 3;
/** No fast travel with a hostile wild this close. */
export const TRAVEL_SAFE = 22;

/** The daily board in the clearing. */
export const BOARD = { x: -6, z: 2 };

/** Reputation ranks. */
export const REP_RANKS: Array<{ min: number; name: string }> = [
  { min: 0, name: 'Desconhecido' },
  { min: 10, name: 'Conhecido' },
  { min: 30, name: 'Amigo' },
  { min: 60, name: 'Honrado' },
  { min: 90, name: 'Herói' },
];
export const REP_MAX = 100;
export const REP_FRIEND = 30;
export const REP_HERO = 90;
export const repRank = (v: number): string => [...REP_RANKS].reverse().find((r) => v >= r.min)!.name;

/** Where each boss fights (phase 12 uses these). */
export const BOSS_ARENAS: Record<string, { x: number; z: number; name: string }> = {
  guardiaoVale: { x: -120, z: -20, name: 'Bosque do Guardião' },
  guardiaoGelo: { x: 60, z: -175, name: 'Lago Congelado' },
  guardiaoBrasa: { x: 70, z: 165, name: 'Cratera de Brasa' },
  vazio: { x: 146, z: -140, name: 'A Fenda' },
};
