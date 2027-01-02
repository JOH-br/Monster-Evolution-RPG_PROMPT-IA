import { CHEFE_IDS } from '../src/data/chefes';
import { describe, expect, it } from 'vitest';
import { emptyProfile } from '../src/systems/profile';
import { EXCLUSIVE_PARTS, PART_SLOTS, PARTS } from '../src/data/body';
import {
  ARENA_LEASH,
  ATTACK_POWER,
  BOSS_CREATURES,
  BOSS_GROWTH,
  BOSS_IDS,
  BOSSES,
  CHARGE_LENGTH,
  CREATURES,
  ELITE_AFFIXES,
  ELITE_MIN_LEVEL,
  HAZARD_TIME,
  isBossId,
  isWildSpecies,
  PHASE_ROAR,
  PISAO_RADIUS,
  rematchHp,
  rematchLevel,
  TELEGRAPH,
} from '../src/data/bosses';
import { GEAR_BASES } from '../src/data/gear';
import { BOSS_ARENAS, TOTEM_IDS, TOTEMS, VILLAGE_IDS, VILLAGES } from '../src/data/places';
import { QUESTS } from '../src/data/quests';
import { WILD_IDS, WILD_SPECIES } from '../src/data/wild';
import { mulberry32 } from '../src/core/rng';
import {
  ADAPT,
  bossReward,
  bossSkillMult,
  bossStats,
  checkpoint,
  ENRAGE,
  insideTelegraph,
  nextAttack,
  noteBossSkill,
  phaseAt,
  setupBoss,
  startFight,
  stepBoss,
  type BossFight,
  type Telegraph,
} from '../src/systems/boss';
import { checkAchievements, hasCheck } from '../src/systems/achievements';
import { partWeights } from '../src/systems/merge';
import { hatch } from '../src/systems/monster';
import { emptyWorldLog, questEvent } from '../src/systems/quests';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession } from '../src/systems/session';
import { canBeElite, createWild, damageWild, hasAffix, makeElite, rollAffixes, stepWild, type WildState } from '../src/systems/wild';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';

const world = new WorldField(DEFAULT_WORLD);
const SPAWN = { x: 0, z: 4 };
const GROUND = { heightAt: () => 1, waterLevel: 0, limit: 222, resolve: (x: number, z: number) => ({ x, z }) };

/** A boss in its arena, the player standing `gap` metres south of it. */
function arena(id = BOSS_IDS[0], wins = 0): { f: BossFight; w: WildState } {
  const a = BOSS_ARENAS[id];
  const w = setupBoss(createWild(1, id, rematchLevel(BOSSES[id], wins), a.x, a.z, mulberry32(3)), id, wins, rematchHp(wins));
  return { f: startFight(id, w.id, a.x, a.z, wins), w };
}

/** Runs the fight until a telegraph lands; the player stands still at (px, pz). */
function untilLanding(f: BossFight, w: WildState, px: number, pz: number, rng = mulberry32(9)) {
  for (let i = 0; i < 2000; i++) {
    const step = stepBoss(f, w, { px, pz, dt: 0.05, rng, targetable: true });
    if (step.landed.length) return step;
  }
  throw new Error('nothing landed');
}

