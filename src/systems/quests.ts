/**
 * Living world (phase 11): quests (disponível → ativa → concluída → entregue), the daily board,
 * village reputation, explored map cells, totems and the escort follower. Pure: testable in Node.
 */
import { hashCell } from '../core/rng';
import type { BossId } from '../data/bosses';
import type { ChefeId } from '../data/chefes';
import type { ReacaoId } from '../data/reacoes';
import { RARITY_IDS, type Rarity } from '../data/gear';
import { ITEMS, type ItemId } from '../data/items';
import { FORGE, NPCS, type NpcId } from '../data/npcs';
import { BOARD, BOSS_ARENAS, REP_FRIEND, REP_HERO, REP_MAX, TOTEMS, TOTEM_FIND, VILLAGES, VILLAGE_IDS, type TotemId, type VillageId } from '../data/places';
import { QUEST_MAP, QUESTS, type Objective, type QuestDef, type QuestGiver, type QuestRewards } from '../data/quests';
import { WILD_IDS, WILD_SPECIES, type WildSpeciesId } from '../data/wild';
import type { BiomeId } from '../world/biomes';
import { biomaPai } from '../world/regioes';
import { learnRecipe } from './gear';
import { addItem, countOf, removeItem } from './inventory';
import type { Session } from './session';
import { dayOf, GROUND_IDS, GROUNDS, type GroundId } from './training';
import { BOARD_ITEMS, BOARD_OF, BOARD_SPOT, BUILD_INFO, ESTILO_INFO, isVillageBoard, VILLAGE_BUILDS, VILLAGE_OF_BOARD } from '../data/villageLife';
import { LUGARES_NOVOS } from '../data/missoesV4';
import { PONTOS_POR_CORACAO } from '../data/moradores';
import { RECEITAS, type ReceitaId } from '../data/receitas';
import type { NpcId as NpcIdT } from '../data/npcs';
import { hourOf } from './worldtime';
import { aprenderReceita } from './extrasState';
import { ganharAfinidade } from './afinidade';
import { condicaoOk, registrarFinal } from './historia';

import { t as tr } from '../i18n';
export type QuestStatus = 'ativa' | 'concluida' | 'entregue';

export interface QuestState {
  id: string;
  state: QuestStatus;
  progress: number;
}

export interface WorldLog {
  quests: Record<string, QuestState>;
  tracked: string | null;
  rep: Record<VillageId, number>;
  /** Wild species met (bestiary). */
  seen: WildSpeciesId[];
  /** Explored map cells, a hex bitset of FOG_N × FOG_N. */
  explored: string;
  totems: TotemId[];
  villages: VillageId[];
  achievements: string[];
  stats: { forged: number; mined: number; quests: number; bosses: string[]; elites: number };
  /** Phase 12: victories over each boss (rematches get harder). */
  bossWins: Partial<Record<BossId, number>>;
  /** Bosses beaten whose exclusive mutation is still waiting at the altar. */
  mutations: BossId[];
  /** The follower of an escort quest. */
  escort: { quest: string; x: number; z: number } | null;
  /** Phase 15: Novo Jogo+ cycle (0 = first run) and the Fenda record. */
  ng: number;
  rift: { best: number; runs: number };
  /** Phase 22: what each village has built (its upgrades), villages defended, and dialogue choices made (quest → option). */
  builds: Partial<Record<VillageId, string[]>>;
  defended: VillageId[];
  choices: Record<string, number>;
  /** Day of the last daily gift taken from a village (the Vale barn). */
  gifts: Partial<Record<VillageId, number>>;
  /** Phase 32: the style an obra took from a quest choice ("aldeia:obra" → estilo). */
  estilos: Record<string, string>;
  /** Fase 32 (§14): vitórias sobre cada chefe novo (Brumagoa, Altaneiro, Grilhão, Lumiara). */
  chefes: Partial<Record<ChefeId, number>>;
  /** Fase 32 (§14): reações entre elementos já descobertas (para o diário). */
  reacoes: ReacaoId[];
}

// ---------- Exploration (fog of war) ----------

/** Half of the map (fase 31: 1024 m). */
export const WORLD_HALF = 512;
export const FOG_CELL = 16;
export const FOG_N = (WORLD_HALF * 2) / FOG_CELL;
export const REVEAL_RADIUS = 34;
const FOG_HEX = Math.ceil((FOG_N * FOG_N) / 4);
/** Grid of the v3 map (480 m, cells of 12 m): its saves keep the same bits, moved to the new grid. */
const LEGACY_HALF = 240;
const LEGACY_CELL = 12;
const LEGACY_N = (LEGACY_HALF * 2) / LEGACY_CELL;
const LEGACY_HEX = Math.ceil((LEGACY_N * LEGACY_N) / 4);

export const emptyWorldLog = (): WorldLog => ({
  quests: {},
  tracked: null,
  rep: { vale: 0, geada: 0, oasis: 0 },
  seen: [],
  explored: '0'.repeat(FOG_HEX),
  totems: ['clareira'],
  villages: [],
  achievements: [],
  stats: { forged: 0, mined: 0, quests: 0, bosses: [], elites: 0 },
  bossWins: {},
  mutations: [],
  escort: null,
  ng: 0,
  rift: { best: 0, runs: 0 },
  builds: {},
  defended: [],
  choices: {},
  gifts: {},
  estilos: {},
  chefes: {},
  reacoes: [],
});

