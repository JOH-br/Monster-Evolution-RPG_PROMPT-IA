import type { ElementId, StatId, Stats } from './elements';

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
    name: 'Fera',
    elements: ['fogo', 'terra'],
    primary: 'forca',
    secondary: 'defesa',
    base: { forca: 12, velocidade: 8, defesa: 9, mente: 5 },
    description: 'Instinto e músculo. Cresce batendo de frente.',
  },
  aurora: {
    id: 'aurora',
    name: 'Aurora',
    elements: ['luz', 'fogo'],
    primary: 'mente',
    secondary: 'velocidade',
    base: { forca: 6, velocidade: 9, defesa: 7, mente: 12 },
    description: 'Brilho e intuição. Aprende rápido e cura bem.',
  },
  mare: {
    id: 'mare',
    name: 'Maré',
    elements: ['agua', 'luz'],
    primary: 'defesa',
    secondary: 'mente',
    base: { forca: 7, velocidade: 7, defesa: 12, mente: 8 },
    description: 'Paciência das águas. Resiste ao calor e aguenta pancada.',
  },
  umbra: {
    id: 'umbra',
    name: 'Umbra',
    elements: ['sombra', 'agua'],
    primary: 'velocidade',
    secondary: 'mente',
    base: { forca: 7, velocidade: 12, defesa: 6, mente: 9 },
    description: 'Silencioso e esquivo. Some antes do golpe chegar.',
  },
  ventania: {
    id: 'ventania',
    name: 'Ventania',
    elements: ['vento', 'luz'],
    primary: 'velocidade',
    secondary: 'forca',
    base: { forca: 8, velocidade: 13, defesa: 6, mente: 7 },
    description: 'Leveza e fôlego. Corre longe sem cansar.',
  },
  rochedo: {
    id: 'rochedo',
    name: 'Rochedo',
    elements: ['terra', 'vento'],
    primary: 'defesa',
    secondary: 'forca',
    base: { forca: 10, velocidade: 5, defesa: 13, mente: 6 },
    description: 'Firme como a montanha. Lento, mas quase inquebrável.',
  },
};
