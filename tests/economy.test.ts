import { describe, expect, it } from 'vitest';
import { buyPrice, ITEM_IDS, ITEMS, MERCHANT_STOCK, sellPrice } from '../src/data/items';
import { GUIDE_GIFT } from '../src/data/npcs';
import {
  addItem,
  countOf,
  createInventory,
  equipRune,
  INVENTORY_SLOTS,
  removeItem,
  runeBonus,
  spaceFor,
  unequipRune,
} from '../src/systems/inventory';
import { hatch } from '../src/systems/monster';
import {
  bestConsumable,
  bushReady,
  buy,
  BUSH_REGROW,
  consume,
  createSession,
  effectiveStats,
  harvestBush,
  precoCompra,
  precoVenda,
  sell,
  START_BRILHOS,
  takeGuideGift,
  tickBuffs,
  toleranceMods,
  useSlot,
} from '../src/systems/session';
import { stepSurvival, toleranceFor } from '../src/systems/survival';

const fresh = () => createSession(hatch('rubro', 99));

describe('inventory', () => {
  it('stacks up to the item limit, then uses new slots', () => {
    const inv = createInventory();
    expect(addItem(inv, 'frutaDoce', 45)).toBe(45);
    expect(inv.slots.filter(Boolean).map((s) => s!.qty)).toEqual([20, 20, 5]);
    expect(countOf(inv, 'frutaDoce')).toBe(45);
  });

  it('never overfills and reports what fits', () => {
    const inv = createInventory();
    // Runes stack to 10 since phase 10: fill every slot with a full stack.
    for (let i = 0; i < INVENTORY_SLOTS; i++) addItem(inv, 'runaForca', 10);
    expect(spaceFor(inv, 'runaVento', 1)).toBe(0);
    expect(addItem(inv, 'runaVento', 1)).toBe(0);
  });

  it('removes from stacks and frees empty slots', () => {
    const inv = createInventory();
    addItem(inv, 'cantil', 25);
    expect(removeItem(inv, 'cantil', 7)).toBe(7);
    expect(countOf(inv, 'cantil')).toBe(18);
    expect(removeItem(inv, 'cantil', 50)).toBe(18);
    expect(inv.slots.every((s) => s === null)).toBe(true);
  });

  it('equips two runes, swaps the third and adds up bonuses', () => {
    const inv = createInventory();
    addItem(inv, 'runaForca', 1);
    addItem(inv, 'runaBrasa', 1);
    addItem(inv, 'runaVento', 1);
    expect(equipRune(inv, 0).ok).toBe(true);
    expect(equipRune(inv, 1).ok).toBe(true);
    expect(inv.equipped).toEqual(['runaForca', 'runaBrasa']);
    const b = runeBonus(inv);
    expect(b.stats.forca).toBe(3);
    expect(b.cold).toBe(8);
    expect(b.affinity.fogo).toBe(5);
    expect(equipRune(inv, 2).ok).toBe(true);
    expect(inv.equipped).toContain('runaVento');
    expect(countOf(inv, 'runaForca')).toBe(1);
    expect(unequipRune(inv, 0).ok).toBe(true);
    expect(inv.equipped[0]).toBeNull();
  });
});

describe('economy (phase 3 acceptance)', () => {
  it('buy takes exact Brilhos and puts the item in the bag', () => {
    const s = fresh();
    s.wallet = 100;
    expect(buy(s, 'carneTostada', 2).ok).toBe(true);
    expect(s.wallet).toBe(100 - 2 * buyPrice('carneTostada'));
    expect(countOf(s.inventory, 'carneTostada')).toBe(2);
  });

  it('cannot buy without money or space', () => {
    const s = fresh();
    s.wallet = 5;
    const r = buy(s, 'runaForca');
    expect(r.ok).toBe(false);
    expect(s.wallet).toBe(5);
    expect(countOf(s.inventory, 'runaForca')).toBe(0);
    s.wallet = 100_000;
    for (let i = 0; i < INVENTORY_SLOTS; i++) buy(s, 'runaCasca', 10);
    const before = s.wallet;
    expect(buy(s, 'runaMente').ok).toBe(false);
    expect(s.wallet).toBe(before);
  });

  it('sell pays 40% and removes the item; cannot sell what you lack', () => {
    const s = fresh();
    addItem(s.inventory, 'cristalGelo', 3);
    const w = s.wallet;
    expect(sell(s, 'cristalGelo', 2).ok).toBe(true);
    expect(s.wallet).toBe(w + 2 * sellPrice('cristalGelo'));
    expect(countOf(s.inventory, 'cristalGelo')).toBe(1);
    expect(sell(s, 'cristalGelo', 5).ok).toBe(false);
    expect(s.wallet).toBe(w + 2 * sellPrice('cristalGelo'));
  });

  it('buying then selling never makes money', () => {
    for (const id of MERCHANT_STOCK) expect(sellPrice(id)).toBeLessThan(buyPrice(id));
    for (const id of ITEM_IDS) expect(sellPrice(id)).toBeGreaterThanOrEqual(1);
  });

  it('a long random session keeps wallet and bag consistent', () => {
    const s = fresh();
    s.wallet = 500;
    let expected = s.wallet;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 400; i++) {
      const id = MERCHANT_STOCK[Math.floor(rnd() * MERCHANT_STOCK.length)];
      // Phase 32: prices move with every trade, so the expected amount uses the price of that moment.
      if (rnd() < 0.55) {
        const price = precoCompra(s, id);
        if (buy(s, id).ok) expected -= price;
      } else {
        const price = precoVenda(s, id);
        if (sell(s, id).ok) expected += price;
      }
      expect(s.wallet).toBe(expected);
      expect(s.wallet).toBeGreaterThanOrEqual(0);
    }
  });

  it('the guide gift comes once', () => {
    const s = fresh();
    expect(s.wallet).toBe(START_BRILHOS);
    expect(takeGuideGift(s)).toBe(true);
    expect(takeGuideGift(s)).toBe(false);
    expect(s.wallet).toBe(START_BRILHOS + GUIDE_GIFT.brilhos);
    expect(countOf(s.inventory, 'frutaDoce')).toBe(3);
  });
});

