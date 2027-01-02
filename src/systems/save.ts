import { isBaseId, isPartId, LEGACY_BASE, PART_SLOTS, PARTS, type BodyParts, type PartGene } from '../data/body';
import { defaultParts } from './body';
import { clamp } from '../core/math';
import type { KeyValueStore } from '../core/storage';
import { CORE_IDS, type CoreId } from '../data/cores';
import { ELEMENT_IDS, STAT_IDS, type Affinity, type ElementId, type Stats } from '../data/elements';
import { BUFF_LABEL, isItemId, ITEMS, type BuffId } from '../data/items';
import { LINEAGE_IDS, type LineageId } from '../data/lineages';
import { isSpeciesId, SPECIES, type SpeciesId } from '../data/species';
import { WILD_IDS, type WildSpeciesId } from '../data/wild';
import { BIOMES, type BiomeId } from '../world/biomes';
import { maxEnergyFor } from './combat';
import { INVENTORY_SLOTS, RUNE_SLOTS, type Inventory, type Stack } from './inventory';
import { maxHpFor, NAME_MAX, sanitizeName, type CareKey, type MergeRecord, type MonsterState, type TrainingLog } from './monster';
import type { SkillState } from './skills';
import {
  GEAR_BAG,
  GEAR_SLOTS,
  isAffixId,
  isGearBaseId,
  RARITY_IDS,
  slotsFor,
  GEAR_BASES,
  STARTER_RECIPES,
  type GearBaseId,
  type GearSlot,
  type MaterialGrade,
  type Rarity,
} from '../data/gear';
import type { Affix, GearItem, GearState } from './gear';
import { emptyWorldLog, exploredFromSave, questDef, type QuestState, type WorldLog } from './quests';
import { TOTEM_IDS, VILLAGE_IDS, REP_MAX, type TotemId, type VillageId } from '../data/places';
import { ACHIEVEMENTS } from '../data/achievements';
import { ESTILO_INFO, VILLAGE_BUILDS } from '../data/villageLife';
import { BOSS_IDS, isBossId } from '../data/bosses';
import { CHEFE_IDS } from '../data/chefes';
import { REACAO_IDS, type ReacaoId } from '../data/reacoes';
import { MAX_LEVEL } from './progression';
import type { Buff, Session } from './session';
import { BODY_TEMP_NORMAL } from './survival';
import type { MarketState } from './market';
import { MARKET } from '../data/market';
import { sanitizeExtras } from './extrasState';
import { mundoDoSave } from './mundo';

export type SlotId = 1 | 2 | 3 | 'sandbox';
export const SLOT_IDS: readonly SlotId[] = [1, 2, 3];
export const slotKey = (slot: SlotId): string => (slot === 'sandbox' ? 'mer.save.v2.sandbox' : `mer.save.v2.slot${slot}`);
/** The first slot (where the v1 save migrates to). */
export const SAVE_KEY = slotKey(1);
/** Phase 1-5 save. Moved to slot 1 on first boot of v2; a backup copy stays under LEGACY_BACKUP_KEY. */
export const LEGACY_SAVE_KEY = 'mer.save.v1';
export const LEGACY_BACKUP_KEY = 'mer.save.v1.bak';
export const SAVE_VERSION = 2;

export interface SaveData {
  version: 2;
  /** Epoch milliseconds. */
  savedAt: number;
  player: { x: number; z: number; facing: number };
  session: Session;
}

export interface SaveSummary {
  name: string;
  level: number;
  species: string;
  savedAt: number;
}

// ---------- Small validators: anything odd falls back to a safe value ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : def);
const int = (v: unknown, min: number, max: number, def: number): number => Math.round(num(v, min, max, def));
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def);
const obj = (v: unknown): Obj => (isObj(v) ? v : {});

function stats(v: unknown): Stats {
  const o = obj(v);
  const out = {} as Stats;
  for (const k of STAT_IDS) out[k] = int(o[k], 1, 999, 5);
  return out;
}