describe('boss data', () => {
  it('every boss has phases in order, a minion, a legendary-capable piece and an exclusive mutation', () => {
    for (const id of BOSS_IDS) {
      const d = BOSSES[id];
      expect(d.id).toBe(id);
      expect(d.phases[0].at).toBe(1);
      expect(d.phases.length).toBeGreaterThanOrEqual(2);
      expect(d.phases.length).toBeLessThanOrEqual(3);
      for (let i = 1; i < d.phases.length; i++) expect(d.phases[i].at).toBeLessThan(d.phases[i - 1].at);
      for (const ph of d.phases) expect(ph.attacks.length).toBeGreaterThan(0);
      expect(WILD_IDS).toContain(d.minion);
      expect(GEAR_BASES[d.reward.gear]).toBeTruthy();
      const part = PARTS[d.reward.mutation.part];
      expect(part.slot).toBe(d.reward.mutation.slot);
      expect(EXCLUSIVE_PARTS).toContain(part.id);
      expect(d.minLevel).toBeLessThanOrEqual(d.level);
      expect(BOSS_CREATURES[id].element).toBe(d.element);
      expect(BOSS_CREATURES[id].biome).toBe(world.biomeAt(BOSS_ARENAS[id].x, BOSS_ARENAS[id].z));
    }
  });

  it('creature ids: wild species and bosses are told apart', () => {
    for (const id of WILD_IDS) expect(isWildSpecies(id)).toBe(true);
    for (const id of BOSS_IDS) {
      expect(isWildSpecies(id)).toBe(false);
      expect(isBossId(id)).toBe(true);
      expect(CREATURES[id].name).toBe(BOSSES[id].name);
    }
    expect(isBossId('rasteiro')).toBe(false);
    // Fase 32: os quatro chefes novos também são criaturas (modelo, resistências, bestiário).
    expect(Object.keys(CREATURES).length).toBe(WILD_IDS.length + BOSS_IDS.length + CHEFE_IDS.length);
    for (const id of CHEFE_IDS) expect(isWildSpecies(id) || isBossId(id)).toBe(false);
  });

  it('a campaign quest asks for every boss', () => {
    for (const id of BOSS_IDS) expect(QUESTS.some((q) => q.objective.type === 'chefe' && q.objective.boss === id)).toBe(true);
  });

  it('arenas are dry, inside the world and clear of villages, totems and the clearing', () => {
    for (const id of BOSS_IDS) {
      const a = BOSS_ARENAS[id];
      const r = BOSSES[id].arena;
      expect(Math.abs(a.x) + r).toBeLessThanOrEqual(world.limit);
      expect(Math.abs(a.z) + r).toBeLessThanOrEqual(world.limit);
      for (let rr = 0; rr <= r; rr += 3)
        for (let k = 0; k < 16; k++) {
          const x = a.x + Math.cos((k / 16) * Math.PI * 2) * rr;
          const z = a.z + Math.sin((k / 16) * Math.PI * 2) * rr;
          expect(world.heightAt(x, z)).toBeGreaterThan(world.waterLevel);
        }
      for (const v of VILLAGE_IDS) expect(Math.hypot(VILLAGES[v].x - a.x, VILLAGES[v].z - a.z)).toBeGreaterThan(r + VILLAGES[v].radius + 8);
      // Fast travel must not drop the player inside a fight.
      for (const t of TOTEM_IDS) expect(Math.hypot(TOTEMS[t].x - a.x, TOTEMS[t].z - a.z)).toBeGreaterThan(r + 8);
      expect(Math.hypot(SPAWN.x - a.x, SPAWN.z - a.z)).toBeGreaterThan(r + ARENA_LEASH + 20);
      // The checkpoint spot (arena edge, towards the clearing) is dry ground.
      const d = Math.hypot(SPAWN.x - a.x, SPAWN.z - a.z);
      const ex = a.x + ((SPAWN.x - a.x) / d) * (r + 5);
      const ez = a.z + ((SPAWN.z - a.z) / d) * (r + 5);
      expect(world.heightAt(ex, ez)).toBeGreaterThan(world.waterLevel);
    }
  });

  it('rematches get harder and stop at level 30', () => {
    const d = BOSSES.guardiaoVale;
    expect(rematchLevel(d, 0)).toBe(d.level);
    expect(rematchLevel(d, 1)).toBe(d.level + 5);
    expect(rematchLevel(d, 99)).toBe(30);
    expect(rematchHp(2)).toBeCloseTo(1.6);
  });
});

