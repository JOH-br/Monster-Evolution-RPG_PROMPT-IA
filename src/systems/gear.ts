/**
 * Equipment (phase 10): pieces in 6 slots, rarities with affixes, rune sockets with runewords,
 * the forge (recipes + materials), rune fusion and salvage. Pure: no Three.js, testable in Node.
 */
import type { Rng } from '../core/rng';
import { ELEMENT_IDS, STAT_IDS, emptyAffinity, type Affinity, type ElementId, type Stats } from '../data/elements';
import {
  AFFIXES,
  AFFIX_IDS,
  FORGE_REFINO,
  materialGradeOf,
  REFINO_LEVELS,
  REFINO_LUCK,
  type MaterialGrade,
  fuseCost,
  GEAR_BAG,
  GEAR_BASE_IDS,
  GEAR_BASES,
  RARITIES,
  RARITY_IDS,
  RUNEWORDS,
  slotsFor,
  STARTER_RECIPES,
  unsocketCost,
  type AffixId,
  type GearBaseId,
  type GearSlot,
  type Rarity,
  type RunewordDef,
} from '../data/gear';
import { ITEMS, runeId, type ItemId, type RuneId } from '../data/items';
import type { BiomeId } from '../world/biomes';
import { addItem, countOf, removeItem, spaceFor } from './inventory';
import type { Session } from './session';
import { emptyMods, type SkillMods } from './skills';

import { t as tr } from '../i18n';
export interface Affix {
  id: AffixId;
  value: number;
  element?: ElementId;
}

export interface GearItem {
  uid: number;
  base: GearBaseId;
  rarity: Rarity;
  /** Item level: scales the base stats and affixes. */
  level: number;
  affixes: Affix[];
  sockets: Array<RuneId | null>;
  /** Phase 32: the grade of the material that refined it (1 = plain). */
  grau: MaterialGrade;
}

export interface GearState {
  bag: GearItem[];
  equipped: Partial<Record<GearSlot, GearItem>>;
  recipes: GearBaseId[];
  nextUid: number;
}

export const emptyGear = (): GearState => ({ bag: [], equipped: {}, recipes: [...STARTER_RECIPES], nextUid: 1 });

export interface ActionResult {
  ok: boolean;
  message: string;
}

// ---------- Rolling ----------

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clampLevel = (lv: number) => Math.max(1, Math.min(30, Math.round(lv)));

export function rollAffix(id: AffixId, level: number, rng: Rng, element?: ElementId): Affix {
  const d = AFFIXES[id];
  const t = (clampLevel(level) - 1) / 29;
  const lo = lerp(d.min[0], d.min[1], t);
  const hi = lerp(d.max[0], d.max[1], t);
  const raw = lo + rng() * (hi - lo);
  const value = hi >= 1 ? Math.max(1, Math.round(raw)) : Math.round(raw * 1000) / 1000;
  const a: Affix = { id, value };
  if (id === 'elemental') a.element = element ?? ELEMENT_IDS[Math.floor(rng() * ELEMENT_IDS.length)];
  return a;
}

/** Forge roll: mostly common; a higher monster level nudges the odds up a little. */
export function rollRarity(rng: Rng, luck = 0): Rarity {
  const w = RARITY_IDS.map((r, i) => RARITIES[r].weight * (i === 0 ? Math.max(0.3, 1 - luck) : 1 + luck * i));
  let x = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) {
    x -= w[i];
    if (x <= 0) return RARITY_IDS[i];
  }
  return 'comum';
}

export function rollGear(baseId: GearBaseId, level: number, rarity: Rarity, uid: number, rng: Rng, favour?: ElementId): GearItem {
  const r = RARITIES[rarity];
  const pool = [...AFFIX_IDS];
  const affixes: Affix[] = [];
  for (let i = 0; i < r.affixes && pool.length; i++) {
    const id = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    affixes.push(rollAffix(id, level, rng, favour && rng() < 0.6 ? favour : undefined));
  }
  const [smin, smax] = r.sockets;
  const sockets = Array.from({ length: smin + Math.floor(rng() * (smax - smin + 1)) }, () => null);
  return { uid, base: baseId, rarity, level: clampLevel(level), affixes, sockets, grau: 1 };
}

// ---------- Reading a piece ----------