function affinity(v: unknown): Affinity {
  const o = obj(v);
  const out = {} as Affinity;
  for (const k of ELEMENT_IDS) out[k] = num(o[k], 0, 100, 0);
  return out;
}

const element = (v: unknown): ElementId | null => (ELEMENT_IDS.includes(v as ElementId) ? (v as ElementId) : null);

/** Parts slot by slot; a missing or wrong one falls back to what the monster had before merges existed. */
function bodyParts(v: unknown, fallback: BodyParts): BodyParts {
  const o = obj(v);
  const out = { ...fallback };
  for (const slot of PART_SLOTS) {
    const g = obj(o[slot]);
    if (!isPartId(g.id) || PARTS[g.id].slot !== slot) continue;
    const gene: PartGene = { id: g.id, tier: int(g.tier, 1, 4, 1), element: element(g.element) };
    out[slot] = gene;
  }
  return out;
}

function mergeHistory(v: unknown): MergeRecord[] {
  if (!Array.isArray(v)) return [];
  const out: MergeRecord[] = [];
  for (const r of v.slice(0, 4)) {
    const o = obj(r);
    if (!isPartId(o.part) || !PART_SLOTS.includes(o.slot as never) || PARTS[o.part].slot !== o.slot || !isSpeciesId(o.archetype)) continue;
    out.push({ level: int(o.level, 1, MAX_LEVEL, 1), slot: PARTS[o.part].slot, part: o.part, element: element(o.element), archetype: o.archetype });
  }
  return out;
}

function essences(v: unknown): Partial<Record<ElementId, number>> {
  const o = obj(v);
  const out: Partial<Record<ElementId, number>> = {};
  for (const e of ELEMENT_IDS) {
    const n = int(o[e], 0, 99, 0);
    if (n > 0) out[e] = n;
  }
  return out;
}

function skillState(v: unknown): SkillState {
  const o = obj(v);
  const ranks: Record<string, number> = {};
  for (const [k, n] of Object.entries(obj(o.ranks)).slice(0, 200)) {
    if (/^[a-z]:[A-Za-z]+(:(up|pas))?$/.test(k)) {
      const r = int(n, 0, 3, 0);
      if (r > 0) ranks[k] = r;
    }
  }
  const eq = Array.isArray(o.equipped) ? o.equipped.slice(0, 4) : [];
  const equipped = [0, 1, 2, 3].map((i) => (typeof eq[i] === 'string' && /^[a-z]:[A-Za-z]+$/.test(eq[i] as string) ? (eq[i] as string) : null));
  return { ranks, equipped, bonus: int(o.bonus, 0, 999, 0) };
}

/** Phase 32: old saves start with a calm market (no deviation from the base prices). */
function marketState(v: unknown): MarketState {
  const o = obj(v);
  const pressure: MarketState['pressure'] = {};
  for (const [k, n] of Object.entries(obj(o.pressure))) {
    if (!isItemId(k)) continue;
    const p = num(n, -MARKET.limit, MARKET.limit, 0);
    if (p !== 0) pressure[k] = p;
  }
  return { day: int(o.day, 0, 1e7, 0), pressure };
}

function trainingLog(v: unknown): TrainingLog {
  const o = obj(v);
  const map = (x: unknown, max: number) =>
    Object.fromEntries(
      Object.entries(obj(x))
        .filter(([k]) => /^[a-z]+$/.test(k))
        .slice(0, 12)
        .map(([k, n]) => [k, int(n, 0, max, 0)]),
    );
  return { day: int(o.day, 0, 1e6, 0), runs: map(o.runs, 999), best: map(o.best, 3) };
}

const BIOME_IDS = Object.keys(BIOMES) as BiomeId[];
const CARE_KEYS: CareKey[] = ['bemCuidado', 'faminto', 'sedento', 'frio', 'calor'];