export const fogIndex = (x: number, z: number): number => {
  const cx = Math.max(0, Math.min(FOG_N - 1, Math.floor((x + WORLD_HALF) / FOG_CELL)));
  const cz = Math.max(0, Math.min(FOG_N - 1, Math.floor((z + WORLD_HALF) / FOG_CELL)));
  return cz * FOG_N + cx;
};

export function isExplored(w: WorldLog, i: number): boolean {
  const nib = parseInt(w.explored[i >> 2] ?? '0', 16);
  return ((nib >> (i & 3)) & 1) === 1;
}

/** Marks the cells around a point. Returns how many were new. */
export function revealAround(w: WorldLog, x: number, z: number, radius = REVEAL_RADIUS): number {
  const chars = w.explored.split('');
  let added = 0;
  const r = Math.ceil(radius / FOG_CELL);
  const c0 = Math.floor((x + WORLD_HALF) / FOG_CELL);
  const r0 = Math.floor((z + WORLD_HALF) / FOG_CELL);
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      const cx = c0 + dx;
      const cz = r0 + dz;
      if (cx < 0 || cz < 0 || cx >= FOG_N || cz >= FOG_N) continue;
      const mx = (cx + 0.5) * FOG_CELL - WORLD_HALF;
      const mz = (cz + 0.5) * FOG_CELL - WORLD_HALF;
      if (Math.hypot(mx - x, mz - z) > radius + FOG_CELL * 0.5) continue;
      const i = cz * FOG_N + cx;
      const nib = parseInt(chars[i >> 2], 16);
      const bit = 1 << (i & 3);
      if (nib & bit) continue;
      chars[i >> 2] = (nib | bit).toString(16);
      added++;
    }
  }
  if (added) w.explored = chars.join('');
  return added;
}

/**
 * The explored bitset of a save, in the grid of this version. Saves from v3 (40 × 40 cells of 12 m)
 * are moved cell by cell: a new cell is explored when its centre was in an explored v3 cell.
 * Anything with another length is read as nothing explored.
 */
export function exploredFromSave(hex: string): string {
  if (hex.length === FOG_HEX && /^[0-9a-f]+$/.test(hex)) return hex;
  if (hex.length !== LEGACY_HEX || !/^[0-9a-f]+$/.test(hex)) return '0'.repeat(FOG_HEX);
  const bit = (h: string, i: number) => ((parseInt(h[i >> 2], 16) >> (i & 3)) & 1) === 1;
  const nibbles = new Array<number>(FOG_HEX).fill(0);
  for (let cz = 0; cz < FOG_N; cz++) {
    for (let cx = 0; cx < FOG_N; cx++) {
      const mx = (cx + 0.5) * FOG_CELL - WORLD_HALF;
      const mz = (cz + 0.5) * FOG_CELL - WORLD_HALF;
      const ox = Math.floor((mx + LEGACY_HALF) / LEGACY_CELL);
      const oz = Math.floor((mz + LEGACY_HALF) / LEGACY_CELL);
      if (ox < 0 || oz < 0 || ox >= LEGACY_N || oz >= LEGACY_N) continue;
      if (!bit(hex, oz * LEGACY_N + ox)) continue;
      const i = cz * FOG_N + cx;
      nibbles[i >> 2] |= 1 << (i & 3);
    }
  }
  return nibbles.map((v) => v.toString(16)).join('');
}

export function exploredShare(w: WorldLog): number {
  let n = 0;
  for (const ch of w.explored) {
    const v = parseInt(ch, 16);
    n += (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1) + ((v >> 3) & 1);
  }
  return n / (FOG_N * FOG_N);
}

/** Totems and villages found near a point. */
export function discover(w: WorldLog, x: number, z: number): { totems: TotemId[]; villages: VillageId[] } {
  const totems: TotemId[] = [];
  const villages: VillageId[] = [];
  for (const t of Object.values(TOTEMS)) {
    if (!w.totems.includes(t.id) && Math.hypot(t.x - x, t.z - z) < TOTEM_FIND) {
      w.totems.push(t.id);
      totems.push(t.id);
    }
  }
  for (const v of Object.values(VILLAGES)) {
    if (!w.villages.includes(v.id) && Math.hypot(v.x - x, v.z - z) < v.radius) {
      w.villages.push(v.id);
      villages.push(v.id);
    }
  }
  return { totems, villages };
}

// ---------- Reputation ----------

export function addRep(s: Session, village: VillageId, amount: number): string[] {
  const w = s.world;
  const before = w.rep[village];
  const after = Math.max(0, Math.min(REP_MAX, before + amount));
  w.rep[village] = after;
  const out: string[] = [];
  const v = VILLAGES[village];
  if (before < REP_FRIEND && after >= REP_FRIEND && learnRecipe(s.gear, v.gift))
    out.push(tr('sistemas.quests.addRep.te_considera_amigo_novo', { nome: v.name }));
  if (before < REP_HERO && after >= REP_HERO) {
    s.monster.skills.bonus += 1;
    out.push(tr('sistemas.quests.addRep.te_chama_heroi_1', { nome: v.name }));
  }
  return out;
}

