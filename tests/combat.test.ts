import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { ELEMENT_IDS, emptyAffinity } from '../src/data/elements';
import { ITEMS } from '../src/data/items';
import { SPELLS } from '../src/data/spells';
import { WILD_IDS, WILD_SPECIES, wildOfBiome } from '../src/data/wild';
import { CREATURES } from '../src/data/bosses';
import {
  castBlock,
  elementMultiplier,
  knownSpells,
  maxEnergyFor,
  meleePower,
  mitigate,
  rollHit,
  rollRewards,
  SAFE_RADIUS,
  STRONG,
  topElements,
  train,
  TRAIN_STEP,
  WEAK,
  wildLevelAt,
  wildStats,
} from '../src/systems/combat';
import { hatch } from '../src/systems/monster';
import { createSession } from '../src/systems/session';
import { createWild, damageWild, pickSpawnPoint, spawnWildAt, stepWild, type SpawnGround, type WildContext, type WildState } from '../src/systems/wild';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';

const flat: SpawnGround = {
  heightAt: () => 1,
  slopeAt: () => 0,
  biomeAt: () => 'verdejante',
  waterLevel: 0,
  limit: 200,
  resolve: (x, z) => ({ x, z }),
};

const ctx = (w: WildState, px: number, pz: number, over: Partial<WildContext> = {}): WildContext => ({
  px,
  pz,
  playerTargetable: true,
  safeX: -500,
  safeZ: -500,
  dt: 0.1,
  rng: mulberry32(w.id + 1),
  ...over,
});

describe('elements', () => {
  it('follows the cycle fogo > vento > terra > água > fogo', () => {
    expect(elementMultiplier('fogo', 'vento')).toBe(STRONG);
    expect(elementMultiplier('vento', 'terra')).toBe(STRONG);
    expect(elementMultiplier('terra', 'agua')).toBe(STRONG);
    expect(elementMultiplier('agua', 'fogo')).toBe(STRONG);
    expect(elementMultiplier('vento', 'fogo')).toBe(WEAK);
    expect(elementMultiplier('fogo', 'agua')).toBe(WEAK);
  });

  it('luz and sombra are strong against each other; neutral is 1', () => {
    expect(elementMultiplier('luz', 'sombra')).toBe(STRONG);
    expect(elementMultiplier('sombra', 'luz')).toBe(STRONG);
    expect(elementMultiplier('luz', 'fogo')).toBe(1);
    expect(elementMultiplier(null, 'fogo')).toBe(1);
    expect(elementMultiplier('fogo', 'fogo')).toBeLessThan(1);
  });

  it('every element has a spell', () => {
    for (const e of ELEMENT_IDS) expect(SPELLS[e].element).toBe(e);
  });
});

describe('spells and energy', () => {
  it('knows the spells of its two strongest affinities', () => {
    const a = { ...emptyAffinity(), agua: 30, sombra: 25, fogo: 5 };
    expect(topElements(a)).toEqual(['agua', 'sombra']);
    expect(knownSpells(a).map((s) => s.element)).toEqual(['agua', 'sombra']);
  });

  it('every hatchling starts with two spells and full energy', () => {
    for (const core of ['rubro', 'abissal', 'celeste'] as const) {
      const s = createSession(hatch(core, 9));
      expect(knownSpells(s.monster.affinity)).toHaveLength(2);
      expect(s.energy).toBe(maxEnergyFor(s.monster.stats));
    }
  });

  it('blocks casting on cooldown or without energy', () => {
    expect(castBlock(50, 0.2, SPELLS.fogo)).toBe('recarga');
    expect(castBlock(5, 0, SPELLS.fogo)).toBe('energia');
    expect(castBlock(50, 0, SPELLS.fogo)).toBeNull();
  });
});

describe('damage', () => {
  it('defense reduces damage and never below 1', () => {
    expect(mitigate(20, 0)).toBe(20);
    expect(mitigate(20, 25)).toBe(10);
    const hit = rollHit(0.1, 100, 1, 0, mulberry32(1));
    expect(hit.amount).toBe(1);
  });

  it('crits deal 1.5x and the variation stays within ±10%', () => {
    const rng = mulberry32(4);
    for (let i = 0; i < 200; i++) {
      const h = rollHit(20, 0, 1, 0.5, rng);
      const base = h.crit ? 30 : 20;
      expect(h.amount).toBeGreaterThanOrEqual(Math.floor(base * 0.9));
      expect(h.amount).toBeLessThanOrEqual(Math.ceil(base * 1.1));
    }
  });

  // Fase 32: os selvagens ficaram 5 vezes mais duros (WILD_TUNING) para a troca de golpes cair entre 40% e 70%.
  it('a hatchling needs a real fight against a level-1 wild: 8 to 24 basic hits', () => {
    const m = hatch('rubro', 3);
    for (const id of WILD_IDS) {
      const st = wildStats(WILD_SPECIES[id], 1);
      const perHit = mitigate(meleePower(m.stats, 1), st.defense);
      const hits = Math.ceil(st.maxHp / perHit);
      expect(hits).toBeGreaterThanOrEqual(8);
      expect(hits).toBeLessThanOrEqual(24);
    }
  });
});