function monster(v: unknown): MonsterState | null {
  if (!isObj(v)) return null;
  const speciesId: SpeciesId | null = isSpeciesId(v.speciesId) ? v.speciesId : null;
  if (!speciesId) return null;
  const sp = SPECIES[speciesId];
  const level = int(v.level, 1, MAX_LEVEL, 1);
  const st = stats(v.stats);
  const maxHp = maxHpFor(st, level);
  const hp = num(v.hp, 0, maxHp, maxHp);
  const surv = obj(v.survival);
  const care = obj(v.care);
  const secs = obj(care.seconds);
  const training = obj(v.training);
  return {
    version: 1,
    seed: int(v.seed, 0, 2 ** 32 - 1, 1),
    name: (typeof v.name === 'string' && sanitizeName(v.name.slice(0, NAME_MAX * 2))) || sp.name,
    coreId: oneOf<CoreId>(v.coreId, CORE_IDS, 'rubro'),
    speciesId,
    lineage: oneOf<LineageId>(v.lineage, LINEAGE_IDS, sp.lineage),
    level,
    xp: num(v.xp, 0, 1e9, 0),
    stats: st,
    affinity: affinity(v.affinity),
    // Never load a fainted monster.
    hp: hp > 0 ? hp : Math.round(maxHp * 0.5),
    maxHp,
    survival: {
      fome: num(surv.fome, 0, 100, 80),
      sede: num(surv.sede, 0, 100, 80),
      temperatura: num(surv.temperatura, 30, 44, BODY_TEMP_NORMAL),
    },
    care: {
      seconds: Object.fromEntries(CARE_KEYS.map((k) => [k, num(secs[k], 0, 1e9, 0)])) as Record<CareKey, number>,
      desmaios: int(care.desmaios, 0, 1e6, 0),
    },
    explored: Array.isArray(v.explored) ? [...new Set(v.explored.filter((b): b is BiomeId => BIOME_IDS.includes(b as BiomeId)))] : [],
    walked: num(v.walked, 0, 1e6, 0),
    training: Object.fromEntries(STAT_IDS.map((k) => [k, num(training[k], 0, 99.99, 0)])) as Stats,
    // Saves from before phase 7 get the base that matches their lineage.
    base: isBaseId(v.base) ? v.base : LEGACY_BASE[oneOf<LineageId>(v.lineage, LINEAGE_IDS, sp.lineage)],
    palette: int(v.palette, 0, 2, 0),
    // Saves from before phase 8: the parts they were drawn with, and one merge per stage reached.
    parts: bodyParts(v.parts, defaultParts(sp.look, oneOf<LineageId>(v.lineage, LINEAGE_IDS, sp.lineage), sp.stage)),
    // Merges 1 and 2 change the archetype (stages 2 and 3); merges 3 and 4 happen on a stage 3 archetype.
    merges: sp.stage < 3 ? sp.stage - 1 : int(v.merges, 2, 4, 2),
    history: mergeHistory(v.history),
    essences: essences(v.essences),
    skills: skillState(v.skills),
    trainingLog: trainingLog(v.trainingLog),
  };
}

function inventory(v: unknown): Inventory {
  const o = obj(v);
  const rawSlots = Array.isArray(o.slots) ? o.slots : [];
  const slots: Array<Stack | null> = [];
  for (let i = 0; i < INVENTORY_SLOTS; i++) {
    const s = rawSlots[i];
    if (isObj(s) && isItemId(s.id)) slots.push({ id: s.id, qty: int(s.qty, 1, ITEMS[s.id].stack, 1) });
    else slots.push(null);
  }
  const rawRunes = Array.isArray(o.equipped) ? o.equipped : [];
  const equipped = Array.from({ length: RUNE_SLOTS }, (_, i) => {
    const id = rawRunes[i];
    return isItemId(id) && ITEMS[id].kind === 'runa' ? id : null;
  });
  return { slots, equipped } as Inventory;
}

