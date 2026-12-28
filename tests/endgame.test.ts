import { describe, expect, it } from 'vitest';
import { BOSS_IDS } from '../src/data/bosses';
import { WILD_IDS } from '../src/data/wild';
import {
  canStartNgPlus,
  ngHpMult,
  ngLevelBonus,
  recordRift,
  RIFT,
  RIFT_UNLOCK_LEVEL,
  RIFT_WAVES,
  riftPlan,
  riftSpawnPoints,
  riftUnlocked,
  startNgPlus,
} from '../src/systems/endgame';
import { hatch } from '../src/systems/monster';
import { parseSave, makeSave } from '../src/systems/save';
import { createSession } from '../src/systems/session';
import { SAFE_RADIUS } from '../src/systems/combat';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';

const fresh = () => createSession(hatch('rubro', 11));

describe('Novo Jogo+', () => {
  it('opens only after every boss, with no mutation waiting', () => {
    const s = fresh();
    expect(canStartNgPlus(s)).toBe(false);
    for (const b of BOSS_IDS) s.world.bossWins[b] = 1;
    s.world.mutations = [BOSS_IDS[0]];
    expect(canStartNgPlus(s)).toBe(false);
    s.world.mutations = [];
    expect(canStartNgPlus(s)).toBe(true);
  });

  it('resets the story, keeps the monster and the record', () => {
    const s = fresh();
    for (const b of BOSS_IDS) s.world.bossWins[b] = 2;
    s.world.stats.bosses = [...BOSS_IDS];
    s.world.quests = { q1: { state: 'entregue' } as never };
    s.world.achievements = ['primeira'];
    s.world.totems.push('x' as never);
    s.world.rift = { best: 4, runs: 9 };
    s.world.builds = { vale: ['celeiro'] };
    s.world.defended = ['vale'];
    s.wallet = 500;
    s.monster.level = 22;
    expect(startNgPlus(s)).toBe(1);
    expect(s.world.ng).toBe(1);
    expect(s.world.quests).toEqual({});
    expect(s.world.bossWins).toEqual({});
    expect(s.world.achievements).toEqual(['primeira']);
    expect(s.world.totems).toContain('x');
    expect(s.world.rift).toEqual({ best: 4, runs: 9 });
    expect(s.world.builds).toEqual({ vale: ['celeiro'] });
    expect(s.world.defended).toEqual(['vale']);
    expect(s.wallet).toBe(500);
    expect(s.monster.level).toBe(22);
    expect(startNgPlus(s)).toBe(2);
  });

  it('each cycle makes the world stronger', () => {
    expect(ngLevelBonus(0)).toBe(0);
    expect(ngLevelBonus(2)).toBeGreaterThan(ngLevelBonus(1));
    expect(ngHpMult(0)).toBe(1);
    expect(ngHpMult(1)).toBeGreaterThan(1);
  });

  it('the cycle and the Fenda record survive the save', () => {
    const s = fresh();
    s.world.ng = 3;
    s.world.rift = { best: 7, runs: 12 };
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 4, facing: 0 }, 1)))!;
    expect(back.session.world.ng).toBe(3);
    expect(back.session.world.rift).toEqual({ best: 7, runs: 12 });
    const hostile = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 4, facing: 0 }, 1)));
    hostile.session.world.ng = -5;
    hostile.session.world.rift = { best: 'x', runs: 1e12 };
    const clean = parseSave(JSON.stringify(hostile))!;
    expect(clean.session.world.ng).toBe(0);
    expect(clean.session.world.rift.best).toBe(0);
    expect(clean.session.world.rift.runs).toBeLessThanOrEqual(1e7);
  });
});

describe('Fendas', () => {
  it('unlock with level, a boss or a cycle', () => {
    const s = fresh();
    expect(riftUnlocked(s)).toBe(false);
    s.monster.level = RIFT_UNLOCK_LEVEL;
    expect(riftUnlocked(s)).toBe(true);
    const t = fresh();
    t.world.stats.bosses = [BOSS_IDS[0]];
    expect(riftUnlocked(t)).toBe(true);
  });

  it('tiers climb: more foes, higher levels, elites, better rewards', () => {
    const one = riftPlan(1, 12, 0);
    const six = riftPlan(6, 12, 0);
    expect(one.waves).toHaveLength(RIFT_WAVES);
    const count = (p: typeof one) => p.waves.flat().length;
    expect(count(six)).toBeGreaterThan(count(one));
    expect(six.waves[0][0].level).toBeGreaterThan(one.waves[0][0].level);
    expect(one.waves.flat().some((f) => f.elite)).toBe(false);
    expect(six.waves[RIFT_WAVES - 1].filter((f) => f.elite)).toHaveLength(2);
    expect(six.reward.brilhos).toBeGreaterThan(one.reward.brilhos);
    expect(six.seconds).toBeGreaterThanOrEqual(one.seconds);
    expect(six.seconds).toBeLessThanOrEqual(240);
    for (const f of six.waves.flat()) expect(WILD_IDS).toContain(f.species);
    expect(riftPlan(1, 12, 2).waves[0][0].level).toBe(one.waves[0][0].level + ngLevelBonus(2));
    expect(riftPlan(99, 30, 9).waves[0][0].level).toBeLessThanOrEqual(60);
    expect(riftPlan(3, 10, 0)).toEqual(riftPlan(3, 10, 0));
  });

  it('records runs and moves the best tier only on a win', () => {
    const s = fresh();
    recordRift(s, 1, false);
    expect(s.world.rift).toEqual({ best: 0, runs: 1 });
    recordRift(s, 1, true);
    recordRift(s, 2, true);
    recordRift(s, 1, true);
    expect(s.world.rift).toEqual({ best: 2, runs: 4 });
  });

  it('the portal stands on dry land outside the safe circle, foes around it', () => {
    const world = new WorldField(DEFAULT_WORLD);
    expect(world.heightAt(RIFT.x, RIFT.z)).toBeGreaterThan(world.waterLevel + 0.3);
    expect(Math.hypot(RIFT.x, RIFT.z - 4)).toBeGreaterThan(SAFE_RADIUS + 2);
    const pts = riftSpawnPoints(6, 1);
    for (const p of pts) {
      expect(Math.hypot(p.x - RIFT.x, p.z - RIFT.z)).toBeCloseTo(9, 5);
      expect(world.heightAt(p.x, p.z)).toBeGreaterThan(world.waterLevel);
    }
  });
});
