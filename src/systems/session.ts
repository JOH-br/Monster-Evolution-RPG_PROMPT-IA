import { clamp } from '../core/math';
import { mulberry32 } from '../core/rng';
import { ELEMENT_IDS, STAT_IDS, type Affinity, type Stats } from '../data/elements';
import { BUFF_EFFECT, buyPrice, ITEMS, sellPrice, type BuffId, type ItemId } from '../data/items';
import { GUIDE_GIFT } from '../data/npcs';
import type { SpeciesId } from '../data/species';
import type { WildSpeciesId } from '../data/wild';
import { maxEnergyFor } from './combat';
import { addItem, countOf, createInventory, equipRune, removeItem, runeBonus, spaceFor, type Inventory } from './inventory';
import type { MonsterState } from './monster';

export interface Buff {
  id: BuffId;
  remaining: number;
}

/** One playthrough: the monster plus everything it owns and the world state that matters. Saved as JSON. */
export interface Session {
  version: 1;
  monster: MonsterState;
  inventory: Inventory;
  /** Brilhos (the game's currency). */
  wallet: number;
  buffs: Buff[];
  /** Seconds of play. */
  clock: number;
  flags: { guideGift: boolean; guideTip: number; metMerchant: boolean };
  /** Fruit bush id -> clock when it was harvested. */
  harvested: Record<string, number>;
  /** Species the player has been (for the evolution tree). */
  codex: SpeciesId[];
  /** Energy for spells (max comes from Mente). */
  energy: number;
  /** Spell or attack id -> seconds until it can be used again. */
  cooldowns: Record<string, number>;
  /** Wild monsters beaten, per species. */
  kills: Partial<Record<WildSpeciesId, number>>;
}

export const START_BRILHOS = 15;

export function createSession(monster: MonsterState): Session {
  return {
    version: 1,
    monster,
    inventory: createInventory(),
    wallet: START_BRILHOS,
    buffs: [],
    clock: 0,
    flags: { guideGift: false, guideTip: 0, metMerchant: false },
    harvested: {},
    codex: [monster.speciesId],
    energy: maxEnergyFor(monster.stats),
    cooldowns: {},
    kills: {},
  };
}

/** Base stats plus runes. */
export function effectiveStats(s: Session): Stats {
  const bonus = runeBonus(s.inventory).stats;
  const out = { ...s.monster.stats };
  for (const st of STAT_IDS) out[st] += bonus[st];
  return out;
}

export function effectiveAffinity(s: Session): Affinity {
  const bonus = runeBonus(s.inventory).affinity;
  const out = { ...s.monster.affinity };
  for (const el of ELEMENT_IDS) out[el] = clamp(out[el] + bonus[el], 0, 100);
  return out;
}

/** Extra cold/heat tolerance from runes and active buffs. */
export function toleranceMods(s: Session): { cold: number; heat: number } {
  const r = runeBonus(s.inventory);
  let cold = r.cold;
  let heat = r.heat;
  for (const b of s.buffs) {
    cold += BUFF_EFFECT[b.id].cold ?? 0;
    heat += BUFF_EFFECT[b.id].heat ?? 0;
  }
  return { cold, heat };
}

export function tickBuffs(s: Session, dt: number): BuffId[] {
  const expired: BuffId[] = [];
  for (const b of s.buffs) b.remaining -= dt;
  s.buffs = s.buffs.filter((b) => {
    if (b.remaining > 0) return true;
    expired.push(b.id);
    return false;
  });
  return expired;
}

export interface ActionResult {
  ok: boolean;
  message: string;
}

/** Uses (or equips) what is in a bag slot. */
export function useSlot(s: Session, slotIndex: number): ActionResult {
  const stack = s.inventory.slots[slotIndex];
  if (!stack) return { ok: false, message: 'Espaço vazio.' };
  const def = ITEMS[stack.id];
  if (def.kind === 'runa') {
    const r = equipRune(s.inventory, slotIndex);
    return r.ok ? { ok: true, message: `${def.name} equipada.` } : { ok: false, message: r.reason ?? 'Não deu.' };
  }
  if (def.kind !== 'consumivel' || !def.effect) return { ok: false, message: `${def.name} serve para vender ou trocar.` };
  return consume(s, stack.id);
}