function gearItem(v: unknown, seen: Set<number>): GearItem | null {
  if (!isObj(v) || !isGearBaseId(v.base)) return null;
  const uid = int(v.uid, 1, 1e9, 0);
  if (!uid || seen.has(uid)) return null;
  seen.add(uid);
  const rarity: Rarity = RARITY_IDS.includes(v.rarity as Rarity) ? (v.rarity as Rarity) : 'comum';
  const affixes: Affix[] = (Array.isArray(v.affixes) ? v.affixes : [])
    .filter((a): a is Obj => isObj(a) && isAffixId(a.id))
    .slice(0, 3)
    .map((a) => {
      const out: Affix = { id: a.id as Affix['id'], value: num(a.value, 0, 20, 0) };
      if (a.id === 'elemental') out.element = ELEMENT_IDS.includes(a.element as ElementId) ? (a.element as ElementId) : 'fogo';
      return out;
    });
  const sockets = (Array.isArray(v.sockets) ? v.sockets : [])
    .slice(0, 3)
    .map((r) => (isItemId(r) && ITEMS[r].kind === 'runa' ? r : null)) as GearItem['sockets'];
  // Phase 32: pieces from before the refining grades are plain (grade 1).
  return { uid, base: v.base, rarity, level: int(v.level, 1, MAX_LEVEL, 1), affixes, sockets, grau: int(v.grau, 1, 3, 1) as MaterialGrade };
}

/** Old saves (before phase 10) start with no equipment and the starter patterns. */
function gearState(v: unknown): GearState {
  const o = obj(v);
  const seen = new Set<number>();
  const equipped: Partial<Record<GearSlot, GearItem>> = {};
  for (const slot of GEAR_SLOTS) {
    const it = gearItem(obj(o.equipped)[slot], seen);
    if (it && slotsFor(GEAR_BASES[it.base].type).includes(slot)) equipped[slot] = it;
  }
  const bag = (Array.isArray(o.bag) ? o.bag : [])
    .map((x) => gearItem(x, seen))
    .filter((x): x is GearItem => !!x)
    // A guardian's piece may go past the limit (phase 12): keep a little room for it.
    .slice(0, GEAR_BAG + 4);
  const recipes = new Set<GearBaseId>(STARTER_RECIPES);
  for (const r of Array.isArray(o.recipes) ? o.recipes : []) if (isGearBaseId(r)) recipes.add(r);
  const maxUid = Math.max(0, ...seen);
  return { bag, equipped, recipes: [...recipes], nextUid: Math.max(maxUid + 1, int(o.nextUid, 1, 1e9, 1)) };
}

