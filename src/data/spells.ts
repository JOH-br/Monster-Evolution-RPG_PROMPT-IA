import type { ElementId } from './elements';

export type SpellKind = 'projetil' | 'area' | 'cura' | 'dreno';
export type SpellEffect = 'queimar' | 'lento' | 'empurrar';

export interface SpellDef {
  id: string;
  element: ElementId;
  name: string;
  icon: string;
  description: string;
  kind: SpellKind;
  /** Energy cost. */
  cost: number;
  /** Seconds before it can be cast again. */
  cooldown: number;
  /** Multiplier on the spell power (which comes from Mente). */
  power: number;
  /** Projectile speed (m/s) and reach (m), or the radius for area spells. */
  speed: number;
  range: number;
  radius: number;
  effect?: SpellEffect;
  /** Healing as a fraction of max HP (cura) or of the damage dealt (dreno). */
  heal?: number;
}

/** One spell per element. The monster knows the spells of its two strongest affinities. */
export const SPELLS: Record<ElementId, SpellDef> = {
  fogo: {
    id: 'bolaDeFogo',
    element: 'fogo',
    name: 'Bola de Fogo',
    icon: '🔥',
    description: 'Projétil que queima o alvo por alguns segundos.',
    kind: 'projetil',
    cost: 12,
    cooldown: 1.2,
    power: 1,
    speed: 22,
    range: 26,
    radius: 0.9,
    effect: 'queimar',
  },
  agua: {
    id: 'jatoDagua',
    element: 'agua',
    name: "Jato d'Água",
    icon: '💧',
    description: 'Jato rápido que deixa o alvo lento.',
    kind: 'projetil',
    cost: 10,
    cooldown: 1,
    power: 0.85,
    speed: 26,
    range: 24,
    radius: 0.9,
    effect: 'lento',
  },
  vento: {
    id: 'laminaDeVento',
    element: 'vento',
    name: 'Lâmina de Vento',
    icon: '🌀',
    description: 'Corte muito rápido e barato, de longo alcance.',
    kind: 'projetil',
    cost: 8,
    cooldown: 0.7,
    power: 0.8,
    speed: 36,
    range: 32,
    radius: 0.8,
  },
  terra: {
    id: 'tremor',
    element: 'terra',
    name: 'Tremor',
    icon: '🪨',
    description: 'Abala o chão em volta e empurra todos para longe.',
    kind: 'area',
    cost: 16,
    cooldown: 3,
    power: 1.1,
    speed: 0,
    range: 0,
    radius: 5,
    effect: 'empurrar',
  },
  luz: {
    id: 'lampejo',
    element: 'luz',
    name: 'Lampejo',
    icon: '✨',
    description: 'Clarão que cura o monstro e fere quem estiver perto.',
    kind: 'cura',
    cost: 18,
    cooldown: 4,
    power: 0.6,
    speed: 0,
    range: 0,
    radius: 4,
    heal: 0.18,
  },
  sombra: {
    id: 'mordidaSombria',
    element: 'sombra',
    name: 'Mordida Sombria',
    icon: '🌑',
    description: 'Mordida de perto que rouba vida do alvo.',
    kind: 'dreno',
    cost: 12,
    cooldown: 1.5,
    power: 1,
    speed: 0,
    range: 3.6,
    radius: 0,
    heal: 0.5,
  },
};

/** The basic melee attack every monster has. */
export const INVESTIDA = {
  name: 'Investida',
  icon: '💥',
  cooldown: 0.55,
  range: 2.7,
  /** Half-angle of the hit cone, radians. */
  arc: 1.15,
};
