import { BRANCH_LABEL, PART_SLOTS, PARTS } from '../data/body';
import { ELEMENT_IDS, ELEMENTS, type Affinity, type ElementId } from '../data/elements';
import { BRANCH_SKILLS, SPELLS, type SpellDef } from '../data/spells';
import { topElements } from './combat';
import type { MonsterState } from './monster';

import { t, L, ativarTextos } from '../i18n';
/**
 * Skill tree (phase 9). It is generated from the monster: one group per element it leans to
 * (its two strongest affinities, whose spells are innate, plus the elements of its parts) and one
 * group per branch its body parts open. Merges change the parts, so the tree changes too.
 */

export type NodeKind = 'ativa' | 'melhoria' | 'passiva' | 'chave';
export const NODE_KIND_LABEL: Record<NodeKind, string> = {
  ativa: L('sistemas.skills.nodeKindLabel.ativa'),
  melhoria: L('sistemas.skills.nodeKindLabel.melhoria'),
  passiva: L('sistemas.skills.nodeKindLabel.passiva'),
  chave: L('sistemas.skills.nodeKindLabel.chave'),
};

export const ACTION_SLOTS = 4;
/** Points needed in the tree before a keystone can be taken. */
export const KEYSTONE_GATE = 5;
export const UPGRADE_POWER = 0.15;
export const UPGRADE_COOLDOWN = 0.08;

export interface SkillMods {
  melee: number;
  spell: number;
  defense: number;
  maxHp: number;
  speed: number;
  crit: number;
  energyRegen: number;
  /** Share of damage dealt that heals. */
  lifesteal: number;
  /** Longer and stronger status effects. */
  statusPower: number;
  /** Shorter dodge cooldown. */
  dodgeCd: number;
  /** Extra damage of skills of one element. */
  element: Partial<Record<ElementId, number>>;
}

export const emptyMods = (): SkillMods => ({
  melee: 0,
  spell: 0,
  defense: 0,
  maxHp: 0,
  speed: 0,
  crit: 0,
  energyRegen: 0,
  lifesteal: 0,
  statusPower: 0,
  dodgeCd: 0,
  element: {},
});

export interface SkillNode {
  id: string;
  kind: NodeKind;
  name: string;
  icon: string;
  description: string;
  maxRank: number;
  /** Group key ('el:fogo', 'br:garra', 'chave') and its title. */
  group: string;
  groupLabel: string;
  /** Node that needs at least one rank first. */
  requires: string | null;
  /** Known for free (the spells of the two strongest affinities). */
  innate?: boolean;
  active?: SpellDef;
  /** For a melhoria: the active it improves. */
  target?: string;
  /** Mods per rank. */
  mods?: Partial<Omit<SkillMods, 'element'>> & { element?: Partial<Record<ElementId, number>> };
  drawback?: string;
}

export interface SkillState {
  ranks: Record<string, number>;
  /** Node ids of the actives on the action bar (4 slots). */
  equipped: Array<string | null>;
  /** Points from quests and bosses. */
  bonus: number;
}

export const emptySkills = (): SkillState => ({ ranks: {}, equipped: [null, null, null, null], bonus: 0 });

/** Branch passives: one line each, a single rank. */
const BRANCH_PASSIVE: Record<string, { name: string; description: string; mods: SkillNode['mods'] }> = {
  mordida: { name: L('sistemas.skills.branchPassive.mordida.name'), description: L('sistemas.skills.branchPassive.mordida.description'), mods: { melee: 0.1 } },
  bicada: { name: L('sistemas.skills.branchPassive.bicada.name'), description: L('sistemas.skills.branchPassive.bicada.description'), mods: { crit: 0.05 } },
  cabecada: {
    name: L('sistemas.skills.branchPassive.cabecada.name'),
    description: L('sistemas.skills.branchPassive.cabecada.description'),
    mods: { defense: 0.1 },
  },
  investida: {
    name: L('sistemas.skills.branchPassive.investida.name'),
    description: L('sistemas.skills.branchPassive.investida.description'),
    mods: { speed: 0.08 },
  },
  faisca: { name: L('sistemas.skills.branchPassive.faisca.name'), description: L('sistemas.skills.branchPassive.faisca.description'), mods: { spell: 0.08 } },
  garra: { name: L('sistemas.skills.branchPassive.garra.name'), description: L('sistemas.skills.branchPassive.garra.description'), mods: { melee: 0.1 } },
  soco: { name: L('sistemas.skills.branchPassive.soco.name'), description: L('sistemas.skills.branchPassive.soco.description'), mods: { maxHp: 0.08 } },
  chicote: {
    name: L('sistemas.skills.branchPassive.chicote.name'),
    description: L('sistemas.skills.branchPassive.chicote.description'),
    mods: { statusPower: 0.15 },
  },
  voo: { name: L('sistemas.skills.branchPassive.voo.name'), description: L('sistemas.skills.branchPassive.voo.description'), mods: { dodgeCd: 0.25 } },
  espinho: {
    name: L('sistemas.skills.branchPassive.espinho.name'),
    description: L('sistemas.skills.branchPassive.espinho.description'),
    mods: { defense: 0.12 },
  },
  escudo: { name: L('sistemas.skills.branchPassive.escudo.name'), description: L('sistemas.skills.branchPassive.escudo.description'), mods: { defense: 0.15 } },
  aura: { name: L('sistemas.skills.branchPassive.aura.name'), description: L('sistemas.skills.branchPassive.aura.description'), mods: { energyRegen: 0.3 } },
  rabada: {
    name: L('sistemas.skills.branchPassive.rabada.name'),
    description: L('sistemas.skills.branchPassive.rabada.description'),
    mods: { maxHp: 0.06, melee: 0.05 },
  },
  veneno: {
    name: L('sistemas.skills.branchPassive.veneno.name'),
    description: L('sistemas.skills.branchPassive.veneno.description'),
    mods: { statusPower: 0.2 },
  },
};