/** Old saves (before phase 11) start a fresh world log: the clearing totem is known. */
function worldLog(v: unknown, x: number, z: number): WorldLog {
  const o = obj(v);
  const w = emptyWorldLog();
  for (const [id, raw] of Object.entries(obj(o.quests))) {
    if (!isObj(raw) || !questDef(id)) continue;
    const state = raw.state === 'concluida' || raw.state === 'entregue' ? raw.state : 'ativa';
    w.quests[id] = { id, state, progress: int(raw.progress, 0, 1e6, 0) } as QuestState;
  }
  w.tracked = typeof o.tracked === 'string' && w.quests[o.tracked] ? o.tracked : null;
  for (const vid of VILLAGE_IDS) w.rep[vid] = int(obj(o.rep)[vid], 0, REP_MAX, 0);
  w.seen = (Array.isArray(o.seen) ? o.seen : []).filter((id): id is WildSpeciesId => WILD_IDS.includes(id as WildSpeciesId));
  // Saves from v3 have a 40 × 40 grid; exploredFromSave moves them to the grid of this version.
  if (typeof o.explored === 'string') w.explored = exploredFromSave(o.explored);
  w.totems = [...new Set<TotemId>(['clareira', ...(Array.isArray(o.totems) ? o.totems : []).filter((t): t is TotemId => TOTEM_IDS.includes(t as TotemId))])];
  w.villages = [...new Set((Array.isArray(o.villages) ? o.villages : []).filter((t): t is VillageId => VILLAGE_IDS.includes(t as VillageId)))];
  w.achievements = [
    ...new Set((Array.isArray(o.achievements) ? o.achievements : []).filter((a): a is string => typeof a === 'string' && ACHIEVEMENTS.some((d) => d.id === a))),
  ];
  const st = obj(o.stats);
  w.stats = {
    forged: int(st.forged, 0, 1e7, 0),
    mined: int(st.mined, 0, 1e7, 0),
    quests: int(st.quests, 0, 1e7, 0),
    bosses: (Array.isArray(st.bosses) ? st.bosses : []).filter((b): b is string => typeof b === 'string' && b.length < 30).slice(0, 20),
    elites: int(st.elites, 0, 1e7, 0),
  };
  for (const b of BOSS_IDS) {
    const n = int(obj(o.bossWins)[b], 0, 99, 0);
    if (n > 0) w.bossWins[b] = n;
  }
  w.mutations = [...new Set((Array.isArray(o.mutations) ? o.mutations : []).filter(isBossId))].filter((b) => (w.bossWins[b] ?? 0) > 0);
  const e = obj(o.escort);
  if (typeof e.quest === 'string' && w.quests[e.quest]?.state === 'ativa' && questDef(e.quest)?.objective.type === 'escoltar') {
    w.escort = { quest: e.quest, x: num(e.x, -250, 250, x), z: num(e.z, -250, 250, z) };
  }
  w.ng = int(o.ng, 0, 99, 0);
  const rift = obj(o.rift);
  w.rift = { best: int(rift.best, 0, 999, 0), runs: int(rift.runs, 0, 1e7, 0) };
  // Phase 22: village upgrades, defenses, dialogue choices and gifts.
  const builds = obj(o.builds);
  for (const vid of VILLAGE_IDS) {
    const list = Array.isArray(builds[vid]) ? (builds[vid] as unknown[]) : [];
    const ok = [...new Set(list.filter((b): b is string => typeof b === 'string' && (VILLAGE_BUILDS[vid] as readonly string[]).includes(b)))];
    if (ok.length) w.builds[vid] = ok;
  }
  w.defended = [...new Set((Array.isArray(o.defended) ? o.defended : []).filter((t): t is VillageId => VILLAGE_IDS.includes(t as VillageId)))];
  for (const [id, n] of Object.entries(obj(o.choices))) if (questDef(id) && typeof n === 'number') w.choices[id] = int(n, 0, 5, 0);
  for (const vid of VILLAGE_IDS) {
    const d = obj(o.gifts)[vid];
    if (typeof d === 'number') w.gifts[vid] = int(d, 0, 1e7, 0);
  }
  // Phase 32: the style a quest choice gave to a build (only real builds and real styles; old saves get none).
  for (const [key, estilo] of Object.entries(obj(o.estilos))) {
    const [vid, build] = key.split(':');
    if (
      VILLAGE_IDS.includes(vid as VillageId) &&
      (VILLAGE_BUILDS[vid as VillageId] as readonly string[]).includes(build) &&
      typeof estilo === 'string' &&
      ESTILO_INFO[estilo]
    ) {
      w.estilos[key] = estilo;
    }
  }
  // Fase 32 (§14): vitórias sobre os chefes novos e reações descobertas. Saves antigos começam sem nada.
  for (const c of CHEFE_IDS) {
    const n = int(obj(o.chefes)[c], 0, 99, 0);
    if (n > 0) w.chefes[c] = n;
  }
  w.reacoes = [...new Set((Array.isArray(o.reacoes) ? o.reacoes : []).filter((r): r is ReacaoId => REACAO_IDS.includes(r as ReacaoId)))];
  return w;
}

