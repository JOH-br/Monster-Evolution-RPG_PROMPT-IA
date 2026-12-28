import { ELEMENT_IDS, ELEMENTS, STAT_IDS, STAT_LABEL, type Affinity, type ElementId, type StatId } from '../data/elements';
import { formOf, type FormKind } from '../data/forms';
import { LINEAGE_IDS, LINEAGES, type LineageId } from '../data/lineages';
import { SPECIES, type SpeciesDef, type SpeciesId } from '../data/species';
import { maxHpFor, speciesOf, type MonsterState } from './monster';

/** Level at which each stage is reached. */
export const STAGE_LEVEL: Record<2 | 3, number> = { 2: 5, 3: 9 };

export const SOMBRIO_CARE = 0.45;
export const SOMBRIO_FAINTS = 3;
export const AFFINITY_ELEMENTAL = 40;
export const AFFINITY_CROSS = 45;
export const NOBRE_CARE = 0.6;
export const NOBRE_FAINTS = 1;

/** Share of tracked time spent well (fed, watered, comfortable). 1 until there is a minute of history. */
export function careScore(m: MonsterState): number {
  const c = m.care.seconds;
  const bad = c.faminto + c.sedento + c.frio + c.calor;
  const total = c.bemCuidado + bad;
  if (total < 60) return 1;
  return c.bemCuidado / total;
}

/** The lineage whose main element is `e` (each element leads exactly one lineage). */
export const lineageLedBy = (e: ElementId): LineageId | null => LINEAGE_IDS.find((l) => LINEAGES[l].elements[0] === e) ?? null;

export function strongestElement(a: Affinity): ElementId {
  return [...ELEMENT_IDS].sort((x, y) => a[y] - a[x] || ELEMENT_IDS.indexOf(x) - ELEMENT_IDS.indexOf(y))[0];
}

export interface EvolutionPlan {
  to: SpeciesId;
  lineage: LineageId;
  stage: 2 | 3;
  /** Why this form, in plain words for the player. */
  reasons: string[];
}

/** What the monster turns into now, or null if it is not time yet. Uses its own affinity (no runes). */
export function evolutionPlan(m: MonsterState): EvolutionPlan | null {
  const sp = speciesOf(m);
  const care = careScore(m);
  const faints = m.care.desmaios;
  const lineage = sp.lineage;

  if (sp.stage === 1 && m.level >= STAGE_LEVEL[2]) {
    const pick = (l: LineageId, form: FormKind, reasons: string[]): EvolutionPlan => ({
      to: formOf(l, form).id,
      lineage: l,
      stage: 2,
      reasons,
    });
    if (care < SOMBRIO_CARE || faints >= SOMBRIO_FAINTS) {
      const reasons: string[] = [];
      if (care < SOMBRIO_CARE) reasons.push('Passou muito tempo com fome, sede, frio ou calor.');
      if (faints >= SOMBRIO_FAINTS) reasons.push(`Desmaiou ${faints} vezes.`);
      return pick(lineage, 'S', reasons);
    }
    const top = strongestElement(m.affinity);
    const led = lineageLedBy(top);
    if (led && led !== lineage && m.affinity[top] >= AFFINITY_CROSS) {
      return pick(led, 'B', [
        `A afinidade com ${ELEMENTS[top].name} ficou mais forte que a da própria linhagem.`,
        `Mudou para a linhagem ${LINEAGES[led].name}.`,
      ]);
    }
    const own = LINEAGES[lineage].elements[0];
    if (m.affinity[own] >= AFFINITY_ELEMENTAL) {
      return pick(lineage, 'B', [`Afinidade com ${ELEMENTS[own].name} muito alta.`]);
    }
    const best = bestStat(m);
    return pick(lineage, 'A', [`Seguiu o caminho natural da linhagem ${LINEAGES[lineage].name}.`, `${STAT_LABEL[best]} em destaque.`]);
  }

  if (sp.stage === 2 && m.level >= STAGE_LEVEL[3]) {
    const nobre = care >= NOBRE_CARE && faints <= NOBRE_FAINTS;
    const reasons = nobre
      ? ['Foi muito bem cuidado.', faints === 0 ? 'Nunca desmaiou.' : 'Quase nunca desmaiou.']
      : [care < NOBRE_CARE ? 'Viveu uma vida dura, com fome, sede ou clima ruim.' : `Desmaiou ${faints} vezes.`];
    return { to: formOf(lineage, nobre ? 'nobre' : 'bravio').id, lineage, stage: 3, reasons };
  }
  return null;
}

function bestStat(m: MonsterState): StatId {
  return [...STAT_IDS].sort((a, b) => m.stats[b] - m.stats[a])[0];
}

export interface EvolutionResult {
  from: SpeciesDef;
  to: SpeciesDef;
  gains: Record<StatId, number>;
}

/** Applies the plan: new species and lineage, stat boost, full heal. */
export function evolve(m: MonsterState, plan: EvolutionPlan): EvolutionResult {
  const from = speciesOf(m);
  const to = SPECIES[plan.to];
  const def = LINEAGES[plan.lineage];
  const [main, second, rest] = plan.stage === 2 ? [3, 2, 1] : [5, 3, 2];
  const gains = { forca: rest, velocidade: rest, defesa: rest, mente: rest } as Record<StatId, number>;
  gains[def.primary] = main;
  gains[def.secondary] = second;
  for (const st of STAT_IDS) m.stats[st] += gains[st];
  // A default name (the species name) follows the new form; a chosen name stays.
  if (m.name === from.name) m.name = to.name;
  m.speciesId = to.id;
  m.lineage = plan.lineage;
  m.maxHp = maxHpFor(m.stats, m.level);
  m.hp = m.maxHp;
  return { from, to, gains };
}

/** Vague words for the player: affinity numbers stay hidden. */
export function affinityWord(v: number): string {
  if (v >= 45) return 'intensa';
  if (v >= 30) return 'forte';
  if (v >= 15) return 'média';
  if (v >= 5) return 'fraca';
  return 'quase nada';
}

/** Hint shown for an undiscovered form in the tree. */
export function formHint(sp: SpeciesDef): string {
  const el = ELEMENTS[LINEAGES[sp.lineage].elements[0]].name.toLowerCase();
  switch (sp.form) {
    case 'A':
      return 'Surge em quem segue o caminho natural da linhagem.';
    case 'B':
      return `Dizem que nasce quando a afinidade com ${el} arde forte por dentro.`;
    case 'S':
      return 'Aparece em quem passou fome, frio e tombos demais.';
    case 'nobre':
      return 'Só quem foi muito bem cuidado a vida toda chega aqui.';
    case 'bravio':
      return 'A vida dura deixa marcas. Às vezes, também deixa força.';
    default:
      return 'Nasce de um dos núcleos.';
  }
}

export const FORM_LABEL: Record<FormKind, string> = {
  A: 'Natural',
  B: 'Elemental',
  S: 'Sombrio',
  nobre: 'Nobre',
  bravio: 'Bravio',
};

/** The form the monster would take if it reached its next evolution level right now (null when final). */
export function tendency(m: MonsterState): EvolutionPlan | null {
  const sp = speciesOf(m);
  if (sp.stage === 3) return null;
  const probe = structuredClone(m);
  probe.level = Math.max(m.level, STAGE_LEVEL[sp.stage === 1 ? 2 : 3]);
  return evolutionPlan(probe);
}
