import { describe, expect, it } from 'vitest';
import { RESIST } from '../src/data/elements';
import { hatch } from '../src/systems/monster';
import { baseResistsOf, monsterResists, resistMult, resistsOf, wildBaseResists, wildResists, type Resists } from '../src/systems/resistance';
import { SPECIES } from '../src/data/species';
import { emptyAffinity, ELEMENT_IDS } from '../src/data/elements';

const zero = (): Resists => Object.fromEntries(ELEMENT_IDS.map((el) => [el, 0])) as Resists;

describe('numeric elemental resistances (phase 32)', () => {
  it('a species is born with its own element and its lineage elements, in numbers', () => {
    const fagulho = SPECIES.fagulho; // fera: fogo e terra
    const base = baseResistsOf(fagulho);
    expect(base.fogo).toBe(RESIST.own);
    expect(base.terra).toBe(RESIST.lineage);
    expect(base.agua).toBe(0);
  });

  it('a wild has its element only', () => {
    expect(wildBaseResists('agua')).toEqual({ ...zero(), agua: RESIST.own });
  });

  it('affinity adds to the base, a little per point (RESIST.perAffinity)', () => {
    const aff = emptyAffinity();
    aff.fogo = 50;
    const r = resistsOf(zero(), aff);
    expect(r.fogo).toBeCloseTo(50 * RESIST.perAffinity, 9);
    expect(r.agua).toBe(0);
  });

  it('the sum of base and affinity is what the monster resists right now', () => {
    const m = hatch('rubro', 12, 'bipede');
    const r = monsterResists(m);
    const base = baseResistsOf(SPECIES[m.speciesId]);
    for (const el of ELEMENT_IDS) expect(r[el]).toBeCloseTo(base[el] + m.affinity[el] * RESIST.perAffinity, 9);
    m.affinity.luz = 100;
    expect(monsterResists(m).luz).toBeCloseTo(100 * RESIST.perAffinity, 9);
  });

  it('values stay inside the limits: no element fully immune, no element with infinite weakness', () => {
    const big = resistsOf({ ...zero(), fogo: 500, agua: -500 }, { ...emptyAffinity(), fogo: 100 });
    expect(big.fogo).toBe(RESIST.max);
    expect(big.agua).toBe(RESIST.min);
  });

  it('resistance turns into a damage factor: 50 points halve the hit, a weakness raises it', () => {
    expect(resistMult(0)).toBe(1);
    expect(resistMult(50)).toBe(0.5);
    expect(resistMult(-30)).toBeCloseTo(1.3, 9);
    expect(resistMult(RESIST.max)).toBeGreaterThan(0);
  });

  it('wild species resist their own element (no affinity on wilds)', () => {
    expect(wildResists('geadinho').agua).toBe(RESIST.own);
    expect(wildResists('geadinho').fogo).toBe(0);
    expect(wildResists('vazio').sombra).toBe(RESIST.own);
  });
});
