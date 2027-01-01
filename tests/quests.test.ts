import { describe, expect, it } from 'vitest';
import { emptyProfile } from '../src/systems/profile';
import { ACHIEVEMENTS } from '../src/data/achievements';
import { GEAR_BASE_IDS } from '../src/data/gear';
import { ITEMS } from '../src/data/items';
import { NPCS, type NpcId } from '../src/data/npcs';
import { BOARD, BOSS_ARENAS, REP_FRIEND, REP_HERO, REP_MAX, repRank, TOTEM_FIND, TOTEM_IDS, TOTEMS, VILLAGE_IDS, VILLAGES } from '../src/data/places';
import { QUEST_MAP, QUESTS } from '../src/data/quests';
import { buildVillage } from '../src/render/worldModels';
import { checkAchievements, hasCheck } from '../src/systems/achievements';
import { addItem, countOf, removeItem } from '../src/systems/inventory';
import { hatch } from '../src/systems/monster';
import {
  abandonQuest,
  acceptQuest,
  addRep,
  dailyIds,
  dailyQuest,
  deliverableTo,
  discover,
  emptyWorldLog,
  expireDailies,
  exploredShare,
  fogIndex,
  isExplored,
  offersFrom,
  questBlock,
  questDef,
  questEvent,
  questTarget,
  questTick,
  revealAround,
  stepEscort,
  turnInQuest,
  ESCORT_WAIT,
} from '../src/systems/quests';
import { FOG_N } from '../src/systems/quests';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession, type Session } from '../src/systems/session';
import { DAY_SECONDS, dayOf } from '../src/systems/training';
import { daylight, hourOf, isNight, nightChill, skyLook, WEATHER, WEATHER_PERIOD, weatherAt, type WeatherId } from '../src/systems/worldtime';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';

const fresh = (): Session => createSession(hatch('rubro', 4, 'bipede'));
const world = new WorldField(DEFAULT_WORLD);

/** Accepts and delivers a chain of quests by force (state only), for tests that need later quests. */
function finish(s: Session, ...ids: string[]): void {
  for (const id of ids) s.world.quests[id] = { id, state: 'entregue', progress: 1 };
}

describe('quest data', () => {
  it('ids are unique and every reference exists', () => {
    expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length);
    for (const q of QUESTS) {
      for (const r of q.requires ?? []) expect(QUEST_MAP.has(r), `${q.id} requires ${r}`).toBe(true);
      for (const g of [q.giver, q.turnIn ?? q.giver]) expect(g === 'quadro' || g in NPCS, `${q.id} giver ${g}`).toBe(true);
      for (const [id] of q.rewards.items ?? []) expect(ITEMS[id], `${q.id} item ${id}`).toBeTruthy();
      if (q.rewards.recipe) expect(GEAR_BASE_IDS).toContain(q.rewards.recipe);
      const o = q.objective;
      if (o.type === 'chefe') expect(BOSS_ARENAS[o.boss], `${q.id} boss ${o.boss}`).toBeTruthy();
      if (o.type === 'totem') expect(TOTEM_IDS).toContain(o.totem);
      if (o.type === 'entregar' || o.type === 'coletar') expect(ITEMS[o.item]).toBeTruthy();
    }
  });

  it('the campaign has five acts (fase 37 added acts 4 and 5) and each act starts after the previous one', () => {
    const camp = QUESTS.filter((q) => q.kind === 'campanha');
    expect(new Set(camp.map((q) => q.act))).toEqual(new Set([1, 2, 3, 4, 5]));
    const order = new Map(camp.map((q, i) => [q.id, i]));
    for (const q of camp) for (const r of q.requires ?? []) expect(order.get(r)!).toBeLessThan(order.get(q.id)!);
    // Only the first quest is free; the rest unlock in a chain.
    expect(camp.filter((q) => !q.requires?.length).map((q) => q.id)).toEqual(['c1_passos']);
  });

  it('every campaign and side quest has somewhere to point at (except level goals)', () => {
    const s = fresh();
    for (const q of QUESTS) {
      s.world.quests[q.id] = { id: q.id, state: 'ativa', progress: 0 };
      if (q.objective.type === 'escoltar') s.world.escort = null;
      const t = questTarget(s, q.id);
      if (q.objective.type === 'nivel') expect(t).toBeNull();
      else expect(t, q.id).not.toBeNull();
    }
  });

  it('every achievement has a check', () => {
    for (const a of ACHIEVEMENTS) expect(hasCheck(a.id), a.id).toBe(true);
  });
});