/** Phase 32: the style a village's build took from a quest choice (null = the plain build). */
export const obraEstilo = (w: WorldLog, village: VillageId, build: string): string | null => w.estilos[`${village}:${build}`] ?? null;

// ---------- Daily board ----------

const DAILY_PER_DAY = 3;

/** Three quests per in-game day, the same for everyone on that day. */
export function dailyQuest(day: number, k: number): QuestDef {
  const h = hashCell(day, k, 0xda11);
  const id = `d:${day}:${k}`;
  const base = {
    id,
    kind: 'diaria' as const,
    giver: 'quadro' as const,
    intro: tr('sistemas.quests.dailyQuest.pedido_quadro_avisos_clareira'),
    done: tr('sistemas.quests.dailyQuest.pedido_cumprido_quadro_agradece'),
  };
  if (k === 0) {
    const species = WILD_IDS[h % WILD_IDS.length];
    const n = 4 + (h % 4);
    return {
      ...base,
      title: tr('sistemas.quests.dailyQuest.caca', { nome: WILD_SPECIES[species].name }),
      summary: tr('sistemas.quests.dailyQuest.derrote_s', { n, nome: WILD_SPECIES[species].name }),
      objective: { type: 'cacar', species, count: n },
      rewards: { xp: 40, brilhos: 45, rep: { [VILLAGE_IDS[h % 3]]: 5 } },
    };
  }
  if (k === 1) {
    if (h % 2)
      return {
        ...base,
        title: tr('sistemas.quests.dailyQuest.minerio_forja'),
        summary: tr('sistemas.quests.dailyQuest.minere_3_veios'),
        objective: { type: 'minerar', count: 3 },
        rewards: { xp: 30, brilhos: 40, rep: { vale: 3 } },
      };
    const item: ItemId = h % 4 < 2 ? 'fibra' : 'couro';
    return {
      ...base,
      title: tr('sistemas.quests.dailyQuest.entrega', { nome: ITEMS[item].name }),
      summary: tr('sistemas.quests.dailyQuest.deixe_5_quadro', { nome: ITEMS[item].name }),
      objective: { type: 'entregar', item, count: 5 },
      rewards: { xp: 30, brilhos: 55 },
    };
  }
  const ground = GROUND_IDS[h % GROUND_IDS.length];
  return {
    ...base,
    title: tr('sistemas.quests.dailyQuest.treino', { nome: GROUNDS[ground].name }),
    summary: tr('sistemas.quests.dailyQuest.ganhe_medalha', { nome: GROUNDS[ground].name }),
    objective: { type: 'treinar', ground, medal: 1 },
    rewards: { xp: 35, brilhos: 35 },
  };
}

export const dailyIds = (day: number): string[] => Array.from({ length: DAILY_PER_DAY }, (_, k) => `d:${day}:${k}`);

/** Phase 22: each village board has a hunt and a delivery a day, paid in that village's reputation. */
export function villageDaily(v: VillageId, day: number, k: number): QuestDef {
  const h = hashCell(day, k, 0x7a11 + VILLAGE_IDS.indexOf(v) * 97);
  const id = `v:${v}:${day}:${k}`;
  const name = VILLAGES[v].name;
  const base = {
    id,
    kind: 'diaria' as const,
    giver: BOARD_OF[v],
    village: v,
    intro: tr('sistemas.quests.villageDaily.pedido_quadro', { name }),
    done: tr('sistemas.quests.villageDaily.pedido_cumprido_agradece', { name }),
  };
  if (k === 0) {
    const species = WILD_IDS.find((w) => WILD_SPECIES[w].biome === VILLAGES[v].biome) ?? 'rasteiro';
    const n = 3 + (h % 3);
    return {
      ...base,
      title: tr('sistemas.quests.villageDaily.ronda', { nome: WILD_SPECIES[species].name }),
      summary: tr('sistemas.quests.villageDaily.espante_s_perto', { n, nome: WILD_SPECIES[species].name, name }),
      objective: { type: 'cacar', species, count: n },
      rewards: { xp: 40, brilhos: 35, rep: { [v]: 6 } },
    };
  }
  const items = BOARD_ITEMS[v];
  const item = items[h % items.length];
  const n = 3 + (h % 3);
  return {
    ...base,
    title: tr('sistemas.quests.villageDaily.encomenda', { nome: ITEMS[item].name }),
    summary: tr('sistemas.quests.villageDaily.deixe_quadro', { n, nome: ITEMS[item].name, name }),
    objective: { type: 'entregar', item, count: n },
    rewards: { xp: 30, brilhos: 45, rep: { [v]: 5 } },
  };
}

export const villageDailyIds = (v: VillageId, day: number): string[] => [0, 1].map((k) => `v:${v}:${day}:${k}`);

