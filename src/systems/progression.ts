import { hashCell, mulberry32 } from '../core/rng';
import { STAT_IDS, type StatId } from '../data/elements';
import { LINEAGES } from '../data/lineages';
import type { BiomeId } from '../world/biomes';
import { maxHpFor, type MonsterState } from './monster';

/** Contract 2: level 30 is the top, with merges at 5, 9, 15 and 22. */
export const MAX_LEVEL = 30;
export const XP_NEW_BIOME = 20;
export const XP_PER_100M = 2;

/** XP needed to go from `level` to `level + 1`. */
export const xpToNext = (level: number): number => Math.round(25 * level ** 1.5);

export interface LevelUp {
  level: number;
  gains: Partial<Record<StatId, number>>;
}

/** Stat growth for reaching `level`: primary +2, secondary +1, plus one seeded random stat. */
export function growth(m: MonsterState, level: number): Partial<Record<StatId, number>> {
  const def = LINEAGES[m.lineage];
  const gains: Partial<Record<StatId, number>> = {};
  const add = (st: StatId, n: number) => (gains[st] = (gains[st] ?? 0) + n);
  add(def.primary, 2);
  add(def.secondary, 1);
  const rng = mulberry32(hashCell(level, 7, m.seed));
  add(STAT_IDS[Math.floor(rng() * STAT_IDS.length)], 1);
  return gains;
}

/** Adds XP, applies every level reached and heals fully on level up. */
export function addXp(m: MonsterState, amount: number): LevelUp[] {
  const ups: LevelUp[] = [];
  if (amount <= 0) return ups;
  m.xp += amount;
  while (m.level < MAX_LEVEL && m.xp >= xpToNext(m.level)) {
    m.xp -= xpToNext(m.level);
    m.level++;
    const gains = growth(m, m.level);
    for (const [st, n] of Object.entries(gains)) m.stats[st as StatId] += n ?? 0;
    m.maxHp = maxHpFor(m.stats, m.level);
    m.hp = m.maxHp;
    ups.push({ level: m.level, gains });
  }
  if (m.level >= MAX_LEVEL) m.xp = 0;
  return ups;
}

export interface ExplorationResult {
  newBiome: BiomeId | null;
  xp: number;
}

/** XP for discovering a biome for the first time and for distance walked. */
export function trackExploration(m: MonsterState, biome: BiomeId, metres: number, isStart = false): ExplorationResult {
  let xp = 0;
  let newBiome: BiomeId | null = null;
  if (!m.explored.includes(biome)) {
    m.explored.push(biome);
    if (!isStart) {
      newBiome = biome;
      xp += XP_NEW_BIOME;
    }
  }
  m.walked += Math.max(0, metres);
  while (m.walked >= 100) {
    m.walked -= 100;
    xp += XP_PER_100M;
  }
  return { newBiome, xp };
}