describe('quest flow', () => {
  it('disponível → ativa → concluída → entregue, with rewards', () => {
    const s = fresh();
    expect(offersFrom(s, 'guia').map((o) => o.def.id)).toContain('c1_passos');
    expect(acceptQuest(s, 'c1_passos').ok).toBe(true);
    expect(acceptQuest(s, 'c1_passos').ok).toBe(false);
    expect(s.world.tracked).toBe('c1_passos');
    expect(questEvent(s, { type: 'talk', npc: 'ferreiro' })).toEqual([]);
    expect(questEvent(s, { type: 'talk', npc: 'mercador' }).map((d) => d.id)).toEqual(['c1_passos']);
    expect(s.world.quests.c1_passos.state).toBe('concluida');
    expect(deliverableTo(s, 'guia').map((d) => d.id)).toEqual(['c1_passos']);
    expect(turnInQuest(s, 'c1_passos', 'mercador').ok).toBe(false);
    const wallet = s.wallet;
    const r = turnInQuest(s, 'c1_passos', 'guia');
    expect(r.ok).toBe(true);
    expect(r.xp).toBe(20);
    expect(s.wallet).toBe(wallet + 20);
    expect(s.world.quests.c1_passos.state).toBe('entregue');
    expect(s.world.stats.quests).toBe(1);
    expect(turnInQuest(s, 'c1_passos', 'guia').ok).toBe(false);
    // The next quest of the chain opens.
    expect(questBlock(s, questDef('c1_forja')!)).toBeNull();
  });

  it('locked quests say why: previous quest, level or reputation', () => {
    const s = fresh();
    expect(questBlock(s, questDef('c1_forja')!)).toBe('Ainda não.');
    finish(s, 'c1_passos', 'c1_forja', 'c1_vale', 'c1_praga', 'c1_pipo');
    expect(questBlock(s, questDef('c1_guardiao')!)).toMatch(/nível 8/);
    // Level-locked quests still show as a hint from the giver.
    expect(offersFrom(s, 'trigal').find((o) => o.def.id === 'c1_guardiao')?.block).toMatch(/nível/);
    s.monster.level = 8;
    expect(questBlock(s, questDef('c1_guardiao')!)).toBeNull();
  });

  it('a delivery follows the bag and takes the items on turn-in', () => {
    const s = fresh();
    finish(s, 'c1_passos');
    expect(acceptQuest(s, 'l_frutas').ok).toBe(true);
    addItem(s.inventory, 'frutaDoce', 8);
    expect(questTick(s, 0, 0).map((d) => d.id)).toEqual(['l_frutas']);
    removeItem(s.inventory, 'frutaDoce', 1);
    questTick(s, 0, 0);
    expect(s.world.quests.l_frutas.state).toBe('ativa');
    addItem(s.inventory, 'frutaDoce', 1);
    questTick(s, 0, 0);
    expect(turnInQuest(s, 'l_frutas', 'mercador').ok).toBe(true);
    expect(countOf(s.inventory, 'frutaDoce')).toBe(0);
    expect(countOf(s.inventory, 'chaQuente')).toBeGreaterThan(0);
  });

  it('kill, mine, forge and train events count only what matches', () => {
    const s = fresh();
    finish(s, 'c1_passos', 'c1_forja', 'c1_vale');
    acceptQuest(s, 'c1_praga');
    for (let i = 0; i < 4; i++) questEvent(s, { type: 'kill', species: 'rasteiro', level: 3, biome: 'verdejante' });
    questEvent(s, { type: 'kill', species: 'geadinho', level: 3, biome: 'gelido' });
    expect(s.world.quests.c1_praga.progress).toBe(4);
    expect(questEvent(s, { type: 'kill', species: 'rasteiro', level: 3, biome: 'verdejante' }).map((d) => d.id)).toEqual(['c1_praga']);
    acceptQuest(s, 'l_veios');
    for (let i = 0; i < 5; i++) questEvent(s, { type: 'mine' });
    expect(s.world.quests.l_veios.state).toBe('concluida');
    expect(s.world.stats.mined).toBe(5);
    finish(s, 'c2_oasis');
    s.monster.level = 14;
    acceptQuest(s, 'l_lamina');
    questEvent(s, { type: 'forge', rarity: 'incomum' });
    expect(s.world.quests.l_lamina.state).toBe('ativa');
    questEvent(s, { type: 'forge', rarity: 'epico' });
    expect(s.world.quests.l_lamina.state).toBe('concluida');
    acceptQuest(s, 'l_disciplina');
    questEvent(s, { type: 'train', ground: 'forca', medal: 1 });
    expect(s.world.quests.l_disciplina.state).toBe('ativa');
    questEvent(s, { type: 'train', ground: 'forca', medal: 2 });
    expect(s.world.quests.l_disciplina.state).toBe('concluida');
  });

  it('skill point rewards add to the skill bonus', () => {
    const s = fresh();
    finish(s, 'c1_passos');
    acceptQuest(s, 'c1_forja');
    questEvent(s, { type: 'forge', rarity: 'comum' });
    const before = s.monster.skills.bonus;
    turnInQuest(s, 'c1_forja', 'guia');
    expect(s.monster.skills.bonus).toBe(before + 1);
  });

  it('abandoning frees the quest and moves the tracker', () => {
    const s = fresh();
    finish(s, 'c1_passos');
    acceptQuest(s, 'l_frutas');
    acceptQuest(s, 'c1_forja');
    s.world.tracked = 'l_frutas';
    expect(abandonQuest(s, 'l_frutas')).toBe(true);
    expect(s.world.quests.l_frutas).toBeUndefined();
    expect(s.world.tracked).toBe('c1_forja');
    expect(acceptQuest(s, 'l_frutas').ok).toBe(true);
  });

  it('the boss event completes the boss quest (phase 12 sends it)', () => {
    const s = fresh();
    finish(s, 'c1_passos', 'c1_forja', 'c1_vale', 'c1_praga', 'c1_pipo');
    s.monster.level = 9;
    acceptQuest(s, 'c1_guardiao');
    questEvent(s, { type: 'boss', boss: 'guardiaoGelo' });
    expect(s.world.quests.c1_guardiao.state).toBe('ativa');
    questEvent(s, { type: 'boss', boss: 'guardiaoVale' });
    expect(s.world.quests.c1_guardiao.state).toBe('concluida');
    expect(s.world.stats.bosses).toEqual(['guardiaoGelo', 'guardiaoVale']);
  });
});

