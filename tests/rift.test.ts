import { describe, expect, it } from 'vitest';
import { RIFT_MODIFIER_IDS, RIFT_MODIFIERS, type RiftModifierId } from '../src/data/riftModifiers';
import { riftModifierOf, riftPlan } from '../src/systems/endgame';

const counts = (p: ReturnType<typeof riftPlan>) => p.waves.map((w) => w.length);
const elites = (p: ReturnType<typeof riftPlan>) => p.waves.map((w) => w.filter((f) => f.elite).length);

describe('daily Fenda modifiers (phase 32)', () => {
  it('the rule of the day is the same for everyone on that day, and every day has one', () => {
    for (let day = 0; day < 40; day++) {
      expect(riftModifierOf(day)).toBe(riftModifierOf(day));
      expect(RIFT_MODIFIER_IDS).toContain(riftModifierOf(day));
    }
  });

  it('over a season the rules rotate: every modifier shows up', () => {
    const seen = new Set<RiftModifierId>();
    for (let day = 0; day < 200; day++) seen.add(riftModifierOf(day));
    expect([...seen].sort()).toEqual([...RIFT_MODIFIER_IDS].sort());
  });

  it('no modifier gives the plain plan: tier plans are the same as before phase 32', () => {
    const plain = riftPlan(1, 10, 0);
    expect(plain.modifier).toBeNull();
    expect(counts(plain)).toEqual([2, 3, 4]);
    expect(plain.seconds).toBe(50 + 9 * 12);
    expect(plain.reward).toEqual({ brilhos: 50, xp: 70 });
  });

  it('each modifier changes only what it says', () => {
    const base = riftPlan(4, 12, 0);
    const blood = riftPlan(4, 12, 0, 'sangueQuente');
    expect(blood.waves[0][0].level).toBe(base.waves[0][0].level + 2);
    expect(counts(blood)).toEqual(counts(base));
    expect(blood.reward.xp).toBeGreaterThan(base.reward.xp);

    const swarm = riftPlan(4, 12, 0, 'enxame');
    expect(counts(swarm).map((c, i) => c - counts(base)[i])).toEqual([2, 2, 2]);

    const elite = riftPlan(1, 12, 0, 'elite');
    expect(elites(elite).every((n) => n >= 1)).toBe(true);
    expect(elites(riftPlan(1, 12, 0))[0]).toBe(0);
    expect(elite.reward.brilhos).toBeGreaterThan(riftPlan(1, 12, 0).reward.brilhos);

    const fast = riftPlan(4, 12, 0, 'cronometro');
    expect(fast.seconds).toBeLessThan(base.seconds);
    expect(fast.seconds).toBe(Math.round(base.seconds * RIFT_MODIFIERS.cronometro.timeMult));

    const calm = riftPlan(4, 12, 0, 'calmaria');
    expect(counts(calm).map((c, i) => counts(base)[i] - c)).toEqual([1, 1, 1]);
    expect(calm.seconds).toBeGreaterThan(base.seconds);
    expect(calm.waves.every((w) => w.length >= 1)).toBe(true);

    expect(riftPlan(4, 12, 0, 'tesouro').reward.brilhos).toBeGreaterThan(base.reward.brilhos);
    expect(riftPlan(4, 12, 0, 'sabedoria').reward.xp).toBeGreaterThan(base.reward.xp);
  });

  it('every modifier keeps the plan playable: 1 to 10 foes a wave, time up to 240 s, the rule named', () => {
    for (const id of RIFT_MODIFIER_IDS) {
      for (const tier of [1, 6, 20]) {
        const p = riftPlan(tier, 30, 3, id);
        expect(p.modifier?.id, id).toBe(id);
        for (const w of p.waves) {
          expect(w.length, id).toBeGreaterThanOrEqual(1);
          expect(w.length, id).toBeLessThanOrEqual(10);
        }
        expect(p.seconds, id).toBeLessThanOrEqual(240);
        expect(p.seconds, id).toBeGreaterThan(0);
      }
    }
  });
});