export function questDef(id: string): QuestDef | null {
  const fixed = QUEST_MAP.get(id);
  if (fixed) return fixed;
  const m = /^d:(\d+):(\d)$/.exec(id);
  if (m) return dailyQuest(Number(m[1]), Number(m[2]));
  const v = /^v:(vale|geada|oasis):(\d+):([01])$/.exec(id);
  return v ? villageDaily(v[1] as VillageId, Number(v[2]), Number(v[3])) : null;
}

/** Old dailies (not turned in) expire on a new day. */
export function expireDailies(s: Session): void {
  const today = dayOf(s.clock);
  for (const id of Object.keys(s.world.quests)) {
    const m = /^(?:d|v:\w+):(\d+):/.exec(id);
    if (m && Number(m[1]) < today) {
      delete s.world.quests[id];
      if (s.world.tracked === id) s.world.tracked = null;
    }
  }
}

// ---------- Availability ----------

export const turnInOf = (d: QuestDef): QuestGiver => d.turnIn ?? d.giver;

export function questBlock(s: Session, d: QuestDef): string | null {
  if (s.world.quests[d.id]) return tr('sistemas.quests.questBlock.ja_aceita');
  for (const r of d.requires ?? []) if (s.world.quests[r]?.state !== 'entregue') return tr('sistemas.quests.questBlock.ainda_nao');
  // Phase 32: a branch opens only after the choice it belongs to (the other branch stays closed).
  for (const c of d.requiresChoice ?? []) if (s.world.choices[c.quest] !== c.option) return tr('sistemas.quests.questBlock.depende_outra_escolha');
  if (d.minLevel && s.monster.level < d.minLevel) return tr('sistemas.quests.questBlock.partir_nivel', { minLevel: d.minLevel });
  if (d.minRep && s.world.rep[d.minRep[0]] < d.minRep[1]) return tr('sistemas.quests.questBlock.precisa_mais_reputacao', { nome: VILLAGES[d.minRep[0]].name });
  // Fase 37: the place of a new-biome quest must exist, and a personal request needs hearts with its giver.
  if (d.objective.type === 'lugarNovo' && !LUGARES_NOVOS[d.objective.lugar]) return tr('sistemas.quests.questBlock.lugar_ainda_nao_descoberto');
  if (d.minAfinidade && (d.giver === 'quadro' || isVillageBoard(d.giver) || coracoesCom(s, d.giver) < d.minAfinidade))
    return tr('sistemas.quests.questBlock.coracoes_afinidade', { minAfinidade: d.minAfinidade });
  return null;
}

/** Quests this giver can offer now (and the ones waiting only on level, to show as a hint). */
export function offersFrom(s: Session, giver: QuestGiver): Array<{ def: QuestDef; block: string | null }> {
  const pool =
    giver === 'quadro'
      ? dailyIds(dayOf(s.clock)).map((id) => questDef(id)!)
      : isVillageBoard(giver)
        ? villageDailyIds(VILLAGE_OF_BOARD[giver], dayOf(s.clock)).map((id) => questDef(id)!)
        : QUESTS.filter((d) => d.giver === giver);
  return pool.map((def) => ({ def, block: questBlock(s, def) })).filter(({ block }) => block === null || /nível|reputação|corações/.test(block));
}

export function deliverableTo(s: Session, giver: QuestGiver): QuestDef[] {
  return Object.values(s.world.quests)
    .filter((q) => q.state !== 'entregue')
    .map((q) => questDef(q.id))
    .filter((d): d is QuestDef => !!d && turnInOf(d) === giver)
    .filter((d) => s.world.quests[d.id].state === 'concluida');
}

export const activeQuests = (s: Session): Array<{ def: QuestDef; st: QuestState }> =>
  Object.values(s.world.quests)
    .filter((q) => q.state !== 'entregue')
    .map((st) => ({ def: questDef(st.id)!, st }))
    .filter((x) => !!x.def);

// ---------- Progress ----------

/** Fase 37: hearts of affinity (0 to 5) with a villager. */
export const coracoesCom = (s: Session, npc: NpcIdT): number => Math.floor((s.extras.afinidade[npc]?.pontos ?? 0) / PONTOS_POR_CORACAO);

/** Fase 37: an hour of the day inside a window (wraps around midnight when de > ate). */
export const horaNaJanela = (h: number, de: number, ate: number): boolean => (de <= ate ? h >= de && h < ate : h >= de || h < ate);

export const goalOf = (o: Objective): number =>
  'count' in o ? o.count : o.type === 'nivel' ? o.level : o.type === 'defender' ? o.waves : o.type === 'construir' ? o.items.length : 1;

