import type { ElementId } from './elements';
import { FORMS, type EvolvedId, type FormKind } from './forms';
import { LINEAGES, type LineageId } from './lineages';

export type HornStyle = 'chifres' | 'antenas' | 'crista' | 'nenhum' | 'coroa' | 'galhada';
export type EarStyle = 'orelha' | 'barbatana' | 'asa';

/** How a monster looks: colours (sRGB hex) and a few shape knobs for the procedural model. */
export interface MonsterLook {
  body: number;
  belly: number;
  accent: number;
  /** Glowing core at the tip of the tail. */
  core: number;
  horns: HornStyle;
  ears: EarStyle;
  earScale: number;
  tailScale: number;
  bodyScale: [number, number, number];
}

export type HatchlingId =
  | 'fagulho'
  | 'garrito'
  | 'lumito'
  | 'aurelo'
  | 'bolhudo'
  | 'marolo'
  | 'sombrito'
  | 'nocti'
  | 'plumi'
  | 'brisote'
  | 'pedrico'
  | 'musgolo';

export type SpeciesId = HatchlingId | EvolvedId;

export interface SpeciesDef {
  id: SpeciesId;
  name: string;
  lineage: LineageId;
  /** 1 = hatchling, 2 = level 5 form, 3 = level 9 form. */
  stage: 1 | 2 | 3;
  /** Evolution path of stage 2-3 forms. */
  form?: FormKind;
  element: ElementId;
  description: string;
  look: MonsterLook;
}

const s = (
  id: HatchlingId,
  name: string,
  lineage: LineageId,
  element: ElementId,
  description: string,
  look: MonsterLook,
): SpeciesDef => ({ id, name, lineage, stage: 1, element, description, look });