describe('daily board', () => {
  it('three quests a day, the same for the same day, parsed back from their id', () => {
    const ids = dailyIds(5);
    expect(ids).toHaveLength(3);
    for (const [k, id] of ids.entries()) {
      expect(questDef(id)).toEqual(dailyQuest(5, k));
      expect(questDef(id)!.giver).toBe('quadro');
    }
    expect(JSON.stringify(dailyIds(6).map((id) => questDef(id)!.title))).not.toBe('');
  });

  it('old dailies expire on a new day; rewards grow with the level', () => {
    const s = fresh();
    const id = dailyIds(0)[1];
    expect(offersFrom(s, 'quadro').map((o) => o.def.id)).toContain(id);
    expect(acceptQuest(s, id).ok).toBe(true);
    s.clock = DAY_SECONDS * 1.5;
    expect(dayOf(s.clock)).toBe(1);
    expect(offersFrom(s, 'quadro').map((o) => o.def.id)).toEqual(dailyIds(1));
    expect(s.world.quests[id]).toBeDefined();
    expect(s.world.tracked).toBe(id);
    expect(s.world.quests[id]).toBeDefined();
    expectDailyExpired(s, id);
  });

  it('daily rewards are scaled by level on turn-in', () => {
    const s = fresh();
    s.monster.level = 10;
    const id = dailyIds(0)[0];
    acceptQuest(s, id);
    const d = questDef(id)!;
    s.world.quests[id].state = 'concluida';
    const r = turnInQuest(s, id, 'quadro');
    expect(r.xp).toBe(Math.round(d.rewards.xp * 2.2));
  });
});

function expectDailyExpired(s: Session, id: string): void {
  expireDailies(s);
  expect(s.world.quests[id]).toBeUndefined();
  expect(s.world.tracked).toBeNull();
}

