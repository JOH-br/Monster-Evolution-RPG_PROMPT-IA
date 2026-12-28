import { describe, expect, it } from 'vitest';
import { CORE_IDS, CORES, type CoreId } from '../src/data/cores';
import { ELEMENT_IDS } from '../src/data/elements';
import { LINEAGE_IDS } from '../src/data/lineages';
import { HATCHLING_IDS, LINEAGE_HAS_SPECIES, SPECIES } from '../src/data/species';
import { hatch, maxHpFor, NAME_MAX, sanitizeName } from '../src/systems/monster';

const SEEDS = Array.from({ length: 600 }, (_, i) => 1000 + i * 7919);

describe('data', () => {
  it('every core has weights adding up to 1 and every lineage has hatchlings', () => {
    for (const id of CORE_IDS) {
      const sum = LINEAGE_IDS.reduce((a, l) => a + CORES[id].lineageWeights[l], 0);
      expect(sum).toBeCloseTo(1, 9);
    }
    expect(LINEAGE_HAS_SPECIES).toBe(true);
    for (const id of HATCHLING_IDS) expect(SPECIES[id].stage).toBe(1);
  });
});

describe('hatching', () => {
  it('is deterministic for a seed', () => {
    expect(hatch('rubro', 42)).toEqual(hatch('rubro', 42));
  });

  for (const core of CORE_IDS) {
    it(`núcleo ${core}: random species, but leaning to its lineages`, () => {
      const favoured = LINEAGE_IDS.filter((l) => CORES[core].lineageWeights[l] >= 0.4);
      const species = new Set<string>();
      let inTendency = 0;
      for (const seed of SEEDS) {
        const m = hatch(core, seed);
        species.add(m.speciesId);
        if (favoured.includes(m.lineage)) inTendency++;
      }
      expect(species.size).toBeGreaterThanOrEqual(4);
      const share = inTendency / SEEDS.length;
      expect(share).toBeGreaterThan(0.72);
      expect(share).toBeLessThan(0.88);
    });
  }

  it('gives the core a hidden affinity bonus', () => {
    const avg = (core: CoreId, el: (typeof ELEMENT_IDS)[number]) =>
      SEEDS.reduce((a, s) => a + hatch(core, s).affinity[el], 0) / SEEDS.length;
    expect(avg('rubro', 'fogo')).toBeGreaterThan(avg('abissal', 'fogo') + 15);
    expect(avg('abissal', 'agua')).toBeGreaterThan(avg('rubro', 'agua') + 15);
    expect(avg('celeste', 'vento')).toBeGreaterThan(avg('abissal', 'vento') + 15);
  });

  it('starts healthy with valid numbers', () => {
    for (const seed of SEEDS.slice(0, 50)) {
      const m = hatch('celeste', seed);
      expect(m.level).toBe(1);
      expect(m.hp).toBe(m.maxHp);
      expect(m.maxHp).toBe(maxHpFor(m.stats, 1));
      expect(m.survival.temperatura).toBe(37);
      expect(m.name).toBe(SPECIES[m.speciesId].name);
      for (const el of ELEMENT_IDS) expect(m.affinity[el]).toBeGreaterThanOrEqual(0);
      for (const v of Object.values(m.stats)) expect(v).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('names', () => {
  it('trims, collapses spaces and keeps accents', () => {
    expect(sanitizeName('  Chama   de   Ouro ')).toBe('Chama de Ouro');
    expect(sanitizeName('Pequeno Ícaro')).toBe('Pequeno Ícaro');
    expect(sanitizeName("D'Ávila-2")).toBe("D'Ávila-2");
  });

  it('limits the length', () => {
    expect(sanitizeName('a'.repeat(40))).toHaveLength(NAME_MAX);
  });

  it('rejects empty or symbol-only names', () => {
    expect(sanitizeName('')).toBeNull();
    expect(sanitizeName('   ')).toBeNull();
    expect(sanitizeName('<script>')).toBeNull();
    expect(sanitizeName('-abc')).toBeNull();
  });
});
