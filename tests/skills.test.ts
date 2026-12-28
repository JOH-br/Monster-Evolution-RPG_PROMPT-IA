import { describe, expect, it } from 'vitest';
import { gene, PARTS } from '../src/data/body';
import { NPCS, CAMPFIRE } from '../src/data/npcs';
import { BRANCH_SKILLS } from '../src/data/spells';
import { PlayerBody, type Ground } from '../src/entities/player';
import { applyMerge, applyArchetype, mergePlan, offersFor } from '../src/systems/merge';
import { hatch, type MonsterState } from '../src/systems/monster';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession } from '../src/systems/session';
import {
  availablePoints,
  ensureEquipped,
  equip,
  equippedActives,
  KEYSTONE_GATE,
  knownActives,
  learn,
  learnBlock,
  pruneSkills,
  respec,
  respecCost,
  respecPreview,
  skillMods,
  skillTree,
  treeBranches,
  UPGRADE_POWER,
} from '../src/systems/skills';
import { elementCombo, statusesOf } from '../src/systems/status';
import {
  comboAction,
  comboStart,
  dayOf,
  DAY_SECONDS,
  GROUND_IDS,
  GROUNDS,
  medalFor,
  rewardRun,
  ringsStart,
  ringsStep,
  rocksHit,
  rocksStart,
  runesPress,
  runesStart,
  runMultiplier,
  targetPoints,
  targetsShot,
  targetsStart,
  wavePush,
} from '../src/systems/training';
import { applyEffect, BLIND_MISS, createWild, damageWild, stepWild, type WildGround } from '../src/systems/wild';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';
import { mulberry32 } from '../src/core/rng';

const leveled = (lv: number, seed = 3): MonsterState => {
  const m = hatch('rubro', seed);
  m.level = lv;
  return m;
};