export interface GearBonus {
  stats: Stats;
  affinity: Affinity;
  cold: number;
  heat: number;
  mods: SkillMods;
  runewords: string[];
}

const emptyBonus = (): GearBonus => ({
  stats: { forca: 0, velocidade: 0, defesa: 0, mente: 0 },
  affinity: emptyAffinity(),
  cold: 0,
  heat: 0,
  mods: emptyMods(),
  runewords: [],
});

/** Runeword formed by the sockets, if every socket is filled in that exact order. */
export function runewordOf(item: GearItem): RunewordDef | null {
  if (!item.sockets.length || item.sockets.some((s) => !s)) return null;
  const fams = item.sockets.map((s) => ITEMS[s!].family);
  return RUNEWORDS.find((w) => w.runes.length === fams.length && w.runes.every((f, i) => f === fams[i])) ?? null;
}

/** Base stats of a piece at its level and rarity. */
export function baseStatsOf(item: GearItem): Partial<Stats> {
  const b = GEAR_BASES[item.base];
  const k = RARITIES[item.rarity].mult * (1 + (item.level - 1) * 0.06);
  const out: Partial<Stats> = {};
  for (const st of STAT_IDS) if (b.stats[st]) out[st] = Math.max(1, Math.round(b.stats[st]! * k));
  return out;
}

export function itemBonus(item: GearItem, into = emptyBonus(), share = 1): GearBonus {
  const b = GEAR_BASES[item.base];
  const st = baseStatsOf(item);
  for (const s of STAT_IDS) into.stats[s] += Math.round((st[s] ?? 0) * share);
  if (b.element) {
    into.affinity[b.element] += 4 * share;
    into.mods.element[b.element] = (into.mods.element[b.element] ?? 0) + 0.08 * share;
  }
  into.cold += (b.cold ?? 0) * share;
  into.heat += (b.heat ?? 0) * share;
  for (const a of item.affixes) {
    switch (a.id) {
      case 'forca':
      case 'velocidade':
      case 'defesa':
      case 'mente':
        into.stats[a.id] += Math.round(a.value * share);
        break;
      case 'vida':
        into.mods.maxHp += a.value * share;
        break;
      case 'critico':
        into.mods.crit += a.value * share;
        break;
      case 'vampiro':
        into.mods.lifesteal += a.value * share;
        break;
      case 'elemental':
        if (a.element) into.mods.element[a.element] = (into.mods.element[a.element] ?? 0) + a.value * share;
        break;
      case 'abrigo':
        into.cold += a.value * share;
        break;
      case 'frescor':
        into.heat += a.value * share;
        break;
      case 'energia':
        into.mods.energyRegen += a.value * share;
        break;
      case 'reflexo':
        into.mods.dodgeCd += a.value * share;
        break;
    }
  }
  for (const r of item.sockets) {
    const e = r ? ITEMS[r].rune : undefined;
    if (!e) continue;
    for (const s of STAT_IDS) into.stats[s] += Math.round((e.stats?.[s] ?? 0) * share);
    for (const el of ELEMENT_IDS) into.affinity[el] += (e.affinity?.[el] ?? 0) * share;
    into.cold += (e.cold ?? 0) * share;
    into.heat += (e.heat ?? 0) * share;
  }
  const word = runewordOf(item);
  if (word) {
    const w = word.bonus;
    into.runewords.push(word.name);
    for (const s of STAT_IDS) into.stats[s] += w.stats?.[s] ?? 0;
    into.mods.melee += w.melee ?? 0;
    into.mods.spell += w.spell ?? 0;
    into.mods.defense += w.defense ?? 0;
    into.mods.maxHp += w.maxHp ?? 0;
    into.mods.speed += w.speed ?? 0;
    into.mods.crit += w.crit ?? 0;
    into.mods.lifesteal += w.lifesteal ?? 0;
    into.mods.energyRegen += w.energyRegen ?? 0;
    for (const [el, v] of Object.entries(w.element ?? {})) into.mods.element[el as ElementId] = (into.mods.element[el as ElementId] ?? 0) + (v ?? 0);
  }
  return into;
}

/** Everything worn adds up. A base built for two weapons gets a bonus when both hands hold one. */
export function gearBonus(g: GearState, dualWeapon = 0): GearBonus {
  const out = emptyBonus();
  const dual = g.equipped.arma1 && g.equipped.arma2 ? 1 + dualWeapon : 1;
  for (const [slot, item] of Object.entries(g.equipped) as Array<[GearSlot, GearItem | undefined]>) {
    if (item) itemBonus(item, out, slot === 'arma1' || slot === 'arma2' ? dual : 1);
  }
  return out;
}

