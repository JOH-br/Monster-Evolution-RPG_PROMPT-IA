import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { AFFIXES, GEAR_BASE_IDS, GEAR_BASES, RARITIES, RARITY_IDS, STARTER_RECIPES, unsocketCost } from '../src/data/gear';
import { ITEMS, runeId } from '../src/data/items';
import { CAMPFIRE, FORGE, NPCS } from '../src/data/npcs';
import {
  addMods,
  compareGear,
  craft,
  craftBlock,
  dropGear,
  equipGear,
  fuseRunes,
  gearBonus,
  learnRecipe,
  patternFor,
  rollGear,
  runewordOf,
  salvage,
  socketRune,
  unequipGear,
  unsocketRune,
} from '../src/systems/gear';
import { addItem, countOf, createInventory, equipRune } from '../src/systems/inventory';
import { hatch } from '../src/systems/monster';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession, effectiveStats, gearOf, mineVein, toleranceMods, veinReady } from '../src/systems/session';
import { emptyMods } from '../src/systems/skills';
import { GROUNDS, GROUND_IDS } from '../src/systems/training';
import { VEIN_MATERIAL, VEIN_REGROW, generateVeins } from '../src/world/veins';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';

const fresh = (base: 'bipede' | 'quadrupede' = 'quadrupede') => createSession(hatch('rubro', 4, base));
const rng = () => mulberry32(77);

describe('runes in tiers', () => {
  it('3 tiers per family, stronger each tier, old ids kept as tier 1', () => {
    expect(ITEMS.runaForca.tier).toBe(1);
    expect(ITEMS[runeId('runaForca', 2)].rune?.stats?.forca).toBe(7);
    expect(ITEMS[runeId('runaForca', 3)].rune?.stats?.forca).toBe(11);
    expect(ITEMS[runeId('runaBrasa', 3)].name).toBe('Runa de Brasa III');
    expect(ITEMS[runeId('runaBrasa', 2)].value).toBeGreaterThan(ITEMS.runaBrasa.value);
  });

  it('body rune slots take one rune from a stack', () => {
    const inv = createInventory();
    addItem(inv, 'runaForca', 3);
    expect(equipRune(inv, 0).ok).toBe(true);
    expect(inv.equipped[0]).toBe('runaForca');
    expect(countOf(inv, 'runaForca')).toBe(2);
  });

  it('3 equal runes fuse into the next tier for Brilhos; tier 3 is the top', () => {
    const s = fresh();
    addItem(s.inventory, 'runaMente', 3);
    s.wallet = 100;
    expect(fuseRunes(s, 'runaMente').ok).toBe(true);
    expect(countOf(s.inventory, 'runaMente')).toBe(0);
    expect(countOf(s.inventory, runeId('runaMente', 2))).toBe(1);
    expect(s.wallet).toBe(75);
    expect(fuseRunes(s, runeId('runaMente', 2)).ok).toBe(false);
    addItem(s.inventory, runeId('runaMente', 3), 3);
    expect(fuseRunes(s, runeId('runaMente', 3)).message).toMatch(/máximo/);
  });
});