describe('skill tree', () => {
  it('has the innate spells of the two strongest affinities, free and on the bar', () => {
    const m = hatch('rubro', 1);
    const tree = skillTree(m);
    const innate = tree.filter((n) => n.innate);
    expect(innate).toHaveLength(2);
    ensureEquipped(m);
    const bar = equippedActives(m);
    expect(bar.filter(Boolean)).toHaveLength(2);
    expect(bar.slice(0, 2).map((s) => s?.id)).toEqual(innate.map((n) => n.active!.id));
  });

  it('grows branches from the body parts and changes when a part changes', () => {
    const m = hatch('rubro', 1);
    m.parts.bracos = gene('garras', 1);
    expect(treeBranches(m)).toContain('garra');
    m.parts.bracos = gene('punhos', 1);
    expect(treeBranches(m)).not.toContain('garra');
    expect(treeBranches(m)).toContain('soco');
    for (const p of Object.values(PARTS)) if (p.branch) expect(BRANCH_SKILLS[p.branch]).toBeDefined();
  });

  it('1 point per level plus bonus points; learning spends them', () => {
    const m = leveled(4);
    m.parts.bracos = gene('garras', 1);
    expect(availablePoints(m)).toBe(3);
    m.skills.bonus = 2;
    expect(availablePoints(m)).toBe(5);
    expect(learn(m, 'b:garra')).toBe(true);
    expect(availablePoints(m)).toBe(4);
    expect(knownActives(m).some((n) => n.id === 'b:garra')).toBe(true);
    // A new active goes to the first free slot.
    expect(m.skills.equipped).toContain('b:garra');
  });

  it('upgrades need the active, go to 3 ranks and raise power', () => {
    const m = leveled(10);
    m.parts.bracos = gene('garras', 1);
    expect(learnBlock(m, 'b:garra:up')).toMatch(/ativa/);
    learn(m, 'b:garra');
    for (let i = 0; i < 3; i++) expect(learn(m, 'b:garra:up')).toBe(true);
    expect(learn(m, 'b:garra:up')).toBe(false);
    ensureEquipped(m);
    const rasgo = equippedActives(m).find((s) => s?.id === 'rasgo')!;
    expect(rasgo.power).toBeCloseTo(BRANCH_SKILLS.garra.power * (1 + 3 * UPGRADE_POWER));
    expect(rasgo.cooldown).toBeLessThan(BRANCH_SKILLS.garra.cooldown);
  });

  it('keystones need points in the tree first and carry a drawback', () => {
    const m = leveled(12);
    m.parts.bracos = gene('garras', 1);
    expect(learnBlock(m, 'k:furia')).toMatch(String(KEYSTONE_GATE));
    learn(m, 'b:garra');
    for (let i = 0; i < 3; i++) learn(m, 'b:garra:up');
    learn(m, 'b:garra:pas');
    expect(learn(m, 'k:furia')).toBe(true);
    const mods = skillMods(m);
    expect(mods.melee).toBeCloseTo(0.1 + 0.25);
    expect(mods.defense).toBeCloseTo(-0.15);
  });

  it('equips into a slot, swapping places', () => {
    const m = leveled(5);
    m.parts.bracos = gene('garras', 1);
    ensureEquipped(m);
    learn(m, 'b:garra');
    const first = m.skills.equipped[0];
    expect(equip(m, 'b:garra', 0)).toBe(true);
    expect(m.skills.equipped[0]).toBe('b:garra');
    expect(m.skills.equipped).toContain(first);
    expect(equip(m, 'b:mordida', 1)).toBe(false);
  });

  it('respec shows a preview, refunds everything and keeps the innate spells', () => {
    const m = leveled(8);
    m.parts.bracos = gene('garras', 1);
    learn(m, 'b:garra');
    learn(m, 'b:garra:up');
    const prev = respecPreview(m);
    expect(prev.refund).toBe(2);
    expect(prev.cost).toBe(respecCost(m));
    expect(prev.lose.join()).toMatch(/Rasgo/);
    expect(respec(m)).toBe(2);
    expect(availablePoints(m)).toBe(7);
    expect(equippedActives(m).filter(Boolean)).toHaveLength(2);
  });

  it('a merge that replaces a part refunds the closed branch', () => {
    const m = leveled(5);
    m.parts.bracos = gene('garras', 1);
    learn(m, 'b:garra');
    m.parts.bracos = gene('punhos', 1);
    const r = pruneSkills(m);
    expect(r.refund).toBe(1);
    expect(r.closed).toContain('Garra');
    expect(m.skills.equipped).not.toContain('b:garra');
  });

  it('a full merge keeps the tree valid', () => {
    const m = leveled(5);
    const plan = mergePlan(m)!;
    const probe = structuredClone(m);
    applyArchetype(probe, plan);
    const offer = offersFor(probe)[0];
    applyMerge(m, plan, offer, applyArchetype(m, plan));
    pruneSkills(m);
    expect(() => skillTree(m)).not.toThrow();
  });

  it('saves and loads skills, drops junk', () => {
    const m = leveled(6);
    m.parts.bracos = gene('garras', 1);
    learn(m, 'b:garra');
    m.skills.bonus = 3;
    const raw = JSON.parse(JSON.stringify(makeSave(createSession(m), { x: 0, z: 0, facing: 0 }, 1)));
    raw.session.monster.skills.ranks['<script>'] = 3;
    raw.session.monster.skills.ranks['b:garra:up'] = 99;
    const loaded = parseSave(JSON.stringify(raw))!.session.monster;
    expect(loaded.skills.ranks['b:garra']).toBe(1);
    expect(loaded.skills.ranks['b:garra:up']).toBe(3);
    expect(loaded.skills.ranks['<script>']).toBeUndefined();
    expect(loaded.skills.bonus).toBe(3);
    delete raw.session.monster.skills;
    expect(parseSave(JSON.stringify(raw))!.session.monster.skills).toEqual({ ranks: {}, equipped: [null, null, null, null], bonus: 0 });
  });
});

const flatGround: WildGround = { heightAt: () => 0, waterLevel: -10, limit: 100, resolve: (x, z) => ({ x, z }) };
const ctx = (px = 1, pz = 0) => ({ px, pz, playerTargetable: true, safeX: 500, safeZ: 500, dt: 0.1, rng: mulberry32(1) });

