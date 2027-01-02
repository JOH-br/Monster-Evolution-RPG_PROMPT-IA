import { L, ativarTextos } from '../i18n';
import { corAtual } from '../core/daltonismo';
export type ElementId = 'fogo' | 'agua' | 'vento' | 'terra' | 'luz' | 'sombra';
export const ELEMENT_IDS: readonly ElementId[] = ['fogo', 'agua', 'vento', 'terra', 'luz', 'sombra'];

export const ELEMENTS: Record<ElementId, { name: string; color: string }> = {
  fogo: {
    name: L('criaturas.elements.fogo.name'),
    get color() {
      return corAtual('fogo');
    },
  },
  agua: {
    name: L('criaturas.elements.agua.name'),
    get color() {
      return corAtual('agua');
    },
  },
  vento: {
    name: L('criaturas.elements.vento.name'),
    get color() {
      return corAtual('vento');
    },
  },
  terra: {
    name: L('criaturas.elements.terra.name'),
    get color() {
      return corAtual('terra');
    },
  },
  luz: {
    name: L('criaturas.elements.luz.name'),
    get color() {
      return corAtual('luz');
    },
  },
  sombra: {
    name: L('criaturas.elements.sombra.name'),
    get color() {
      return corAtual('sombra');
    },
  },
};

export type StatId = 'forca' | 'velocidade' | 'defesa' | 'mente';
export const STAT_IDS: readonly StatId[] = ['forca', 'velocidade', 'defesa', 'mente'];
export const STAT_LABEL: Record<StatId, string> = {
  forca: L('criaturas.elements.statLabel.forca'),
  velocidade: L('criaturas.elements.statLabel.velocidade'),
  defesa: L('criaturas.elements.statLabel.defesa'),
  mente: L('criaturas.elements.statLabel.mente'),
};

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

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(ELEMENT_IDS, ELEMENTS, STAT_IDS, STAT_LABEL, RESIST);