/** Merges skill and gear mods. */
export function addMods(a: SkillMods, b: SkillMods): SkillMods {
  const element: Partial<Record<ElementId, number>> = { ...a.element };
  for (const [el, v] of Object.entries(b.element)) element[el as ElementId] = (element[el as ElementId] ?? 0) + (v ?? 0);
  return {
    melee: a.melee + b.melee,
    spell: a.spell + b.spell,
    defense: a.defense + b.defense,
    maxHp: a.maxHp + b.maxHp,
    speed: a.speed + b.speed,
    crit: a.crit + b.crit,
    energyRegen: a.energyRegen + b.energyRegen,
    lifesteal: a.lifesteal + b.lifesteal,
    statusPower: a.statusPower + b.statusPower,
    dodgeCd: Math.min(0.6, a.dodgeCd + b.dodgeCd),
    element,
  };
}

export function gearName(item: GearItem): string {
  const b = GEAR_BASES[item.base];
  const word = item.affixes[0] ? ` ${AFFIXES[item.affixes[0].id].word}` : '';
  return `${b.name}${word}`;
}

export function affixText(a: Affix): string {
  return AFFIXES[a.id].text(a.value, a.element);
}

/** Sell value: the forge price of the materials, scaled by rarity. */
export function gearValue(item: GearItem): number {
  const b = GEAR_BASES[item.base];
  const mats = b.materials.reduce((n, [id, q]) => n + ITEMS[id].value * q, 0);
  return Math.round((mats + b.brilhos) * RARITIES[item.rarity].mult * (1 + item.level * 0.05) * 0.4);
}

// ---------- Equip ----------

const findBag = (g: GearState, uid: number) => g.bag.findIndex((i) => i.uid === uid);

/** Slot a piece would go to: its own, or for weapons the empty hand (else hand 1). */
export function defaultSlot(g: GearState, item: GearItem): GearSlot {
  const slots = slotsFor(GEAR_BASES[item.base].type);
  return slots.find((s) => !g.equipped[s]) ?? slots[0];
}

export function equipGear(g: GearState, uid: number, slot?: GearSlot): ActionResult {
  const i = findBag(g, uid);
  if (i < 0) return { ok: false, message: tr('sistemas.gear.equipGear.peca_nao_encontrada') };
  const item = g.bag[i];
  const target = slot ?? defaultSlot(g, item);
  if (!slotsFor(GEAR_BASES[item.base].type).includes(target)) return { ok: false, message: tr('sistemas.gear.equipGear.essa_peca_nao_vai') };
  const previous = g.equipped[target];
  g.bag.splice(i, 1);
  if (previous) g.bag.splice(i, 0, previous);
  g.equipped[target] = item;
  return { ok: true, message: `${gearName(item)} equipado.` };
}

export function unequipGear(g: GearState, slot: GearSlot): ActionResult {
  const item = g.equipped[slot];
  if (!item) return { ok: false, message: tr('sistemas.gear.unequipGear.espaco_vazio') };
  if (g.bag.length >= GEAR_BAG) return { ok: false, message: tr('sistemas.gear.unequipGear.mochila_equipamentos_esta_cheia') };
  delete g.equipped[slot];
  g.bag.push(item);
  return { ok: true, message: `${gearName(item)} guardado.` };
}

/** Stat changes if `item` replaced what is in `slot` (for the green/red comparison). */
export function compareGear(g: GearState, item: GearItem, slot: GearSlot, dualWeapon = 0): { stats: Stats; before: GearBonus; after: GearBonus } {
  const before = gearBonus(g, dualWeapon);
  const probe: GearState = { ...g, equipped: { ...g.equipped, [slot]: item } };
  const after = gearBonus(probe, dualWeapon);
  const stats = { forca: 0, velocidade: 0, defesa: 0, mente: 0 } as Stats;
  for (const s of STAT_IDS) stats[s] = after.stats[s] - before.stats[s];
  return { stats, before, after };
}