describe('status effects and combos', () => {
  it('frozen and stunned wilds neither move nor bite', () => {
    for (const eff of ['congelar', 'atordoar'] as const) {
      const w = createWild(1, 'escaldante', 3, 0, 0, mulberry32(2));
      w.mode = 'perseguir';
      applyEffect(w, eff, 10);
      const x0 = w.x;
      let bit = false;
      for (let i = 0; i < 8; i++) if (stepWild(w, ctx(0.5, 0), flatGround).bite) bit = true;
      expect(bit).toBe(false);
      expect(w.x).toBe(x0);
    }
  });

  it('a blind wild misses most bites', () => {
    let hits = 0;
    for (let i = 0; i < 200; i++) {
      const w = createWild(i, 'escaldante', 3, 0, 0, mulberry32(i));
      w.mode = 'preparar';
      w.windup = 0.01;
      applyEffect(w, 'cegar', 10);
      if (stepWild(w, { ...ctx(0.5, 0), rng: mulberry32(i * 7) }, flatGround).bite) hits++;
    }
    expect(hits / 200).toBeLessThan(1 - BLIND_MISS + 0.12);
  });

  it('poison and burn both tick', () => {
    const w = createWild(1, 'rasteiro', 5, 0, 0, mulberry32(2));
    damageWild(w, 1, { effect: 'envenenar', power: 50 });
    applyEffect(w, 'queimar', 50);
    expect(statusesOf(w)).toEqual(expect.arrayContaining(['envenenado', 'queimando']));
    const hp = w.hp;
    stepWild(w, ctx(50, 50), flatGround);
    expect(w.hp).toBeLessThan(hp - 0.9);
  });

  it('combos: vapor, freeze, shatter, fire whirl, ambush, purify', () => {
    const w = createWild(1, 'rasteiro', 5, 0, 0, mulberry32(2));
    applyEffect(w, 'lento', 10);
    expect(elementCombo(w, 'fogo')).toMatchObject({ name: 'Vapor', mult: 1.5 });
    expect(w.slowT).toBe(0);
    applyEffect(w, 'lento', 10);
    expect(elementCombo(w, 'agua')).toMatchObject({ effect: 'congelar' });
    applyEffect(w, 'congelar', 10);
    expect(elementCombo(w, 'terra')).toMatchObject({ name: 'Estilhaçar', mult: 2 });
    applyEffect(w, 'queimar', 10);
    expect(elementCombo(w, 'vento')).toMatchObject({ spread: 'queimar' });
    applyEffect(w, 'cegar', 10);
    expect(elementCombo(w, 'sombra')?.name).toBe('Emboscada');
    applyEffect(w, 'envenenar', 10);
    expect(elementCombo(w, 'luz')?.name).toBe('Purificação');
    expect(elementCombo(w, null)).toBeNull();
  });
});

describe('dodge', () => {
  it('dashes a fixed distance whatever the input', () => {
    const flat: Ground = { heightAt: () => 0, waterLevel: -10, limit: 50 };
    const b = new PlayerBody();
    b.placeAt(0, 0, flat);
    b.dash(1, 0, 20, 0.22);
    expect(b.dashing).toBe(true);
    for (let i = 0; i < 16; i++) b.update(1 / 60, { x: 0, y: -1, sprint: false, jump: false }, 0, flat);
    expect(b.x).toBeGreaterThan(3.5);
    expect(b.dashing).toBe(false);
  });
});