/** Rebuilds a session from untrusted JSON. Returns null when it cannot be a real save. */
export function sanitizeSession(v: unknown): Session | null {
  if (!isObj(v)) return null;
  const m = monster(v.monster);
  if (!m) return null;
  const flags = obj(v.flags);
  const buffIds = Object.keys(BUFF_LABEL) as BuffId[];
  const buffs: Buff[] = (Array.isArray(v.buffs) ? v.buffs : [])
    .filter((b): b is Obj => isObj(b) && buffIds.includes(b.id as BuffId))
    .map((b) => ({ id: b.id as BuffId, remaining: num(b.remaining, 0, 600, 0) }))
    .filter((b) => b.remaining > 0);
  const harvested: Record<string, number> = {};
  for (const [k, t] of Object.entries(obj(v.harvested))) {
    if (typeof k === 'string' && k.length < 40) harvested[k] = num(t, -1e9, 1e9, 0);
  }
  const codex = new Set<SpeciesId>((Array.isArray(v.codex) ? v.codex : []).filter(isSpeciesId));
  codex.add(m.speciesId);
  const kills: Partial<Record<WildSpeciesId, number>> = {};
  for (const id of WILD_IDS) {
    const n = int(obj(v.kills)[id], 0, 1e7, 0);
    if (n) kills[id] = n;
  }
  const s: Session = {
    version: 1,
    monster: m,
    inventory: inventory(v.inventory),
    wallet: int(v.wallet, 0, 9_999_999, 0),
    buffs,
    clock: num(v.clock, 0, 1e9, 0),
    flags: {
      guideGift: flags.guideGift === true,
      guideTip: int(flags.guideTip, 0, 1e6, 0),
      metMerchant: flags.metMerchant === true,
      metSmith: flags.metSmith === true,
    },
    harvested,
    codex: [...codex],
    energy: 0,
    cooldowns: {},
    kills,
    gear: gearState(v.gear),
    world: worldLog(v.world, 0, 0),
    market: marketState(v.market),
    // Fases 36 a 38: saves da v3 não têm o campo e abrem com os valores iniciais (aparência null).
    extras: sanitizeExtras(v.extras),
    // Fase 31: save antigo sem o campo abre com a Toca nova e nenhuma masmorra feita.
    mundo: mundoDoSave(v.mundo),
  };
  s.energy = num(v.energy, 0, maxEnergyFor(m.stats), maxEnergyFor(m.stats));
  return s;
}

export function makeSave(session: Session, player: { x: number; z: number; facing: number }, now: number): SaveData {
  return { version: 2, savedAt: now, player: { ...player }, session: structuredClone(session) };
}

export function parseSave(text: string | null): SaveData | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  // Version 1 saves (phases 1-5) go through the same sanitizer, which fills every new field.
  if (!isObj(raw) || (raw.version !== 1 && raw.version !== SAVE_VERSION)) return null;
  const session = sanitizeSession(raw.session);
  if (!session) return null;
  const p = obj(raw.player);
  return {
    version: 2,
    savedAt: num(raw.savedAt, 0, 1e15, 0),
    player: { x: num(p.x, -1e4, 1e4, 0), z: num(p.z, -1e4, 1e4, 4), facing: num(p.facing, -100, 100, Math.PI) },
    session,
  };
}

export function writeSave(store: KeyValueStore, data: SaveData, slot: SlotId = 1): void {
  store.set(slotKey(slot), JSON.stringify(data));
}

export const readSave = (store: KeyValueStore, slot: SlotId = 1): SaveData | null => parseSave(store.get(slotKey(slot)));

export function deleteSave(store: KeyValueStore, slot: SlotId = 1): void {
  store.remove(slotKey(slot));
}

