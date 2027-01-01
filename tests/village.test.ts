import { describe, expect, it } from 'vitest';
import { ACHIEVEMENT_MAP, ACHIEVEMENTS, TIER_POINTS } from '../src/data/achievements';
import { COSMETIC_PALETTES, FRAMES, rewardLabel, TITLES } from '../src/data/cosmetics';
import { ITEMS } from '../src/data/items';
import { NPCS, VILLAGER_IDS } from '../src/data/npcs';
import { VILLAGE_IDS, VILLAGES } from '../src/data/places';
import { QUEST_MAP } from '../src/data/quests';
import {
  BOARD_OF,
  BOARD_SPOT,
  BUILD_INFO,
  BUILD_SPOT,
  isVillageBoard,
  ROUTINES,
  routineAt,
  VILLAGE_BUILDS,
  VILLAGE_OF_BOARD,
  VILLAGE_QUESTS,
  VILLAGER_HOME,
  VILLAGER_LINES,
} from '../src/data/villageLife';
import { achievementProgress, checkAchievements, earnedRewards, hasCheck, hasReward, profileSummary, timeline } from '../src/systems/achievements';
import { addItem, countOf } from '../src/systems/inventory';
import { hatch } from '../src/systems/monster';
import { addToSet, bump, counter, emptyProfile, importLegacy, loadProfile, PROFILE_KEY, sanitizeProfile, saveProfile, setSize } from '../src/systems/profile';
import {
  acceptQuest,
  deliverableTo,
  giverName,
  goalOf,
  offersFrom,
  progressText,
  questDef,
  questEvent,
  questTarget,
  questTick,
  turnInQuest,
  villageDaily,
  villageDailyIds,
} from '../src/systems/quests';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession, type Session } from '../src/systems/session';
import { DAY_SECONDS } from '../src/systems/training';

const fresh = (): Session => createSession(hatch('rubro', 4, 'bipede'));
const finish = (s: Session, ...ids: string[]) => {
  for (const id of ids) s.world.quests[id] = { id, state: 'entregue', progress: 1 };
};
const memStore = () => {
  const m = new Map<string, string>();
  return {
    get: (k: string) => m.get(k) ?? null,
    set: (k: string, v: string) => void m.set(k, v),
    remove: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  };
};

describe('phase 22 achievements', () => {
  it('about 80 achievements, unique ids, every one checkable, tiers and categories set', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      expect(hasCheck(a.id), a.id).toBe(true);
      expect(TIER_POINTS[a.tier]).toBeGreaterThan(0);
      expect(a.goal).toBeGreaterThanOrEqual(1);
    }
    expect(ACHIEVEMENTS.some((a) => a.secret)).toBe(true);
    expect(ACHIEVEMENT_MAP.get('platina')!.goal).toBe(ACHIEVEMENTS.length - 1);
  });

  it('rewards point at real cosmetics, and include the rugir and girar emotes', () => {
    for (const a of ACHIEVEMENTS) {
      const r = a.reward;
      if (!r) continue;
      if (r.kind === 'titulo') expect(TITLES[r.id], a.id).toBeTruthy();
      if (r.kind === 'moldura') expect(FRAMES[r.id], a.id).toBeTruthy();
      if (r.kind === 'paleta') expect(COSMETIC_PALETTES[r.id], a.id).toBeTruthy();
      expect(rewardLabel(r)).not.toContain('undefined');
    }
    const emotes = ACHIEVEMENTS.filter((a) => a.reward?.kind === 'emote').map((a) => a.reward!.id);
    expect(emotes.sort()).toEqual(['girar', 'rugir']);
  });

  it('unlock once into the profile, with progress, summary, rewards and timeline', () => {
    const s = fresh();
    const p = emptyProfile();
    const dodges = ACHIEVEMENT_MAP.get('esquivas')!;
    bump(p, 'esquivas', 10);
    expect(achievementProgress(dodges, s, p)).toEqual({ cur: 10, goal: dodges.goal });
    s.kills.rasteiro = 1;
    const first = checkAchievements(s, p, 1000).map((a) => a.id);
    expect(first).toContain('primeiraCaca');
    expect(p.unlocked.primeiraCaca).toEqual({ at: 1000, monster: s.monster.name });
    expect(s.world.achievements).toContain('primeiraCaca');
    expect(checkAchievements(s, p, 2000)).toEqual([]);
    bump(p, 'emotes', 30);
    checkAchievements(s, p, 3000);
    expect(hasReward(p, 'emote', 'girar')).toBe(true);
    expect(earnedRewards(p).some((r) => r.id === 'girar')).toBe(true);
    const sum = profileSummary(p);
    expect(sum.count).toBe(Object.keys(p.unlocked).length);
    expect(sum.points).toBeGreaterThan(0);
    const line = timeline(p);
    expect(line[0].def.id).toBe('primeiraCaca');
    expect(line.at(-1)!.at).toBe(3000);
  });

  it('the profile is shared by saves: legacy ids import once, counters and sets add up', () => {
    const p = emptyProfile();
    expect(importLegacy(p, ['cacador', 'totens', 'cacador'], 'Brasa')).toBe(2);
    expect(importLegacy(p, ['cacador'], 'Outro')).toBe(0);
    expect(p.unlocked.cacador.monster).toBe('Brasa');
    expect(addToSet(p, 'nucleos', 'rubro')).toBe(true);
    expect(addToSet(p, 'nucleos', 'rubro')).toBe(false);
    expect(setSize(p, 'nucleos')).toBe(1);
    bump(p, 'fotos');
    bump(p, 'fotos', 2);
    expect(counter(p, 'fotos')).toBe(3);
    const store = memStore();
    saveProfile(store, p);
    expect(store.get(PROFILE_KEY)).toBeTruthy();
    expect(loadProfile(store)).toEqual(p);
  });

  it('a broken profile becomes a clean one (never throws)', () => {
    expect(sanitizeProfile(null)).toEqual(emptyProfile());
    expect(sanitizeProfile('lixo')).toEqual(emptyProfile());
    const p = sanitizeProfile({
      v: 1,
      unlocked: { cacador: { at: 5, monster: 'X' }, inventada: { at: 1, monster: 'Y' }, ruim: 3 },
      counters: { fotos: 2, mal: 'x', neg: -4 },
      title: 7,
    });
    // Ids from a newer version are kept (they count once that version is back); junk entries are not.
    expect(Object.keys(p.unlocked)).toEqual(['cacador', 'inventada']);
    expect(p.counters.fotos).toBe(2);
    expect(p.counters.mal).toBeUndefined();
    expect(p.title).toBeNull();
    const store = memStore();
    store.set(PROFILE_KEY, '{nada');
    expect(loadProfile(store)).toEqual(emptyProfile());
  });
});