describe('boss fight', () => {
  it('phases follow the HP share', () => {
    const d = BOSSES.guardiaoGelo;
    expect(phaseAt(d, 1)).toBe(0);
    expect(phaseAt(d, 0.7)).toBe(0);
    expect(phaseAt(d, 0.66)).toBe(1);
    expect(phaseAt(d, 0.4)).toBe(1);
    expect(phaseAt(d, 0.2)).toBe(2);
    expect(phaseAt(d, 0)).toBe(2);
  });

  it('setup makes a strong, angry boss with rematch HP', () => {
    const { w } = arena('guardiaoVale');
    const { w: w2 } = arena('guardiaoVale', 2);
    expect(w.boss).toBe('guardiaoVale');
    expect(w.mode).toBe('perseguir');
    expect(w.level).toBe(9);
    expect(w2.level).toBe(19);
    expect(w2.maxHp).toBeGreaterThan(w.maxHp * 1.6);
  });

  it('telegraph geometry: circles and charge lines', () => {
    const c: Telegraph = { id: 1, attack: 'pisao', kind: 'circle', x: 0, z: 0, r: 5, dx: 0, dz: 1, len: 0, t: 1, total: 1 };
    expect(insideTelegraph(c, 3, 3)).toBe(true);
    expect(insideTelegraph(c, 6, 0)).toBe(false);
    const l: Telegraph = { ...c, attack: 'investida', kind: 'line', r: 1.4, dx: 1, dz: 0, len: 15 };
    expect(insideTelegraph(l, 10, 0.5)).toBe(true);
    expect(insideTelegraph(l, 10, 3)).toBe(false);
    expect(insideTelegraph(l, -5, 0)).toBe(false);
    expect(insideTelegraph(l, 17, 0)).toBe(false);
  });

  it('an attack is telegraphed first, then lands on a player who stays put', () => {
    const { f, w } = arena('guardiaoVale');
    const a = BOSS_ARENAS.guardiaoVale;
    const rng = mulberry32(5);
    let started: Telegraph[] = [];
    for (let i = 0; i < 400 && !started.length; i++) started = stepBoss(f, w, { px: a.x + 2, pz: a.z + 2, dt: 0.05, rng, targetable: true }).started;
    expect(started.length).toBeGreaterThan(0);
    expect(started[0].t).toBeCloseTo(TELEGRAPH[started[0].attack]);
    const step = untilLanding(f, w, a.x + 2, a.z + 2, rng);
    expect(step.hits.length).toBeGreaterThan(0);
    expect(step.hits[0].raw).toBeCloseTo(w.attack * ATTACK_POWER[step.hits[0].attack as 'pisao']);
  });

  it('stepping out of the marked ground dodges the attack', () => {
    const { f, w } = arena('guardiaoVale');
    const a = BOSS_ARENAS.guardiaoVale;
    const rng = mulberry32(5);
    // Close by: the first attack is a stomp around the boss.
    let t: Telegraph | undefined;
    for (let i = 0; i < 400 && !t; i++) t = stepBoss(f, w, { px: a.x + 2, pz: a.z, dt: 0.05, rng, targetable: true }).started[0];
    expect(t).toBeTruthy();
    // Now run far outside the mark until it lands.
    const away = t!.kind === 'circle' ? { x: t!.x + t!.r + 4, z: t!.z } : { x: t!.x - t!.dz * 8, z: t!.z + t!.dx * 8 };
    let hits = 0;
    for (let i = 0; i < 60; i++) hits += stepBoss(f, w, { px: away.x, pz: away.z, dt: 0.05, rng, targetable: true }).hits.length;
    expect(hits).toBe(0);
  });

  it('a stomp keeps the boss rooted while it winds up', () => {
    const { f, w } = arena('guardiaoVale');
    const a = BOSS_ARENAS.guardiaoVale;
    f.telegraphs.push({ id: 99, attack: 'pisao', kind: 'circle', x: w.x, z: w.z, r: PISAO_RADIUS, dx: 0, dz: 1, len: 0, t: 0.5, total: 1.15 });
    expect(stepBoss(f, w, { px: a.x + 30, pz: a.z, dt: 0.05, rng: mulberry32(1), targetable: true }).rooted).toBe(true);
  });

  it('a charge moves the boss along the line, and never out of the arena', () => {
    const { f, w } = arena('guardiaoVale');
    const a = BOSS_ARENAS.guardiaoVale;
    f.telegraphs.push({ id: 99, attack: 'investida', kind: 'line', x: w.x, z: w.z, r: 1.4, dx: 1, dz: 0, len: CHARGE_LENGTH, t: 0.01, total: 0.95 });
    const x0 = w.x;
    for (let i = 0; i < 40; i++) stepBoss(f, w, { px: a.x + 60, pz: a.z + 60, dt: 0.05, rng: mulberry32(1), targetable: true });
    expect(w.x - x0).toBeGreaterThan(CHARGE_LENGTH - 1);
    f.telegraphs.push({ id: 100, attack: 'investida', kind: 'line', x: w.x, z: w.z, r: 1.4, dx: 1, dz: 0, len: 60, t: 0.01, total: 0.95 });
    for (let i = 0; i < 80; i++) stepBoss(f, w, { px: a.x + 60, pz: a.z + 60, dt: 0.05, rng: mulberry32(1), targetable: true });
    expect(Math.hypot(w.x - a.x, w.z - a.z)).toBeLessThanOrEqual(BOSSES.guardiaoVale.arena + 1e-6);
  });

  it('phase change: roar (immune), faster, may summon; damage is ignored while roaring', () => {
    const { f, w } = arena('guardiaoBrasa');
    const a = BOSS_ARENAS.guardiaoBrasa;
    w.hp = Math.round(w.maxHp * 0.3);
    const step = stepBoss(f, w, { px: a.x + 3, pz: a.z, dt: 0.05, rng: mulberry32(2), targetable: true });
    expect(step.phaseChanged).toBe(2);
    expect(step.summon).toBe(BOSSES.guardiaoBrasa.phases[2].summon);
    expect(w.invulnT).toBeCloseTo(PHASE_ROAR);
    expect(w.speedMult).toBe(BOSSES.guardiaoBrasa.phases[2].speed);
    const hp = w.hp;
    damageWild(w, 50, {});
    expect(w.hp).toBe(hp);
  });

  it('rain leaves hazards that hurt over time and then fade', () => {
    const { f, w } = arena('guardiaoGelo');
    const a = BOSS_ARENAS.guardiaoGelo;
    f.telegraphs.push({ id: 99, attack: 'chuva', kind: 'circle', x: a.x + 5, z: a.z, r: 2.6, dx: 0, dz: 1, len: 0, t: 0.01, total: 1.35 });
    f.cd = 999;
    stepBoss(f, w, { px: a.x + 30, pz: a.z, dt: 0.05, rng: mulberry32(1), targetable: true });
    expect(f.hazards.length).toBe(1);
    expect(f.hazards[0].kind).toBe('gelo');
    let hits = 0;
    for (let i = 0; i < 40; i++)
      hits += stepBoss(f, w, { px: a.x + 5, pz: a.z, dt: 0.05, rng: mulberry32(1), targetable: true }).hits.filter((h) => h.attack === 'hazard').length;
    expect(hits).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < HAZARD_TIME / 0.05 + 5; i++) stepBoss(f, w, { px: a.x + 30, pz: a.z, dt: 0.05, rng: mulberry32(1), targetable: true });
    expect(f.hazards.length).toBe(0);
  });

  it('a player who cannot be targeted (menu, fainted) takes no hits', () => {
    const { f, w } = arena('guardiaoVale');
    const a = BOSS_ARENAS.guardiaoVale;
    f.telegraphs.push({ id: 99, attack: 'pisao', kind: 'circle', x: w.x, z: w.z, r: PISAO_RADIUS, dx: 0, dz: 1, len: 0, t: 0.01, total: 1 });
    expect(stepBoss(f, w, { px: a.x, pz: a.z, dt: 0.05, rng: mulberry32(1), targetable: false }).hits.length).toBe(0);
  });

  it('checkpoint: HP back to the start of the current phase, the board clears', () => {
    const { f, w } = arena('guardiaoGelo');
    f.phase = 1;
    w.hp = Math.round(w.maxHp * 0.4);
    f.telegraphs.push({ id: 1, attack: 'pisao', kind: 'circle', x: 0, z: 0, r: 5, dx: 0, dz: 1, len: 0, t: 1, total: 1 });
    f.hazards.push({ id: 2, kind: 'gelo', x: 0, z: 0, r: 2, ttl: 5, tick: 0.5 });
    checkpoint(f, w);
    expect(w.hp).toBe(Math.round(0.66 * w.maxHp));
    expect(f.telegraphs.length).toBe(0);
    expect(f.hazards.length).toBe(0);
    expect(f.phase).toBe(1);
  });

  it('a dead boss does nothing', () => {
    const { f, w } = arena('vazio');
    w.mode = 'morto';
    f.hazards.push({ id: 2, kind: 'sombra', x: w.x, z: w.z, r: 2, ttl: 5, tick: 0.1 });
    const step = stepBoss(f, w, { px: w.x, pz: w.z, dt: 0.5, rng: mulberry32(1), targetable: true });
    expect(step.hits.length).toBe(0);
    expect(f.hazards.length).toBe(0);
  });

  it('rewards: first win gives points, the mutation and a legendary; rematches less', () => {
    const first = bossReward('guardiaoVale', 0, mulberry32(1));
    expect(first.first).toBe(true);
    expect(first.mutation).toBe(true);
    expect(first.skillPoints).toBe(BOSSES.guardiaoVale.reward.skillPoints);
    expect(first.gearRarity).toBe('lendario');
    const again = bossReward('guardiaoVale', 1, mulberry32(1));
    expect(again.mutation).toBe(false);
    expect(again.skillPoints).toBe(0);
    expect(['lendario', 'epico']).toContain(again.gearRarity);
    expect(again.xp).toBeGreaterThan(0);
  });

  it('the boss quest event finishes the campaign step and logs the boss', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    const q = QUESTS.find((d) => d.objective.type === 'chefe' && d.objective.boss === 'guardiaoVale')!;
    s.world.quests[q.id] = { id: q.id, state: 'ativa', progress: 0 };
    const done = questEvent(s, { type: 'boss', boss: 'guardiaoVale' });
    expect(done.map((d) => d.id)).toContain(q.id);
    expect(s.world.stats.bosses).toContain('guardiaoVale');
  });
});

