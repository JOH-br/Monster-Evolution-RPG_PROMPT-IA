import { clamp } from '../core/math';
import { hashCell, mulberry32, type Rng } from '../core/rng';
import {
  BRANCH_LABEL,
  EMPTY_PARTS,
  EXCLUSIVE_PARTS,
  gene,
  PART_SLOT_LABEL,
  PART_SLOTS,
  partsOfSlot,
  PARTS,
  type PartDef,
  type PartGene,
  type PartSlot,
} from '../data/body';
import { ELEMENTS, STAT_IDS, STAT_LABEL, type ElementId, type StatId } from '../data/elements';
import { LINEAGES } from '../data/lineages';
import { LINEAGE_LOOK } from './body';
import {
  AFFINITY_ELEMENTAL,
  careScore,
  evolutionPlan,
  evolve,
  NOBRE_CARE,
  NOBRE_FAINTS,
  SOMBRIO_CARE,
  SOMBRIO_FAINTS,
  strongestElement,
  type EvolutionPlan,
  type EvolutionResult,
} from './evolution';
import { bodyStage, maxHpFor, speciesOf, type MonsterState } from './monster';

import { t, L, ativarTextos } from '../i18n';
/** Levels of the four merges. Merges 1 and 2 also change the archetype; 3 and 4 refine the body. */
export const MERGE_LEVELS = [5, 9, 15, 22] as const;
export const MAX_MERGES = MERGE_LEVELS.length;
export const OFFERS_PER_MERGE = 3;

/** Title added to the archetype name after the third and fourth merges. */
const STAGE_TITLE: Record<number, string> = { 4: L('sistemas.merge.stageTitle.4'), 5: L('sistemas.merge.stageTitle.5') };

/** Parts that grow on well-kept monsters, and on those with a hard life. */
const NOBRE_PARTS = new Set(['coroa', 'asas', 'leque', 'elmo', 'galhada', 'carapaca', 'nadadeira', 'barbatana', 'antenas']);
const BRAVIO_PARTS = new Set(['espinhos', 'laminas', 'mandibula', 'ferrao', 'garras', 'clava', 'chifres', 'chamas']);

export type Temper = 'nobre' | 'bravio' | 'neutro';

export function temperOf(m: MonsterState): Temper {
  const care = careScore(m);
  const faints = m.care.desmaios;
  if (care >= NOBRE_CARE && faints <= NOBRE_FAINTS) return 'nobre';
  if (care < SOMBRIO_CARE || faints >= SOMBRIO_FAINTS) return 'bravio';
  return 'neutro';
}

/** Archetype name: the species, plus a title after merges 3 and 4. */
export function archetypeName(m: MonsterState): string {
  return titled(speciesOf(m).name, bodyStage(m));
}

/** A species name with the title of a body stage (4: Desperto, 5: Ancestral). */
export function titled(name: string, stage: number): string {
  const title = STAGE_TITLE[stage];
  return title ? `${name} ${title}` : name;
}

export const nextMergeLevel = (m: MonsterState): number | null => (m.merges < MAX_MERGES ? MERGE_LEVELS[m.merges] : null);
export const mergeDue = (m: MonsterState): boolean => m.merges < MAX_MERGES && m.level >= MERGE_LEVELS[m.merges];

export interface MergeOffer {
  slot: PartSlot;
  gene: PartGene;
  bonus: Partial<Record<StatId, number>>;
  branch: string | null;
  /** Why this part, in plain words. */
  reasons: string[];
}

export interface MergePlan {
  /** 0..3: which merge this is. */
  index: number;
  level: number;
  /** Archetype change of merges 1 and 2 (null for 3 and 4). */
  species: EvolutionPlan | null;
}

interface Weighted {
  part: PartDef;
  weight: number;
  reasons: string[];
}

function bestStat(m: MonsterState): StatId {
  return [...STAT_IDS].sort((a, b) => m.stats[b] - m.stats[a])[0];
}

