import { clamp } from '../core/math';
import { randRange, type Rng } from '../core/rng';
import { ELEMENT_IDS, type Affinity, type ElementId, type StatId, type Stats } from '../data/elements';
import type { ItemId } from '../data/items';
import { SPELLS, type SpellDef } from '../data/spells';
import { WILD_COMECO, WILD_GROWTH, WILD_TUNING, type WildSpeciesDef } from '../data/wild';
import { maxHpFor, type MonsterState } from './monster';

// ---------- Elements ----------

/** fogo > vento > terra > água > fogo; luz and sombra are strong against each other. */
const BEATS: Record<ElementId, ElementId> = {
  fogo: 'vento',
  vento: 'terra',
  terra: 'agua',
  agua: 'fogo',
  luz: 'sombra',
  sombra: 'luz',
};

export const STRONG = 1.5;
export const WEAK = 0.67;
export const SAME = 0.75;

export function elementMultiplier(attacker: ElementId | null, defender: ElementId): number {
  if (!attacker) return 1;
  if (BEATS[attacker] === defender) return STRONG;
  if (BEATS[defender] === attacker) return WEAK;
  if (attacker === defender) return SAME;
  return 1;
}

// ---------- Energy and spells ----------

export const ENERGY_REGEN = 3;
export const AFFINITY_PER_CAST = 0.6;

export const maxEnergyFor = (stats: Stats): number => Math.round(30 + stats.mente * 2);

/** The two elements with the highest affinity (ties keep the fixed element order). */
export function topElements(affinity: Affinity, count = 2): ElementId[] {
  return [...ELEMENT_IDS].sort((a, b) => affinity[b] - affinity[a] || ELEMENT_IDS.indexOf(a) - ELEMENT_IDS.indexOf(b)).slice(0, count);
}

export const knownSpells = (affinity: Affinity): SpellDef[] => topElements(affinity).map((e) => SPELLS[e]);

export type CastBlock = 'energia' | 'recarga' | null;

/** `custo` deixa o jogo cobrar mais (magia no ar, fase 30); por padrão é o custo da magia. */
export function castBlock(energy: number, cooldownLeft: number, spell: SpellDef, custo = spell.cost): CastBlock {
  if (cooldownLeft > 0) return 'recarga';
  if (energy < custo) return 'energia';
  return null;
}

/** Each cast makes the element a little stronger in the monster. */
export function growAffinity(m: MonsterState, element: ElementId, amount = AFFINITY_PER_CAST): void {
  m.affinity[element] = clamp(m.affinity[element] + amount, 0, 100);
}

// ---------- Damage ----------

export const meleePower = (stats: Stats, level: number): number => 6 + stats.forca * 0.9 + level * 0.8;
export const spellPower = (stats: Stats, level: number): number => 8 + stats.mente * 1.1 + level * 0.8;
export const mitigate = (raw: number, defense: number): number => (raw * 25) / (25 + Math.max(0, defense));
export const critChance = (stats: Stats): number => clamp(0.06 + stats.velocidade * 0.002, 0, 0.35);

export interface Hit {
  amount: number;
  crit: boolean;
  mult: number;
}

/** A hit after defense, element, ±10% variation and a possible critical. Always at least 1. */
export function rollHit(raw: number, defense: number, mult: number, crit: number, rng: Rng): Hit {
  const isCrit = rng() < crit;
  const amount = mitigate(raw, defense) * mult * randRange(rng, 0.9, 1.1) * (isCrit ? 1.5 : 1);
  return { amount: Math.max(1, Math.round(amount)), crit: isCrit, mult };
}

// ---------- Wild monsters: level, stats, rewards ----------

export const SAFE_RADIUS = 22;
export const MAX_WILD_LEVEL = 20;

/** Wilds get stronger the farther they are from the clearing. */
export function wildLevelAt(distFromSpawn: number, rng: Rng): number {
  const base = 1 + Math.floor(Math.max(0, distFromSpawn - SAFE_RADIUS) / 40);
  return clamp(base + (rng() < 0.3 ? 1 : 0), 1, MAX_WILD_LEVEL);
}