describe('elites', () => {
  it('affixes: 1 to 3, all different, more at higher levels', () => {
    const rng = mulberry32(11);
    let maxLow = 0;
    let maxHigh = 0;
    for (let i = 0; i < 300; i++) {
      const low = rollAffixes(4, rng);
      const high = rollAffixes(20, rng);
      for (const set of [low, high]) {
        expect(set.length).toBeGreaterThanOrEqual(1);
        expect(new Set(set).size).toBe(set.length);
        for (const a of set) expect(ELITE_AFFIXES).toContain(a);
      }
      maxLow = Math.max(maxLow, low.length);
      maxHigh = Math.max(maxHigh, high.length);
    }
    expect(maxLow).toBe(1);
    expect(maxHigh).toBe(3);
  });

  it('elites are tougher: 2.25-2.75x HP (phase 32: the base is already 5x tougher), and the affixes change the stats', () => {
    const base = createWild(1, 'rasteiro', 10, 0, 0, mulberry32(1));
    const e = makeElite(createWild(2, 'rasteiro', 10, 0, 0, mulberry32(1)), ['blindado', 'furioso', 'veloz']);
    expect(e.maxHp / base.maxHp).toBeGreaterThanOrEqual(2.7);
    expect(e.maxHp / base.maxHp).toBeLessThanOrEqual(2.8);
    expect(e.hp).toBe(e.maxHp);
    expect(e.defense).toBeGreaterThan(base.defense);
    expect(e.attack).toBeGreaterThan(base.attack);
    expect(e.speedMult).toBeGreaterThan(1);
    expect(hasAffix(e, 'veloz')).toBe(true);
    expect(hasAffix(base, 'veloz')).toBe(false);
    expect(canBeElite(ELITE_MIN_LEVEL - 1)).toBe(false);
    expect(canBeElite(ELITE_MIN_LEVEL)).toBe(true);
  });

  it('regenerador heals when left alone; not while being hit', () => {
    const w = makeElite(createWild(1, 'rasteiro', 10, 0, 0, mulberry32(1)), ['regenerador']);
    w.hp = Math.round(w.maxHp / 2);
    const ctx = { px: 100, pz: 100, playerTargetable: false, safeX: 0, safeZ: 4, dt: 0.1, rng: mulberry32(2) };
    for (let i = 0; i < 20; i++) stepWild(w, ctx, GROUND);
    const after3s = w.hp;
    for (let i = 0; i < 30; i++) stepWild(w, ctx, GROUND);
    expect(w.hp).toBeGreaterThan(after3s);
  });
});

