import { clamp } from '../core/math';
import { mulberry32 } from '../core/rng';
import { ELEMENT_IDS, STAT_IDS, type Affinity, type Stats } from '../data/elements';
import { BUFF_EFFECT, ITEMS, RUNE_FAMILIES, type BuffId, type ItemId } from '../data/items';
import { criarMundo, type MundoState } from './mundo';
import { materialDoVeio, VEIN_REGROW, type Vein } from '../world/veins';
import { GUIDE_GIFT } from '../data/npcs';
import type { SpeciesId } from '../data/species';
import type { WildSpeciesId } from '../data/wild';
import { baseMods } from './body';
import { maxEnergyFor } from './combat';
import { emptyGear, gearBonus, type GearBonus, type GearState } from './gear';
import { emptyWorldLog, type WorldLog } from './quests';
import { recursoPronto } from './ecologia';
import { addItem, countOf, createInventory, equipRune, removeItem, runeBonus, spaceFor, type Inventory } from './inventory';
import type { MonsterState } from './monster';
import { emptyMarket, priceOf, tradeMarket, type MarketState } from './market';
import { dayOf } from './training';
import { emptyExtras, type ExtrasState } from './extrasState';

import { t } from '../i18n';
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
  flags: { guideGift: boolean; guideTip: number; metMerchant: boolean; metSmith: boolean };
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
  /** Equipment worn and kept, forge patterns known (phase 10). */
  gear: GearState;
  /** Quests, reputation, map, bestiary and achievements (phase 11). */
  world: WorldLog;
  /** Phase 32: how recent trades moved the merchant's prices (they recover with the days). */
  market: MarketState;
  /** Fases 36 a 38: aparência, companheiro, receitas, história, afinidade, lore e fim de jogo (systems/extrasState). */
  extras: ExtrasState;
  /** Fase 31: a Toca decorada, as masmorras feitas e os ovos de ninho. */
  mundo: MundoState;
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
    flags: { guideGift: false, guideTip: 0, metMerchant: false, metSmith: false },
    harvested: {},
    codex: [monster.speciesId],
    energy: maxEnergyFor(monster.stats),
    cooldowns: {},
    kills: {},
    gear: emptyGear(),
    world: emptyWorldLog(),
    market: emptyMarket(),
    extras: emptyExtras(),
    mundo: criarMundo(),
  };
}

/** What the equipment adds (stats, affinity, tolerance, combat mods). */
export function gearOf(s: Session): GearBonus {
  return gearBonus(s.gear, baseMods(s.monster.base).dualWeapon);
}

/** Base stats plus body runes and equipment. */
export function effectiveStats(s: Session): Stats {
  const bonus = runeBonus(s.inventory).stats;
  const gear = gearOf(s).stats;
  const out = { ...s.monster.stats };
  for (const st of STAT_IDS) out[st] += bonus[st] + gear[st];
  return out;
}

export function effectiveAffinity(s: Session): Affinity {
  const bonus = runeBonus(s.inventory).affinity;
  const gear = gearOf(s).affinity;
  const out = { ...s.monster.affinity };
  for (const el of ELEMENT_IDS) out[el] = clamp(out[el] + bonus[el] + gear[el], 0, 100);
  return out;
}

/** Extra cold/heat tolerance from runes, equipment and active buffs. */
export function toleranceMods(s: Session): { cold: number; heat: number } {
  const r = runeBonus(s.inventory);
  const g = gearOf(s);
  let cold = r.cold + g.cold;
  let heat = r.heat + g.heat;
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
  if (!stack) return { ok: false, message: t('sistemas.session.useSlot.espaco_vazio') };
  const def = ITEMS[stack.id];
  if (def.kind === 'runa') {
    const r = equipRune(s.inventory, slotIndex);
    return r.ok ? { ok: true, message: `${def.name} equipada.` } : { ok: false, message: r.reason ?? t('sistemas.session.useSlot.nao_deu') };
  }
  if (def.kind !== 'consumivel' || !def.effect) return { ok: false, message: t('sistemas.session.useSlot.serve_vender_ou_trocar', { nome: def.name }) };
  return consume(s, stack.id);
}

