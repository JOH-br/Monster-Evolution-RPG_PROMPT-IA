import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { BASE_IDS, EMPTY_PARTS, PART_SLOTS, PARTS, type PartSlot } from '../src/data/body';
import { CORE_IDS } from '../src/data/cores';
import { ELEMENT_IDS } from '../src/data/elements';
import { SPECIES } from '../src/data/species';
import { defaultParts, makeGenome } from '../src/systems/body';
import {
  applyArchetype,
  applyMerge,
  archetypeName,
  likelyOffers,
  MAX_MERGES,
  MERGE_LEVELS,
  mergeDue,
  mergePlan,
  offersFor,
  partWeights,
  temperOf,
} from '../src/systems/merge';
import { bodyStage, genomeOf, hatch, speciesOf, type MonsterState } from '../src/systems/monster';
import { MAX_LEVEL } from '../src/systems/progression';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession } from '../src/systems/session';

/** Runs one merge: the archetype change, then the offer picked by `pick`. */
function doMerge(m: MonsterState, pick = 0, slot?: PartSlot) {
  m.level = Math.max(m.level, MERGE_LEVELS[m.merges]);
  const plan = mergePlan(m)!;
  const probe = structuredClone(m);
  applyArchetype(probe, plan);
  const offers = offersFor(probe, slot);
  const evolution = applyArchetype(m, plan);
  return applyMerge(m, plan, offers[pick % offers.length], evolution);
}

const wellKept = (m: MonsterState) => {
  m.care.seconds.bemCuidado = 600;
  return m;
};

describe('merge schedule', () => {
  it('merges at levels 5, 9, 15 and 22, up to level 30', () => {
    expect(MERGE_LEVELS).toEqual([5, 9, 15, 22]);
    expect(MAX_LEVEL).toBe(30);
    const m = hatch('rubro', 1);
    m.level = 4;
    expect(mergeDue(m)).toBe(false);
    m.level = 5;
    expect(mergeDue(m)).toBe(true);
    m.merges = 1;
    expect(mergeDue(m)).toBe(false);
    m.level = 30;
    m.merges = MAX_MERGES;
    expect(mergePlan(m)).toBeNull();
  });

  it('changes the archetype on merges 1 and 2, then adds titles', () => {
    const m = wellKept(hatch('rubro', 11, 'bipede'));
    const names: string[] = [];
    const stages: number[] = [];
    for (let i = 0; i < MAX_MERGES; i++) {
      const r = doMerge(m, i);
      expect(r.evolution !== null).toBe(i < 2);
      names.push(archetypeName(m));
      stages.push(speciesOf(m).stage);
    }
    expect(stages).toEqual([2, 3, 3, 3]);
    expect(names[2]).toMatch(/ Desperto$/);
    expect(names[3]).toMatch(/ Ancestral$/);
    expect(bodyStage(m)).toBe(5);
    expect(m.history).toHaveLength(4);
  });
});

describe('offers', () => {
  it('offers up to three parts from different slots, never the current or an empty part', () => {
    for (let seed = 1; seed < 40; seed++) {
      const m = hatch(CORE_IDS[seed % 3], seed);
      m.level = 5;
      const offers = offersFor(m);
      expect(offers.length).toBe(3);
      expect(new Set(offers.map((o) => o.slot)).size).toBe(3);
      for (const o of offers) {
        expect(PARTS[o.gene.id].slot).toBe(o.slot);
        expect(o.gene.id).not.toBe(m.parts[o.slot].id);
        expect(EMPTY_PARTS).not.toContain(o.gene.id);
        expect(o.gene.tier).toBe(1);
      }
    }
  });

  it('same monster, same merge, same slot: the same offers', () => {
    const m = hatch('abissal', 77);
    expect(offersFor(m)).toEqual(offersFor(structuredClone(m)));
    expect(offersFor(m, 'costas')).toEqual(offersFor(m, 'costas'));
    for (const o of offersFor(m, 'costas')) expect(o.slot).toBe('costas');
  });

  it('a strong affinity pulls parts of that element', () => {
    const m = hatch('celeste', 5);
    const share = (mm: MonsterState) => {
      const w = partWeights(mm, 'costas');
      const total = w.reduce((a, x) => a + x.weight, 0);
      return w.filter((x) => x.part.element === 'fogo').reduce((a, x) => a + x.weight, 0) / total;
    };
    const before = share(m);
    m.affinity.fogo = 60;
    expect(share(m)).toBeGreaterThan(before * 1.5);
  });

  it('care decides between noble and rough parts', () => {
    const nobre = wellKept(hatch('rubro', 9));
    expect(temperOf(nobre)).toBe('nobre');
    const bravio = hatch('rubro', 9);
    bravio.care.desmaios = 4;
    expect(temperOf(bravio)).toBe('bravio');
    const weight = (m: MonsterState, id: string) => partWeights(m, 'costas').find((w) => w.part.id === id)!.weight;
    expect(weight(nobre, 'asas') / weight(nobre, 'espinhos')).toBeGreaterThan(weight(bravio, 'asas') / weight(bravio, 'espinhos'));
  });

  it('an essence pulls its element and is spent when the part carries it', () => {
    const m = hatch('rubro', 21);
    m.essences = { sombra: 1 };
    const w = partWeights(m, 'cauda').find((x) => x.part.id === 'ferrao')!;
    expect(w.reasons.join(' ')).toMatch(/Essência/);
    m.level = 5;
    const plan = mergePlan(m)!;
    const evolution = applyArchetype(m, plan);
    const offer = { slot: 'cauda' as const, gene: { id: 'ferrao' as const, tier: 1, element: 'sombra' as const }, bonus: { forca: 1 }, branch: 'veneno', reasons: [] };
    applyMerge(m, plan, offer, evolution);
    expect(m.essences.sombra).toBeUndefined();
  });

  it('likely offers add up to a sensible chance and explain themselves', () => {
    const m = hatch('rubro', 3);
    const list = likelyOffers(m, 5);
    expect(list).toHaveLength(5);
    for (const o of list) {
      expect(o.chance).toBeGreaterThan(0);
      expect(o.chance).toBeLessThanOrEqual(1);
      expect(o.reasons.length).toBeGreaterThan(0);
    }
    expect(list[0].chance).toBeGreaterThanOrEqual(list[4].chance);
  });
});

