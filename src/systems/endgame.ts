import { hashCell } from '../core/rng';
import { BOSS_IDS } from '../data/bosses';
import { RIFT_MODIFIER_IDS, RIFT_MODIFIERS, type RiftModifierDef, type RiftModifierId } from '../data/riftModifiers';
import { WILD_IDS, type WildSpeciesId } from '../data/wild';
import { emptyWorldLog } from './quests';
import type { Session } from './session';

/**
 * Endgame (phase 15): Novo Jogo+ replays the campaign with the same monster against a stronger world,
 * and the Fendas are a ladder of timed wave fights that keeps going up.
 */

/** Wild levels added per Novo Jogo+ cycle. */
export const NG_LEVEL_BONUS = 6;

export const ngLevelBonus = (cycle: number): number => Math.max(0, cycle) * NG_LEVEL_BONUS;
/** Wild and boss HP multiplier per cycle. */
export const ngHpMult = (cycle: number): number => 1 + Math.max(0, cycle) * 0.35;

/** Every boss beaten and no exclusive mutation left waiting at an altar. */
export function canStartNgPlus(s: Session): boolean {
  return BOSS_IDS.every((b) => (s.world.bossWins[b] ?? 0) > 0) && s.world.mutations.length === 0;
}

/**
 * Starts the next cycle: quests, reputation and bosses start over; the monster, its gear, bag and Brilhos,
 * the map, totems, bestiary, achievements, the Fenda record and what the villages built stay. Returns the new cycle.
 */
export function startNgPlus(s: Session): number {
  const old = s.world;
  const w = emptyWorldLog();
  w.ng = old.ng + 1;
  w.rift = { ...old.rift };
  w.seen = [...old.seen];
  w.explored = old.explored;
  w.totems = [...old.totems];
  w.villages = [...old.villages];
  w.achievements = [...old.achievements];
  w.stats = { ...old.stats, bosses: [...old.stats.bosses] };
  // Phase 23: the villages keep their buildings (their quest lines can be played again).
  w.builds = Object.fromEntries(Object.entries(old.builds).map(([v, list]) => [v, [...(list ?? [])]]));
  w.defended = [...old.defended];
  w.gifts = { ...old.gifts };
  w.estilos = { ...old.estilos };
  s.world = w;
  return w.ng;
}

// ---------- Fendas ----------

/** Where the Fenda opens: on the meadow, outside the village's safe circle. Leaving the circle ends a run. */
export const RIFT = { x: -38, z: 34, r: 30, reach: 3.2 };
export const RIFT_UNLOCK_LEVEL = 10;
export const RIFT_WAVES = 3;

export function riftUnlocked(s: Session): boolean {
  return s.monster.level >= RIFT_UNLOCK_LEVEL || s.world.stats.bosses.length > 0 || s.world.ng > 0;
}

export interface RiftFoe {
  species: WildSpeciesId;
  level: number;
  elite: boolean;
}

export interface RiftPlan {
  tier: number;
  waves: RiftFoe[][];
  /** Time for every wave together. */
  seconds: number;
  reward: { brilhos: number; xp: number };
  /** Phase 32: the rule of the day, or null for the plain tier. */
  modifier: RiftModifierDef | null;
}

/** The next tier to try. */
export const nextRiftTier = (s: Session): number => s.world.rift.best + 1;

/** Phase 32: the day's rule for the Fendas. Same for everyone on the same in-game day. */
export const riftModifierOf = (day: number): RiftModifierId => RIFT_MODIFIER_IDS[hashCell(day, 3, 0xf3d1) % RIFT_MODIFIER_IDS.length];

/**
 * A tier, the same every time (no dice): more foes, higher levels and elites as it climbs.
 * Levels follow the monster (a little below it at tier 1) plus the Novo Jogo+ cycle.
 * The day's modifier (phase 32) changes the plan, and nothing else.
 */
export function riftPlan(tier: number, monsterLevel: number, cycle: number, modifier: RiftModifierId | null = null): RiftPlan {
  const mod = modifier ? RIFT_MODIFIERS[modifier] : null;
  const t = Math.max(1, Math.floor(tier));
  const level = Math.min(60, Math.max(1, monsterLevel - 2 + t + ngLevelBonus(cycle) + (mod?.foeLevel ?? 0)));
  const cap = 8 + Math.max(0, mod?.foesPerWave ?? 0);
  const waves: RiftFoe[][] = [];
  for (let wave = 0; wave < RIFT_WAVES; wave++) {
    const count = Math.max(1, Math.min(cap, 2 + wave + Math.floor(t / 2) + (mod?.foesPerWave ?? 0)));
    const tierElites = wave === RIFT_WAVES - 1 ? (t >= 6 ? 2 : t >= 3 ? 1 : 0) : 0;
    const elites = Math.min(count, tierElites + (mod?.elitesPerWave ?? 0));
    const foes: RiftFoe[] = [];
    for (let i = 0; i < count; i++) {
      foes.push({ species: WILD_IDS[(t + wave + i) % WILD_IDS.length], level: level + (wave === RIFT_WAVES - 1 ? 1 : 0), elite: i < elites });
    }
    waves.push(foes);
  }
  const total = waves.reduce((a, w) => a + w.length, 0);
  return {
    tier: t,
    waves,
    seconds: Math.min(240, Math.round((50 + total * 12) * (mod?.timeMult ?? 1))),
    reward: {
      brilhos: Math.round((30 + 20 * t) * (1 + cycle * 0.25) * (mod?.brilhosMult ?? 1)),
      xp: Math.round((40 + 30 * t) * (1 + cycle * 0.25) * (mod?.xpMult ?? 1)),
    },
    modifier: mod,
  };
}

/** Where each foe of a wave appears: evenly round the Fenda, a few metres out. */
export function riftSpawnPoints(count: number, wave: number): { x: number; z: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / Math.max(1, count)) * Math.PI * 2 + wave * 0.7;
    return { x: RIFT.x + Math.sin(a) * 9, z: RIFT.z + Math.cos(a) * 9 };
  });
}

/** A finished run: the record moves up only on a win. */
export function recordRift(s: Session, tier: number, won: boolean): void {
  s.world.rift.runs++;
  if (won) s.world.rift.best = Math.max(s.world.rift.best, tier);
}
