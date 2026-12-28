import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { BOSSES, PISAO_RADIUS, rematchLevel } from '../src/data/bosses';
import { BOARD, BOSS_ARENAS, TOTEM_IDS, TOTEMS, VILLAGE_IDS, VILLAGES } from '../src/data/places';
import { setupBoss, startFight, stepBoss } from '../src/systems/boss';
import {
  COOP_BOSS_HP,
  coopBossMult,
  DOWN_TIME,
  DUEL_COUNTDOWN,
  DUEL_DAMAGE,
  DUEL_RING,
  duelForfeit,
  duelHit,
  duelLive,
  goDown,
  inRing,
  isDown,
  LOOT_RADIUS,
  lootShare,
  MAX_PLAYERS,
  nearestTarget,
  PAIR_COMBO,
  pairComboMult,
  REVIVE_TIME,
  splitLayout,
  splitViewports,
  startDuel,
  stepDown,
  type DownState,
} from '../src/systems/coop';
import { createWild } from '../src/systems/wild';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';

const world = new WorldField(DEFAULT_WORLD);

describe('split screen', () => {
  it('layouts: side by side when wide, stacked when tall, a grid for 3-4', () => {
    expect(splitLayout(1, 1366, 768)).toBe('single');
    expect(splitLayout(2, 1366, 768)).toBe('vertical');
    expect(splitLayout(2, 768, 1366)).toBe('horizontal');
    expect(splitLayout(3, 1366, 768)).toBe('grid');
    expect(splitLayout(4, 1366, 768)).toBe('grid');
  });

  it('viewports tile the screen without overlapping', () => {
    for (const [n, w, h] of [
      [1, 1366, 768],
      [2, 1366, 768],
      [2, 767, 1301],
      [3, 1920, 1080],
      [4, 1365, 767],
    ]) {
      const rects = splitViewports(n, w, h);
      expect(rects.length).toBe(n);
      const area = rects.reduce((a, r) => a + r.w * r.h, 0);
      if (n !== 3) expect(area).toBe(w * h);
      for (const r of rects) {
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.y).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(w);
        expect(r.y + r.h).toBeLessThanOrEqual(h);
      }
      for (let i = 0; i < rects.length; i++)
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i];
          const b = rects[j];
          const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          expect(overlap).toBe(false);
        }
    }
    // J1 is always top-left.
    expect(splitViewports(2, 1366, 768)[0]).toEqual({ x: 0, y: 0, w: 683, h: 768 });
    expect(splitViewports(MAX_PLAYERS + 2, 1000, 800).length).toBe(MAX_PLAYERS);
  });
});

describe('downed and revive', () => {
  const fresh = (): DownState => ({ down: 0, revive: 0 });

  it('only goes down when a partner is standing (else it is a normal faint)', () => {
    const d = fresh();
    expect(goDown(d, 0)).toBe(false);
    expect(isDown(d)).toBe(false);
    expect(goDown(d, 1)).toBe(true);
    expect(d.down).toBe(DOWN_TIME);
    expect(goDown(d, 1)).toBe(false);
  });

  it('a partner close by for 3 s brings them back', () => {
    const d = fresh();
    goDown(d, 1);
    let r = null;
    let t = 0;
    while (t < 10 && r !== 'reviveu') {
      r = stepDown(d, 1, 1, 0.1);
      t += 0.1;
    }
    expect(r).toBe('reviveu');
    expect(t).toBeCloseTo(REVIVE_TIME, 0);
    expect(isDown(d)).toBe(false);
  });

  it('help pauses the bleed-out timer; walking away drains the revive bar', () => {
    const d = fresh();
    goDown(d, 1);
    stepDown(d, 1, 1, 2);
    expect(d.down).toBe(DOWN_TIME);
    expect(d.revive).toBe(2);
    stepDown(d, 0, 1, 2);
    expect(d.revive).toBe(1);
    expect(d.down).toBe(DOWN_TIME - 2);
  });

  it('with nobody helping it faints after the timer; with nobody standing at once', () => {
    const d = fresh();
    goDown(d, 1);
    let r = null;
    for (let i = 0; i < DOWN_TIME + 2 && r !== 'desmaiou'; i++) r = stepDown(d, 0, 1, 1);
    expect(r).toBe('desmaiou');
    const e = fresh();
    goDown(e, 1);
    expect(stepDown(e, 0, 0, 0.1)).toBe('desmaiou');
    expect(stepDown(fresh(), 1, 1, 0.1)).toBe(null);
  });
});