describe('applying a merge', () => {
  it('sets the part, grows the others, adds the bonus, heals and grows arms on a hatchling', () => {
    const m = hatch('rubro', 4, 'bipede');
    m.hp = 1;
    const before = structuredClone(m);
    const r = doMerge(m, 0, 'cauda');
    expect(m.parts.cauda.id).toBe(r.offer.gene.id);
    expect(m.merges).toBe(1);
    expect(m.hp).toBe(m.maxHp);
    expect(m.parts.bracos.id).toBe('patinhas');
    for (const slot of PART_SLOTS) if (slot !== 'cauda' && slot !== 'bracos') expect(m.parts[slot].tier).toBe(Math.min(4, before.parts[slot].tier + 1));
    const total = (x: MonsterState) => Object.values(x.stats).reduce((a, b) => a + b, 0);
    expect(total(m)).toBeGreaterThan(total(before));
    expect(m.history[0]).toMatchObject({ level: 5, slot: 'cauda', part: r.offer.gene.id });
  });
});

describe('uniqueness', () => {
  it('1000 simulated monsters are at least 99% distinct', () => {
    const rng = mulberry32(2026);
    const seen = new Set<string>();
    const bodies = new Set<string>();
    const N = 1000;
    for (let i = 0; i < N; i++) {
      const m = hatch(CORE_IDS[i % 3], (i * 7919 + 13) >>> 0, BASE_IDS[Math.floor(rng() * 5)], Math.floor(rng() * 3));
      // A life of its own: some affinity, some care.
      m.affinity[ELEMENT_IDS[Math.floor(rng() * ELEMENT_IDS.length)]] += Math.floor(rng() * 50);
      m.care.seconds.bemCuidado = Math.floor(rng() * 900);
      m.care.seconds.faminto = Math.floor(rng() * 600);
      for (let k = 0; k < MAX_MERGES; k++) {
        const slot = rng() < 0.35 ? PART_SLOTS[Math.floor(rng() * PART_SLOTS.length)] : undefined;
        doMerge(m, Math.floor(rng() * 3), slot);
      }
      const g = genomeOf(m);
      const shape = g.shape ? Object.values(g.shape).map((v) => v.toFixed(2)) : [];
      seen.add(JSON.stringify({ ...g, shape }));
      bodies.add(JSON.stringify({ base: g.base, parts: g.parts, palette: g.palette }));
    }
    expect(seen.size / N).toBeGreaterThanOrEqual(0.99);
    // Even without the seed's proportions, the parts alone set most monsters apart.
    expect(bodies.size / N).toBeGreaterThan(0.8);
  });
});

describe('old saves', () => {
  it('map to the parts they were drawn with, one merge per stage', () => {
    for (const id of ['brasaduque', 'garrafuria', 'fagulho'] as const) {
      const sp = SPECIES[id];
      const m = hatch('rubro', 5);
      m.speciesId = id;
      m.lineage = sp.lineage;
      const raw = JSON.parse(JSON.stringify(makeSave(createSession(m), { x: 0, z: 0, facing: 0 }, 1)));
      for (const k of ['parts', 'merges', 'history', 'essences']) delete raw.session.monster[k];
      const loaded = parseSave(JSON.stringify(raw))!.session.monster;
      expect(loaded.merges).toBe(sp.stage - 1);
      expect(loaded.parts).toEqual(defaultParts(sp.look, sp.lineage, sp.stage));
      // Same body as phase 7 drew for that save.
      const old = makeGenome(sp.look, sp.lineage, loaded.base, sp.stage, loaded.palette);
      expect(genomeOf(loaded).parts).toEqual(old.parts);
      expect(genomeOf(loaded).stage).toBe(old.stage);
    }
  });

  it('drops a part in the wrong slot and keeps merges in step with the archetype', () => {
    const m = hatch('rubro', 6);
    const raw = JSON.parse(JSON.stringify(makeSave(createSession(m), { x: 0, z: 0, facing: 0 }, 1)));
    raw.session.monster.parts.cauda = { id: 'asas', tier: 9, element: 'nada' };
    raw.session.monster.merges = 4;
    const loaded = parseSave(JSON.stringify(raw))!.session.monster;
    expect(loaded.parts.cauda.id).toBe(m.parts.cauda.id);
    expect(loaded.merges).toBe(0);
  });
});
