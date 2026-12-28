import { describe, expect, it } from 'vitest';
import { gaitTarget, solveLeg } from '../src/core/ik';
import { BASE_IDS, BASES, LEGACY_BASE, PART_IDS, PARTS, partsOfSlot, PART_SLOTS } from '../src/data/body';
import { defaultParts, hexToHsl, hslToHex, makeGenome, paletteOf, postureOf } from '../src/systems/body';
import { SPECIES } from '../src/data/species';
import { LINEAGE_IDS } from '../src/data/lineages';

describe('two-bone IK', () => {
  it('reaches a target inside the leg length exactly', () => {
    const s = solveLeg(1, 0, 0.1, 0.3, 0.55, 0.55);
    const footZ = s.kneeZ + Math.sin(s.knee) * 0.55;
    const footY = s.kneeY - Math.cos(s.knee) * 0.55;
    expect(footZ).toBeCloseTo(0.3, 3);
    expect(footY).toBeCloseTo(0.1, 3);
  });

  it('bends the knee forward for people and backward for hind legs', () => {
    expect(solveLeg(1, 0, 0.2, 0, 0.5, 0.5, true).kneeZ).toBeGreaterThan(0);
    expect(solveLeg(1, 0, 0.2, 0, 0.5, 0.5, false).kneeZ).toBeLessThan(0);
  });

  it('a target out of reach gives a straight leg pointing at it', () => {
    const s = solveLeg(1, 0, -5, 0, 0.5, 0.5);
    expect(Math.abs(s.hip - s.knee)).toBeLessThan(0.05);
    expect(s.footY).toBeCloseTo(0, 2);
  });

  it('feet only lift during the swing half of the step', () => {
    expect(gaitTarget(0, 0.3, 0.2).y).toBeCloseTo(0.2);
    expect(gaitTarget(Math.PI, 0.3, 0.2).y).toBe(0);
  });
});

describe('bodies', () => {
  it('has five bases with sensible traits', () => {
    expect(BASE_IDS).toHaveLength(5);
    expect(BASES.quadrupede.mods.sprint).toBeGreaterThan(BASES.bipede.mods.sprint);
    expect(BASES.nuvem.mods.waterWalk).toBe(true);
    expect(BASES.lesma.mods.defense).toBeGreaterThan(0);
    expect(BASES.lesma.mods.maxSlope).toBeGreaterThan(BASES.bipede.mods.maxSlope);
    expect(BASES.cauda.mods.swim).toBeGreaterThan(BASES.bipede.mods.swim);
    for (const l of LINEAGE_IDS) expect(BASE_IDS).toContain(LEGACY_BASE[l]);
  });

  it('every part belongs to a slot and every slot has parts', () => {
    for (const id of PART_IDS) expect(PART_SLOTS).toContain(PARTS[id].slot);
    for (const slot of PART_SLOTS) expect(partsOfSlot(slot).length).toBeGreaterThanOrEqual(3);
  });

  it('hatchlings are simple; later stages grow arms, back and tail', () => {
    const look = SPECIES.fagulho.look;
    const baby = defaultParts(look, 'fera', 1);
    const adult = defaultParts(look, 'fera', 3);
    expect(baby.bracos.id).toBe('semBraco');
    expect(baby.costas.id).toBe('lisa');
    expect(adult.bracos.id).toBe('garras');
    expect(adult.costas.id).not.toBe('lisa');
    expect(postureOf(1)).toBeLessThan(postureOf(3));
  });

  it('palette variants differ from the natural colours, and colour helpers round-trip', () => {
    const look = SPECIES.bolhudo.look;
    expect(paletteOf(look, 0).body).toBe(look.body);
    expect(paletteOf(look, 1).body).not.toBe(look.body);
    expect(paletteOf(look, 2).body).not.toBe(paletteOf(look, 1).body);
    const [h, s, l] = hexToHsl(0x3f86d6);
    const back = hslToHex(h, s, l);
    expect(Math.abs((back >> 16) - 0x3f)).toBeLessThanOrEqual(1);
  });

  it('genome overrides parts slot by slot', () => {
    const g = makeGenome(SPECIES.plumi.look, 'ventania', 'nuvem', 2, 0, { bracos: { id: 'garras', tier: 2, element: 'fogo' } });
    expect(g.parts.bracos.id).toBe('garras');
    expect(g.parts.cauda.id).toBeDefined();
    expect(g.base).toBe('nuvem');
  });
});