export function progressText(s: Session, d: QuestDef): string {
  const st = s.world.quests[d.id];
  const o = d.objective;
  const p = st?.progress ?? 0;
  if (st?.state === 'concluida') return tr('sistemas.quests.progressText.pronto_volte', { giverName: giverName(turnInOf(d)) });
  switch (o.type) {
    case 'cacar':
    case 'minerar':
    case 'forjar':
    case 'coletar':
    case 'entregar':
      return `${d.summary.replace(/\.$/, '')} (${Math.min(p, o.count)}/${o.count})`;
    case 'nivel':
      return tr('sistemas.quests.progressText.nivel', { level: s.monster.level, level2: o.level });
    case 'escoltar':
      return s.world.escort ? tr('sistemas.quests.progressText.leve_ele_segue_voce', { who: o.who }) : d.summary;
    case 'cozinhar':
    case 'ajudar':
    case 'lore':
      return `${d.summary.replace(/\.$/, '')} (${Math.min(p, o.count)}/${o.count})`;
    case 'vigiar':
      return tr('sistemas.quests.progressText.h_h', { oLabel: o.label, de: o.de, ate: o.ate });
    case 'lugarNovo':
      return LUGARES_NOVOS[o.lugar] ? `${d.summary} (${LUGARES_NOVOS[o.lugar]!.label})` : d.summary;
    case 'defender':
      return tr('sistemas.quests.progressText.defenda_onda', {
        nome: VILLAGES[o.village].name,
        n: Math.min(p + 1, o.waves),
        waves: o.waves,
        valor: p ? tr('sistemas.quests.progressText.vencida', { n: p }) : '',
      });
    case 'construir':
      return `${BUILD_INFO[o.build]?.name ?? tr('sistemas.quests.progressText.obra')}: ${o.items.map(([it, n]) => `${Math.min(countOf(s.inventory, it), n)}/${n} ${ITEMS[it].name}`).join(', ')}`;
    default:
      return d.summary;
  }
}

export const giverName = (g: QuestGiver): string =>
  g === 'quadro'
    ? tr('sistemas.quests.giverName.quadro_avisos')
    : isVillageBoard(g)
      ? tr('sistemas.quests.giverName.quadro', { nome: VILLAGES[VILLAGE_OF_BOARD[g]].name })
      : NPCS[g].name;

export type QuestEvent =
  | { type: 'kill'; species: WildSpeciesId; level: number; biome: BiomeId }
  | { type: 'mine' }
  | { type: 'forge'; rarity: Rarity }
  | { type: 'train'; ground: GroundId; medal: number }
  | { type: 'talk'; npc: NpcId }
  | { type: 'boss'; boss: string }
  | { type: 'totem'; totem: TotemId }
  | { type: 'wave'; village: VillageId }
  /** Fase 36: something cooked. */
  | { type: 'cook'; receita: ReceitaId }
  /** Fase 36: a wild in need was helped. */
  | { type: 'help'; species: WildSpeciesId }
  /** Fase 37: a Fenda run ended. */
  | { type: 'rift'; tier: number; won: boolean };

function matches(o: Objective, ev: QuestEvent): boolean {
  switch (o.type) {
    case 'cacar':
      return ev.type === 'kill' && (!o.species || o.species === ev.species) && (!o.biome || o.biome === ev.biome) && ev.level >= (o.minLevel ?? 0);
    case 'minerar':
      return ev.type === 'mine';
    case 'forjar':
      return ev.type === 'forge' && RARITY_IDS.indexOf(ev.rarity) >= RARITY_IDS.indexOf(o.minRarity ?? 'comum');
    case 'treinar':
      return ev.type === 'train' && ev.medal >= o.medal && (!o.ground || o.ground === ev.ground);
    case 'falar':
      return ev.type === 'talk' && ev.npc === o.npc;
    case 'chefe':
      return ev.type === 'boss' && ev.boss === o.boss;
    case 'totem':
      return ev.type === 'totem' && ev.totem === o.totem;
    case 'defender':
      return ev.type === 'wave' && ev.village === o.village;
    case 'cozinhar':
      return ev.type === 'cook' && (!o.receita || o.receita === ev.receita);
    case 'ajudar':
      return ev.type === 'help' && (!o.species || o.species === ev.species);
    case 'fenda':
      return ev.type === 'rift' && ev.won && ev.tier >= o.tier;
    default:
      return false;
  }
}

/** Feeds an event to every active quest. Returns the ones it completed. */
export function questEvent(s: Session, ev: QuestEvent): QuestDef[] {
  if (ev.type === 'forge') s.world.stats.forged++;
  if (ev.type === 'mine') s.world.stats.mined++;
  if (ev.type === 'boss' && !s.world.stats.bosses.includes(ev.boss)) s.world.stats.bosses.push(ev.boss);
  const done: QuestDef[] = [];
  for (const { def, st } of activeQuests(s)) {
    if (st.state !== 'ativa' || !matches(def.objective, ev)) continue;
    st.progress++;
    if (st.progress >= goalOf(def.objective)) {
      st.state = 'concluida';
      done.push(def);
    }
  }
  return done;
}

