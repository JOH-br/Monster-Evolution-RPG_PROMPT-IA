/**
 * Dinâmica do mundo (fase 31), função pura de (semente, setor, relógio):
 * - clima por setor de 256 m (4 × 4 blocos), com eventos regionais que afetam só um setor;
 * - selvagens migram entre biomas vizinhos de borda de dia e de noite (só no sorteio de espécies);
 * - regra geral de recursos: o que se esgota volta depois de um intervalo (arbustos e veios).
 * Nada disso é salvo: tudo sai da semente e do relógio, como o clima da fase 11.
 */
import { hashCell } from '../core/rng';
import type { BiomeId } from '../world/biomes';
import { biomeFromClimate } from '../world/worldField';
import { DAY_SECONDS } from './training';
import { daylight, hourOf, weatherAt, type WeatherId } from './worldtime';

/** Side of a sector, in metres. */
export const SECTOR_SIZE = 256;

export interface Setor {
  sx: number;
  sz: number;
}

export function setorDe(x: number, z: number): Setor {
  return { sx: Math.floor(x / SECTOR_SIZE), sz: Math.floor(z / SECTOR_SIZE) };
}

/** Seed part that makes each sector's weather differ from its neighbours. Never 0 (0 is the map-wide clock). */
export function setorSalt(s: Setor): number {
  return (s.sx + 64) * 256 + (s.sz + 64) + 1;
}

/** A regional event lasts one window of 6 game hours, and each sector rolls for it separately. */
export const EVENTO_JANELA = DAY_SECONDS / 4;
/** Chance in percent that a sector has a regional event in a window. */
export const EVENTO_CHANCE = 25;

/** The bad weather a biome's regional event brings. */
const EVENTO_CLIMA: Record<BiomeId, WeatherId> = { verdejante: 'chuva', gelido: 'neve', brasa: 'areia' };

/**
 * Weather of one sector at this moment. Sectors follow the biome's weather table with their own roll,
 * and now and then a regional event (a storm of the biome's kind) covers that sector alone.
 */
export function climaDoSetor(seed: number, biome: BiomeId, s: Setor, clock: number): WeatherId {
  const janela = Math.floor(clock / EVENTO_JANELA);
  // As in weatherAt, the first window of a new game is always clear.
  if (janela === 0) return 'limpo';
  const roll = hashCell(janela, setorSalt(s), seed ^ 0xe7e7) % 100;
  if (roll < EVENTO_CHANCE) return EVENTO_CLIMA[biome];
  return weatherAt(biome, clock, setorSalt(s));
}

/** How far the wild climate moves toward a neighbour biome at full night. Smaller than a biome band (0.7), so it never jumps two biomes. */
export const MIGRACAO_PASSO = 0.25;

/**
 * Biome used to pick wild species at a point. In the border strips the wilds drift into the neighbour
 * biome at night and return at day. Only adjacent biomes are ever reached.
 */
export function biomaMigratorio(seed: number, climate: number, s: Setor, clock: number): BiomeId {
  const noite = 1 - daylight(hourOf(clock));
  // Each sector drifts to one side only: cold side or hot side, fixed by the seed.
  const lado = hashCell(s.sx, s.sz, seed ^ 0x3a1a) & 1 ? 1 : -1;
  return biomeFromClimate(climate + lado * MIGRACAO_PASSO * noite);
}

/** Whether a resource harvested at `colhidoEm` is back. A resource never harvested is ready. */
export function recursoPronto(colhidoEm: number | undefined, clock: number, intervalo: number): boolean {
  return colhidoEm === undefined || clock - colhidoEm >= intervalo;
}