describe('training grounds', () => {
  const world = new WorldField(DEFAULT_WORLD);
  it('sit on dry, gentle ground away from the NPCs, the fire and each other', () => {
    for (const id of GROUND_IDS) {
      const g = GROUNDS[id];
      expect(world.heightAt(g.x, g.z)).toBeGreaterThan(world.waterLevel + 0.3);
      expect(world.slopeAt(g.x, g.z)).toBeLessThan(0.6);
      for (const n of Object.values(NPCS)) expect(Math.hypot(n.x - g.x, n.z - g.z)).toBeGreaterThan(5);
      expect(Math.hypot(CAMPFIRE.x - g.x, CAMPFIRE.z - g.z)).toBeGreaterThan(8);
      for (const o of GROUND_IDS) if (o !== id) expect(Math.hypot(GROUNDS[o].x - g.x, GROUNDS[o].z - g.z)).toBeGreaterThan(6);
    }
  });

  it('medals by score; the same ground gives less on the same day', () => {
    expect(medalFor('forca', 5)).toBe(0);
    expect(medalFor('forca', 6)).toBe(1);
    expect(medalFor('forca', 10)).toBe(2);
    expect(medalFor('forca', 99)).toBe(3);
    expect(runMultiplier(0)).toBe(1);
    expect(runMultiplier(1)).toBeLessThan(1);
    expect(runMultiplier(9)).toBeGreaterThan(0);
    const m = hatch('rubro', 2);
    const a = rewardRun(m, 'forca', 14, 10);
    const b = rewardRun(m, 'forca', 14, 20);
    expect(a.medal).toBe(3);
    expect(b.mult).toBeLessThan(a.mult);
    expect(b.xp).toBeLessThan(a.xp);
    // Next day: full again.
    const c = rewardRun(m, 'forca', 14, DAY_SECONDS + 5);
    expect(c.mult).toBe(1);
    expect(dayOf(DAY_SECONDS + 5)).toBe(1);
    expect(m.trainingLog.best.forca).toBe(3);
  });

  it('ouro in Força gives +2 Força; magia trains the element used', () => {
    const m = hatch('rubro', 2);
    const f0 = m.stats.forca;
    rewardRun(m, 'forca', 20, 0);
    expect(m.stats.forca).toBe(f0 + 2);
    const a0 = m.affinity.agua;
    const r = rewardRun(m, 'magia', 20, 0, 'agua');
    expect(m.affinity.agua).toBeGreaterThan(a0);
    expect(r.affinity?.element).toBe('agua');
  });

  it('rocks break after their hits and come back elsewhere', () => {
    const g = GROUNDS.forca;
    const st = rocksStart(5, g.x, g.z);
    const r = st.rocks[0];
    let broken = 0;
    for (let i = 0; i < 4; i++) broken += rocksHit(st, r.x, r.z - 1, 0, 2.7, g.x, g.z);
    expect(broken).toBeGreaterThanOrEqual(1);
    expect(st.rocks).toHaveLength(4);
  });

  it('rings count when passed and move on when missed', () => {
    const g = GROUNDS.agilidade;
    const st = ringsStart(9, g.x, g.z);
    const first = { ...st.ring };
    expect(ringsStep(st, 0.1, first.x, first.z, g.x, g.z)).toBe(true);
    expect(st.passed).toBe(1);
    const second = { ...st.ring };
    ringsStep(st, 10, 999, 999, g.x, g.z);
    expect(st.ring).not.toEqual(second);
  });

  it('runes: a right sequence finishes a round, a wrong rune ends the game', () => {
    const st = runesStart(4);
    st.phase = 'input';
    const seq = [...st.seq];
    for (let i = 0; i < seq.length - 1; i++) expect(runesPress(st, seq[i])).toBe('ok');
    expect(runesPress(st, seq[seq.length - 1])).toBe('round');
    expect(st.seq.length).toBe(seq.length + 1);
    st.phase = 'input';
    expect(runesPress(st, (st.seq[0] + 1) % 4)).toBe('wrong');
    expect(st.phase).toBe('over');
  });

  it('targets score strong 3, neutral 1, weak 0', () => {
    expect(targetPoints('agua', 'fogo')).toBe(3);
    expect(targetPoints('fogo', 'agua')).toBe(0);
    expect(targetPoints('luz', 'fogo')).toBe(1);
    const g = GROUNDS.magia;
    const st = targetsStart(3, g.x, g.z);
    const t = st.targets[0];
    const yaw = Math.atan2(t.x - g.x, t.z - g.z);
    const shot = targetsShot(st, g.x, g.z, yaw, 30, 'agua', g.x, g.z);
    expect(shot).not.toBeNull();
    expect(st.targets[0].id).not.toBe(t.id);
  });

  it('combos follow the sequence and reset on a wrong step', () => {
    const st = comboStart(1);
    const seq = [...st.seq];
    for (let i = 0; i < seq.length - 1; i++) expect(comboAction(st, seq[i])).toBe('step');
    expect(comboAction(st, seq[seq.length - 1])).toBe('combo');
    expect(st.done).toBe(1);
    const wrong = st.seq[0] === 'esquivar' ? 'atacar' : 'esquivar';
    if (st.seq[0] !== wrong) expect(comboAction(st, wrong)).toBe('reset');
  });

  it('the waterfall pushes less with more defense', () => {
    expect(wavePush(60)).toBeLessThan(wavePush(5));
  });
});