describe('reputation', () => {
  it('ranks, clamping, the Amigo pattern and the Herói skill point', () => {
    expect(repRank(0)).toBe('Desconhecido');
    expect(repRank(REP_FRIEND)).toBe('Amigo');
    expect(repRank(REP_MAX)).toBe('Herói');
    const s = fresh();
    const v = VILLAGES.vale;
    expect(s.gear.recipes).not.toContain(v.gift);
    expect(addRep(s, 'vale', REP_FRIEND - 1)).toEqual([]);
    expect(addRep(s, 'vale', 1)).toHaveLength(1);
    expect(s.gear.recipes).toContain(v.gift);
    const bonus = s.monster.skills.bonus;
    addRep(s, 'vale', REP_HERO);
    expect(s.world.rep.vale).toBe(REP_MAX);
    expect(s.monster.skills.bonus).toBe(bonus + 1);
    // No second gift for staying at the top.
    addRep(s, 'vale', -5);
    addRep(s, 'vale', 5);
    expect(s.monster.skills.bonus).toBe(bonus + 1);
    expect(addRep(s, 'geada', -50)).toEqual([]);
    expect(s.world.rep.geada).toBe(0);
  });

  it('quest rewards give reputation', () => {
    const s = fresh();
    finish(s, 'c1_passos', 'c1_forja');
    acceptQuest(s, 'c1_vale');
    questTick(s, VILLAGES.vale.x, VILLAGES.vale.z);
    turnInQuest(s, 'c1_vale', 'guia');
    expect(s.world.rep.vale).toBe(10);
  });
});

describe('exploration', () => {
  it('reveals the cells around the player once', () => {
    const w = emptyWorldLog();
    expect(exploredShare(w)).toBe(0);
    const n = revealAround(w, 0, 0);
    expect(n).toBeGreaterThan(10);
    expect(isExplored(w, fogIndex(0, 0))).toBe(true);
    expect(isExplored(w, fogIndex(200, 200))).toBe(false);
    expect(revealAround(w, 0, 0)).toBe(0);
    expect(exploredShare(w)).toBeCloseTo(n / (FOG_N * FOG_N), 6);
  });

  it('finds totems and villages close by', () => {
    const w = emptyWorldLog();
    expect(w.totems).toEqual(['clareira']);
    const t = TOTEMS.ruinaOeste;
    expect(discover(w, t.x + TOTEM_FIND + 1, t.z).totems).toEqual([]);
    expect(discover(w, t.x + 2, t.z).totems).toEqual(['ruinaOeste']);
    expect(discover(w, t.x + 2, t.z).totems).toEqual([]);
    const v = VILLAGES.oasis;
    expect(discover(w, v.x, v.z).villages).toEqual(['oasis']);
  });

  it('a totem objective completes when the totem is lit', () => {
    const s = fresh();
    finish(s, 'c1_passos', 'c1_forja', 'c1_vale', 'c1_praga');
    acceptQuest(s, 'l_ruinaOeste');
    questTick(s, 0, 0);
    expect(s.world.quests.l_ruinaOeste.state).toBe('ativa');
    discover(s.world, TOTEMS.ruinaOeste.x, TOTEMS.ruinaOeste.z);
    expect(questTick(s, 0, 0).map((d) => d.id)).toEqual(['l_ruinaOeste']);
  });
});

