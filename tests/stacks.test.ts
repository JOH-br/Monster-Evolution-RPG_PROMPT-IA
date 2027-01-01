import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { CONTROL_STATUS, STATUS_IDS, STATUS_RULES, BLIND_MISS_BY_STACK, SLOW_BY_STACK } from '../src/data/statusRules';
import { clearStatus, elementCombo, landStatus, stackOf, statusesOf, slowFactor, blindMiss } from '../src/systems/status';
import { applyEffect, createWild, damageWild, stepWild, type WildGround, type WildState } from '../src/systems/wild';

const flatGround: WildGround = { heightAt: () => 0, waterLevel: -10, limit: 100, resolve: (x, z) => ({ x, z }) };
const ctx = (px = 50, pz = 50) => ({ px, pz, playerTargetable: true, safeX: 500, safeZ: 500, dt: 0.1, rng: mulberry32(1) });
const fresh = (): WildState => createWild(1, 'rasteiro', 5, 0, 0, mulberry32(2));

describe('status stacks (phase 32): up to 3 hits, rules in data/statusRules', () => {
  it('every status stacks up to its maxStacks and no further', () => {
    for (const id of STATUS_IDS) {
      const w = fresh();
      const max = STATUS_RULES[id].maxStacks;
      expect(max, id).toBe(3);
      let last = 0;
      for (let i = 0; i < 5; i++) last = landStatus(w, id);
      expect(last, id).toBe(max);
      expect(stackOf(w, id), id).toBe(max);
    }
  });

  it('a hit renews the duration (the stacks stay, the timer goes back to the full time)', () => {
    const w = fresh();
    landStatus(w, 'queimando');
    w.burnT = 0.5;
    landStatus(w, 'queimando');
    expect(w.burnT).toBe(STATUS_RULES.queimando.seconds);
    expect(stackOf(w, 'queimando')).toBe(2);
  });

  it('burn damage per second is multiplied by the stacks', () => {
    const one = fresh();
    damageWild(one, 1, { effect: 'queimar', power: 50 });
    const two = fresh();
    damageWild(two, 1, { effect: 'queimar', power: 50 });
    applyEffect(two, 'queimar', 50);
    const hp1 = one.hp;
    const hp2 = two.hp;
    stepWild(one, ctx(), flatGround);
    stepWild(two, ctx(), flatGround);
    expect(hp1 - one.hp).toBeGreaterThan(0);
    expect(hp2 - two.hp).toBeCloseTo((hp1 - one.hp) * 2, 5);
  });

  it('poison stacks too: three hits tick three times as hard as one', () => {
    const one = fresh();
    applyEffect(one, 'envenenar', 50);
    const three = fresh();
    for (let i = 0; i < 3; i++) applyEffect(three, 'envenenar', 50);
    const a = one.hp;
    const b = three.hp;
    stepWild(one, ctx(), flatGround);
    stepWild(three, ctx(), flatGround);
    expect(b - three.hp).toBeCloseTo((a - one.hp) * 3, 5);
  });

  it('wet wilds slow down more with each stack (SLOW_BY_STACK), and a dry one is not slowed', () => {
    expect(slowFactor(0)).toBe(1);
    expect(slowFactor(1)).toBe(SLOW_BY_STACK[1]);
    expect(slowFactor(3)).toBeLessThan(slowFactor(2));
    expect(slowFactor(2)).toBeLessThan(slowFactor(1));
    const w = fresh();
    applyEffect(w, 'lento', 10);
    applyEffect(w, 'lento', 10);
    expect(stackOf(w, 'encharcado')).toBe(2);
  });

  it('blind wilds miss more bites with each stack, up to the data table', () => {
    expect(blindMiss(1)).toBe(BLIND_MISS_BY_STACK[1]);
    expect(blindMiss(3)).toBeGreaterThan(blindMiss(1));
    expect(blindMiss(9)).toBe(BLIND_MISS_BY_STACK[3]);
  });

  it('control statuses last longer with each extra stack, and do not stack damage', () => {
    for (const id of CONTROL_STATUS) {
      const w = fresh();
      landStatus(w, id);
      const one = w[id === 'congelado' ? 'freezeT' : 'stunT'];
      landStatus(w, id);
      landStatus(w, id);
      const three = w[id === 'congelado' ? 'freezeT' : 'stunT'];
      expect(one, id).toBeCloseTo(STATUS_RULES[id].seconds, 5);
      expect(three, id).toBeGreaterThan(one);
    }
  });

  it('stacks go away when the timer runs out', () => {
    const w = fresh();
    applyEffect(w, 'cegar', 10);
    applyEffect(w, 'cegar', 10);
    expect(stackOf(w, 'cego')).toBe(2);
    w.blindT = 0.05;
    stepWild(w, ctx(), flatGround);
    expect(statusesOf(w)).not.toContain('cego');
    expect(stackOf(w, 'cego')).toBe(0);
    expect(w.stacks.cego).toBe(0);
  });
});

describe('status cancellation rules (phase 32): written in data', () => {
  it('water puts the fire out: encharcado cancels queimando', () => {
    const w = fresh();
    applyEffect(w, 'queimar', 20);
    expect(statusesOf(w)).toContain('queimando');
    applyEffect(w, 'lento', 20);
    expect(statusesOf(w)).toContain('encharcado');
    expect(statusesOf(w)).not.toContain('queimando');
    expect(w.burnT).toBe(0);
    expect(w.stacks.queimando).toBe(0);
  });

  it('freezing takes away the wet status (as before), through the same rule', () => {
    const w = fresh();
    applyEffect(w, 'lento', 20);
    applyEffect(w, 'congelar', 20);
    expect(statusesOf(w)).toEqual(expect.arrayContaining(['congelado']));
    expect(statusesOf(w)).not.toContain('encharcado');
  });

  it('a status with no cancel rule keeps the others (poison and blindness)', () => {
    const w = fresh();
    applyEffect(w, 'envenenar', 20);
    applyEffect(w, 'cegar', 20);
    expect(statusesOf(w)).toEqual(expect.arrayContaining(['envenenado', 'cego']));
  });

  it('combos still consume the status they read, and clear its stacks', () => {
    const w = fresh();
    applyEffect(w, 'lento', 20);
    applyEffect(w, 'lento', 20);
    expect(elementCombo(w, 'fogo')).toMatchObject({ name: 'Vapor' });
    expect(statusesOf(w)).not.toContain('encharcado');
    expect(w.stacks.encharcado).toBe(0);
    applyEffect(w, 'envenenar', 20);
    applyEffect(w, 'envenenar', 20);
    expect(elementCombo(w, 'luz')).toMatchObject({ name: 'Purificação' });
    expect(w.stacks.envenenado).toBe(0);
  });

  it('clearStatus removes a status and its stacks', () => {
    const w = fresh();
    applyEffect(w, 'cegar', 20);
    applyEffect(w, 'cegar', 20);
    clearStatus(w, 'cego');
    expect(statusesOf(w)).toEqual([]);
    expect(w.stacks.cego).toBe(0);
  });
});