/** Eats or drinks one of `id`, if it would do anything. */
export function consume(s: Session, id: ItemId): ActionResult {
  const def = ITEMS[id];
  const e = def.effect;
  if (!e || countOf(s.inventory, id) < 1) return { ok: false, message: t('sistemas.session.consume.sem', { nome: def.name }) };
  const m = s.monster;
  const helps =
    (e.fome !== undefined && m.survival.fome < 98) ||
    (e.sede !== undefined && m.survival.sede < 98) ||
    (e.hp !== undefined && m.hp < m.maxHp) ||
    e.buff !== undefined;
  if (!helps) return { ok: false, message: t('sistemas.session.consume.nao_precisa_disso_agora', { nome: m.name }) };
  removeItem(s.inventory, id, 1);
  if (e.fome) m.survival.fome = clamp(m.survival.fome + e.fome, 0, 100);
  if (e.sede) m.survival.sede = clamp(m.survival.sede + e.sede, 0, 100);
  if (e.hp) m.hp = clamp(m.hp + e.hp, 0, m.maxHp);
  if (e.buff) {
    const existing = s.buffs.find((b) => b.id === e.buff?.id);
    if (existing) existing.remaining = Math.max(existing.remaining, e.buff.seconds);
    else s.buffs.push({ id: e.buff.id, remaining: e.buff.seconds });
  }
  return { ok: true, message: t('sistemas.session.consume.usou', { nome: m.name, nome2: def.name }) };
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
  const day = dayOf(s.clock);
  const cost = precoCompra(s, id) * qty;
  if (qty < 1) return { ok: false, message: t('sistemas.session.buy.quantidade_invalida') };
  if (cost > s.wallet) return { ok: false, message: t('sistemas.session.buy.faltam_brilhos', { valor: cost - s.wallet }) };
  if (spaceFor(s.inventory, id, qty) < qty) return { ok: false, message: t('sistemas.session.buy.bolsa_esta_cheia') };
  addItem(s.inventory, id, qty);
  s.wallet -= cost;
  tradeMarket(s.market, id, qty, 'comprar', day);
  return { ok: true, message: t('sistemas.session.buy.comprou_por_brilhos', { qty, nome: def.name, cost }) };
}

export function sell(s: Session, id: ItemId, qty = 1): ActionResult {
  const def = ITEMS[id];
  if (qty < 1 || countOf(s.inventory, id) < qty) return { ok: false, message: t('sistemas.session.sell.voce_nao_tem', { qty, nome: def.name }) };
  const day = dayOf(s.clock);
  const gain = precoVenda(s, id) * qty;
  removeItem(s.inventory, id, qty);
  s.wallet += gain;
  tradeMarket(s.market, id, qty, 'vender', day);
  return { ok: true, message: t('sistemas.session.sell.vendeu_por_brilhos', { qty, nome: def.name, gain }) };
}

/** Phase 32: what the merchant charges for one unit now (the price moves with recent trades). */
export const precoCompra = (s: Session, id: ItemId): number => priceOf(s.market, id, dayOf(s.clock), 'comprar');
/** Phase 32: what the merchant pays for one unit now. */
export const precoVenda = (s: Session, id: ItemId): number => priceOf(s.market, id, dayOf(s.clock), 'vender');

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
  return recursoPronto(s.harvested[bushId], s.clock, BUSH_REGROW);
}

/** Picks 1-2 fruits from a ready bush. Returns how many went into the bag. */
export function harvestBush(s: Session, bushId: string): number {
  if (!bushReady(s, bushId)) return 0;
  const rng = mulberry32((Math.floor(s.clock * 10) ^ (bushId.length * 7919)) >>> 0);
  const got = addItem(s.inventory, 'frutaDoce', 1 + Math.floor(rng() * 2));
  if (got > 0) s.harvested[bushId] = s.clock;
  return got;
}

export function veinReady(s: Session, veinId: string): boolean {
  return recursoPronto(s.harvested[veinId], s.clock, VEIN_REGROW);
}

/** Mines a ready vein: 1-2 of its biome's material (one more from level 10), and now and then a rune. */
export function mineVein(s: Session, vein: Vein): Array<[ItemId, number]> {
  if (!veinReady(s, vein.id)) return [];
  const rng = mulberry32((Math.floor(s.clock * 10) ^ (vein.id.length * 104729) ^ Math.round(vein.x * 31)) >>> 0);
  const want: Array<[ItemId, number]> = [[materialDoVeio(vein), 1 + Math.floor(rng() * 2) + (s.monster.level >= 10 ? 1 : 0)]];
  if (rng() < 0.05) want.push([RUNE_FAMILIES[Math.floor(rng() * RUNE_FAMILIES.length)], 1]);
  const got: Array<[ItemId, number]> = [];
  for (const [id, q] of want) {
    const n = addItem(s.inventory, id, q);
    if (n > 0) got.push([id, n]);
  }
  if (got.length) s.harvested[vein.id] = s.clock;
  return got;
}