/** Keystones: big gains with a clear drawback. */
const KEYSTONES: SkillNode[] = [
  {
    id: 'k:furia',
    kind: 'chave',
    name: L('sistemas.skills.keystones.0.name'),
    icon: '😤',
    description: L('sistemas.skills.keystones.0.description'),
    drawback: L('sistemas.skills.keystones.0.drawback'),
    mods: { melee: 0.25, defense: -0.15 },
  },
  {
    id: 'k:vidro',
    kind: 'chave',
    name: L('sistemas.skills.keystones.1.name'),
    icon: '🔮',
    description: L('sistemas.skills.keystones.1.description'),
    drawback: L('sistemas.skills.keystones.1.drawback'),
    mods: { spell: 0.3, maxHp: -0.2 },
  },
  {
    id: 'k:casca',
    kind: 'chave',
    name: L('sistemas.skills.keystones.2.name'),
    icon: '🪨',
    description: L('sistemas.skills.keystones.2.description'),
    drawback: L('sistemas.skills.keystones.2.drawback'),
    mods: { defense: 0.3, speed: -0.15 },
  },
  {
    id: 'k:sangue',
    kind: 'chave',
    name: L('sistemas.skills.keystones.3.name'),
    icon: '🩸',
    description: L('sistemas.skills.keystones.3.description'),
    drawback: L('sistemas.skills.keystones.3.drawback'),
    mods: { lifesteal: 0.08, energyRegen: -0.4 },
  },
].map((k) => ({ ...k, kind: 'chave' as const, maxRank: 1, group: 'chave', groupLabel: t('sistemas.skills.geral.chaves'), requires: null }));

/** Elements in the tree: the two strongest affinities, then the elements carried by the parts. */
export function treeElements(m: MonsterState, affinity: Affinity = m.affinity): { innate: ElementId[]; all: ElementId[] } {
  const innate = topElements(affinity);
  const fromParts = PART_SLOTS.map((s) => m.parts[s].element ?? PARTS[m.parts[s].id].element).filter((e): e is ElementId => !!e);
  const all = [...new Set([...innate, ...fromParts])].sort((a, b) => ELEMENT_IDS.indexOf(a) - ELEMENT_IDS.indexOf(b));
  return { innate, all };
}

/** Branches opened by the body parts, in slot order. */
export function treeBranches(m: MonsterState): string[] {
  const out: string[] = [];
  for (const s of PART_SLOTS) {
    const b = PARTS[m.parts[s].id].branch;
    if (b && BRANCH_SKILLS[b] && !out.includes(b)) out.push(b);
  }
  return out;
}

