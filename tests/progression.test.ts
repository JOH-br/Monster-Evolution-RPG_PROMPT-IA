import { describe, expect, it } from 'vitest';
import { LINEAGES } from '../src/data/lineages';
import { hatch, maxHpFor } from '../src/systems/monster';
import { addXp, trackExploration, XP_NEW_BIOME, xpToNext } from '../src/systems/progression';

describe('progression', () => {
  it('xp curve grows', () => {
    expect(xpToNext(1)).toBe(25);
    expect(xpToNext(2)).toBeGreaterThan(xpToNext(1));
    expect(xpToNext(10)).toBeGreaterThan(xpToNext(9));
  });

  it('levels up, keeps the leftover xp and heals', () => {
    const m = hatch('rubro', 7);
    m.hp = 1;
    const ups = addXp(m, 30);
    expect(ups).toHaveLength(1);
    expect(m.level).toBe(2);
    expect(m.xp).toBe(5);
    expect(m.hp).toBe(m.maxHp);
    expect(m.maxHp).toBe(maxHpFor(m.stats, 2));
  });

  it('can gain several levels at once', () => {
    const m = hatch('abissal', 3);
    const ups = addXp(m, xpToNext(1) + xpToNext(2) + xpToNext(3));
    expect(ups.map((u) => u.level)).toEqual([2, 3, 4]);
  });

  it('grows the lineage primary stat the most', () => {
    const m = hatch('celeste', 21);
    const before = { ...m.stats };
    let total = 0;
    for (let l = 1; l < 11; l++) total += xpToNext(l);
    addXp(m, total);
    const primary = LINEAGES[m.lineage].primary;
    const gain = (k: keyof typeof before) => m.stats[k] - before[k];
    for (const k of Object.keys(before) as Array<keyof typeof before>) expect(gain(primary)).toBeGreaterThanOrEqual(gain(k));
  });

  it('rewards each biome only once and the start biome never', () => {
    const m = hatch('rubro', 1);
    expect(trackExploration(m, 'verdejante', 0, true).xp).toBe(0);
    const first = trackExploration(m, 'gelido', 0);
    expect(first.newBiome).toBe('gelido');
    expect(first.xp).toBe(XP_NEW_BIOME);
    expect(trackExploration(m, 'gelido', 0).xp).toBe(0);
  });

  it('rewards distance walked', () => {
    const m = hatch('rubro', 1);
    m.explored.push('verdejante');
    let xp = 0;
    for (let i = 0; i < 50; i++) xp += trackExploration(m, 'verdejante', 10).xp;
    expect(xp).toBe(10);
  });
});