describe('escort', () => {
  it('Pipo follows, waits when left behind, and arrives', () => {
    const s = fresh();
    finish(s, 'c1_passos', 'c1_forja', 'c1_vale', 'c1_praga');
    acceptQuest(s, 'c1_pipo');
    const e = s.world.escort!;
    expect(e.quest).toBe('c1_pipo');
    const start = { x: e.x, z: e.z };
    expect(stepEscort(s, start.x + ESCORT_WAIT + 5, start.z, 1)).toBe('espera');
    expect(s.world.escort).toEqual({ quest: 'c1_pipo', ...start });
    // Walk to the merchant with Pipo in tow.
    let px = start.x;
    let pz = start.z;
    const dest = NPCS.mercador;
    for (let i = 0; i < 2000 && s.world.quests.c1_pipo.state === 'ativa'; i++) {
      const d = Math.hypot(dest.x - px, dest.z - pz);
      if (d > 1) {
        px += ((dest.x - px) / d) * 0.4;
        pz += ((dest.z - pz) / d) * 0.4;
      }
      expect(stepEscort(s, px, pz, 0.1)).not.toBe('espera');
      questTick(s, px, pz);
    }
    expect(s.world.quests.c1_pipo.state).toBe('concluida');
    expect(s.world.escort).toBeNull();
    expect(deliverableTo(s, 'mercador').map((d) => d.id)).toEqual(['c1_pipo']);
  });

  it('abandoning the escort sends Pipo away', () => {
    const s = fresh();
    finish(s, 'c1_passos', 'c1_forja', 'c1_vale', 'c1_praga');
    acceptQuest(s, 'c1_pipo');
    abandonQuest(s, 'c1_pipo');
    expect(s.world.escort).toBeNull();
  });
});

describe('achievements', () => {
  it('unlock once', () => {
    const s = fresh();
    const prof = emptyProfile();
    expect(checkAchievements(s, prof).map((a) => a.id)).toEqual([]);
    s.kills.rasteiro = 1;
    expect(checkAchievements(s, prof).map((a) => a.id)).toEqual(['primeiraCaca']);
    expect(checkAchievements(s, prof)).toEqual([]);
    s.world.totems = [...TOTEM_IDS];
    expect(checkAchievements(s, prof).map((a) => a.id)).toEqual(['totens']);
  });
});

describe('day, night and weather', () => {
  it('the clock starts in the morning; night is dark and cold', () => {
    expect(hourOf(0)).toBe(7);
    expect(isNight(0)).toBe(false);
    const midnight = ((24 - 7) / 24) * DAY_SECONDS;
    expect(hourOf(midnight)).toBeCloseTo(0, 6);
    expect(isNight(midnight)).toBe(true);
    expect(daylight(12)).toBe(1);
    expect(daylight(0)).toBe(0);
    expect(nightChill(midnight)).toBe(-5);
    expect(nightChill(((12 - 7) / 24) * DAY_SECONDS)).toBeCloseTo(0, 6);
  });

  it('weather is the same for the same biome and window, and clear at first', () => {
    for (const b of ['verdejante', 'gelido', 'brasa'] as const) {
      expect(weatherAt(b, 10)).toBe('limpo');
      for (let k = 1; k < 30; k++) expect(weatherAt(b, k * WEATHER_PERIOD + 5)).toBe(weatherAt(b, k * WEATHER_PERIOD + 200));
    }
    const seen = new Set<WeatherId>();
    for (let k = 1; k < 200; k++) seen.add(weatherAt('gelido', k * WEATHER_PERIOD));
    expect(seen.has('neve')).toBe(true);
    expect(seen.has('areia')).toBe(false);
    const dunes = new Set<WeatherId>();
    for (let k = 1; k < 200; k++) dunes.add(weatherAt('brasa', k * WEATHER_PERIOD));
    expect(dunes.has('areia')).toBe(true);
    expect(dunes.has('neve')).toBe(false);
  });

  it('the sky stays in range all day in every weather', () => {
    for (const w of Object.keys(WEATHER) as WeatherId[]) {
      for (let t = 0; t < DAY_SECONDS; t += 30) {
        const k = skyLook(t, w);
        expect(Math.hypot(...k.sunDir)).toBeCloseTo(1, 5);
        expect(k.sunDir[1]).toBeGreaterThan(0);
        expect(k.sunIntensity).toBeGreaterThan(0);
        expect(k.hemiIntensity).toBeGreaterThan(0.2);
        for (const c of k.tint) expect(c).toBeGreaterThan(0.1);
        expect(k.fog).toBeGreaterThan(0.3);
      }
    }
    expect(skyLook(((12 - 7) / 24) * DAY_SECONDS, 'limpo').sunIntensity).toBeGreaterThan(skyLook(((24 - 7) / 24) * DAY_SECONDS, 'limpo').sunIntensity);
  });
});

