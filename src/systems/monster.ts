import { clamp } from '../core/math';
import { mulberry32, pick, type Rng } from '../core/rng';
import { CORES, type CoreDef, type CoreId } from '../data/cores';
import { ELEMENT_IDS, emptyAffinity, STAT_IDS, type Affinity, type Stats } from '../data/elements';
import { LINEAGE_IDS, LINEAGES, type LineageId } from '../data/lineages';
import { SPECIES, speciesOfLineage, type SpeciesId } from '../data/species';
import { LEGACY_BASE, type BaseId, type BodyParts, type Genome, type PartId, type PartSlot } from '../data/body';
import type { ElementId } from '../data/elements';
import type { BiomeId } from '../world/biomes';
import { defaultParts, makeGenome } from './body';
import { hashCell } from '../core/rng';
import type { SkillState } from './skills';

export interface SurvivalState {
  /** 100 = full, 0 = starving. */
  fome: number;
  /** 100 = hydrated, 0 = dehydrated. */
  sede: number;
  /** Body temperature in degrees Celsius (37 is normal). */
  temperatura: number;
}

/** How the monster has been kept, in seconds per condition. Evolution reads this in phase 5. */
export type CareKey = 'bemCuidado' | 'faminto' | 'sedento' | 'frio' | 'calor';
export interface CareLog {
  seconds: Record<CareKey, number>;
  desmaios: number;
}

/** Everything that defines the player's monster. Plain data, so it can be saved as JSON. */
export interface MonsterState {
  version: 1;
  seed: number;
  name: string;
  coreId: CoreId;
  speciesId: SpeciesId;
  lineage: LineageId;
  level: number;
  xp: number;
  stats: Stats;
  /** 0..100 per element. Hidden from the player: they only feel its effects. */
  affinity: Affinity;
  hp: number;
  maxHp: number;
  survival: SurvivalState;
  care: CareLog;
  explored: BiomeId[];
  /** Metres walked that have not been turned into XP yet. */
  walked: number;
  /** Training progress per stat (0..100): hitting trains Força, casting trains Mente, and so on. */
  training: Stats;
  /** Lower body chosen at creation (phase 7). */
  base: BaseId;
  /** Colour variant chosen at creation: 0 natural, 1 variant, 2 rare. */
  palette: number;
  /** The body, part by part (phase 8: each merge mutates one slot). */
  parts: BodyParts;
  /** Merges done (0..4). Body stage = merges + 1. */
  merges: number;
  /** Genealogy: one entry per merge. */
  history: MergeRecord[];
  /** Elemental essences kept for the next merge (from elites, phase 12). */
  essences: Partial<Record<ElementId, number>>;
  /** Skill tree ranks, action bar and bonus points (phase 9). */
  skills: SkillState;
  /** Training grounds: runs per ground on the current in-game day, and best medals (phase 9). */
  trainingLog: TrainingLog;
}

export interface TrainingLog {
  day: number;
  runs: Record<string, number>;
  best: Record<string, number>;
}

export interface MergeRecord {
  level: number;
  slot: PartSlot;
  part: PartId;
  element: ElementId | null;
  /** Archetype (species) right after this merge. */
  archetype: SpeciesId;
}

export const NAME_MAX = 16;

/** Weighted pick of the lineage that hatches from a core. */
export function rollLineage(core: CoreDef, rng: Rng): LineageId {
  let r = rng();
  for (const id of LINEAGE_IDS) {
    r -= core.lineageWeights[id];
    if (r < 0) return id;
  }
  return LINEAGE_IDS[LINEAGE_IDS.length - 1];
}

export function maxHpFor(stats: Stats, level: number): number {
  return Math.round(40 + stats.defesa * 2 + (level - 1) * 4);
}

/** Walking speed in m/s from the Velocidade stat (runes included by the caller). */
export const walkSpeedFor = (stats: Stats): number => 5 + stats.velocidade * 0.08;

/**
 * Hatches a monster from a core. The core only sets the odds: the species is random (seeded),
 * and the core adds hidden elemental affinity on top of the lineage's own.
 */
export function hatch(coreId: CoreId, seed: number, base?: BaseId, palette = 0): MonsterState {
  const core = CORES[coreId];
  const rng = mulberry32(seed);
  const lineage = rollLineage(core, rng);
  const species = pick(rng, speciesOfLineage(lineage));
  const def = LINEAGES[lineage];

  const stats = { ...def.base };
  for (const st of STAT_IDS) stats[st] = Math.max(1, stats[st] + Math.round((rng() * 2 - 1) * 2));

  const affinity = emptyAffinity();
  affinity[def.elements[0]] += 15;
  affinity[def.elements[1]] += 8;
  affinity[species.element] += 5;
  for (const [el, bonus] of Object.entries(core.affinityBonus)) affinity[el as keyof Affinity] += bonus ?? 0;
  for (const el of ELEMENT_IDS) affinity[el] = clamp(Math.round(affinity[el] + rng() * 6), 0, 100);

  const maxHp = maxHpFor(stats, 1);
  return {
    version: 1,
    seed,
    name: species.name,
    coreId,
    speciesId: species.id,
    lineage,
    level: 1,
    xp: 0,
    stats,
    affinity,
    hp: maxHp,
    maxHp,
    survival: { fome: 80, sede: 80, temperatura: 37 },
    care: { seconds: { bemCuidado: 0, faminto: 0, sedento: 0, frio: 0, calor: 0 }, desmaios: 0 },
    explored: [],
    walked: 0,
    training: { forca: 0, velocidade: 0, defesa: 0, mente: 0 },
    base: base ?? LEGACY_BASE[lineage],
    palette: Math.max(0, Math.min(2, Math.round(palette))),
    parts: defaultParts(species.look, lineage, 1),
    merges: 0,
    history: [],
    essences: {},
    skills: { ranks: {}, equipped: [null, null, null, null], bonus: 0 },
    trainingLog: { day: 0, runs: {}, best: {} },
  };
}

export const speciesOf = (m: MonsterState) => SPECIES[m.speciesId];

/** Body to draw for a monster: its species, base and palette. */
export function genomeOf(m: MonsterState): Genome {
  const sp = speciesOf(m);
  const g = makeGenome(sp.look, m.lineage, m.base, bodyStage(m), m.palette, m.parts);
  const h = hashCell(m.seed, 31, 977);
  const v = (shift: number) => 0.92 + (((h >>> shift) & 255) / 255) * 0.16;
  g.shape = { head: v(0), limbs: v(8), tail: v(16) };
  return g;
}

/** 1 (hatchling) .. 5 (after the fourth merge). */
export const bodyStage = (m: MonsterState): number => 1 + m.merges;

const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} '-]*$/u;

/** Cleans a typed name. Returns null when nothing usable is left. */
export function sanitizeName(raw: string): string | null {
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  if (!name || !NAME_PATTERN.test(name)) return null;
  return name;
}