/** Moves the v1 save into slot 1 (only when slot 1 is empty). Returns true when it migrated. */
export function migrateLegacy(store: KeyValueStore): boolean {
  const legacy = store.get(LEGACY_SAVE_KEY);
  if (!legacy) return false;
  const data = parseSave(legacy);
  if (data && !store.get(slotKey(1))) {
    writeSave(store, data, 1);
    store.set(LEGACY_BACKUP_KEY, legacy);
    store.remove(LEGACY_SAVE_KEY);
    return true;
  }
  if (!data) store.remove(LEGACY_SAVE_KEY);
  return false;
}

/** Summaries of the three normal slots (null = empty). */
export function listSlots(store: KeyValueStore): Array<{ slot: SlotId; summary: SaveSummary | null }> {
  return SLOT_IDS.map((slot) => ({ slot, summary: saveSummary(readSave(store, slot)) }));
}

/** The slot saved most recently (for "Continuar"). */
export function latestSlot(store: KeyValueStore): SlotId | null {
  let best: SlotId | null = null;
  let at = -1;
  for (const { slot, summary } of listSlots(store)) {
    if (summary && summary.savedAt > at) {
      at = summary.savedAt;
      best = slot;
    }
  }
  return best;
}

/** First empty normal slot, or null when all three are in use. */
export function freeSlot(store: KeyValueStore): SlotId | null {
  return listSlots(store).find((s) => !s.summary)?.slot ?? null;
}

/** Export: the same JSON that is stored, pretty enough to read. */
export const exportSave = (data: SaveData): string => JSON.stringify({ game: 'monster-evolution', ...data });

/** Tamanho máximo de um save importado (um save real fica bem abaixo disso). */
export const SAVE_IMPORT_MAX = 2_000_000;

/** Por que um arquivo não entrou (fase 39): cada motivo vira uma mensagem clara na tela de slots. */
export type MotivoImportacao = 'vazio' | 'grande' | 'naoJson' | 'outroJogo' | 'versaoNova' | 'corrompido';

export type ResultadoImportacao = { ok: true; data: SaveData } | { ok: false; motivo: MotivoImportacao };

/**
 * Confere um arquivo de save antes de importar. Passa pela mesma limpeza de um save guardado
 * (parseSave); quando falha, diz o motivo: vazio, grande demais, não é JSON, é de outro programa,
 * veio de uma versão mais nova do jogo ou está sem o monstro.
 */
export function validarImportacao(text: string): ResultadoImportacao {
  const limpo = text.replace(/^\uFEFF/, '').trim();
  if (!limpo) return { ok: false, motivo: 'vazio' };
  if (limpo.length > SAVE_IMPORT_MAX) return { ok: false, motivo: 'grande' };
  let raw: unknown;
  try {
    raw = JSON.parse(limpo);
  } catch {
    return { ok: false, motivo: 'naoJson' };
  }
  if (!isObj(raw)) return { ok: false, motivo: 'outroJogo' };
  if (raw.game !== undefined && raw.game !== 'monster-evolution') return { ok: false, motivo: 'outroJogo' };
  if (typeof raw.version !== 'number' || !isObj(raw.session)) return { ok: false, motivo: raw.game === 'monster-evolution' ? 'corrompido' : 'outroJogo' };
  if (raw.version > SAVE_VERSION) return { ok: false, motivo: 'versaoNova' };
  const data = parseSave(limpo);
  return data ? { ok: true, data } : { ok: false, motivo: 'corrompido' };
}

/** Import: any text; it goes through the same validation as a stored save. */
export function importSave(text: string): SaveData | null {
  const r = validarImportacao(text);
  return r.ok ? r.data : null;
}

export function saveSummary(data: SaveData | null): SaveSummary | null {
  if (!data) return null;
  const m = data.session.monster;
  return { name: m.name, level: m.level, species: SPECIES[m.speciesId].name, savedAt: data.savedAt };
}