/** Eats or drinks one of `id`, if it would do anything. */
export function consume(s: Session, id: ItemId): ActionResult {
  const def = ITEMS[id];
  const e = def.effect;
  if (!e || countOf(s.inventory, id) < 1) return { ok: false, message: `Sem ${def.name}.` };
  const m = s.monster;
  const helps =
    (e.fome !== undefined && m.survival.fome < 98) ||
    (e.sede !== undefined && m.survival.sede < 98) ||
    (e.hp !== undefined && m.hp < m.maxHp) ||
    e.buff !== undefined;
  if (!helps) return { ok: false, message: `${m.name} não precisa disso agora.` };
  removeItem(s.inventory, id, 1);
  if (e.fome) m.survival.fome = clamp(m.survival.fome + e.fome, 0, 100);
  if (e.sede) m.survival.sede = clamp(m.survival.sede + e.sede, 0, 100);
  if (e.hp) m.hp = clamp(m.hp + e.hp, 0, m.maxHp);
  if (e.buff) {
    const existing = s.buffs.find((b) => b.id === e.buff?.id);
    if (existing) existing.remaining = Math.max(existing.remaining, e.buff.seconds);
    else s.buffs.push({ id: e.buff.id, remaining: e.buff.seconds });
  }
  return { ok: true, message: `${m.name} usou ${def.name}.` };
}

/** Best food (or drink) for the current need: the smallest one that still fills most of the gap. */
export function bestConsumable(s: Session, need: 'fome' | 'sede'): ItemId | null {
  const gap = 100 - s.monster.survival[need];
  let best: ItemId | null = null;
  let bestScore = -Infinity;
  for (const st of s.inventory.slots) {
    if (!st) continue;
    const amount = ITEMS[st.id].effect?.[need];
    if (!amount) continue;
    const score = amount <= gap ? amount : gap - (amount - gap) * 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = st.id;
    }
  }
  return best;
}

export function buy(s: Session, id: ItemId, qty = 1): ActionResult {
  const def = ITEMS[id];
  const cost = buyPrice(id) * qty;
  if (qty < 1) return { ok: false, message: 'Quantidade inválida.' };
  if (cost > s.wallet) return { ok: false, message: `Faltam ${cost - s.wallet} Brilhos.` };
  if (spaceFor(s.inventory, id, qty) < qty) return { ok: false, message: 'A bolsa está cheia.' };
  addItem(s.inventory, id, qty);
  s.wallet -= cost;
  return { ok: true, message: `Comprou ${qty}× ${def.name} por ${cost} Brilhos.` };
}

export function sell(s: Session, id: ItemId, qty = 1): ActionResult {
  const def = ITEMS[id];
  if (qty < 1 || countOf(s.inventory, id) < qty) return { ok: false, message: `Você não tem ${qty}× ${def.name}.` };
  removeItem(s.inventory, id, qty);
  const gain = sellPrice(id) * qty;
  s.wallet += gain;
  return { ok: true, message: `Vendeu ${qty}× ${def.name} por ${gain} Brilhos.` };
}

/** The guide's welcome gift, once per playthrough. */
export function takeGuideGift(s: Session): boolean {
  if (s.flags.guideGift) return false;
  s.flags.guideGift = true;
  for (const [id, qty] of GUIDE_GIFT.items) addItem(s.inventory, id, qty);
  s.wallet += GUIDE_GIFT.brilhos;
  return true;
}

export const BUSH_REGROW = 90;

export function bushReady(s: Session, bushId: string): boolean {
  const t = s.harvested[bushId];
  return t === undefined || s.clock - t >= BUSH_REGROW;
}

/** Picks 1-2 fruits from a ready bush. Returns how many went into the bag. */
export function harvestBush(s: Session, bushId: string): number {
  if (!bushReady(s, bushId)) return 0;
  const rng = mulberry32((Math.floor(s.clock * 10) ^ bushId.length * 7919) >>> 0);
  const got = addItem(s.inventory, 'frutaDoce', 1 + Math.floor(rng() * 2));
  if (got > 0) s.harvested[bushId] = s.clock;
  return got;
}