/** State-based objectives (bag, level, places, escort). Cheap; run a few times a second. */
export function questTick(s: Session, px: number, pz: number): QuestDef[] {
  const done: QuestDef[] = [];
  for (const { def, st } of activeQuests(s)) {
    const o = def.objective;
    let ok = false;
    switch (o.type) {
      case 'coletar':
      case 'entregar':
        st.progress = countOf(s.inventory, o.item);
        ok = st.progress >= o.count;
        // Items can leave the bag again: a ready delivery goes back to active.
        if (!ok && st.state === 'concluida') st.state = 'ativa';
        break;
      case 'construir':
        st.progress = o.items.filter(([it, n]) => countOf(s.inventory, it) >= n).length;
        ok = st.progress >= o.items.length;
        if (!ok && st.state === 'concluida') st.state = 'ativa';
        break;
      case 'nivel':
        st.progress = s.monster.level;
        ok = s.monster.level >= o.level;
        break;
      case 'explorar':
        ok = st.progress > 0 || Math.hypot(px - o.x, pz - o.z) < o.radius;
        if (ok) st.progress = 1;
        break;
      case 'totem':
        ok = s.world.totems.includes(o.totem);
        if (ok) st.progress = 1;
        break;
      case 'lore':
        st.progress = s.extras.lore.length;
        ok = st.progress >= o.count;
        break;
      case 'vigiar':
        ok = st.progress > 0 || (Math.hypot(px - o.x, pz - o.z) < o.radius && horaNaJanela(hourOf(s.clock), o.de, o.ate));
        if (ok) st.progress = 1;
        break;
      case 'companheiro':
        ok = st.progress > 0 || !!s.extras.companheiro;
        if (ok) st.progress = 1;
        break;
      case 'lugarNovo': {
        const l = LUGARES_NOVOS[o.lugar];
        ok = st.progress > 0 || (!!l && Math.hypot(px - l.x, pz - l.z) < o.radius);
        if (ok) st.progress = 1;
        break;
      }
      case 'escoltar': {
        const e = s.world.escort;
        const dest = o.to === 'clareira' ? { x: NPCS.mercador.x, z: NPCS.mercador.z, r: 9 } : { x: VILLAGES[o.to].x, z: VILLAGES[o.to].z, r: 12 };
        ok = st.progress > 0 || (!!e && e.quest === def.id && Math.hypot(e.x - dest.x, e.z - dest.z) < dest.r);
        if (ok) {
          st.progress = 1;
          if (e?.quest === def.id) s.world.escort = null;
        }
        break;
      }
      default:
        continue;
    }
    if (ok && st.state === 'ativa') {
      st.state = 'concluida';
      done.push(def);
    }
  }
  return done;
}

// ---------- Accept / turn in ----------

export function acceptQuest(s: Session, id: string): { ok: boolean; message: string } {
  const d = questDef(id);
  if (!d) return { ok: false, message: tr('sistemas.quests.acceptQuest.missao_desconhecida') };
  const block = questBlock(s, d);
  if (block) return { ok: false, message: block };
  s.world.quests[id] = { id, state: 'ativa', progress: 0 };
  if (d.objective.type === 'escoltar') s.world.escort = { quest: id, x: d.objective.fromX, z: d.objective.fromZ };
  if (!s.world.tracked || s.world.quests[s.world.tracked]?.state === 'entregue') s.world.tracked = id;
  return { ok: true, message: tr('sistemas.quests.acceptQuest.missao_aceita', { dTitle: d.title }) };
}

export function abandonQuest(s: Session, id: string): boolean {
  const st = s.world.quests[id];
  if (!st || st.state === 'entregue') return false;
  delete s.world.quests[id];
  if (s.world.escort?.quest === id) s.world.escort = null;
  if (s.world.tracked === id) s.world.tracked = nextTracked(s);
  return true;
}

function nextTracked(s: Session): string | null {
  const open = activeQuests(s);
  return (open.find((x) => x.def.kind === 'campanha') ?? open[0])?.def.id ?? null;
}

export interface TurnInResult {
  ok: boolean;
  message: string;
  rewards?: QuestRewards;
  xp?: number;
  notes?: string[];
}