describe('wild monsters', () => {
  it('one species per biome, drops are real items', () => {
    expect(wildOfBiome('gelido').id).toBe('geadinho');
    expect(wildOfBiome('brasa').id).toBe('escaldante');
    expect(wildOfBiome('verdejante').id).toBe('rasteiro');
    for (const id of WILD_IDS) for (const d of WILD_SPECIES[id].drops) expect(ITEMS[d.id]).toBeDefined();
  });

  it('level grows with the distance from the clearing', () => {
    const rng = mulberry32(2);
    expect(wildLevelAt(SAFE_RADIUS + 1, () => 0.9)).toBe(1);
    expect(wildLevelAt(200, rng)).toBeGreaterThan(wildLevelAt(30, () => 0.9));
    expect(wildStats(WILD_SPECIES.geadinho, 5).maxHp).toBeGreaterThan(wildStats(WILD_SPECIES.geadinho, 1).maxHp);
  });

  it('rewards scale with level and shrink when the wild is much weaker', () => {
    const def = WILD_SPECIES.escaldante;
    const strong = rollRewards(def, 6, 6, mulberry32(1));
    const weak = rollRewards(def, 1, 12, mulberry32(1));
    expect(strong.xp).toBeGreaterThan(weak.xp);
    expect(strong.brilhos).toBeGreaterThan(0);
  });

  it('aggressive wild notices, chases, winds up and bites', () => {
    const w = createWild(1, 'geadinho', 1, 0, 0, mulberry32(1));
    let bites = 0;
    let windups = 0;
    let px = 8;
    for (let i = 0; i < 80; i++) {
      const r = stepWild(w, ctx(w, px, 0), flat);
      if (r.bite) bites++;
      if (r.windup) windups++;
      px = 8;
    }
    expect(windups).toBeGreaterThan(0);
    expect(bites).toBeGreaterThan(0);
    expect(Math.hypot(w.x - 8, w.z)).toBeLessThan(2.5);
  });

  it('a step away during the wind-up dodges the bite', () => {
    const w = createWild(1, 'escaldante', 1, 0, 0, mulberry32(1));
    w.mode = 'preparar';
    w.windup = 0.05;
    const r = stepWild(w, ctx(w, 6, 0), flat);
    expect(r.bite).toBeUndefined();
  });

  it('passive wild ignores the player until hit, then fights back', () => {
    const w = createWild(2, 'rasteiro', 1, 0, 0, mulberry32(2));
    for (let i = 0; i < 30; i++) stepWild(w, ctx(w, 1.5, 0), flat);
    expect(w.mode).toBe('vagar');
    damageWild(w, 3, { fromX: 1.5, fromZ: 0 });
    expect(w.mode).toBe('perseguir');
  });

  it('never chases into the clearing and gives up when far from home', () => {
    const w = createWild(3, 'geadinho', 1, 30, 0, mulberry32(3));
    for (let i = 0; i < 200; i++) {
      stepWild(w, ctx(w, 0, 0, { safeX: 0, safeZ: 0 }), flat);
      expect(Math.hypot(w.x, w.z)).toBeGreaterThanOrEqual(SAFE_RADIUS - 0.01);
    }
    const far = createWild(4, 'geadinho', 1, 0, 0, mulberry32(4));
    far.mode = 'perseguir';
    far.x = 60;
    stepWild(far, ctx(far, 62, 0), flat);
    expect(far.mode).toBe('voltar');
  });

  it('burn, slow and knock-back work; fainting is reported once', () => {
    const w = createWild(5, 'rasteiro', 1, 0, 0, mulberry32(5));
    damageWild(w, 1, { effect: 'queimar', power: 30 });
    expect(w.burnT).toBeGreaterThan(0);
    const hp = w.hp;
    stepWild(w, ctx(w, 50, 50), flat);
    expect(w.hp).toBeLessThan(hp);
    damageWild(w, 1, { effect: 'lento' });
    expect(w.slowT).toBeGreaterThan(0);
    damageWild(w, 1, { effect: 'empurrar', fromX: -1, fromZ: 0 });
    expect(w.knockX).toBeGreaterThan(0);
    expect(damageWild(w, 999)).toBe(true);
    expect(damageWild(w, 999)).toBe(false);
    expect(w.mode).toBe('morto');
  });

  it('spawns on dry land outside the clearing, in the real world too', () => {
    const world = new WorldField(DEFAULT_WORLD);
    const ground: SpawnGround = {
      heightAt: (x, z) => world.heightAt(x, z),
      slopeAt: (x, z) => world.slopeAt(x, z),
      biomeAt: (x, z) => world.biomeAt(x, z),
      waterLevel: world.waterLevel,
      limit: world.limit,
      resolve: (x, z) => ({ x, z }),
    };
    const rng = mulberry32(11);
    let found = 0;
    for (let i = 0; i < 40; i++) {
      const p = pickSpawnPoint(ground, rng, 0, 0, 0, 4);
      if (!p) continue;
      found++;
      expect(Math.hypot(p.x, p.z - 4)).toBeGreaterThanOrEqual(SAFE_RADIUS + 6);
      expect(world.heightAt(p.x, p.z)).toBeGreaterThan(world.waterLevel);
      const w = spawnWildAt(i, ground, p.x, p.z, 0, 4, rng);
      expect(CREATURES[w.species].biome).toBe(world.biomeAt(p.x, p.z));
    }
    expect(found).toBeGreaterThan(20);
  });
});

describe('training', () => {
  it('turns practice into +1 stat and raises max HP for Defesa', () => {
    const m = hatch('celeste', 5);
    const forca = m.stats.forca;
    expect(train(m, 'forca', TRAIN_STEP - 1)).toBe(0);
    expect(train(m, 'forca', 1)).toBe(1);
    expect(m.stats.forca).toBe(forca + 1);
    const hp = m.maxHp;
    train(m, 'defesa', TRAIN_STEP);
    expect(m.maxHp).toBeGreaterThan(hp);
  });
});