describe('targets and loot', () => {
  it('wilds go for the nearest player who can be hit', () => {
    const targets = [
      { x: 0, z: 0, targetable: true },
      { x: 10, z: 0, targetable: true },
      { x: 3, z: 0, targetable: false },
    ];
    expect(nearestTarget(9, 0, targets)).toBe(1);
    expect(nearestTarget(2.9, 0, targets)).toBe(0);
    expect(
      nearestTarget(
        0,
        0,
        targets.map((t) => ({ ...t, targetable: false })),
      ),
    ).toBe(-1);
  });

  it('loot: the killer always, the others when close enough', () => {
    const players = [
      { x: 0, z: 0, active: true },
      { x: LOOT_RADIUS - 1, z: 0, active: true },
      { x: LOOT_RADIUS + 20, z: 0, active: true },
      { x: 0, z: 1, active: false },
    ];
    expect(lootShare(0, 0, players, 0)).toEqual([0, 1]);
    expect(lootShare(0, 0, players, 2)).toEqual([0, 1, 2]);
  });

  it('bosses: +60% HP per extra player', () => {
    expect(coopBossMult(1)).toBe(1);
    expect(coopBossMult(2)).toBeCloseTo(1 + COOP_BOSS_HP);
    expect(coopBossMult(4)).toBeCloseTo(1 + 3 * COOP_BOSS_HP);
    expect(coopBossMult(9)).toBeCloseTo(coopBossMult(MAX_PLAYERS));
  });

  it('pair combos: only when a different player set the status up', () => {
    expect(pairComboMult(undefined, 0)).toBe(1);
    expect(pairComboMult(0, 0)).toBe(1);
    expect(pairComboMult(1, 0)).toBe(PAIR_COMBO);
  });

  it('a boss stomp catches every player inside the mark', () => {
    const a = BOSS_ARENAS.guardiaoVale;
    const w = setupBoss(createWild(1, 'guardiaoVale', rematchLevel(BOSSES.guardiaoVale, 0), a.x, a.z, mulberry32(1)), 'guardiaoVale', 0, 1);
    const f = startFight('guardiaoVale', 1, a.x, a.z, 0);
    f.telegraphs.push({ id: 9, attack: 'pisao', kind: 'circle', x: w.x, z: w.z, r: PISAO_RADIUS, dx: 0, dz: 1, len: 0, t: 0.01, total: 1 });
    const step = stepBoss(f, w, {
      px: w.x + 1,
      pz: w.z,
      dt: 0.05,
      rng: mulberry32(1),
      targetable: true,
      others: [
        { x: w.x - 2, z: w.z, targetable: true },
        { x: w.x + 30, z: w.z, targetable: true },
        { x: w.x, z: w.z + 1, targetable: false },
      ],
    });
    expect(step.hits.map((h) => h.who).sort()).toEqual([0, 1]);
  });
});

describe('duel', () => {
  it('countdown first, then hits lower duel HP (scaled) until one is left', () => {
    const d = startDuel([0, 1], [100, 80]);
    expect(duelLive(d)).toBe(false);
    expect(duelHit(d, 1, 50)).toBe(false);
    expect(d.hp[1]).toBe(80);
    d.countdown = 0;
    expect(duelLive(d)).toBe(true);
    duelHit(d, 1, 50);
    expect(d.hp[1]).toBe(80 - Math.round(50 * DUEL_DAMAGE));
    expect(duelHit(d, 1, 1000)).toBe(true);
    expect(d.winner).toBe(0);
    expect(duelLive(d)).toBe(false);
    expect(duelHit(d, 0, 10)).toBe(false);
  });

  it('leaving the ring gives up', () => {
    const d = startDuel([0, 2], [100, 100]);
    expect(d.countdown).toBe(DUEL_COUNTDOWN);
    expect(duelForfeit(d, 2)).toBe(true);
    expect(d.winner).toBe(0);
    const three = startDuel([0, 1, 2], [50, 50, 50]);
    expect(duelForfeit(three, 1)).toBe(false);
    expect(three.winner).toBeNull();
    expect(duelForfeit(three, 0)).toBe(true);
    expect(three.winner).toBe(2);
  });

  it('the ring sits on flat dry ground near the clearing, clear of everything else', () => {
    expect(inRing(DUEL_RING.x, DUEL_RING.z)).toBe(true);
    expect(inRing(DUEL_RING.x + DUEL_RING.r + 0.5, DUEL_RING.z)).toBe(false);
    for (let r = 0; r <= DUEL_RING.r; r += 1.5)
      for (let k = 0; k < 12; k++) {
        const x = DUEL_RING.x + Math.cos((k / 12) * Math.PI * 2) * r;
        const z = DUEL_RING.z + Math.sin((k / 12) * Math.PI * 2) * r;
        expect(world.heightAt(x, z)).toBeGreaterThan(world.waterLevel);
        expect(world.slopeAt(x, z)).toBeLessThan(0.5);
      }
    expect(Math.hypot(DUEL_RING.x, DUEL_RING.z - 4)).toBeLessThan(60);
    for (const v of VILLAGE_IDS) expect(Math.hypot(VILLAGES[v].x - DUEL_RING.x, VILLAGES[v].z - DUEL_RING.z)).toBeGreaterThan(VILLAGES[v].radius + DUEL_RING.r);
    for (const t of TOTEM_IDS) expect(Math.hypot(TOTEMS[t].x - DUEL_RING.x, TOTEMS[t].z - DUEL_RING.z)).toBeGreaterThan(DUEL_RING.r + 2);
    expect(Math.hypot(BOARD.x - DUEL_RING.x, BOARD.z - DUEL_RING.z)).toBeGreaterThan(DUEL_RING.r + 2);
    for (const a of Object.values(BOSS_ARENAS)) expect(Math.hypot(a.x - DUEL_RING.x, a.z - DUEL_RING.z)).toBeGreaterThan(40);
  });
});
