import { describe, expect, it } from 'vitest';
import { recipe } from '../src/render/sculpt/recipes';
import { acquireNow, detailFor, isCached, prepare, release, serviceStats, setSculptQuality } from '../src/render/sculpt/sculptService';
import { genomeOf, hatch } from '../src/systems/monster';
import { BASE_IDS, type BaseId } from '../src/data/body';
import { DEFAULT_BINDINGS, sanitizeBindings } from '../src/input/bindings';

const genome = (base: BaseId, stage: number, seed = 9) => {
  const m = hatch('abissal', seed, base, 1);
  m.merges = stage - 1;
  return genomeOf(m);
};

describe('sculpted monster in the game (phases 17-18)', () => {
  it('every base has a face rig, a jaw and measurements for gear', () => {
    for (const base of BASE_IDS) {
      const s = recipe(genome(base, 3));
      expect(s.face.head).toBeGreaterThan(0);
      expect(s.bones[s.face.head].role).toBe('head');
      expect(s.face.jaw).toBeGreaterThan(0);
      expect(s.face.r).toBeGreaterThan(0.1);
      expect(s.dims.torsoR).toBeGreaterThan(0.2);
      if (base === 'bipede' || base === 'quadrupede') expect(s.dims.legR).toBeGreaterThan(0);
      // Legs come in chains of thigh, shin, foot.
      const legU = s.bones.filter((b) => b.role === 'legU').length;
      expect(s.bones.filter((b) => b.role === 'foot').length).toBe(legU);
    }
  });

  it('shares one geometry per genome and detail', () => {
    const g = genome('quadrupede', 2);
    const a = acquireNow(g, 'longe');
    const b = acquireNow(g, 'longe');
    expect(a.geo).toBe(b.geo);
    expect(isCached(g, 'longe')).toBe(true);
    release(a.geo);
    release(b.geo);
  });

  it('meshes without a Worker (fallback queue)', async () => {
    const g = genome('lesma', 4, 77);
    expect(isCached(g, 'baixo')).toBe(false);
    await new Promise<void>((done) => prepare(g, 'baixo', done));
    expect(isCached(g, 'baixo')).toBe(true);
    expect(serviceStats().worker).toBe(false);
  });

  it('detail follows the graphics preset', () => {
    setSculptQuality('alto');
    expect(detailFor('player')).toBe('alto');
    expect(detailFor('wild')).toBe('medio');
    setSculptQuality('baixo');
    expect(detailFor('player')).toBe('baixo');
    expect(detailFor('wild')).toBe('baixo');
  });

  it('old settings get the new emote key', () => {
    const old = structuredClone(DEFAULT_BINDINGS) as Record<string, string[]>;
    delete old.emote;
    expect(sanitizeBindings(old).emote).toEqual(['KeyH']);
  });
});