export function skillTree(m: MonsterState, affinity: Affinity = m.affinity): SkillNode[] {
  const nodes: SkillNode[] = [];
  const { innate, all } = treeElements(m, affinity);
  for (const e of all) {
    const spell = SPELLS[e];
    const group = `el:${e}`;
    const label = ELEMENTS[e].name;
    const id = `e:${e}`;
    nodes.push({
      id,
      kind: 'ativa',
      name: spell.name,
      icon: spell.icon,
      description: spell.description,
      maxRank: 1,
      group,
      groupLabel: label,
      requires: null,
      innate: innate.includes(e),
      active: spell,
    });
    nodes.push({
      id: `${id}:up`,
      kind: 'melhoria',
      name: `${spell.name} +`,
      icon: '⬆️',
      description: t('sistemas.skills.skillTree.dano_recarga_por_nivel', { valor: UPGRADE_POWER * 100, valor2: UPGRADE_COOLDOWN * 100 }),
      maxRank: 3,
      group,
      groupLabel: label,
      requires: id,
      target: id,
    });
    nodes.push({
      id: `${id}:pas`,
      kind: 'passiva',
      name: t('sistemas.skills.skillTree.afinidade', { label }),
      icon: spell.icon,
      description: t('sistemas.skills.skillTree.12_dano_habilidades', { label }),
      maxRank: 1,
      group,
      groupLabel: label,
      requires: id,
      mods: { element: { [e]: 0.12 } },
    });
  }
  for (const b of treeBranches(m)) {
    const skill = BRANCH_SKILLS[b];
    const group = `br:${b}`;
    const label = BRANCH_LABEL[b] ?? b;
    const id = `b:${b}`;
    const pas = BRANCH_PASSIVE[b];
    nodes.push({
      id,
      kind: 'ativa',
      name: skill.name,
      icon: skill.icon,
      description: skill.description,
      maxRank: 1,
      group,
      groupLabel: label,
      requires: null,
      active: skill,
    });
    nodes.push({
      id: `${id}:up`,
      kind: 'melhoria',
      name: `${skill.name} +`,
      icon: '⬆️',
      description: t('sistemas.skills.skillTree.dano_recarga_por_nivel', { valor: UPGRADE_POWER * 100, valor2: UPGRADE_COOLDOWN * 100 }),
      maxRank: 3,
      group,
      groupLabel: label,
      requires: id,
      target: id,
    });
    if (pas)
      nodes.push({
        id: `${id}:pas`,
        kind: 'passiva',
        name: pas.name,
        icon: '✦',
        description: pas.description,
        maxRank: 1,
        group,
        groupLabel: label,
        requires: id,
        mods: pas.mods,
      });
  }
  nodes.push(...KEYSTONES);
  return nodes;
}

const nodeMap = (m: MonsterState, affinity?: Affinity) => new Map(skillTree(m, affinity).map((n) => [n.id, n]));

export const rankOf = (m: MonsterState, id: string): number => m.skills.ranks[id] ?? 0;

/** 1 point per level after the first, plus quest and boss points. */
export const totalPoints = (m: MonsterState): number => m.level - 1 + m.skills.bonus;
export const spentPoints = (m: MonsterState): number => Object.values(m.skills.ranks).reduce((a, n) => a + n, 0);
export const availablePoints = (m: MonsterState): number => totalPoints(m) - spentPoints(m);

/** Why a node cannot take another rank now, or null if it can. */
export function learnBlock(m: MonsterState, id: string, affinity?: Affinity): string | null {
  const n = nodeMap(m, affinity).get(id);
  if (!n) return t('sistemas.skills.learnBlock.este_ramo_nao_existe');
  if (n.innate) return t('sistemas.skills.learnBlock.ja_conhece_vem_afinidade');
  if (rankOf(m, id) >= n.maxRank) return t('sistemas.skills.learnBlock.ja_esta_maximo');
  if (availablePoints(m) <= 0) return t('sistemas.skills.learnBlock.sem_pontos_cada_nivel');
  if (n.requires && rankOf(m, n.requires) <= 0 && !nodeMap(m, affinity).get(n.requires)?.innate)
    return t('sistemas.skills.learnBlock.aprenda_habilidade_ativa_ramo');
  if (n.kind === 'chave' && spentPoints(m) < KEYSTONE_GATE) return t('sistemas.skills.learnBlock.gaste_pontos_arvore_antes', { KEYSTONE_GATE });
  return null;
}

/** Adds a rank. A new active goes to the first free action slot. */
export function learn(m: MonsterState, id: string, affinity?: Affinity): boolean {
  if (learnBlock(m, id, affinity)) return false;
  m.skills.ranks[id] = rankOf(m, id) + 1;
  const n = nodeMap(m, affinity).get(id);
  if (n?.kind === 'ativa') {
    const free = m.skills.equipped.indexOf(null);
    if (free >= 0 && !m.skills.equipped.includes(id)) m.skills.equipped[free] = id;
  }
  return true;
}

/** Actives the monster can use: innate spells and learned skills of the current tree. */
export function knownActives(m: MonsterState, affinity?: Affinity): SkillNode[] {
  return skillTree(m, affinity).filter((n) => n.kind === 'ativa' && (n.innate || rankOf(m, n.id) > 0));
}