/** How likely each part of a slot is to be offered, and why. The current part and empty parts are never offered. */
export function partWeights(m: MonsterState, slot: PartSlot): Weighted[] {
  const temper = temperOf(m);
  const best = bestStat(m);
  const look = LINEAGE_LOOK[m.lineage];
  const lineageParts = new Set([look.head, look.arms, look.back, look.tail]);
  const essence = topEssence(m);
  return partsOfSlot(slot)
    .filter((p) => p.id !== m.parts[slot].id && !EMPTY_PARTS.includes(p.id) && !EXCLUSIVE_PARTS.includes(p.id))
    .map((part) => {
      let weight = 1;
      const reasons: string[] = [];
      if (part.element) {
        const a = m.affinity[part.element];
        weight *= 1 + a / 25;
        if (a >= 15) reasons.push(t('sistemas.merge.partWeights.afinidade', { nome: ELEMENTS[part.element].name }));
        if (essence && essence === part.element) {
          weight *= 2.5;
          reasons.push(t('sistemas.merge.partWeights.essencia_guardada', { nome: ELEMENTS[essence].name }));
        }
      }
      if ((part.bonus[best] ?? 0) > 0) {
        weight *= 1.6;
        reasons.push(t('sistemas.merge.partWeights.combina_destaque', { valor: STAT_LABEL[best] }));
      }
      if (temper === 'nobre' && NOBRE_PARTS.has(part.id)) {
        weight *= 2;
        reasons.push(t('sistemas.merge.partWeights.cresce_quem_bem_cuidado'));
      }
      if (temper === 'bravio' && BRAVIO_PARTS.has(part.id)) {
        weight *= 2;
        reasons.push(t('sistemas.merge.partWeights.vida_dura_deixou_essa'));
      }
      if (lineageParts.has(part.id)) {
        weight *= 1.5;
        reasons.push(t('sistemas.merge.partWeights.tipico_linhagem', { nome: LINEAGES[m.lineage].name }));
      }
      if (reasons.length === 0) reasons.push(t('sistemas.merge.partWeights.mutacao_ao_acaso'));
      return { part, weight, reasons };
    });
}

function topEssence(m: MonsterState): ElementId | null {
  let best: ElementId | null = null;
  for (const [e, n] of Object.entries(m.essences) as Array<[ElementId, number]>) {
    if (n > 0 && (!best || n > (m.essences[best] ?? 0))) best = e;
  }
  return best;
}

function weightedPick<T extends { weight: number }>(list: T[], rng: Rng): T | null {
  const total = list.reduce((a, x) => a + x.weight, 0);
  if (total <= 0) return null;
  let r = rng() * total;
  for (const x of list) {
    r -= x.weight;
    if (r < 0) return x;
  }
  return list[list.length - 1];
}

function toOffer(m: MonsterState, w: Weighted, rng: Rng): MergeOffer {
  const tier = clamp(m.merges + 1, 1, 4);
  const strong = strongestElement(m.affinity);
  const essence = topEssence(m);
  // The part's own element; a strong affinity (or a kept essence) may tint it instead.
  let element: ElementId | null = w.part.element;
  const reasons = [...w.reasons];
  if (essence && w.part.element !== essence && rng() < 0.5) {
    element = essence;
    reasons.push(t('sistemas.merge.toOffer.infundida', { nome: ELEMENTS[essence].name }));
  } else if (m.affinity[strong] >= AFFINITY_ELEMENTAL && strong !== w.part.element && rng() < 0.4) {
    element = strong;
    reasons.push(t('sistemas.merge.toOffer.tingida_por', { nome: ELEMENTS[strong].name }));
  }
  const bonus: Partial<Record<StatId, number>> = {};
  for (const [st, n] of Object.entries(w.part.bonus) as Array<[StatId, number]>) bonus[st] = n * tier;
  return {
    slot: w.part.slot,
    gene: gene(w.part.id, tier, element),
    bonus,
    branch: w.part.branch,
    reasons,
  };
}

/**
 * The offers of the next merge. Without `slot`: up to three parts, each from a different slot, drawn by weight.
 * With `slot`: up to three parts of that slot. Same monster, same merge, same slot: same offers.
 */
export function offersFor(m: MonsterState, slot?: PartSlot): MergeOffer[] {
  const rng = mulberry32(hashCell(m.seed, m.merges * 13 + (slot ? PART_SLOTS.indexOf(slot) + 1 : 0), 4217));
  const out: MergeOffer[] = [];
  if (slot) {
    const pool = partWeights(m, slot);
    while (out.length < OFFERS_PER_MERGE && pool.length) {
      const w = weightedPick(pool, rng);
      if (!w) break;
      pool.splice(pool.indexOf(w), 1);
      out.push(toOffer(m, w, rng));
    }
    return out;
  }
  const slots = PART_SLOTS.map((s) => {
    const parts = partWeights(m, s);
    return { slot: s, parts, weight: parts.reduce((a, p) => a + p.weight, 0) };
  }).filter((s) => s.parts.length);
  while (out.length < OFFERS_PER_MERGE && slots.length) {
    const s = weightedPick(slots, rng);
    if (!s) break;
    slots.splice(slots.indexOf(s), 1);
    const w = weightedPick(s.parts, rng);
    if (w) out.push(toOffer(m, w, rng));
  }
  return out;
}