describe('phase 22 village life', () => {
  it('six villagers with homes, routines, lines and day positions inside their village', () => {
    expect(VILLAGER_IDS.length).toBe(6);
    for (const id of VILLAGER_IDS) {
      const v = VILLAGES[VILLAGER_HOME[id]];
      expect(NPCS[id], id).toBeTruthy();
      expect(Math.hypot(NPCS[id].x - v.x, NPCS[id].z - v.z), id).toBeLessThan(v.radius);
      for (const r of ROUTINES[id]) expect(Math.hypot(r.x - v.x, r.z - v.z), `${id} ${r.act}`).toBeLessThan(v.radius);
      for (const act of ['trabalho', 'praca', 'casa'] as const) expect(VILLAGER_LINES[id][act].length).toBeGreaterThan(10);
    }
    for (const [i, id] of VILLAGER_IDS.entries()) expect(VILLAGER_IDS.indexOf(id)).toBe(i);
  });

  it('routines follow the hour and wrap around midnight', () => {
    expect(routineAt('moleiro', 7).act).toBe('trabalho');
    expect(routineAt('moleiro', 19).act).toBe('praca');
    expect(routineAt('moleiro', 23).act).toBe('casa');
    expect(routineAt('moleiro', 3).act).toBe('casa');
    expect(routineAt('bruma', 5).act).toBe('trabalho');
  });

  it('village quest lines: six chained quests per village with a defense, builds and choices', () => {
    // Phase 32: the festa choice opens two branch quests (requiresChoice) on top of the six-quest chain.
    expect(VILLAGE_QUESTS.length).toBe(20);
    expect(VILLAGE_QUESTS.filter((q) => q.requiresChoice).length).toBe(2);
    for (const v of VILLAGE_IDS) {
      const line = VILLAGE_QUESTS.filter((q) => q.village === v && !q.requiresChoice);
      expect(line.length, v).toBe(6);
      expect(
        line.some((q) => q.objective.type === 'defender'),
        v,
      ).toBe(true);
      const builds = line.flatMap((q) => (q.objective.type === 'construir' ? [q.objective.build] : []));
      for (const b of builds) expect(VILLAGE_BUILDS[v], `${v} ${b}`).toContain(b);
      expect(
        line.some((q) => q.choice),
        v,
      ).toBe(true);
      for (const q of line) {
        expect(QUEST_MAP.get(q.id)).toBe(q);
        for (const r of q.requires ?? []) expect(QUEST_MAP.has(r), `${q.id} requires ${r}`).toBe(true);
        if (q.objective.type === 'construir') for (const [it] of q.objective.items) expect(ITEMS[it], `${q.id} ${it}`).toBeTruthy();
        for (const o of q.choice?.options ?? []) for (const [it] of o.rewards.items ?? []) expect(ITEMS[it]).toBeTruthy();
      }
    }
    for (const b of Object.values(VILLAGE_BUILDS).flat()) {
      expect(BUILD_INFO[b], b).toBeTruthy();
      expect(BUILD_SPOT[b], b).toBeTruthy();
    }
  });

  it('village boards: two dailies a day, paid in that village reputation', () => {
    const s = fresh();
    for (const v of VILLAGE_IDS) {
      const board = BOARD_OF[v];
      expect(isVillageBoard(board)).toBe(true);
      expect(VILLAGE_OF_BOARD[board]).toBe(v);
      expect(giverName(board)).toContain(VILLAGES[v].name);
      expect(Math.hypot(BOARD_SPOT[v].x - VILLAGES[v].x, BOARD_SPOT[v].z - VILLAGES[v].z)).toBeLessThan(VILLAGES[v].radius);
      const ids = villageDailyIds(v, 3);
      expect(ids).toEqual([`v:${v}:3:0`, `v:${v}:3:1`]);
      for (const id of ids) {
        const d = questDef(id)!;
        expect(d).toEqual(villageDaily(v, 3, Number(id.at(-1))));
        expect(d.giver).toBe(board);
        expect(d.rewards.rep?.[v]).toBeGreaterThan(0);
      }
      expect(offersFrom(s, board).length).toBe(2);
    }
    expect(questDef('v:lua:3:0')).toBeNull();
  });

  it('a build quest takes the materials and raises the building; the save keeps it', () => {
    const s = fresh();
    finish(s, 'c1_vale', 'v_abelhas', 'v_flores', 'v_defesa');
    expect(acceptQuest(s, 'v_celeiro').ok).toBe(true);
    const d = questDef('v_celeiro')!;
    expect(goalOf(d.objective)).toBe(3);
    expect(questTick(s, 0, 0)).toEqual([]);
    expect(progressText(s, d)).toContain('0/8');
    expect(questTarget(s, 'v_celeiro')?.label).toBe('Celeiro');
    addItem(s.inventory, 'fibra', 8);
    addItem(s.inventory, 'couro', 4);
    addItem(s.inventory, 'pedraFerro', 3);
    expect(questTick(s, 0, 0).map((q) => q.id)).toEqual(['v_celeiro']);
    expect(deliverableTo(s, 'moleiro').map((q) => q.id)).toEqual(['v_celeiro']);
    expect(questTarget(s, 'v_celeiro')?.label).toBe(NPCS.moleiro.name);
    const r = turnInQuest(s, 'v_celeiro', 'moleiro');
    expect(r.ok).toBe(true);
    expect(countOf(s.inventory, 'fibra')).toBe(0);
    expect(s.world.builds.vale).toEqual(['celeiro']);
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)))!;
    expect(back.session.world.builds.vale).toEqual(['celeiro']);
  });

  it('a defense counts waves in its own village only', () => {
    const s = fresh();
    s.monster.level = 6;
    finish(s, 'c1_vale', 'v_abelhas', 'v_flores');
    expect(acceptQuest(s, 'v_defesa').ok).toBe(true);
    expect(questEvent(s, { type: 'wave', village: 'geada' })).toEqual([]);
    questEvent(s, { type: 'wave', village: 'vale' });
    questEvent(s, { type: 'wave', village: 'vale' });
    expect(s.world.quests.v_defesa.progress).toBe(2);
    expect(questEvent(s, { type: 'wave', village: 'vale' }).map((q) => q.id)).toEqual(['v_defesa']);
    expect(turnInQuest(s, 'v_defesa', 'trigal').ok).toBe(true);
    expect(s.world.defended).toEqual(['vale']);
  });

  it('a choice adds the picked reward and is remembered', () => {
    const s = fresh();
    finish(s, 'c1_vale', 'v_abelhas');
    acceptQuest(s, 'v_flores');
    addItem(s.inventory, 'frutaDoce', 6);
    questTick(s, 0, 0);
    const before = s.wallet;
    const r = turnInQuest(s, 'v_flores', 'colmeia', 1);
    expect(r.ok).toBe(true);
    expect(s.world.choices.v_flores).toBe(1);
    expect(countOf(s.inventory, 'erva')).toBeGreaterThanOrEqual(3);
    expect(s.wallet - before).toBe(20);
  });

  it('village dailies expire with the day', () => {
    const s = fresh();
    const [id] = villageDailyIds('geada', 0);
    expect(acceptQuest(s, id).ok).toBe(true);
    s.clock += DAY_SECONDS * 2;
    expect(offersFrom(s, 'quadroGeada').every((o) => o.def.id.startsWith('v:geada:2:'))).toBe(true);
  });
});
