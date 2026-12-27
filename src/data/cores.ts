import type { ElementId } from './elements';
import type { LineageId } from './lineages';

export type CoreId = 'rubro' | 'abissal' | 'celeste';
export const CORE_IDS: readonly CoreId[] = ['rubro', 'abissal', 'celeste'];

export interface CoreDef {
  id: CoreId;
  name: string;
  flavor: string;
  /** Chance of each lineage hatching from this core. Adds up to 1. */
  lineageWeights: Record<LineageId, number>;
  /** Hidden affinity bonus given to whatever hatches. Never shown as numbers. */
  affinityBonus: Partial<Record<ElementId, number>>;
  /** Orb colours for the selection screen. */
  colors: [string, string, string];
}

const rest = 0.05;

export const CORES: Record<CoreId, CoreDef> = {
  rubro: {
    id: 'rubro',
    name: 'Núcleo Rubro',
    flavor: 'Pulsa quente como brasa. Quem nasce dele não sente tanto o frio.',
    lineageWeights: { fera: 0.4, aurora: 0.4, mare: rest, umbra: rest, ventania: rest, rochedo: rest },
    affinityBonus: { fogo: 20, luz: 8, terra: 6 },
    colors: ['#ffd37a', '#ff6a3d', '#7a1d12'],
  },
  abissal: {
    id: 'abissal',
    name: 'Núcleo Abissal',
    flavor: 'Frio e fundo, cheio de murmúrios. Quem nasce dele aguenta bem o calor.',
    lineageWeights: { fera: rest, aurora: rest, mare: 0.4, umbra: 0.4, ventania: rest, rochedo: rest },
    affinityBonus: { agua: 20, sombra: 12 },
    colors: ['#b9f3ff', '#3d7dff', '#1b1446'],
  },
  celeste: {
    id: 'celeste',
    name: 'Núcleo Celeste',
    flavor: 'Leve como o vento, firme como a montanha. Quem nasce dele nunca para quieto.',
    lineageWeights: { fera: rest, aurora: rest, mare: rest, umbra: rest, ventania: 0.4, rochedo: 0.4 },
    affinityBonus: { vento: 20, terra: 10 },
    colors: ['#f4fff2', '#7fe0b4', '#2f6b5a'],
  },
};
