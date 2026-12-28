import { describe, expect, it } from 'vitest';
import { memoryStore } from '../src/core/storage';
import { FORM_IDS, FORMS } from '../src/data/forms';
import { LINEAGE_IDS, LINEAGES } from '../src/data/lineages';
import { SPECIES, treeOfLineage } from '../src/data/species';
import {
  affinityWord,
  careScore,
  evolutionPlan,
  evolve,
  formHint,
  lineageLedBy,
  STAGE_LEVEL,
  tendency,
} from '../src/systems/evolution';
import { addItem } from '../src/systems/inventory';
import { MAX_LEVEL } from '../src/systems/progression';
import { hatch, type MonsterState } from '../src/systems/monster';
import { readSave, makeSave, parseSave, sanitizeSession, SAVE_KEY, saveSummary, writeSave } from '../src/systems/save';
import { createSession } from '../src/systems/session';

const atLevel = (m: MonsterState, level: number) => {
  m.level = level;
  return m;
};

describe('forms data', () => {
  it('30 forms: each lineage has A, B, S at stage 2 and nobre, bravio at stage 3', () => {
    expect(FORM_IDS).toHaveLength(30);
    for (const l of LINEAGE_IDS) {
      const tree = treeOfLineage(l);
      expect(tree.filter((s) => s.stage === 1)).toHaveLength(2);
      expect(tree.filter((s) => s.stage === 2).map((s) => s.form).sort()).toEqual(['A', 'B', 'S']);
      expect(tree.filter((s) => s.stage === 3).map((s) => s.form).sort()).toEqual(['bravio', 'nobre']);
    }
    const names = Object.values(SPECIES).map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('every element leads exactly one lineage', () => {
    for (const l of LINEAGE_IDS) expect(lineageLedBy(LINEAGES[l].elements[0])).toBe(l);
  });

  it('every form has a hint and vague affinity words cover the range', () => {
    for (const id of FORM_IDS) expect(formHint(FORMS[id] as never).length).toBeGreaterThan(10);
    expect(affinityWord(0)).toBe('quase nada');
    expect(affinityWord(50)).toBe('intensa');
  });
});

describe('evolution rules', () => {
  it('nothing before level 5', () => {
    expect(evolutionPlan(atLevel(hatch('rubro', 1), STAGE_LEVEL[2] - 1))).toBeNull();
  });

  it('well cared, no strong affinity -> path A of its lineage', () => {
    const m = atLevel(hatch('rubro', 2), 5);
    for (const e of Object.keys(m.affinity) as Array<keyof typeof m.affinity>) m.affinity[e] = 10;
    const plan = evolutionPlan(m)!;
    expect(SPECIES[plan.to].form).toBe('A');
    expect(plan.lineage).toBe(m.lineage);
  });

  it('strong own element -> path B', () => {
    const m = atLevel(hatch('rubro', 2), 5);
    const own = LINEAGES[m.lineage].elements[0];
    for (const e of Object.keys(m.affinity) as Array<keyof typeof m.affinity>) m.affinity[e] = 5;
    m.affinity[own] = 42;
    const plan = evolutionPlan(m)!;
    expect(SPECIES[plan.to].form).toBe('B');
    expect(plan.lineage).toBe(m.lineage);
  });

  it("a stronger element of another lineage crosses into that lineage's B form", () => {
    const m = atLevel(hatch('rubro', 2), 5);
    const other = LINEAGE_IDS.find((l) => l !== m.lineage)!;
    const el = LINEAGES[other].elements[0];
    for (const e of Object.keys(m.affinity) as Array<keyof typeof m.affinity>) m.affinity[e] = 5;
    m.affinity[el] = 60;
    const plan = evolutionPlan(m)!;
    expect(plan.lineage).toBe(other);
    expect(SPECIES[plan.to].form).toBe('B');
    expect(plan.reasons.join(' ')).toContain(LINEAGES[other].name);
  });

  it('neglect or many faints -> sombrio, even with strong affinity', () => {
    const a = atLevel(hatch('abissal', 3), 5);
    a.care.desmaios = 3;
    expect(SPECIES[evolutionPlan(a)!.to].form).toBe('S');
    const b = atLevel(hatch('abissal', 3), 5);
    b.care.seconds.bemCuidado = 100;
    b.care.seconds.faminto = 200;
    expect(careScore(b)).toBeLessThan(0.45);
    expect(SPECIES[evolutionPlan(b)!.to].form).toBe('S');
  });

  it('stage 3: nobre when well cared, bravio otherwise', () => {
    const m = atLevel(hatch('celeste', 4), 5);
    evolve(m, evolutionPlan(m)!);
    expect(evolutionPlan(m)).toBeNull();
    m.level = STAGE_LEVEL[3];
    const good = structuredClone(m);
    expect(SPECIES[evolutionPlan(good)!.to].form).toBe('nobre');
    const hard = structuredClone(m);
    hard.care.desmaios = 2;
    expect(SPECIES[evolutionPlan(hard)!.to].form).toBe('bravio');
  });

  it('evolving boosts stats, heals, renames a default name and keeps a chosen one', () => {
    const m = atLevel(hatch('rubro', 5), 5);
    const before = { ...m.stats };
    m.hp = 1;
    const plan = evolutionPlan(m)!;
    const r = evolve(m, plan);
    expect(m.speciesId).toBe(plan.to);
    expect(m.name).toBe(r.to.name);
    expect(m.hp).toBe(m.maxHp);
    const sum = (s: typeof before) => s.forca + s.velocidade + s.defesa + s.mente;
    expect(sum(m.stats)).toBe(sum(before) + 3 + 2 + 1 + 1);
    const named = atLevel(hatch('rubro', 5), 5);
    named.name = 'Faísca';
    evolve(named, evolutionPlan(named)!);
    expect(named.name).toBe('Faísca');
  });
});

describe('tendency', () => {
  it('predicts the next form without changing the monster', () => {
    const m = hatch('rubro', 8);
    const copy = structuredClone(m);
    const t = tendency(m)!;
    expect(t.stage).toBe(2);
    expect(m).toEqual(copy);
    m.care.desmaios = 5;
    expect(SPECIES[tendency(m)!.to].form).toBe('S');
  });

  it('is null for a final form', () => {
    const m = atLevel(hatch('celeste', 3), 5);
    evolve(m, evolutionPlan(m)!);
    m.level = 9;
    evolve(m, evolutionPlan(m)!);
    expect(tendency(m)).toBeNull();
  });
});

describe('save / load', () => {
  it('round-trips a session', () => {
    const s = createSession(hatch('abissal', 77));
    addItem(s.inventory, 'cantil', 3);
    s.wallet = 123;
    s.kills.geadinho = 4;
    const store = memoryStore();
    writeSave(store, makeSave(s, { x: 10, z: -20, facing: 1 }, 1000));
    const back = readSave(store)!;
    expect(back.player).toEqual({ x: 10, z: -20, facing: 1 });
    expect(back.session.monster).toEqual(s.monster);
    expect(back.session.inventory).toEqual(s.inventory);
    expect(back.session.wallet).toBe(123);
    expect(back.session.kills).toEqual({ geadinho: 4 });
    expect(saveSummary(back)).toMatchObject({ name: s.monster.name, level: 1 });
  });

  it('rejects garbage and unknown versions', () => {
    expect(parseSave(null)).toBeNull();
    expect(parseSave('not json')).toBeNull();
    expect(parseSave('{"version":2}')).toBeNull();
    expect(parseSave(JSON.stringify({ version: 1, session: { monster: { speciesId: 'nope' } } }))).toBeNull();
    expect(readSave(memoryStore({ [SAVE_KEY]: '[]' }))).toBeNull();
  });

  it('clamps tampered values and drops unknown items', () => {
    const s = createSession(hatch('rubro', 1)) as unknown as Record<string, unknown>;
    const raw = JSON.parse(JSON.stringify(s));
    raw.wallet = -50;
    raw.monster.level = 999;
    raw.monster.hp = 1e9;
    raw.monster.affinity.fogo = 500;
    raw.monster.name = '<script>';
    raw.inventory.slots[0] = { id: 'espadaLendaria', qty: 99 };
    raw.inventory.slots[1] = { id: 'cantil', qty: 9999 };
    raw.inventory.equipped[0] = 'cantil';
    const clean = sanitizeSession(raw)!;
    expect(clean.wallet).toBe(0);
    expect(clean.monster.level).toBe(MAX_LEVEL);
    expect(clean.monster.hp).toBe(clean.monster.maxHp);
    expect(clean.monster.affinity.fogo).toBe(100);
    expect(clean.monster.name).toBe(SPECIES[clean.monster.speciesId].name);
    expect(clean.inventory.slots[0]).toBeNull();
    expect(clean.inventory.slots[1]?.qty).toBeLessThanOrEqual(20);
    expect(clean.inventory.equipped[0]).toBeNull();
  });

  it('fills fields added in later phases and never loads a fainted monster', () => {
    const raw = JSON.parse(JSON.stringify(createSession(hatch('celeste', 2))));
    delete raw.monster.training;
    delete raw.energy;
    delete raw.kills;
    raw.monster.hp = 0;
    const clean = sanitizeSession(raw)!;
    expect(clean.monster.training).toEqual({ forca: 0, velocidade: 0, defesa: 0, mente: 0 });
    expect(clean.energy).toBeGreaterThan(0);
    expect(clean.kills).toEqual({});
    expect(clean.monster.hp).toBeGreaterThan(0);
  });
});
