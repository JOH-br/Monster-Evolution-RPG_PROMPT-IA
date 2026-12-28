import { clamp } from '../core/math';
import { ELEMENT_IDS, STAT_IDS, type ElementId, type StatId } from '../data/elements';
import { maxHpFor, type MonsterState } from './monster';
import { growth, MAX_LEVEL } from './progression';

/** Sandbox cheats that run every frame (only ever on in the sandbox slot). */
export interface Cheats {
  /** No damage taken. */
  god: boolean;
  /** Hunger, thirst and body temperature stay where they are. */
  freezeSurvival: boolean;
  /** Speed of the simulation (0.25..4). */
  timeScale: number;
  /** Circles around every wild show its hit area. */
  hitboxes: boolean;
}

export const defaultCheats = (): Cheats => ({ god: false, freezeSurvival: false, timeScale: 1, hitboxes: false });

/**
 * Moves the monster to `level` the same way levelling does: each level up adds its usual growth,
 * each level down takes it back. XP restarts at 0. Stats never drop below 1.
 */
export function setLevel(m: MonsterState, level: number): void {
  const target = clamp(Math.round(level), 1, MAX_LEVEL);
  while (m.level < target) {
    m.level++;
    for (const [st, n] of Object.entries(growth(m, m.level))) m.stats[st as StatId] += n ?? 0;
  }
  while (m.level > target) {
    for (const [st, n] of Object.entries(growth(m, m.level))) m.stats[st as StatId] = Math.max(1, m.stats[st as StatId] - (n ?? 0));
    m.level--;
  }
  m.xp = 0;
  m.maxHp = maxHpFor(m.stats, m.level);
  m.hp = m.maxHp;
}

export function setStat(m: MonsterState, stat: StatId, value: number): void {
  m.stats[stat] = clamp(Math.round(value), 1, 999);
  m.maxHp = maxHpFor(m.stats, m.level);
  m.hp = Math.min(m.hp, m.maxHp);
}

export function setAffinity(m: MonsterState, element: ElementId, value: number): void {
  m.affinity[element] = clamp(value, 0, 100);
}

/** Rewrites the care history so the care score becomes `ratio` (over ten minutes of history). */
export function setCare(m: MonsterState, ratio: number): void {
  const r = clamp(ratio, 0, 1);
  const total = 600;
  m.care.seconds = { bemCuidado: r * total, faminto: (1 - r) * total, sedento: 0, frio: 0, calor: 0 };
}

export const SANDBOX_STATS = STAT_IDS;
export const SANDBOX_ELEMENTS = ELEMENT_IDS;
