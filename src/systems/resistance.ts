/**
 * Resistências elementais numéricas (phase 32). Cada monstro (e cada selvagem) tem um número por elemento:
 * o que a espécie traz de nascença, somado à afinidade atual. O dano que chega de um elemento
 * é multiplicado por (1 − resistência/100). Pure: testable in Node.
 */
import { clamp } from '../core/math';
import { ELEMENT_IDS, RESIST, type Affinity, type ElementId } from '../data/elements';
import { CREATURES, type CreatureId } from '../data/bosses';
import { LINEAGES } from '../data/lineages';
import type { SpeciesDef } from '../data/species';
import { speciesOf, type MonsterState } from './monster';

export type Resists = Record<ElementId, number>;

const zeros = (): Resists => Object.fromEntries(ELEMENT_IDS.map((el) => [el, 0])) as Resists;
const zeroAffinity = (): Affinity => Object.fromEntries(ELEMENT_IDS.map((el) => [el, 0])) as Affinity;

/** Born with: the species' own element, and the two elements of its lineage. */
export function baseResistsOf(sp: SpeciesDef): Resists {
  const out = zeros();
  out[sp.element] += RESIST.own;
  for (const el of LINEAGES[sp.lineage].elements) if (el !== sp.element) out[el] += RESIST.lineage;
  return out;
}

/** A wild has no affinity: its base comes from its element alone. */
export function wildBaseResists(element: ElementId): Resists {
  const out = zeros();
  out[element] = RESIST.own;
  return out;
}

/** Base plus affinity, kept inside the limits so no element is fully immune or fully weak. */
export function resistsOf(base: Resists, affinity: Affinity): Resists {
  const out = zeros();
  for (const el of ELEMENT_IDS) out[el] = clamp(base[el] + affinity[el] * RESIST.perAffinity, RESIST.min, RESIST.max);
  return out;
}

/** Resistances of the player's monster (species base + current affinity). */
export const monsterResists = (m: MonsterState): Resists => resistsOf(baseResistsOf(speciesOf(m)), m.affinity);

/** Resistances of a wild species (boss or common). */
export const wildResists = (species: CreatureId): Resists => resistsOf(wildBaseResists(CREATURES[species].element), zeroAffinity());

/** Damage factor for a resistance value: 50 points of resistance halve the hit. */
export const resistMult = (resist: number): number => 1 - resist / 100;