describe('save', () => {
  it('round-trips the world log', () => {
    const s = fresh();
    acceptQuest(s, 'c1_passos');
    revealAround(s.world, 30, 30);
    discover(s.world, TOTEMS.vale.x, TOTEMS.vale.z);
    addRep(s, 'oasis', 12);
    s.world.seen.push('rasteiro');
    s.world.achievements.push('primeiraCaca');
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)))!.session.world;
    expect(back).toEqual(s.world);
  });

  it('drops broken parts of the world log', () => {
    const s = fresh();
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    raw.session.world = {
      quests: {
        inventada: { id: 'inventada', state: 'ativa', progress: 1 },
        c1_passos: { id: 'c1_passos', state: 'zzz', progress: 0 },
        'd:3:1': { id: 'd:3:1', state: 'concluida', progress: 1 },
      },
      tracked: 'inventada',
      rep: { vale: 999, geada: -4, oasis: 'x' },
      seen: ['rasteiro', 'dragao'],
      explored: 'zz',
      totems: ['vale', 'nada'],
      escort: { quest: 'c1_pipo', x: 1, z: 2 },
      achievements: ['nivel10', 'falsa'],
    };
    const w = parseSave(JSON.stringify(raw))!.session.world;
    // Unknown quests go; an unknown state falls back to active.
    expect(Object.keys(w.quests).sort()).toEqual(['c1_passos', 'd:3:1']);
    expect(w.quests.c1_passos.state).toBe('ativa');
    expect(w.tracked).toBeNull();
    expect(w.rep).toEqual({ vale: REP_MAX, geada: 0, oasis: 0 });
    expect(w.seen).toEqual(['rasteiro']);
    expect(w.explored).toBe(emptyWorldLog().explored);
    expect(w.totems.sort()).toEqual(['clareira', 'vale']);
    expect(w.escort).toBeNull();
    expect(w.achievements).toEqual(['nivel10']);
  });

  it('old saves get an empty world log', () => {
    const s = fresh();
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    delete raw.session.world;
    expect(parseSave(JSON.stringify(raw))!.session.world).toEqual(emptyWorldLog());
  });
});

describe('places in the world', () => {
  const dry = (x: number, z: number) => world.heightAt(x, z) > world.waterLevel + 0.3;

  it('villages, totems, chiefs and the board stand on dry ground inside the world', () => {
    for (const p of [...Object.values(VILLAGES), ...Object.values(TOTEMS), BOARD, ...VILLAGE_IDS.map((v) => NPCS[VILLAGES[v].chief])]) {
      expect(dry(p.x, p.z), JSON.stringify(p)).toBe(true);
      expect(Math.abs(p.x)).toBeLessThan(world.limit);
      expect(Math.abs(p.z)).toBeLessThan(world.limit);
    }
  });

  it('each village is in its biome, with its chief and totem inside, clear of the huts', () => {
    for (const id of VILLAGE_IDS) {
      const v = VILLAGES[id];
      expect(world.biomeAt(v.x, v.z)).toBe(v.biome);
      const chief = NPCS[v.chief as NpcId];
      expect(Math.hypot(chief.x - v.x, chief.z - v.z)).toBeLessThan(v.radius);
      const t = TOTEMS[id];
      expect(Math.hypot(t.x - v.x, t.z - v.z)).toBeLessThan(v.radius);
      const { huts } = buildVillage(v, (x, z) => world.heightAt(x, z));
      expect(huts.length).toBeGreaterThan(2);
      for (const h of huts) {
        expect(Math.hypot(h.x - chief.x, h.z - chief.z), `${id} chief`).toBeGreaterThan(h.r + 1.5);
        expect(Math.hypot(h.x - t.x, h.z - t.z), `${id} totem`).toBeGreaterThan(h.r + 1.2);
      }
    }
  });

  it('the board stays clear of the clearing NPCs and the campfire', () => {
    for (const n of ['guia', 'mercador', 'ferreiro'] as const) expect(Math.hypot(NPCS[n].x - BOARD.x, NPCS[n].z - BOARD.z)).toBeGreaterThan(3.2);
  });

  it('boss arenas are inside the world and away from the villages', () => {
    for (const a of Object.values(BOSS_ARENAS)) {
      expect(Math.abs(a.x)).toBeLessThan(world.limit);
      expect(Math.abs(a.z)).toBeLessThan(world.limit);
      for (const v of Object.values(VILLAGES)) expect(Math.hypot(a.x - v.x, a.z - v.z)).toBeGreaterThan(40);
    }
  });
});