/** Hands a finished quest to whoever takes it. XP is returned for the game's level-up path. */
/** `pick`: the option chosen in the quest's choice, if it has one (the first by default). */
export function turnInQuest(s: Session, id: string, at: QuestGiver, pick = 0): TurnInResult {
  const d = questDef(id);
  const st = s.world.quests[id];
  if (!d || !st) return { ok: false, message: tr('sistemas.quests.turnInQuest.missao_desconhecida') };
  if (turnInOf(d) !== at) return { ok: false, message: tr('sistemas.quests.turnInQuest.entregue', { giverName: giverName(turnInOf(d)) }) };
  if (st.state !== 'concluida') return { ok: false, message: tr('sistemas.quests.turnInQuest.ainda_nao_esta_pronta') };
  const o = d.objective;
  if (o.type === 'entregar') {
    if (countOf(s.inventory, o.item) < o.count)
      return { ok: false, message: tr('sistemas.quests.turnInQuest.faltam', { valor: o.count - countOf(s.inventory, o.item), nome: ITEMS[o.item].name }) };
    removeItem(s.inventory, o.item, o.count);
  }
  if (o.type === 'construir') {
    const missing = o.items.find(([it, n]) => countOf(s.inventory, it) < n);
    if (missing)
      return {
        ok: false,
        message: tr('sistemas.quests.turnInQuest.faltam', { valor: missing[1] - countOf(s.inventory, missing[0]), nome: ITEMS[missing[0]].name }),
      };
    for (const [it, n] of o.items) removeItem(s.inventory, it, n);
  }
  const chosen = d.choice ? d.choice.options[Math.max(0, Math.min(d.choice.options.length - 1, pick))] : null;
  // Fase 37: an option whose condition does not hold cannot be picked (the screen shows it greyed out).
  if (chosen && !condicaoOk(s, chosen.cond)) return { ok: false, message: tr('sistemas.quests.turnInQuest.essa_escolha_nao_esta') };
  const r = chosen ? mergeRewards(d.rewards, chosen.rewards) : d.rewards;
  if (d.choice) s.world.choices[d.id] = d.choice.options.indexOf(chosen!);
  const scale = d.kind === 'diaria' ? 1 + s.monster.level * 0.12 : 1;
  const xp = Math.round(r.xp * scale);
  const brilhos = Math.round(r.brilhos * scale);
  s.wallet += brilhos;
  const notes: string[] = [];
  for (const [item, qty] of r.items ?? []) {
    const n = addItem(s.inventory, item, qty);
    if (n) notes.push(`${n}× ${ITEMS[item].name}`);
  }
  if (r.skillPoints) {
    s.monster.skills.bonus += r.skillPoints;
    notes.push(tr('sistemas.quests.turnInQuest.ponto_habilidade', { n: r.skillPoints }));
  }
  if (r.recipe && learnRecipe(s.gear, r.recipe)) notes.push(tr('sistemas.quests.turnInQuest.novo_molde'));
  // Fase 36/37: a cooking recipe and affinity with villagers.
  if (r.receita && aprenderReceita(s.extras, r.receita)) notes.push(`receita: ${RECEITAS[r.receita].nome}`);
  for (const [npc, n] of Object.entries(r.afinidade ?? {}) as Array<[NpcIdT, number]>) {
    const mud = ganharAfinidade(s, npc, n);
    notes.push(tr('sistemas.quests.turnInQuest.afinidade', { n, nome: NPCS[npc].name }), ...mud.notas);
  }
  for (const [v, n] of Object.entries(r.rep ?? {}) as Array<[VillageId, number]>) {
    notes.push(tr('sistemas.quests.turnInQuest.reputacao', { valor: n > 0 ? '+' : '', n, nome: VILLAGES[v].name }));
    notes.push(...addRep(s, v, n));
  }
  if (o.type === 'construir') {
    const list = (s.world.builds[o.village] ??= []);
    if (!list.includes(o.build) && VILLAGE_BUILDS[o.village].includes(o.build)) list.push(o.build);
    notes.push(
      tr('sistemas.quests.turnInQuest.pronto', { valor: BUILD_INFO[o.build]?.name ?? tr('sistemas.quests.turnInQuest.obra'), nome: VILLAGES[o.village].name }),
    );
  }
  // Phase 32: the option decides the style of a build that stands in its village now.
  const ob = chosen?.obra;
  if (ob && ESTILO_INFO[ob.estilo] && VILLAGE_BUILDS[ob.village].includes(ob.build) && s.world.builds[ob.village]?.includes(ob.build)) {
    s.world.estilos[`${ob.village}:${ob.build}`] = ob.estilo;
    notes.push(
      tr('sistemas.quests.turnInQuest.estilo', {
        valor: BUILD_INFO[ob.build]?.name ?? tr('sistemas.quests.turnInQuest.obra'),
        nome: ESTILO_INFO[ob.estilo].name,
        nome2: VILLAGES[ob.village].name,
      }),
    );
  }
  if (o.type === 'defender' && !s.world.defended.includes(o.village)) s.world.defended.push(o.village);
  // Fase 37: the last choice of the campaign is the ending; it stays in the save.
  if (chosen?.final) registrarFinal(s, chosen.final);
  st.state = 'entregue';
  s.world.stats.quests++;
  if (s.world.tracked === id) s.world.tracked = nextTracked(s);
  return { ok: true, message: d.done, rewards: { ...r, xp, brilhos }, xp, notes };
}

function mergeRewards(a: QuestRewards, b: QuestRewards): QuestRewards {
  const rep: Partial<Record<VillageId, number>> = { ...(a.rep ?? {}) };
  for (const [v, n] of Object.entries(b.rep ?? {}) as Array<[VillageId, number]>) rep[v] = (rep[v] ?? 0) + n;
  const afinidade: Partial<Record<NpcIdT, number>> = { ...(a.afinidade ?? {}) };
  for (const [v, n] of Object.entries(b.afinidade ?? {}) as Array<[NpcIdT, number]>) afinidade[v] = (afinidade[v] ?? 0) + n;
  return {
    xp: a.xp + b.xp,
    brilhos: a.brilhos + b.brilhos,
    items: [...(a.items ?? []), ...(b.items ?? [])],
    skillPoints: (a.skillPoints ?? 0) + (b.skillPoints ?? 0) || undefined,
    rep: Object.keys(rep).length ? rep : undefined,
    recipe: a.recipe ?? b.recipe,
    afinidade: Object.keys(afinidade).length ? afinidade : undefined,
    receita: a.receita ?? b.receita,
  };
}