const HATCHLINGS: Record<HatchlingId, SpeciesDef> = {
  fagulho: s('fagulho', 'Fagulho', 'fera', 'fogo', 'Solta faíscas quando espirra. Adora pedras quentes.', {
    body: 0xd9653b, belly: 0xffd9a8, accent: 0x5a2e1f, core: 0xffb347,
    horns: 'chifres', ears: 'orelha', earScale: 1, tailScale: 1.1, bodyScale: [1.05, 0.95, 1.05],
  }),
  garrito: s('garrito', 'Garrito', 'fera', 'terra', 'Cava buracos por diversão e morde tudo que brilha.', {
    body: 0xa8643a, belly: 0xf3d2a2, accent: 0xefe6d2, core: 0xff7a3d,
    horns: 'chifres', ears: 'orelha', earScale: 0.8, tailScale: 1.3, bodyScale: [1.12, 0.9, 1.1],
  }),
  lumito: s('lumito', 'Lumito', 'aurora', 'luz', 'As antenas acendem quando está feliz.', {
    body: 0xf6e7a8, belly: 0xffffff, accent: 0xffc94d, core: 0xfff3b0,
    horns: 'antenas', ears: 'orelha', earScale: 1.1, tailScale: 0.9, bodyScale: [0.95, 1.05, 0.95],
  }),
  aurelo: s('aurelo', 'Aurelo', 'aurora', 'fogo', 'Acorda antes do sol e dorme logo depois dele.', {
    body: 0xf3c6d8, belly: 0xfff6e8, accent: 0xf7d36b, core: 0xffe680,
    horns: 'crista', ears: 'orelha', earScale: 0.9, tailScale: 1, bodyScale: [1, 1, 1],
  }),
  bolhudo: s('bolhudo', 'Bolhudo', 'mare', 'agua', 'Faz bolhas quando pensa. Pensa bastante.', {
    body: 0x5fa8d9, belly: 0xd8f1ff, accent: 0x2f6f9f, core: 0x7ff0ff,
    horns: 'nenhum', ears: 'barbatana', earScale: 1.3, tailScale: 1.2, bodyScale: [1.1, 0.95, 1.1],
  }),
  marolo: s('marolo', 'Marolo', 'mare', 'luz', 'Brilha fraquinho no fundo dos lagos.', {
    body: 0x4fc1b0, belly: 0xe6fff8, accent: 0x2a7f88, core: 0xa9fff2,
    horns: 'crista', ears: 'barbatana', earScale: 1.1, tailScale: 1, bodyScale: [1, 1, 1.05],
  }),
  sombrito: s('sombrito', 'Sombrito', 'umbra', 'sombra', 'Some na sombra das árvores e aparece atrás de você.', {
    body: 0x4a3f6b, belly: 0x8f84b8, accent: 0x1e1a30, core: 0xb07cff,
    horns: 'chifres', ears: 'orelha', earScale: 1.2, tailScale: 1.2, bodyScale: [0.95, 1, 1],
  }),
  nocti: s('nocti', 'Nocti', 'umbra', 'agua', 'Enxerga no escuro e tem medo do próprio reflexo.', {
    body: 0x2f3448, belly: 0x6c7699, accent: 0x9a7cff, core: 0x7c5cff,
    horns: 'antenas', ears: 'orelha', earScale: 1.4, tailScale: 1.4, bodyScale: [0.92, 1.05, 1],
  }),
  plumi: s('plumi', 'Plumi', 'ventania', 'vento', 'Tão leve que o vento às vezes leva para passear.', {
    body: 0xe9f3f7, belly: 0xffffff, accent: 0x7fc4e8, core: 0xbff0ff,
    horns: 'crista', ears: 'asa', earScale: 1.3, tailScale: 1.1, bodyScale: [0.92, 1, 0.95],
  }),
  brisote: s('brisote', 'Brisote', 'ventania', 'luz', 'Corre atrás de folhas caindo. Nunca pega nenhuma.', {
    body: 0x9fd9a8, belly: 0xf2fff0, accent: 0x4f9f78, core: 0xe0ffd0,
    horns: 'antenas', ears: 'asa', earScale: 1.2, tailScale: 0.9, bodyScale: [0.95, 0.98, 1],
  }),
  pedrico: s('pedrico', 'Pedrico', 'rochedo', 'terra', 'Dorme tão parado que passarinhos fazem ninho nele.', {
    body: 0x9a948a, belly: 0xd2ccc0, accent: 0x6b6257, core: 0xffc46b,
    horns: 'chifres', ears: 'orelha', earScale: 0.7, tailScale: 0.8, bodyScale: [1.15, 0.9, 1.1],
  }),
  musgolo: s('musgolo', 'Musgolo', 'rochedo', 'vento', 'Coberto de musgo macio. Cheira a chuva.', {
    body: 0x7a8f5a, belly: 0xd8e0b8, accent: 0x5d4a35, core: 0xc8ff7a,
    horns: 'nenhum', ears: 'orelha', earScale: 0.9, tailScale: 0.9, bodyScale: [1.2, 0.88, 1.12],
  }),
};

/** Every species: the 12 hatchlings plus the 30 evolved forms. */
export const SPECIES: Record<SpeciesId, SpeciesDef> = { ...HATCHLINGS, ...FORMS };
export const SPECIES_IDS = Object.keys(SPECIES) as SpeciesId[];
export const HATCHLING_IDS = Object.keys(HATCHLINGS) as HatchlingId[];
export const isSpeciesId = (v: unknown): v is SpeciesId => typeof v === 'string' && v in SPECIES;

/** Hatchlings of a lineage (what a core can hatch). */
export function speciesOfLineage(lineage: LineageId): SpeciesDef[] {
  return HATCHLING_IDS.map((id) => HATCHLINGS[id]).filter((sp) => sp.lineage === lineage);
}

/** Every species of a lineage, for the evolution tree. */
export function treeOfLineage(lineage: LineageId): SpeciesDef[] {
  return SPECIES_IDS.map((id) => SPECIES[id]).filter((sp) => sp.lineage === lineage);
}

/** Sanity: every lineage has hatchlings. Used by tests. */
export const LINEAGE_HAS_SPECIES = Object.keys(LINEAGES).every((l) => speciesOfLineage(l as LineageId).length > 0);
