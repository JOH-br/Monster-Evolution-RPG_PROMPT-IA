import { describe, expect, it } from 'vitest';
import { hatch } from '../src/systems/monster';
import { emptyMarket } from '../src/systems/market';
import { craft } from '../src/systems/gear';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession } from '../src/systems/session';
import { mulberry32 } from '../src/core/rng';
import { addItem } from '../src/systems/inventory';

/** A phase-23 style save: same as today's, minus every field that phase 32 added. */
function oldSaveJson(): string {
  const s = createSession(hatch('rubro', 64, 'bipede'));
  s.gear.recipes.push('elmoCouro');
  addItem(s.inventory, 'couro', 3);
  addItem(s.inventory, 'fibra', 2);
  craft(s, 'elmoCouro', mulberry32(9));
  s.wallet = 321;
  const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 3, z: 4, facing: 1 }, 77)));
  delete raw.session.market;
  delete raw.session.world.estilos;
  for (const it of raw.session.gear.bag) delete it.grau;
  return JSON.stringify(raw);
}

describe('phase 32 saves: old saves keep opening and get defaults for every new field', () => {
  it('an old save loads, and each new field has its default', () => {
    const data = parseSave(oldSaveJson());
    expect(data).not.toBeNull();
    const s = data!.session;
    expect(s.market).toEqual(emptyMarket());
    expect(s.world.estilos).toEqual({});
    for (const it of s.gear.bag) expect(it.grau).toBe(1);
    expect(s.wallet).toBe(321);
    expect(s.monster.name).toBeTruthy();
    expect(data!.player).toEqual({ x: 3, z: 4, facing: 1 });
  });

  it('after loading an old save and saving again, the new fields are written and read back', () => {
    const once = parseSave(oldSaveJson())!;
    const again = parseSave(JSON.stringify(makeSave(once.session, once.player, 78)))!;
    expect(again.session.market).toEqual(once.session.market);
    expect(again.session.world.estilos).toEqual({});
    expect(again.session.gear.bag.map((i) => i.grau)).toEqual(once.session.gear.bag.map((i) => i.grau));
  });

  it('a save with garbage in the new fields still opens, with the defaults', () => {
    const raw = JSON.parse(oldSaveJson());
    raw.session.market = 'isto não é um mercado';
    raw.session.world.estilos = [1, 2, 3];
    raw.session.gear.bag = raw.session.gear.bag.map((i: object) => ({ ...i, grau: 'x' }));
    const s = parseSave(JSON.stringify(raw))!.session;
    expect(s.market).toEqual(emptyMarket());
    expect(s.world.estilos).toEqual({});
    for (const it of s.gear.bag) expect(it.grau).toBe(1);
  });
});