describe('gear pieces', () => {
  it('every base has a valid recipe and look; 6 starters, one per slot type', () => {
    for (const id of GEAR_BASE_IDS) {
      const b = GEAR_BASES[id];
      expect(b.materials.length).toBeGreaterThan(0);
      for (const [m] of b.materials) expect(ITEMS[m].kind).toBe('material');
    }
    expect(new Set(STARTER_RECIPES.map((id) => GEAR_BASES[id].type)).size).toBe(5);
  });

  it('rarity sets affixes, sockets and power', () => {
    const r = rng();
    for (const rar of RARITY_IDS) {
      for (let i = 0; i < 20; i++) {
        const it = rollGear('couracaCouro', 10, rar, i + 1, r);
        expect(it.affixes).toHaveLength(RARITIES[rar].affixes);
        expect(new Set(it.affixes.map((a) => a.id)).size).toBe(it.affixes.length);
        expect(it.sockets.length).toBeGreaterThanOrEqual(RARITIES[rar].sockets[0]);
        expect(it.sockets.length).toBeLessThanOrEqual(RARITIES[rar].sockets[1]);
        for (const a of it.affixes) expect(a.value).toBeLessThanOrEqual(AFFIXES[a.id].max[1] + 1e-9);
      }
    }
    const common = gearBonus({ bag: [], equipped: { tronco: rollGear('couracaCouro', 10, 'comum', 1, r) }, recipes: [], nextUid: 2 }).stats.defesa;
    const legend = rollGear('couracaCouro', 10, 'lendario', 2, r);
    legend.affixes = [];
    expect(gearBonus({ bag: [], equipped: { tronco: legend }, recipes: [], nextUid: 3 }).stats.defesa).toBeGreaterThan(common);
  });

  it('equips in its slot, weapons in either hand, swaps back to the bag', () => {
    const s = fresh();
    const r = rng();
    const a = rollGear('garraPedra', 1, 'comum', 1, r);
    const b = rollGear('escudoCouro', 1, 'comum', 2, r);
    const c = rollGear('elmoCouro', 1, 'comum', 3, r);
    s.gear.bag.push(a, b, c);
    expect(equipGear(s.gear, 1).ok).toBe(true);
    expect(s.gear.equipped.arma1?.uid).toBe(1);
    expect(equipGear(s.gear, 2).ok).toBe(true);
    expect(s.gear.equipped.arma2?.uid).toBe(2);
    expect(equipGear(s.gear, 3, 'pes').ok).toBe(false);
    const d = rollGear('elmoCouro', 1, 'raro', 4, r);
    s.gear.bag.push(d);
    equipGear(s.gear, 3);
    equipGear(s.gear, 4);
    expect(s.gear.equipped.cabeca?.uid).toBe(4);
    expect(s.gear.bag.map((x) => x.uid)).toContain(3);
    expect(unequipGear(s.gear, 'cabeca').ok).toBe(true);
    expect(s.gear.equipped.cabeca).toBeUndefined();
  });

  it('worn gear changes stats, tolerance and the comparison', () => {
    const s = fresh();
    const before = effectiveStats(s).defesa;
    const it = rollGear('mantoNeve', 8, 'comum', 1, rng());
    s.gear.bag.push(it);
    const cmp = compareGear(s.gear, it, 'tronco');
    expect(cmp.stats.defesa).toBeGreaterThan(0);
    equipGear(s.gear, 1);
    expect(effectiveStats(s).defesa).toBe(before + cmp.stats.defesa);
    expect(toleranceMods(s).cold).toBeGreaterThanOrEqual(8);
  });

  it('a biped holding two weapons gets the dual-weapon bonus', () => {
    const r = rng();
    const make = (base: 'bipede' | 'quadrupede') => {
      const s = fresh(base);
      s.gear.bag.push(rollGear('garraPedra', 20, 'comum', 1, r), rollGear('garraPedra', 20, 'comum', 2, r));
      equipGear(s.gear, 1);
      equipGear(s.gear, 2);
      return gearOf(s).stats.forca;
    };
    expect(make('bipede')).toBeGreaterThan(make('quadrupede'));
  });

  it('runewords form only in the exact socket order and add their bonus', () => {
    const s = fresh();
    const it = rollGear('cajadoRaiz', 5, 'raro', 1, rng());
    it.sockets = [null, null];
    s.gear.bag.push(it);
    addItem(s.inventory, 'runaForca', 1);
    addItem(s.inventory, 'runaBrasa', 1);
    expect(socketRune(s, 1, 0, 'runaForca').ok).toBe(true);
    socketRune(s, 1, 1, 'runaBrasa');
    expect(runewordOf(it)).toBeNull();
    s.wallet = 100;
    expect(unsocketRune(s, 1, 0).ok).toBe(true);
    expect(s.wallet).toBe(100 - unsocketCost(1));
    unsocketRune(s, 1, 1, true);
    expect(s.wallet).toBe(100 - unsocketCost(1));
    socketRune(s, 1, 0, 'runaBrasa');
    const r = socketRune(s, 1, 1, 'runaForca');
    expect(r.message).toMatch(/Fornalha/);
    equipGear(s.gear, 1);
    const g = gearOf(s);
    expect(g.runewords).toEqual(['Fornalha']);
    expect(g.mods.element.fogo).toBeCloseTo(0.2);
    expect(g.mods.melee).toBeCloseTo(0.08);
  });

  it('mods from skills and gear add up', () => {
    const a = { ...emptyMods(), crit: 0.05, element: { fogo: 0.1 } };
    const b = { ...emptyMods(), crit: 0.03, element: { fogo: 0.2, agua: 0.1 } };
    const m = addMods(a, b);
    expect(m.crit).toBeCloseTo(0.08);
    expect(m.element).toEqual({ fogo: expect.closeTo(0.3), agua: 0.1 });
  });
});