describe('using items', () => {
  it('eating restores hunger and spends the item', () => {
    const s = fresh();
    addItem(s.inventory, 'raizAssada', 1);
    s.monster.survival.fome = 30;
    expect(useSlot(s, 0).ok).toBe(true);
    expect(s.monster.survival.fome).toBe(30 + ITEMS.raizAssada.effect!.fome!);
    expect(countOf(s.inventory, 'raizAssada')).toBe(0);
  });

  it('refuses food when full, so nothing is wasted', () => {
    const s = fresh();
    addItem(s.inventory, 'frutaDoce', 1);
    s.monster.survival.fome = 100;
    s.monster.survival.sede = 100;
    expect(consume(s, 'frutaDoce').ok).toBe(false);
    expect(countOf(s.inventory, 'frutaDoce')).toBe(1);
  });

  it('materials cannot be used, runes get equipped', () => {
    const s = fresh();
    addItem(s.inventory, 'fibra', 1);
    addItem(s.inventory, 'runaForca', 1);
    expect(useSlot(s, 0).ok).toBe(false);
    const before = effectiveStats(s).forca;
    expect(useSlot(s, 1).ok).toBe(true);
    expect(effectiveStats(s).forca).toBe(before + 3);
  });

  it('hot tea protects from the cold for a while', () => {
    const s = fresh();
    addItem(s.inventory, 'chaQuente', 1);
    consume(s, 'chaQuente');
    expect(toleranceMods(s).cold).toBe(12);
    const a = s.monster.affinity;
    expect(toleranceFor(a, toleranceMods(s)).coldLimit).toBeLessThan(toleranceFor(a).coldLimit);
    tickBuffs(s, 121);
    expect(toleranceMods(s).cold).toBe(0);
  });

  it('a protected monster stays warmer in the cold', () => {
    const plain = fresh();
    const warm = fresh();
    addItem(warm.inventory, 'runaBrasa', 1);
    useSlot(warm, 0);
    const env = { ambientC: -8, inWater: false, drinking: false, exertion: 1 };
    for (let t = 0; t < 120; t += 0.25) {
      stepSurvival(plain.monster, env, 0.25);
      stepSurvival(warm.monster, env, 0.25, { mods: toleranceMods(warm) });
    }
    expect(warm.monster.survival.temperatura).toBeGreaterThan(plain.monster.survival.temperatura + 0.5);
  });

  it('picks the food that best fits the hunger', () => {
    const s = fresh();
    addItem(s.inventory, 'carneTostada', 1);
    addItem(s.inventory, 'frutaDoce', 1);
    s.monster.survival.fome = 80;
    expect(bestConsumable(s, 'fome')).toBe('frutaDoce');
    s.monster.survival.fome = 20;
    expect(bestConsumable(s, 'fome')).toBe('carneTostada');
    expect(bestConsumable(s, 'sede')).toBe('frutaDoce');
  });
});

describe('fruit bushes', () => {
  it('give fruit, then regrow', () => {
    const s = fresh();
    expect(harvestBush(s, 'b1')).toBeGreaterThanOrEqual(1);
    expect(bushReady(s, 'b1')).toBe(false);
    expect(harvestBush(s, 'b1')).toBe(0);
    s.clock += BUSH_REGROW;
    expect(bushReady(s, 'b1')).toBe(true);
  });
});