export interface WildStats {
  maxHp: number;
  attack: number;
  defense: number;
}

/** Vida, mordida e defesa de um selvagem no nível (dureza, crescimento e começo gentil da fase 32, em data/wild). */
export function wildStats(def: WildSpeciesDef, level: number): WildStats {
  const g = level - 1;
  const t = WILD_TUNING[def.id] ?? { hp: 1, attack: 1 };
  return {
    maxHp: Math.round(def.hp * t.hp * (1 + g * WILD_GROWTH.hp)),
    attack: def.attack * t.attack * (1 + g * WILD_GROWTH.attack) * (WILD_COMECO[g] ?? 1),
    defense: def.defense + g * WILD_GROWTH.defense,
  };
}

export interface Rewards {
  xp: number;
  brilhos: number;
  items: Array<[ItemId, number]>;
}

/** XP shrinks for wilds far below the monster's level, grows a little for stronger ones. */
export function rollRewards(def: WildSpeciesDef, wildLevel: number, playerLevel: number, rng: Rng): Rewards {
  const levelScale = 1 + (wildLevel - 1) * 0.3;
  const gap = clamp(1 + (wildLevel - playerLevel) * 0.1, 0.3, 1.5);
  const items: Array<[ItemId, number]> = [];
  for (const d of def.drops) {
    if (rng() < d.chance) items.push([d.id, d.min + Math.floor(rng() * (d.max - d.min + 1))]);
  }
  const [lo, hi] = def.brilhos;
  return {
    xp: Math.max(1, Math.round(def.xp * levelScale * gap)),
    brilhos: Math.round((lo + rng() * (hi - lo)) * (1 + (wildLevel - 1) * 0.25)),
    items,
  };
}

// ---------- Training: what you do shapes the stats ----------

export const TRAIN_STEP = 100;
/** Progress points per action. Each 100 points = +1 in the stat. */
export const TRAINING = {
  meleeHit: 7,
  spellCast: 6,
  hurtPerHp: 0.9,
  sprintPerMetre: 0.1,
};

/** Adds training progress. Returns how many points the stat went up. */
export function train(m: MonsterState, stat: StatId, amount: number): number {
  if (amount <= 0) return 0;
  m.training[stat] += amount;
  let ups = 0;
  while (m.training[stat] >= TRAIN_STEP) {
    m.training[stat] -= TRAIN_STEP;
    m.stats[stat] += 1;
    ups++;
  }
  if (ups && stat === 'defesa') {
    const before = m.maxHp;
    m.maxHp = maxHpFor(m.stats, m.level);
    m.hp = Math.min(m.maxHp, m.hp + (m.maxHp - before));
  }
  return ups;
}

// ---------- Rest ----------

/** Resting (standing still with R): faster healing and slower hunger and thirst. */
export const REST = { regen: 3, drain: 0.6, energy: 2 };

// ---------- Eventos de combate (fase 28) ----------

/**
 * O que a animação e os efeitos escutam. Quem emite é o fluxo de combate (game.ts): a regra não muda,
 * só avisa. Assim a animação nunca decide dano e o combate não sabe de clipes.
 */
export type EventoDeCombate = { tipo: 'habilidade'; ator: number; habilidade: SpellDef } | { tipo: 'golpeSofrido'; alvo: number };

type OuvinteDeCombate = (e: EventoDeCombate) => void;
const ouvintesDeCombate = new Set<OuvinteDeCombate>();

/** Passa a receber os eventos. Devolve a função que cancela a inscrição. */
export function ouvirCombate(fn: OuvinteDeCombate): () => void {
  ouvintesDeCombate.add(fn);
  return () => {
    ouvintesDeCombate.delete(fn);
  };
}

export function emitirCombate(e: EventoDeCombate): void {
  for (const fn of ouvintesDeCombate) fn(e);
}
