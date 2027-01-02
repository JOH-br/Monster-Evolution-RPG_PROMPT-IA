import { emptyAffinity, STAT_IDS, ELEMENT_IDS, type Affinity, type Stats } from '../data/elements';
import { ITEMS, type ItemId } from '../data/items';

import { t } from '../i18n';
export const INVENTORY_SLOTS = 24;
export const RUNE_SLOTS = 2;

export interface Stack {
  id: ItemId;
  qty: number;
}

export interface Inventory {
  slots: Array<Stack | null>;
  equipped: Array<ItemId | null>;
}

export function createInventory(): Inventory {
  return { slots: Array.from({ length: INVENTORY_SLOTS }, () => null), equipped: Array.from({ length: RUNE_SLOTS }, () => null) };
}

export function countOf(inv: Inventory, id: ItemId): number {
  return inv.slots.reduce((n, s) => n + (s && s.id === id ? s.qty : 0), 0);
}

/** How many of `qty` would fit. */
export function spaceFor(inv: Inventory, id: ItemId, qty: number): number {
  const max = ITEMS[id].stack;
  let room = 0;
  for (const s of inv.slots) {
    if (!s) room += max;
    else if (s.id === id) room += max - s.qty;
    if (room >= qty) return qty;
  }
  return Math.min(room, qty);
}

/** Fills existing stacks first, then empty slots. Returns how many went in. */
export function addItem(inv: Inventory, id: ItemId, qty: number): number {
  const max = ITEMS[id].stack;
  let left = Math.max(0, Math.floor(qty));
  for (const s of inv.slots) {
    if (left === 0) break;
    if (s && s.id === id && s.qty < max) {
      const n = Math.min(left, max - s.qty);
      s.qty += n;
      left -= n;
    }
  }
  for (let i = 0; i < inv.slots.length && left > 0; i++) {
    if (inv.slots[i]) continue;
    const n = Math.min(left, max);
    inv.slots[i] = { id, qty: n };
    left -= n;
  }
  return Math.floor(qty) - left;
}

/** Removes from the last stacks first. Returns how many were removed. */
export function removeItem(inv: Inventory, id: ItemId, qty: number): number {
  let left = Math.max(0, Math.floor(qty));
  for (let i = inv.slots.length - 1; i >= 0 && left > 0; i--) {
    const s = inv.slots[i];
    if (!s || s.id !== id) continue;
    const n = Math.min(left, s.qty);
    s.qty -= n;
    left -= n;
    if (s.qty === 0) inv.slots[i] = null;
  }
  return Math.floor(qty) - left;
}

/** Moves a rune from a bag slot to a rune slot (swapping with what was there). */
export function equipRune(inv: Inventory, slotIndex: number): { ok: boolean; reason?: string } {
  const s = inv.slots[slotIndex];
  if (!s || ITEMS[s.id].kind !== 'runa') return { ok: false, reason: t('sistemas.inventory.equipRune.isso_nao_runa') };
  if (inv.equipped.includes(s.id)) return { ok: false, reason: t('sistemas.inventory.equipRune.essa_runa_ja_esta') };
  let target = inv.equipped.indexOf(null);
  if (target < 0) target = 0;
  const previous = inv.equipped[target];
  // Runes stack (phase 10): take one from the stack, the replaced one goes back to the bag.
  if (s.qty > 1) {
    if (previous && spaceFor(inv, previous, 1) < 1) return { ok: false, reason: t('sistemas.inventory.equipRune.bolsa_esta_cheia') };
    s.qty -= 1;
    if (previous) addItem(inv, previous, 1);
  } else {
    inv.slots[slotIndex] = null;
    if (previous) addItem(inv, previous, 1);
  }
  inv.equipped[target] = s.id;
  return { ok: true };
}

export function unequipRune(inv: Inventory, runeSlot: number): { ok: boolean; reason?: string } {
  const id = inv.equipped[runeSlot];
  if (!id) return { ok: false, reason: t('sistemas.inventory.unequipRune.espaco_vazio') };
  if (addItem(inv, id, 1) < 1) return { ok: false, reason: t('sistemas.inventory.unequipRune.bolsa_esta_cheia') };
  inv.equipped[runeSlot] = null;
  return { ok: true };
}

export interface RuneBonus {
  stats: Stats;
  affinity: Affinity;
  cold: number;
  heat: number;
}

export function runeBonus(inv: Inventory): RuneBonus {
  const stats: Stats = { forca: 0, velocidade: 0, defesa: 0, mente: 0 };
  const affinity = emptyAffinity();
  let cold = 0;
  let heat = 0;
  for (const id of inv.equipped) {
    const r = id ? ITEMS[id].rune : undefined;
    if (!r) continue;
    for (const st of STAT_IDS) stats[st] += r.stats?.[st] ?? 0;
    for (const el of ELEMENT_IDS) affinity[el] += r.affinity?.[el] ?? 0;
    cold += r.cold ?? 0;
    heat += r.heat ?? 0;
  }
  return { stats, affinity, cold, heat };
}

/** Bag contents as a sorted list of (id, total quantity), for shop screens. */
export function summary(inv: Inventory): Stack[] {
  const map = new Map<ItemId, number>();
  for (const s of inv.slots) if (s) map.set(s.id, (map.get(s.id) ?? 0) + s.qty);
  return [...map.entries()].map(([id, qty]) => ({ id, qty }));
}
