import { describe, expect, it } from 'vitest';
import { hatch, type MonsterState } from '../src/systems/monster';
import {
  conditionsOf,
  regenMultiplier,
  reviveAfterFaint,
  stepSurvival,
  thermalState,
  toleranceFor,
  type Environment,
} from '../src/systems/survival';

const mild: Environment = { ambientC: 22, inWater: false, drinking: false, exertion: 1 };

function simulate(m: MonsterState, env: Environment, seconds: number) {
  let last = stepSurvival(m, env, 0);
  for (let t = 0; t < seconds; t += 0.25) last = stepSurvival(m, env, 0.25);
  return last;
}

describe('survival', () => {
  it('keeps body temperature normal in mild weather', () => {
    const m = hatch('celeste', 1);
    simulate(m, mild, 300);
    expect(thermalState(m.survival.temperatura)).toBe('normal');
  });

  it('cold drops body temperature and regeneration (phase 2 acceptance)', () => {
    const m = hatch('celeste', 1);
    m.hp = m.maxHp * 0.5;
    const tick = simulate(m, { ...mild, ambientC: -10 }, 120);
    expect(m.survival.temperatura).toBeLessThan(36.3);
    expect(tick.regen).toBeLessThan(0.5);
    expect(tick.conditions.some((c) => c === 'frio' || c === 'hipotermia')).toBe(true);
    expect(m.care.seconds.frio).toBeGreaterThan(30);
  });

  it('heat raises body temperature', () => {
    const m = hatch('rubro', 3);
    simulate(m, { ...mild, ambientC: 46 }, 200);
    expect(m.survival.temperatura).toBeGreaterThan(37.8);
  });

  it('fire affinity tolerates more cold, water affinity more heat', () => {
    const fire = toleranceFor({ fogo: 40, agua: 0, vento: 0, terra: 0, luz: 0, sombra: 0 });
    const water = toleranceFor({ fogo: 0, agua: 40, vento: 0, terra: 0, luz: 0, sombra: 0 });
    expect(fire.coldLimit).toBeLessThan(water.coldLimit);
    expect(water.heatLimit).toBeGreaterThan(fire.heatLimit);
  });

  it('hunger and thirst drain over time, faster when sprinting', () => {
    const walk = hatch('celeste', 5);
    const run = hatch('celeste', 5);
    simulate(walk, mild, 60);
    simulate(run, { ...mild, exertion: 1.7 }, 60);
    expect(walk.survival.fome).toBeLessThan(80);
    expect(walk.survival.sede).toBeLessThan(walk.survival.fome);
    expect(run.survival.fome).toBeLessThan(walk.survival.fome);
  });

  it('drinking water restores thirst', () => {
    const m = hatch('abissal', 9);
    m.survival.sede = 10;
    simulate(m, { ...mild, inWater: true, drinking: true }, 5);
    expect(m.survival.sede).toBeGreaterThan(60);
  });

  it('starvation hurts and stops regeneration, then the monster faints and wakes up', () => {
    const m = hatch('rubro', 11);
    m.survival.fome = 0;
    m.survival.sede = 0;
    expect(regenMultiplier(m.survival)).toBe(0);
    expect(conditionsOf(m.survival, false)).toEqual(expect.arrayContaining(['inanicao', 'desidratado']));
    const tick = simulate(m, mild, 200);
    expect(tick.fainted).toBe(true);
    reviveAfterFaint(m);
    expect(m.hp).toBeGreaterThan(0);
    expect(m.survival.fome).toBeGreaterThanOrEqual(40);
    expect(m.care.desmaios).toBe(1);
  });

  it('a healthy monster regenerates', () => {
    const m = hatch('celeste', 13);
    m.hp = 10;
    simulate(m, mild, 10);
    expect(m.hp).toBeGreaterThan(13);
    expect(m.care.seconds.bemCuidado).toBeGreaterThan(9);
  });
});

describe('balance', () => {
  it('every hatchling survives at least 3 minutes in the deep cold', () => {
    for (const core of ['rubro', 'abissal', 'celeste'] as const) {
      for (let seed = 1; seed <= 40; seed++) {
        const m = hatch(core, seed);
        let fainted = false;
        for (let t = 0; t < 180; t += 0.25) fainted ||= stepSurvival(m, { ...mild, ambientC: -12 }, 0.25).fainted;
        expect(fainted, `${core} seed ${seed} (${m.speciesId}, maxHp ${m.maxHp})`).toBe(false);
      }
    }
  });
});
