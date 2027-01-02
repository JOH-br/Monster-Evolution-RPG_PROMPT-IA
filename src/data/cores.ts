import type { ElementId } from './elements';
import type { LineageId } from './lineages';

import { L, ativarTextos } from '../i18n';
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
    name: L('criaturas.cores.rubro.name'),
    flavor: L('criaturas.cores.rubro.flavor'),
    lineageWeights: { fera: 0.4, aurora: 0.4, mare: rest, umbra: rest, ventania: rest, rochedo: rest },
    affinityBonus: { fogo: 20, luz: 8, terra: 6 },
    colors: ['#ffd37a', '#ff6a3d', '#7a1d12'],
  },
  abissal: {
    id: 'abissal',
    name: L('criaturas.cores.abissal.name'),
    flavor: L('criaturas.cores.abissal.flavor'),
    lineageWeights: { fera: rest, aurora: rest, mare: 0.4, umbra: 0.4, ventania: rest, rochedo: rest },
    affinityBonus: { agua: 20, sombra: 12 },
    colors: ['#b9f3ff', '#3d7dff', '#1b1446'],
  },
  celeste: {
    id: 'celeste',
    name: L('criaturas.cores.celeste.name'),
    flavor: L('criaturas.cores.celeste.flavor'),
    lineageWeights: { fera: rest, aurora: rest, mare: rest, umbra: rest, ventania: 0.4, rochedo: 0.4 },
    affinityBonus: { vento: 20, terra: 10 },
    colors: ['#f4fff2', '#7fe0b4', '#2f6b5a'],
  },
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(CORE_IDS, rest, CORES);