describe('exclusive mutations', () => {
  it('boss parts are never offered in a merge', () => {
    const m = hatch('rubro', 4, 'bipede');
    for (const slot of PART_SLOTS) for (const wgt of partWeights(m, slot)) expect(EXCLUSIVE_PARTS).not.toContain(wgt.part.id);
  });

  it('save keeps boss wins and pending mutations, and drops junk', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    s.world.bossWins = { guardiaoVale: 2 };
    s.world.mutations = ['guardiaoVale'];
    s.world.stats.elites = 7;
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 4, facing: 0 }, 1)));
    expect(back?.session.world.bossWins).toEqual({ guardiaoVale: 2 });
    expect(back?.session.world.mutations).toEqual(['guardiaoVale']);
    expect(back?.session.world.stats.elites).toBe(7);
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 4, facing: 0 }, 1)));
    raw.session.world.bossWins = { guardiaoVale: -3, nada: 4, vazio: 'x', guardiaoGelo: 1 };
    raw.session.world.mutations = ['vazio', 'guardiaoGelo', 'guardiaoGelo', 42];
    const junk = parseSave(JSON.stringify(raw));
    expect(junk?.session.world.bossWins).toEqual({ guardiaoGelo: 1 });
    // A mutation is only kept for a boss actually beaten.
    expect(junk?.session.world.mutations).toEqual(['guardiaoGelo']);
  });

  it('an empty world log starts with no wins', () => {
    const w = emptyWorldLog();
    expect(w.bossWins).toEqual({});
    expect(w.mutations).toEqual([]);
    expect(w.stats.elites).toBe(0);
  });

  it('bosses do not appear as random wild spawns', () => {
    for (const id of WILD_IDS) expect(isBossId(WILD_SPECIES[id].id)).toBe(false);
  });
});