export const allGear = (g: GearState): GearItem[] => [...Object.values(g.equipped).filter((x): x is GearItem => !!x), ...g.bag];
export const findGear = (g: GearState, uid: number): GearItem | null => allGear(g).find((i) => i.uid === uid) ?? null;

// ---------- Forge ----------

export function missingFor(s: Session, id: GearBaseId): Array<[ItemId, number]> {
  return GEAR_BASES[id].materials.map(([mat, q]) => [mat, Math.max(0, q - countOf(s.inventory, mat))] as [ItemId, number]).filter(([, q]) => q > 0);
}

export function craftBlock(s: Session, id: GearBaseId, free = false): string | null {
  const b = GEAR_BASES[id];
  if (!s.gear.recipes.includes(id)) return tr('sistemas.gear.craftBlock.molde_desconhecido');
  if (s.monster.level < b.level) return tr('sistemas.gear.craftBlock.precisa_nivel', { level: b.level });
  if (s.gear.bag.length >= GEAR_BAG) return tr('sistemas.gear.craftBlock.mochila_equipamentos_esta_cheia');
  if (free) return null;
  const miss = missingFor(s, id);
  if (miss.length) return tr('sistemas.gear.craftBlock.falta', { lista: miss.map(([m, q]) => `${q}× ${ITEMS[m].name}`).join(', ') });
  if (s.wallet < b.brilhos) return tr('sistemas.gear.craftBlock.faltam_brilhos', { valor: b.brilhos - s.wallet });
  return null;
}

/** Spends the materials and Brilhos and rolls a new piece at the monster's level. */
export function craft(s: Session, id: GearBaseId, rng: Rng, free = false): ActionResult & { item?: GearItem } {
  const block = craftBlock(s, id, free);
  if (block) return { ok: false, message: block };
  const b = GEAR_BASES[id];
  // Phase 32: a refining material in the bag is spent too, and the piece comes out at its grade.
  const ref = free ? null : refinoOf(s, id);
  if (!free) {
    for (const [mat, q] of b.materials) removeItem(s.inventory, mat, q);
    s.wallet -= b.brilhos;
    if (ref) removeItem(s.inventory, ref.item, ref.qty);
  }
  const grau: MaterialGrade = ref ? materialGradeOf(ref.item) : 1;
  const luck = Math.min(0.5, s.monster.level / 60) + (grau - 1) * REFINO_LUCK;
  const item = rollGear(id, s.monster.level + (grau - 1) * REFINO_LEVELS, rollRarity(rng, luck), s.gear.nextUid++, rng);
  item.grau = grau;
  s.gear.bag.push(item);
  const refined = ref ? tr('sistemas.gear.craft.refinada', { nome: ITEMS[ref.item].name }) : '';
  return { ok: true, message: tr('sistemas.gear.craft.forjou', { gearName: gearName(item), nome: RARITIES[item.rarity].name, refined }), item };
}

/** Phase 32: the refining material of a recipe, when the bag holds enough of it. */
export function refinoOf(s: Session, id: GearBaseId): { item: ItemId; qty: number } | null {
  const r = FORGE_REFINO[id];
  return r && countOf(s.inventory, r.item) >= r.qty ? r : null;
}

export function learnRecipe(g: GearState, id: GearBaseId): boolean {
  if (g.recipes.includes(id)) return false;
  g.recipes.push(id);
  return true;
}

/** Breaks a piece into about half of its materials; runes in it come back. */
export function salvage(s: Session, uid: number): ActionResult {
  const i = findBag(s.gear, uid);
  if (i < 0) return { ok: false, message: tr('sistemas.gear.salvage.so_desmontar_pecas_guardadas') };
  const item = s.gear.bag[i];
  const runes = item.sockets.filter((r): r is RuneId => !!r);
  const back = GEAR_BASES[item.base].materials.map(([m, q]) => [m, Math.max(1, Math.floor(q / 2))] as [ItemId, number]);
  const needs = [...back, ...runes.map((r) => [r, 1] as [ItemId, number])];
  if (needs.some(([m, q]) => spaceFor(s.inventory, m, q) < q)) return { ok: false, message: tr('sistemas.gear.salvage.bolsa_esta_cheia') };
  s.gear.bag.splice(i, 1);
  for (const [m, q] of needs) addItem(s.inventory, m, q);
  return {
    ok: true,
    message: tr('sistemas.gear.salvage.desmontou', { gearName: gearName(item), lista: back.map(([m, q]) => `${q}× ${ITEMS[m].name}`).join(', ') }),
  };
}