describe('forge', () => {
  it('needs the pattern, the level, materials and Brilhos', () => {
    const s = fresh();
    expect(craftBlock(s, 'laminaGelo')).toMatch(/Molde/);
    learnRecipe(s.gear, 'laminaGelo');
    expect(craftBlock(s, 'laminaGelo')).toMatch(/nível 8/);
    expect(craftBlock(s, 'elmoCouro')).toMatch(/Falta/);
    addItem(s.inventory, 'couro', 3);
    addItem(s.inventory, 'fibra', 2);
    s.wallet = 5;
    expect(craftBlock(s, 'elmoCouro')).toMatch(/Brilhos/);
    s.wallet = 50;
    const r = craft(s, 'elmoCouro', rng());
    expect(r.ok).toBe(true);
    expect(s.gear.bag).toHaveLength(1);
    expect(countOf(s.inventory, 'couro')).toBe(0);
    expect(s.wallet).toBe(40);
    // Sandbox: free.
    expect(craft(s, 'elmoCouro', rng(), true).ok).toBe(true);
    expect(s.wallet).toBe(40);
  });

  it('most forged pieces are common, some are better', () => {
    const s = fresh();
    s.monster.level = 20;
    const r = rng();
    const count: Record<string, number> = {};
    for (let i = 0; i < 400; i++) {
      s.gear.bag = [];
      const it = craft(s, 'coleteFibra', r, true).item!;
      count[it.rarity] = (count[it.rarity] ?? 0) + 1;
    }
    expect(count.comum).toBeGreaterThan(100);
    expect((count.raro ?? 0) + (count.epico ?? 0) + (count.lendario ?? 0)).toBeGreaterThan(20);
  });

  it('salvage gives back half the materials and the runes', () => {
    const s = fresh();
    const it = rollGear('couracaCouro', 5, 'raro', 1, rng());
    it.sockets = ['runaCasca'];
    s.gear.bag.push(it);
    expect(salvage(s, 1).ok).toBe(true);
    expect(countOf(s.inventory, 'couro')).toBe(2);
    expect(countOf(s.inventory, 'pedraFerro')).toBe(1);
    expect(countOf(s.inventory, 'runaCasca')).toBe(1);
    expect(s.gear.bag).toHaveLength(0);
  });

  it('wilds teach patterns of their biome and drop pieces', () => {
    const s = fresh();
    const pat = patternFor(s.gear, 'gelido', rng());
    expect(pat && GEAR_BASES[pat].biome).toBe('gelido');
    const it = dropGear(s.gear, 'brasa', 12, rng());
    expect(GEAR_BASES[it.base].biome === 'brasa' || GEAR_BASES[it.base].starter).toBe(true);
    expect(it.level).toBe(12);
  });
});

describe('veins and the smith', () => {
  const world = new WorldField(DEFAULT_WORLD);
  const veins = generateVeins(world);

  it('each biome has veins of its material, on dry ground', () => {
    for (const b of ['verdejante', 'gelido', 'brasa'] as const) expect(veins.filter((v) => v.biome === b).length).toBeGreaterThanOrEqual(8);
    for (const v of veins) expect(world.heightAt(v.x, v.z)).toBeGreaterThan(world.waterLevel + 0.3);
    expect(veins[0].id).toBe('veio-clareira');
  });

  it('mining gives the material and the vein regrows', () => {
    const s = fresh();
    const v = veins.find((x) => x.biome === 'brasa')!;
    const got = mineVein(s, v);
    expect(got[0][0]).toBe(VEIN_MATERIAL.brasa);
    expect(veinReady(s, v.id)).toBe(false);
    expect(mineVein(s, v)).toEqual([]);
    s.clock += VEIN_REGROW;
    expect(veinReady(s, v.id)).toBe(true);
  });

  it('the smith and the anvil stand on dry ground, clear of the fire and the training grounds', () => {
    for (const p of [NPCS.ferreiro, FORGE]) {
      expect(world.heightAt(p.x, p.z)).toBeGreaterThan(world.waterLevel + 0.3);
      expect(Math.hypot(CAMPFIRE.x - p.x, CAMPFIRE.z - p.z)).toBeGreaterThan(4);
      for (const id of GROUND_IDS) expect(Math.hypot(GROUNDS[id].x - p.x, GROUNDS[id].z - p.z)).toBeGreaterThan(6);
    }
    expect(Math.hypot(NPCS.ferreiro.x - NPCS.mercador.x, NPCS.ferreiro.z - NPCS.mercador.z)).toBeGreaterThan(5);
  });
});

describe('saving gear', () => {
  it('round-trips and drops junk', () => {
    const s = fresh();
    const r = rng();
    s.gear.bag.push(rollGear('laminaGelo', 9, 'epico', 1, r), rollGear('botasCouro', 2, 'comum', 2, r));
    equipGear(s.gear, 1);
    learnRecipe(s.gear, 'laminaGelo');
    s.gear.nextUid = 3;
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    raw.session.gear.bag.push({ uid: 2, base: 'botasCouro' }, { uid: 9, base: '<img>' });
    raw.session.gear.equipped.pes = raw.session.gear.equipped.arma1;
    raw.session.gear.recipes.push('nada');
    const g = parseSave(JSON.stringify(raw))!.session.gear;
    expect(g.equipped.arma1?.base).toBe('laminaGelo');
    expect(g.equipped.arma1?.rarity).toBe('epico');
    expect(g.equipped.pes).toBeUndefined();
    expect(g.bag.map((x) => x.uid)).toEqual([2]);
    expect(g.recipes).toContain('laminaGelo');
    expect(g.recipes).not.toContain('nada');
    expect(g.nextUid).toBeGreaterThanOrEqual(3);
  });

  it('old saves get an empty equipment and the starter patterns', () => {
    const s = fresh();
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    delete raw.session.gear;
    const g = parseSave(JSON.stringify(raw))!.session.gear;
    expect(g.bag).toEqual([]);
    expect(g.recipes.sort()).toEqual([...STARTER_RECIPES].sort());
  });
});