describe('phase 12 achievements', () => {
  it('elites, guardians, rematch and mutation unlock', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    const prof = emptyProfile();
    expect(checkAchievements(s, prof).map((a) => a.id)).not.toContain('elites');
    s.world.stats.elites = 10;
    s.world.bossWins = { guardiaoVale: 2, guardiaoGelo: 1, guardiaoBrasa: 1 };
    s.monster.parts.cauda = { id: 'caudaVulcao', tier: 2, element: 'fogo' };
    const got = checkAchievements(s, prof).map((a) => a.id);
    for (const id of ['elites', 'guardioes', 'revanche', 'mutante']) {
      expect(hasCheck(id)).toBe(true);
      expect(got).toContain(id);
    }
  });
});

describe('attack choice', () => {
  it('each phase opens with its signature move and never repeats a move back to back', () => {
    const rng = mulberry32(4);
    for (const id of BOSS_IDS)
      for (const ph of BOSSES[id].phases) {
        expect(nextAttack(ph.attacks, 0, 'investida', rng)).toBe(ph.attacks[0]);
        let last = ph.attacks[0];
        for (let i = 1; i < 50; i++) {
          const a = nextAttack(ph.attacks, i, last, rng);
          expect(ph.attacks).toContain(a);
          if (ph.attacks.length > 1) expect(a).not.toBe(last);
          last = a;
        }
      }
  });

  it('a phase change restarts the order, so the new signature move comes next', () => {
    const { f, w } = arena('guardiaoGelo');
    const a = BOSS_ARENAS.guardiaoGelo;
    f.order = 5;
    w.hp = Math.round(w.maxHp * 0.3);
    stepBoss(f, w, { px: a.x + 4, pz: a.z, dt: 0.05, rng: mulberry32(2), targetable: true });
    expect(f.order).toBe(0);
    let first: Telegraph | undefined;
    for (let i = 0; i < 200 && !first; i++) {
      w.invulnT = Math.max(0, w.invulnT - 0.05); // the wild AI step ticks the roar in the game
      first = stepBoss(f, w, { px: a.x + 4, pz: a.z, dt: 0.05, rng: mulberry32(2), targetable: true }).started[0];
    }
    expect(first?.attack).toBe(BOSSES.guardiaoGelo.phases[2].attacks[0]);
  });
});