/** Keeps the action bar valid: unknown actives leave, empty slots get known ones (innate first). */
export function ensureEquipped(m: MonsterState, affinity?: Affinity): void {
  const known = knownActives(m, affinity).map((n) => n.id);
  const eq = m.skills.equipped.slice(0, ACTION_SLOTS);
  while (eq.length < ACTION_SLOTS) eq.push(null);
  for (let i = 0; i < ACTION_SLOTS; i++) if (eq[i] && !known.includes(eq[i]!)) eq[i] = null;
  for (const id of known) {
    if (eq.includes(id)) continue;
    const free = eq.indexOf(null);
    if (free < 0) break;
    eq[free] = id;
  }
  m.skills.equipped = eq;
}

/** Puts a known active in a slot (swapping with the slot it was in). */
export function equip(m: MonsterState, id: string, slot: number, affinity?: Affinity): boolean {
  if (slot < 0 || slot >= ACTION_SLOTS) return false;
  if (!knownActives(m, affinity).some((n) => n.id === id)) return false;
  const eq = m.skills.equipped;
  const from = eq.indexOf(id);
  if (from >= 0) eq[from] = eq[slot];
  eq[slot] = id;
  return true;
}

/** The active of a node with its upgrades applied. */
function upgraded(m: MonsterState, n: SkillNode): SpellDef {
  const base = n.active!;
  const r = rankOf(m, `${n.id}:up`);
  if (!r) return base;
  return { ...base, power: base.power * (1 + UPGRADE_POWER * r), cooldown: base.cooldown * (1 - UPGRADE_COOLDOWN * r) };
}

/** The four actives on the bar, upgraded. */
export function equippedActives(m: MonsterState, affinity?: Affinity): Array<SpellDef | null> {
  const map = nodeMap(m, affinity);
  return m.skills.equipped.slice(0, ACTION_SLOTS).map((id) => {
    const n = id ? map.get(id) : undefined;
    return n?.active && (n.innate || rankOf(m, n.id) > 0) ? upgraded(m, n) : null;
  });
}

/** Sum of passives, keystones and element passives. */
export function skillMods(m: MonsterState, affinity?: Affinity): SkillMods {
  const out = emptyMods();
  for (const n of skillTree(m, affinity)) {
    const r = rankOf(m, n.id);
    if (!r || !n.mods) continue;
    for (const [k, v] of Object.entries(n.mods)) {
      if (k === 'element') {
        for (const [e, x] of Object.entries(v as Record<ElementId, number>)) out.element[e as ElementId] = (out.element[e as ElementId] ?? 0) + x * r;
      } else {
        (out as unknown as Record<string, number>)[k] += (v as number) * r;
      }
    }
  }
  return out;
}

export const respecCost = (m: MonsterState): number => 40 + 20 * m.level;

export interface RespecPreview {
  refund: number;
  cost: number;
  /** Names of what would be forgotten. */
  lose: string[];
}

export function respecPreview(m: MonsterState, affinity?: Affinity): RespecPreview {
  const map = nodeMap(m, affinity);
  const lose = Object.entries(m.skills.ranks)
    .filter(([, r]) => r > 0)
    .map(([id, r]) => `${map.get(id)?.name ?? id}${r > 1 ? ` (${r})` : ''}`);
  return { refund: spentPoints(m), cost: respecCost(m), lose };
}

/** Forgets every learned rank; innate spells stay on the bar. */
export function respec(m: MonsterState, affinity?: Affinity): number {
  const refund = spentPoints(m);
  m.skills.ranks = {};
  m.skills.equipped = [null, null, null, null];
  ensureEquipped(m, affinity);
  return refund;
}

/**
 * After a merge: ranks of nodes that left the tree (a part was replaced) come back as points.
 * Returns the groups that closed and the points refunded.
 */
export function pruneSkills(m: MonsterState, affinity?: Affinity): { refund: number; closed: string[] } {
  const map = nodeMap(m, affinity);
  let refund = 0;
  const closed = new Set<string>();
  for (const [id, r] of Object.entries(m.skills.ranks)) {
    if (map.has(id)) continue;
    refund += r;
    delete m.skills.ranks[id];
    const [kind, key] = id.split(':');
    closed.add(kind === 'b' ? (BRANCH_LABEL[key] ?? key) : kind === 'e' ? (ELEMENTS[key as ElementId]?.name ?? key) : key);
  }
  ensureEquipped(m, affinity);
  return { refund, closed: [...closed] };
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(NODE_KIND_LABEL, ACTION_SLOTS, KEYSTONE_GATE, UPGRADE_POWER, UPGRADE_COOLDOWN, BRANCH_PASSIVE, KEYSTONES);
