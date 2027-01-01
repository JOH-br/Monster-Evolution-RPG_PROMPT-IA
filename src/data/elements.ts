export type ElementId = 'fogo' | 'agua' | 'vento' | 'terra' | 'luz' | 'sombra';
export const ELEMENT_IDS: readonly ElementId[] = ['fogo', 'agua', 'vento', 'terra', 'luz', 'sombra'];

export const ELEMENTS: Record<ElementId, { name: string; color: string }> = {
  fogo: { name: 'Fogo', color: '#ff8a4c' },
  agua: { name: 'Água', color: '#5fb8ff' },
  vento: { name: 'Vento', color: '#9be8d0' },
  terra: { name: 'Terra', color: '#c9a26b' },
  luz: { name: 'Luz', color: '#ffe27a' },
  sombra: { name: 'Sombra', color: '#a98bff' },
};

export type StatId = 'forca' | 'velocidade' | 'defesa' | 'mente';
export const STAT_IDS: readonly StatId[] = ['forca', 'velocidade', 'defesa', 'mente'];
export const STAT_LABEL: Record<StatId, string> = { forca: 'Força', velocidade: 'Velocidade', defesa: 'Defesa', mente: 'Mente' };

export type Stats = Record<StatId, number>;
export type Affinity = Record<ElementId, number>;

export const emptyAffinity = (): Affinity => ({ fogo: 0, agua: 0, vento: 0, terra: 0, luz: 0, sombra: 0 });

/**
 * Resistências numéricas (phase 32), em pontos de porcentagem: a espécie traz a do próprio elemento
 * e a dos elementos da linhagem; a afinidade atual soma um pouco mais (`perAffinity` por ponto de afinidade).
 * Valor negativo = fraqueza. Limites para o dano não virar zero nem infinito.
 */
export const RESIST = {
  own: 10,
  lineage: 5,
  perAffinity: 0.1,
  min: -30,
  max: 60,
} as const;