// ---------- Where to go ----------

const BIOME_POINT: Record<BiomeId, { x: number; z: number }> = {
  verdejante: { x: -45, z: 30 },
  gelido: { x: 0, z: -125 },
  brasa: { x: 0, z: 100 },
};

const giverPos = (g: QuestGiver) => (g === 'quadro' ? BOARD : isVillageBoard(g) ? BOARD_SPOT[VILLAGE_OF_BOARD[g]] : { x: NPCS[g].x, z: NPCS[g].z });

/** Point the tracker and the compass aim at. */
export function questTarget(s: Session, id: string): { x: number; z: number; label: string } | null {
  const d = questDef(id);
  const st = s.world.quests[id];
  if (!d || !st || st.state === 'entregue') return null;
  if (st.state === 'concluida') return { ...giverPos(turnInOf(d)), label: giverName(turnInOf(d)) };
  const o = d.objective;
  switch (o.type) {
    case 'cacar': {
      const biome = o.biome ?? (o.species ? WILD_SPECIES[o.species].biome : 'verdejante');
      return { ...BIOME_POINT[biomaPai(biome)], label: o.species ? WILD_SPECIES[o.species].name : tr('sistemas.quests.questTarget.caca') };
    }
    case 'coletar':
    case 'entregar':
      return { ...giverPos(turnInOf(d)), label: ITEMS[o.item].name };
    case 'escoltar': {
      const e = s.world.escort;
      if (e && e.quest === id) {
        const dest = o.to === 'clareira' ? { x: NPCS.mercador.x, z: NPCS.mercador.z } : VILLAGES[o.to];
        return { x: dest.x, z: dest.z, label: o.to === 'clareira' ? tr('sistemas.quests.questTarget.clareira') : VILLAGES[o.to].name };
      }
      return { x: o.fromX, z: o.fromZ, label: o.who };
    }
    case 'explorar':
      return { x: o.x, z: o.z, label: o.label };
    case 'totem':
      return { x: TOTEMS[o.totem].x, z: TOTEMS[o.totem].z, label: TOTEMS[o.totem].name };
    case 'treinar': {
      const g = GROUNDS[o.ground ?? 'forca'];
      return { x: g.x, z: g.z, label: o.ground ? g.name : tr('sistemas.quests.questTarget.campos_treino') };
    }
    case 'forjar':
      return { ...FORGE, label: tr('sistemas.quests.questTarget.forja') };
    case 'minerar':
      return { x: -12, z: -14, label: tr('sistemas.quests.questTarget.veio') };
    case 'falar':
      return { ...giverPos(o.npc), label: NPCS[o.npc].name };
    case 'chefe': {
      const a = BOSS_ARENAS[o.boss];
      return a ? { x: a.x, z: a.z, label: a.name } : null;
    }
    case 'nivel':
      return null;
    case 'defender':
      return { x: VILLAGES[o.village].x, z: VILLAGES[o.village].z, label: VILLAGES[o.village].name };
    case 'construir':
      return { ...giverPos(turnInOf(d)), label: BUILD_INFO[o.build]?.name ?? tr('sistemas.quests.questTarget.obra') };
    case 'cozinhar':
      return o.receita && RECEITAS[o.receita].estacao === 'caldeirao'
        ? { x: 10, z: -9.5, label: tr('sistemas.quests.questTarget.caldeirao') }
        : { x: 0, z: -9, label: tr('sistemas.quests.questTarget.fogueira') };
    case 'ajudar':
      return {
        ...BIOME_POINT[biomaPai(o.species ? WILD_SPECIES[o.species].biome : 'verdejante')],
        label: tr('sistemas.quests.questTarget.selvagem_precisando_ajuda'),
      };
    case 'lore':
      return { ...giverPos(turnInOf(d)), label: tr('sistemas.quests.questTarget.diario_lore') };
    case 'vigiar':
      return { x: o.x, z: o.z, label: o.label };
    case 'companheiro':
      return { ...giverPos(turnInOf(d)), label: tr('sistemas.quests.questTarget.companheiro') };
    case 'fenda':
      return { x: -38, z: 34, label: tr('sistemas.quests.questTarget.fenda') };
    case 'lugarNovo': {
      const l = LUGARES_NOVOS[o.lugar];
      return l ? { x: l.x, z: l.z, label: l.label } : { ...giverPos(turnInOf(d)), label: tr('sistemas.quests.questTarget.lugar_ainda_nao_descoberto') };
    }
  }
}

/** Escort follower: walks after the player, waits when left far behind. */
export const ESCORT_SPEED = 5.2;
export const ESCORT_WAIT = 30;
export function stepEscort(s: Session, px: number, pz: number, dt: number): 'segue' | 'espera' | null {
  const e = s.world.escort;
  if (!e) return null;
  const d = Math.hypot(px - e.x, pz - e.z);
  if (d > ESCORT_WAIT) return 'espera';
  if (d > 2.6) {
    const step = Math.min(d - 2.4, ESCORT_SPEED * dt);
    e.x += ((px - e.x) / d) * step;
    e.z += ((pz - e.z) / d) * step;
  }
  return 'segue';
}