import { PlayerBody, type Ground } from '../src/entities/player';
import { createSession } from '../src/systems/session';
import { genomeOf, hatch } from '../src/systems/monster';
import { makeSave, parseSave } from '../src/systems/save';
import { designGenome, baseMods, neutralGenome } from '../src/systems/body';
import { WILD_SPECIES } from '../src/data/wild';

describe('bases in the game', () => {
  it('hatches with the chosen base, or the lineage default', () => {
    const m = hatch('rubro', 7);
    expect(m.base).toBe(LEGACY_BASE[m.lineage]);
    expect(hatch('rubro', 7, 'lesma', 2)).toMatchObject({ base: 'lesma', palette: 2 });
    expect(hatch('rubro', 7, 'nuvem', 9).palette).toBe(2);
  });

  it('gives old saves the base of their lineage and rejects junk', () => {
    const s = createSession(hatch('abissal', 3, 'cauda', 1));
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    expect(parseSave(JSON.stringify(raw))?.session.monster).toMatchObject({ base: 'cauda', palette: 1 });
    delete raw.session.monster.base;
    delete raw.session.monster.palette;
    const old = parseSave(JSON.stringify(raw))?.session.monster;
    expect(old?.base).toBe(LEGACY_BASE[old!.lineage]);
    expect(old?.palette).toBe(0);
    raw.session.monster.base = 'asa-delta';
    raw.session.monster.palette = 99;
    const junk = parseSave(JSON.stringify(raw))?.session.monster;
    expect(junk?.base).toBe(LEGACY_BASE[junk!.lineage]);
    expect(junk?.palette).toBe(2);
  });

  it('draws the monster from its species, base and palette', () => {
    const m = hatch('celeste', 4, 'quadrupede', 1);
    const g = genomeOf(m);
    expect(g.base).toBe('quadrupede');
    expect(g.palette).toEqual(paletteOf(SPECIES[m.speciesId].look, 1));
    expect(neutralGenome().base).toBe('bipede');
  });

  it('wild designs override only the slots they name', () => {
    for (const def of Object.values(WILD_SPECIES)) {
      const g = designGenome(def.look, def.body.base, def.body.stage, def.body.parts);
      expect(g.base).toBe(def.body.base);
      for (const [slot, id] of Object.entries(def.body.parts)) expect(g.parts[slot as keyof typeof g.parts].id).toBe(id);
    }
  });

  it('nuvem floats over deep water and lesma climbs steeper ground', () => {
    const lake: Ground = { heightAt: () => -5, waterLevel: 0, limit: 50 };
    const cloud = new PlayerBody();
    cloud.applyBase(baseMods('nuvem'));
    cloud.placeAt(0, 0, lake);
    for (let i = 0; i < 30; i++) cloud.update(1 / 30, { x: 0, y: 1, sprint: false, jump: false }, 0, lake);
    expect(cloud.inWater).toBe(false);
    expect(cloud.y).toBeCloseTo(0, 5);

    const ramp: Ground = { heightAt: (_x, z) => Math.max(0, -z) * 2.2, waterLevel: -10, limit: 50 };
    const climb = (base: 'bipede' | 'lesma') => {
      const b = new PlayerBody();
      b.applyBase(baseMods(base));
      b.placeAt(0, 0.5, ramp);
      for (let i = 0; i < 60; i++) b.update(1 / 30, { x: 0, y: 1, sprint: false, jump: false }, 0, ramp);
      return b.z;
    };
    expect(climb('bipede')).toBeGreaterThan(-0.1);
    expect(climb('lesma')).toBeLessThan(-2);
  });
});