/** The merge to do now, or null. Merges 1 and 2 carry the archetype change. */
export function mergePlan(m: MonsterState): MergePlan | null {
  if (!mergeDue(m)) return null;
  const index = m.merges;
  return {
    index,
    level: MERGE_LEVELS[index],
    species: index < 2 ? evolutionPlan(m) : null,
  };
}

export interface MergeResult {
  offer: MergeOffer;
  /** The archetype change, when this merge had one. */
  evolution: EvolutionResult | null;
  /** Stat gains of the merge itself plus the part's bonus. */
  gains: Record<StatId, number>;
  archetype: string;
  stage: number;
}

/** Applies the archetype change of the plan (if any). Call before showing the offers: they depend on the new lineage. */
export function applyArchetype(m: MonsterState, plan: MergePlan): EvolutionResult | null {
  return plan.species ? evolve(m, plan.species) : null;
}

/**
 * Applies the chosen mutation: the slot gets the new part, the other parts grow a tier,
 * the part's bonus is added and the monster heals. Hatchlings also grow little arms at the first merge.
 */
export function applyMerge(m: MonsterState, plan: MergePlan, offer: MergeOffer, evolution: EvolutionResult | null): MergeResult {
  const gains = { forca: 0, velocidade: 0, defesa: 0, mente: 0 } as Record<StatId, number>;
  if (!evolution) {
    // Merges 3 and 4 have no archetype change: a smaller boost of their own.
    const def = LINEAGES[m.lineage];
    gains[def.primary] += 3;
    gains[def.secondary] += 2;
    for (const st of STAT_IDS) gains[st] += 1;
  }
  for (const [st, n] of Object.entries(offer.bonus) as Array<[StatId, number]>) gains[st] += n;
  for (const st of STAT_IDS) m.stats[st] += gains[st];
  for (const slot of PART_SLOTS) {
    if (slot !== offer.slot)
      m.parts[slot] = {
        ...m.parts[slot],
        tier: clamp(m.parts[slot].tier + 1, 1, 4),
      };
  }
  if (plan.index === 0 && offer.slot !== 'bracos' && m.parts.bracos.id === 'semBraco') m.parts.bracos = gene('patinhas', 1);
  m.parts[offer.slot] = { ...offer.gene };
  m.merges = plan.index + 1;
  m.history.push({
    level: m.level,
    slot: offer.slot,
    part: offer.gene.id,
    element: offer.gene.element,
    archetype: m.speciesId,
  });
  // An essence is spent when the chosen part carries its element.
  const el = offer.gene.element;
  if (el && (m.essences[el] ?? 0) > 0) {
    m.essences[el] = (m.essences[el] ?? 0) - 1;
    if (!m.essences[el]) delete m.essences[el];
  }
  m.maxHp = maxHpFor(m.stats, m.level);
  m.hp = m.maxHp;
  if (evolution) for (const st of STAT_IDS) gains[st] += evolution.gains[st];
  return {
    offer,
    evolution,
    gains,
    archetype: archetypeName(m),
    stage: bodyStage(m),
  };
}

export interface LikelyOffer {
  slot: PartSlot;
  part: PartDef;
  /** Share of the total weight (0..1): a rough chance of showing up among the suggested offers. */
  chance: number;
  reasons: string[];
}

/** Most likely parts for the next merge, for the genealogy screen. */
export function likelyOffers(m: MonsterState, n = 5): LikelyOffer[] {
  const all = PART_SLOTS.flatMap((slot) => partWeights(m, slot).map((w) => ({ slot, ...w })));
  const total = all.reduce((a, w) => a + w.weight, 0) || 1;
  return all
    .sort((a, b) => b.weight - a.weight)
    .slice(0, n)
    .map((w) => ({
      slot: w.slot,
      part: w.part,
      chance: Math.min(1, (w.weight / total) * OFFERS_PER_MERGE),
      reasons: w.reasons,
    }));
}

/** One line per offer, for cards and tests. */
export function offerLabel(o: MergeOffer): string {
  const p = PARTS[o.gene.id];
  const el = o.gene.element ? ` de ${ELEMENTS[o.gene.element].name}` : '';
  return `${PART_SLOT_LABEL[o.slot]}: ${p.name}${el}`;
}

export const branchLabel = (b: string | null): string | null => (b ? (BRANCH_LABEL[b] ?? b) : null);

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(MERGE_LEVELS, MAX_MERGES, OFFERS_PER_MERGE, STAGE_TITLE, NOBRE_PARTS, BRAVIO_PARTS);
