import { describe, expect, it } from 'vitest';
import { ITEMS, buyPrice, sellPrice } from '../src/data/items';
import { MARKET } from '../src/data/market';
import { hatch } from '../src/systems/monster';
import { emptyMarket, priceOf, pressureOf, settleMarket, tradeMarket } from '../src/systems/market';
import { makeSave, parseSave } from '../src/systems/save';
import { buy, createSession, precoCompra, precoVenda, sell, type Session } from '../src/systems/session';
import { DAY_SECONDS } from '../src/systems/training';

const fresh = (): Session => createSession(hatch('rubro', 21, 'bipede'));

describe('economy that reacts to trades (phase 32)', () => {
  it('buying pushes the price up and selling pushes it down, each unit by the step', () => {
    const m = emptyMarket();
    const base = buyPrice('couro');
    tradeMarket(m, 'couro', 5, 'comprar', 0);
    expect(pressureOf(m, 'couro', 0)).toBeCloseTo(5 * MARKET.stepPerUnit, 9);
    expect(priceOf(m, 'couro', 0, 'comprar')).toBeGreaterThan(base);
    tradeMarket(m, 'couro', 15, 'vender', 0);
    expect(pressureOf(m, 'couro', 0)).toBeCloseTo(-10 * MARKET.stepPerUnit, 9);
    expect(priceOf(m, 'couro', 0, 'comprar')).toBeLessThan(base);
  });

  it('the price never moves more than 30% from the base, either way', () => {
    const m = emptyMarket();
    tradeMarket(m, 'fibra', 500, 'comprar', 0);
    expect(pressureOf(m, 'fibra', 0)).toBe(MARKET.limit);
    expect(priceOf(m, 'fibra', 0, 'comprar')).toBe(Math.round(ITEMS.fibra.value * (1 + MARKET.limit)));
    const down = emptyMarket();
    tradeMarket(down, 'fibra', 500, 'vender', 0);
    expect(pressureOf(down, 'fibra', 0)).toBe(-MARKET.limit);
    expect(priceOf(down, 'fibra', 0, 'vender')).toBe(Math.floor(ITEMS.fibra.value * 0.4 * (1 - MARKET.limit)));
  });

  it('the deviation recovers in a few game days (30% gone in 3 days) and then the price is the base again', () => {
    const m = emptyMarket();
    tradeMarket(m, 'ambar', 500, 'comprar', 0);
    expect(pressureOf(m, 'ambar', 1)).toBeCloseTo(MARKET.limit - MARKET.recoverPerDay, 9);
    expect(pressureOf(m, 'ambar', 2)).toBeCloseTo(MARKET.limit - 2 * MARKET.recoverPerDay, 9);
    expect(pressureOf(m, 'ambar', 3)).toBeCloseTo(0, 9);
    expect(priceOf(m, 'ambar', 3, 'comprar')).toBe(buyPrice('ambar'));
    expect(pressureOf(m, 'ambar', 9)).toBe(0);
  });

  it('recovery is not overshot and settling drops the empty entries', () => {
    const m = emptyMarket();
    tradeMarket(m, 'escama', 2, 'vender', 0);
    settleMarket(m, 10);
    expect(m.pressure.escama).toBeUndefined();
    expect(m.day).toBe(10);
    expect(pressureOf(m, 'escama', 10)).toBe(0);
  });

  it('a sale never pays less than 1 Brilho', () => {
    const m = emptyMarket();
    tradeMarket(m, 'fibra', 500, 'vender', 0);
    expect(priceOf(m, 'fibra', 0, 'vender')).toBeGreaterThanOrEqual(1);
  });

  it('with no trades the prices are exactly the base prices', () => {
    const m = emptyMarket();
    for (const id of Object.keys(ITEMS) as Array<keyof typeof ITEMS>) {
      expect(priceOf(m, id, 5, 'comprar'), id).toBe(buyPrice(id));
      expect(priceOf(m, id, 5, 'vender'), id).toBe(sellPrice(id));
    }
  });

  it('the session buys and sells at the moving price, and the trade moves it', () => {
    const s = fresh();
    s.wallet = 10_000;
    const first = precoCompra(s, 'carneTostada');
    expect(buy(s, 'carneTostada', 4).ok).toBe(true);
    expect(s.wallet).toBe(10_000 - first * 4);
    expect(precoCompra(s, 'carneTostada')).toBeGreaterThan(first);
    const sellNow = precoVenda(s, 'cristalGelo');
    expect(sell(s, 'cristalGelo', 1).ok).toBe(false);
    s.inventory.slots[0] = { id: 'cristalGelo', qty: 10 };
    expect(sell(s, 'cristalGelo', 10).ok).toBe(true);
    expect(precoVenda(s, 'cristalGelo')).toBeLessThan(sellNow);
  });

  it('a new day brings the session prices back toward the base', () => {
    const s = fresh();
    s.wallet = 10_000;
    buy(s, 'erva', 10);
    const up = precoCompra(s, 'erva');
    s.clock = DAY_SECONDS * 2;
    expect(precoCompra(s, 'erva')).toBeLessThan(up);
  });

  it('old saves (no market) load calm, and the market survives a save round trip', () => {
    const s = fresh();
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    delete raw.session.market;
    expect(parseSave(JSON.stringify(raw))!.session.market).toEqual(emptyMarket());

    s.wallet = 500;
    buy(s, 'cantil', 6);
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)))!.session.market;
    expect(back).toEqual(s.market);
  });

  it('a saved deviation outside the limit, or for an unknown item, is dropped or clamped', () => {
    const s = fresh();
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    raw.session.market = { day: 2, pressure: { ambar: 9, inventado: 0.2, couro: 0 } };
    const m = parseSave(JSON.stringify(raw))!.session.market;
    expect(m.pressure.ambar).toBe(MARKET.limit);
    expect(m.pressure).not.toHaveProperty('inventado');
    expect(m.pressure).not.toHaveProperty('couro');
  });
});
