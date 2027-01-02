import type { ElementId, StatId, Stats } from './elements';

import { L, ativarTextos } from '../i18n';
export type LineageId = 'fera' | 'aurora' | 'mare' | 'umbra' | 'ventania' | 'rochedo';
export const LINEAGE_IDS: readonly LineageId[] = ['fera', 'aurora', 'mare', 'umbra', 'ventania', 'rochedo'];

export interface LineageDef {
  id: LineageId;
  name: string;
  /** Main and secondary element: the lineage's own affinity bonus. */
  elements: [ElementId, ElementId];
  /** Stat that grows fastest, and the second one. */
  primary: StatId;
  secondary: StatId;
  base: Stats;
  description: string;
}

export const LINEAGES: Record<LineageId, LineageDef> = {
  fera: {
    id: 'fera',
    name: L('criaturas.lineages.fera.name'),
    elements: ['fogo', 'terra'],
    primary: 'forca',
    secondary: 'defesa',
    base: { forca: 12, velocidade: 8, defesa: 9, mente: 5 },
    description: L('criaturas.lineages.fera.description'),
  },
  aurora: {
    id: 'aurora',
    name: L('criaturas.lineages.aurora.name'),
    elements: ['luz', 'fogo'],
    primary: 'mente',
    secondary: 'velocidade',
    base: { forca: 6, velocidade: 9, defesa: 7, mente: 12 },
    description: L('criaturas.lineages.aurora.description'),
  },
  mare: {
    id: 'mare',
    name: L('criaturas.lineages.mare.name'),
    elements: ['agua', 'luz'],
    primary: 'defesa',
    secondary: 'mente',
    base: { forca: 7, velocidade: 7, defesa: 12, mente: 8 },
    description: L('criaturas.lineages.mare.description'),
  },
  umbra: {
    id: 'umbra',
    name: L('criaturas.lineages.umbra.name'),
    elements: ['sombra', 'agua'],
    primary: 'velocidade',
    secondary: 'mente',
    base: { forca: 7, velocidade: 12, defesa: 6, mente: 9 },
    description: L('criaturas.lineages.umbra.description'),
  },
  ventania: {
    id: 'ventania',
    name: L('criaturas.lineages.ventania.name'),
    elements: ['vento', 'luz'],
    primary: 'velocidade',
    secondary: 'forca',
    base: { forca: 8, velocidade: 13, defesa: 6, mente: 7 },
    description: L('criaturas.lineages.ventania.description'),
  },
  rochedo: {
    id: 'rochedo',
    name: L('criaturas.lineages.rochedo.name'),
    elements: ['terra', 'vento'],
    primary: 'defesa',
    secondary: 'forca',
    base: { forca: 10, velocidade: 5, defesa: 13, mente: 6 },
    description: L('criaturas.lineages.rochedo.description'),
  },
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(LINEAGE_IDS, LINEAGES);