describe('boss rules: repeated skills, enrage and their own stats', () => {
  it('the boss learns a repeated skill: two free uses, then less damage each time, capped', () => {
    const { f } = arena('guardiaoVale');
    expect(noteBossSkill(f, 'bolaDeFogo')).toBe(false);
    expect(bossSkillMult(f, 'bolaDeFogo')).toBe(1);
    expect(noteBossSkill(f, 'bolaDeFogo')).toBe(false);
    expect(bossSkillMult(f, 'bolaDeFogo')).toBe(1);
    expect(noteBossSkill(f, 'bolaDeFogo')).toBe(true);
    expect(bossSkillMult(f, 'bolaDeFogo')).toBeCloseTo(1 - ADAPT.step);
    for (let i = 0; i < 20; i++) noteBossSkill(f, 'bolaDeFogo');
    expect(bossSkillMult(f, 'bolaDeFogo')).toBeCloseTo(1 - ADAPT.max);
  });

  it('switching skill clears the count, and the basic attack counts like any skill', () => {
    const { f } = arena('guardiaoVale');
    for (let i = 0; i < 5; i++) noteBossSkill(f, 'investida');
    expect(bossSkillMult(f, 'investida')).toBeLessThan(1);
    noteBossSkill(f, 'laminaDeVento');
    expect(bossSkillMult(f, 'investida')).toBe(1);
    expect(bossSkillMult(f, 'laminaDeVento')).toBe(1);
    noteBossSkill(f, 'investida');
    expect(bossSkillMult(f, 'investida')).toBe(1);
  });

  it('enrage: the timer ends once, and after it the gap between special attacks is shorter', () => {
    const a = BOSS_ARENAS.guardiaoVale;
    const every = BOSSES.guardiaoVale.phases[0].every;
    const { f, w } = arena('guardiaoVale');
    let enraged = 0;
    for (let t = 0; t < ENRAGE.after + 5; t += 0.05) {
      if (stepBoss(f, w, { px: a.x + 30, pz: a.z, dt: 0.05, rng: mulberry32(6), targetable: true }).enraged) enraged++;
    }
    expect(enraged).toBe(1);
    expect(f.enraged).toBe(true);
    const fresh = arena('guardiaoVale');
    fresh.f.enraged = true;
    fresh.f.cd = 0;
    stepBoss(fresh.f, fresh.w, { px: a.x + 3, pz: a.z, dt: 0.05, rng: mulberry32(2), targetable: true });
    expect(fresh.f.cd).toBeCloseTo(every * ENRAGE.cdMult);
  });

  it('a boss has its own stats at its level (BOSS_GROWTH), and setup uses them', () => {
    for (const id of BOSS_IDS) {
      const lv = BOSSES[id].level;
      const here = bossStats(id, lv);
      const later = bossStats(id, lv + 5);
      expect(later.maxHp).toBeGreaterThan(here.maxHp);
      expect(later.attack).toBeGreaterThan(here.attack);
      expect(later.defense).toBeGreaterThan(here.defense);
      expect(here.maxHp).toBe(Math.round(BOSS_CREATURES[id].hp * (1 + (lv - 1) * BOSS_GROWTH.hp)));
      const { w } = arena(id);
      expect(w.maxHp).toBe(here.maxHp);
      expect(w.attack).toBeCloseTo(here.attack);
      expect(w.defense).toBeCloseTo(here.defense);
    }
  });
});
