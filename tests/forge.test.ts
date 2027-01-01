import { describe, expect, it } from 'vitest';
import { FORGE_REFINO, GEAR_BASES, materialGradeOf, MATERIAL_GRADE, REFINO_LEVELS } from '../src/data/gear';
import { addItem, countOf } from '../src/systems/inventory';
import { craft, refinoOf } from '../src/systems/gear';
import { hatch } from '../src/systems/monster';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession, type Session } from '../src/systems/session';
import { mulberry32 } from '../src/core/rng';

const fresh = (): Session => {
  const s = createSession(hatch('rubro', 31, 'bipede'));
  s.wallet = 1000;
  s.gear.recipes.push('laminaGelo', 'tiaraCristal', 'couracaCouro');
  return s;
};

describe('forge with material grades (phase 32)', () => {
  it('materials have grades (1 common, 2 regional, 3 rare), and unknown ones count as 1', () => {
    expect(materialGradeOf('fibra')).toBe(1);
    expect(materialGradeOf('cristalGelo')).toBe(2);
    expect(materialGradeOf('ambar')).toBe(3);
    expect(materialGradeOf('runaForca')).toBe(1);
    expect(Object.keys(MATERIAL_GRADE).length).toBeGreaterThan(5);
  });

  it('every refining material is a better grade than the recipe it refines', () => {
    for (const [id, r] of Object.entries(FORGE_REFINO)) {
      const base = GEAR_BASES[id as keyof typeof GEAR_BASES];
      const baseGrade = Math.max(...base.materials.map(([m]) => materialGradeOf(m)));
      expect(materialGradeOf(r!.item), id).toBeGreaterThan(baseGrade);
    }
  });

  it('without the refining material in the bag, the piece is plain (grade 1, the monster level)', () => {
    const s = fresh();
    addItem(s.inventory, 'couro', 3);
    addItem(s.inventory, 'fibra', 2);
    const r = craft(s, 'elmoCouro', mulberry32(1));
    expect(r.ok).toBe(true);
    expect(r.item!.grau).toBe(1);
    expect(r.item!.level).toBe(s.monster.level);
    expect(r.message).not.toContain('refinada');
  });

  it('with a refining material in the bag, it is spent and the piece comes out at its grade', () => {
    const s = fresh();
    addItem(s.inventory, 'couro', 3);
    addItem(s.inventory, 'fibra', 2);
    addItem(s.inventory, 'cristalGelo', 2);
    expect(refinoOf(s, 'elmoCouro')).toEqual({ item: 'cristalGelo', qty: 1 });
    const r = craft(s, 'elmoCouro', mulberry32(2));
    expect(r.ok).toBe(true);
    expect(r.item!.grau).toBe(2);
    expect(r.item!.level).toBe(s.monster.level + REFINO_LEVELS);
    expect(countOf(s.inventory, 'cristalGelo')).toBe(1);
    expect(r.message).toContain('refinada com Cristal de gelo');
    expect(s.gear.bag).toContain(r.item);
  });

  it('the top grade (ambar) refines the most', () => {
    const s = fresh();
    s.monster.level = 8;
    addItem(s.inventory, 'pedraFerro', 5);
    addItem(s.inventory, 'cristalGelo', 6);
    addItem(s.inventory, 'ambar', 1);
    expect(refinoOf(s, 'laminaGelo')!.item).toBe('ambar');
    const r = craft(s, 'laminaGelo', mulberry32(3));
    expect(r.item!.grau).toBe(3);
    expect(r.item!.level).toBe(s.monster.level + 2 * REFINO_LEVELS);
  });

  it('a free craft (quest reward) does not spend the refining material', () => {
    const s = fresh();
    addItem(s.inventory, 'cristalGelo', 1);
    const r = craft(s, 'elmoCouro', mulberry32(4), true);
    expect(r.ok).toBe(true);
    expect(countOf(s.inventory, 'cristalGelo')).toBe(1);
    expect(r.item!.grau).toBe(1);
  });

  it('a recipe without a refining path ignores any grade material in the bag', () => {
    const s = fresh();
    addItem(s.inventory, 'fibra', 5);
    addItem(s.inventory, 'ambar', 9);
    expect(FORGE_REFINO.coleteFibra).toBeUndefined();
    const r = craft(s, 'coleteFibra', mulberry32(5));
    expect(r.item!.grau).toBe(1);
    expect(countOf(s.inventory, 'ambar')).toBe(9);
  });

  it('old saves load their pieces at grade 1; a saved grade is kept', () => {
    const s = fresh();
    const r = craft(s, 'elmoCouro', mulberry32(6), true);
    expect(r.item).toBeTruthy();
    s.gear.bag[0].grau = 3;
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    expect(parseSave(JSON.stringify(raw))!.session.gear.bag[0].grau).toBe(3);
    delete raw.session.gear.bag[0].grau;
    expect(parseSave(JSON.stringify(raw))!.session.gear.bag[0].grau).toBe(1);
    raw.session.gear.bag[0].grau = 9;
    expect(parseSave(JSON.stringify(raw))!.session.gear.bag[0].grau).toBe(3);
  });
});