// ---------- Runes ----------

export function socketRune(s: Session, uid: number, socket: number, rune: RuneId): ActionResult {
  const item = findGear(s.gear, uid);
  if (!item) return { ok: false, message: tr('sistemas.gear.socketRune.peca_nao_encontrada') };
  if (socket < 0 || socket >= item.sockets.length) return { ok: false, message: tr('sistemas.gear.socketRune.essa_peca_nao_tem') };
  if (item.sockets[socket]) return { ok: false, message: tr('sistemas.gear.socketRune.encaixe_ja_tem_runa') };
  if (ITEMS[rune].kind !== 'runa' || countOf(s.inventory, rune) < 1) return { ok: false, message: tr('sistemas.gear.socketRune.voce_nao_tem_essa') };
  removeItem(s.inventory, rune, 1);
  item.sockets[socket] = rune;
  const word = runewordOf(item);
  return {
    ok: true,
    message: word ? tr('sistemas.gear.socketRune.encaixada_palavra_runica', { nome: ITEMS[rune].name, nome2: word.name }) : `${ITEMS[rune].name} encaixada.`,
  };
}

export function unsocketRune(s: Session, uid: number, socket: number, free = false): ActionResult {
  const item = findGear(s.gear, uid);
  const rune = item?.sockets[socket];
  if (!item || !rune) return { ok: false, message: tr('sistemas.gear.unsocketRune.encaixe_vazio') };
  const cost = free ? 0 : unsocketCost(ITEMS[rune].tier ?? 1);
  if (s.wallet < cost) return { ok: false, message: tr('sistemas.gear.unsocketRune.tirar_runa_custa_brilhos', { cost }) };
  if (spaceFor(s.inventory, rune, 1) < 1) return { ok: false, message: tr('sistemas.gear.unsocketRune.bolsa_esta_cheia') };
  s.wallet -= cost;
  item.sockets[socket] = null;
  addItem(s.inventory, rune, 1);
  return {
    ok: true,
    message: tr('sistemas.gear.unsocketRune.voltou_bolsa', { nome: ITEMS[rune].name, valor: cost ? tr('sistemas.gear.unsocketRune.brilhos', { cost }) : '' }),
  };
}

/** Three equal runes become one of the next tier. */
export function fuseRunes(s: Session, rune: RuneId, free = false): ActionResult {
  const d = ITEMS[rune];
  if (!d.family || !d.tier) return { ok: false, message: tr('sistemas.gear.fuseRunes.isso_nao_runa') };
  if (d.tier >= 3) return { ok: false, message: tr('sistemas.gear.fuseRunes.essa_runa_ja_esta') };
  if (countOf(s.inventory, rune) < 3) return { ok: false, message: tr('sistemas.gear.fuseRunes.precisa_3', { nome: d.name }) };
  const cost = free ? 0 : fuseCost(d.tier);
  if (s.wallet < cost) return { ok: false, message: tr('sistemas.gear.fuseRunes.fundir_custa_brilhos', { cost }) };
  const next = runeId(d.family, (d.tier + 1) as 2 | 3);
  removeItem(s.inventory, rune, 3);
  addItem(s.inventory, next, 1);
  s.wallet -= cost;
  return { ok: true, message: tr('sistemas.gear.fuseRunes.3_viraram', { nome: d.name, nome2: ITEMS[next].name }) };
}

// ---------- Drops ----------

/** Pattern a wild of this biome can teach (one not known yet). */
export function patternFor(g: GearState, biome: BiomeId, rng: Rng): GearBaseId | null {
  const pool = GEAR_BASE_IDS.filter((id) => GEAR_BASES[id].biome === biome && !g.recipes.includes(id));
  return pool.length ? pool[Math.floor(rng() * pool.length)] : null;
}

/** A finished piece dropped by a wild: any piece of its biome or a starter one. */
export function dropGear(g: GearState, biome: BiomeId, level: number, rng: Rng): GearItem {
  const pool = GEAR_BASE_IDS.filter((id) => GEAR_BASES[id].biome === biome || GEAR_BASES[id].starter);
  const id = pool[Math.floor(rng() * pool.length)];
  return rollGear(id, level, rollRarity(rng, 0.2), g.nextUid++, rng);
}
