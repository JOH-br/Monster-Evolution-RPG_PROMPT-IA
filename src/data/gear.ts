import type { BiomeId } from '../world/biomes';
import type { ElementId, StatId, Stats } from './elements';
import type { ItemId, RuneFamily } from './items';

import { t, L, ativarTextos } from '../i18n';
/** The six equipment slots. Weapons go in either hand. */
export type GearSlot = 'cabeca' | 'arma1' | 'arma2' | 'tronco' | 'pernas' | 'pes';
export const GEAR_SLOTS: readonly GearSlot[] = ['cabeca', 'arma1', 'arma2', 'tronco', 'pernas', 'pes'];
export type GearType = 'cabeca' | 'arma' | 'tronco' | 'pernas' | 'pes';

export const SLOT_LABEL: Record<GearSlot, string> = {
  cabeca: L('itens.gear.slotLabel.cabeca'),
  arma1: L('itens.gear.slotLabel.arma1'),
  arma2: L('itens.gear.slotLabel.arma2'),
  tronco: L('itens.gear.slotLabel.tronco'),
  pernas: L('itens.gear.slotLabel.pernas'),
  pes: L('itens.gear.slotLabel.pes'),
};
export const SLOT_ICON: Record<GearSlot, string> = { cabeca: '🪖', arma1: '🗡️', arma2: '🛡️', tronco: '🦺', pernas: '🩳', pes: '🥾' };
export const slotsFor = (type: GearType): GearSlot[] => (type === 'arma' ? ['arma1', 'arma2'] : [type]);

export type Rarity = 'comum' | 'incomum' | 'raro' | 'epico' | 'lendario';
export const RARITY_IDS: readonly Rarity[] = ['comum', 'incomum', 'raro', 'epico', 'lendario'];

export interface RarityDef {
  name: string;
  color: string;
  /** Random affixes rolled. */
  affixes: number;
  /** Multiplies the base stats. */
  mult: number;
  sockets: [number, number];
  /** Forge roll weight. */
  weight: number;
}

export const RARITIES: Record<Rarity, RarityDef> = {
  comum: { name: L('itens.gear.rarities.comum.name'), color: '#c9ced6', affixes: 0, mult: 1, sockets: [0, 1], weight: 55 },
  incomum: { name: L('itens.gear.rarities.incomum.name'), color: '#6fd17a', affixes: 1, mult: 1.15, sockets: [1, 1], weight: 28 },
  raro: { name: L('itens.gear.rarities.raro.name'), color: '#5aa9ff', affixes: 2, mult: 1.3, sockets: [1, 2], weight: 12 },
  epico: { name: L('itens.gear.rarities.epico.name'), color: '#b57bff', affixes: 3, mult: 1.5, sockets: [2, 3], weight: 4 },
  lendario: { name: L('itens.gear.rarities.lendario.name'), color: '#ffb347', affixes: 3, mult: 1.8, sockets: [3, 3], weight: 1 },
};

/** Shape drawn on the monster (render/gearVisuals.ts). */
export type GearLook =
  'elmo' | 'tiara' | 'chifreira' | 'garra' | 'cajado' | 'lamina' | 'escudo' | 'colete' | 'couraca' | 'manto' | 'grevas' | 'faixa' | 'botas' | 'sandalia';

export type GearBaseId =
  | 'elmoCouro'
  | 'tiaraCristal'
  | 'chifreiraEscama'
  | 'garraPedra'
  | 'cajadoRaiz'
  | 'escudoCouro'
  | 'laminaGelo'
  | 'cetroAmbar'
  | 'coleteFibra'
  | 'couracaCouro'
  | 'mantoNeve'
  | 'peitoralEscama'
  | 'grevasCouro'
  | 'faixasVento'
  | 'grevasPedra'
  | 'botasCouro'
  | 'sandaliasAreia'
  | 'botasCristal';

export interface GearBase {
  id: GearBaseId;
  name: string;
  type: GearType;
  icon: string;
  look: GearLook;
  color: number;
  stats: Partial<Stats>;
  /** Element of the piece: +affinity and its skills hit harder. */
  element?: ElementId;
  cold?: number;
  heat?: number;
  /** Minimum monster level to forge. */
  level: number;
  materials: Array<[ItemId, number]>;
  brilhos: number;
  /** Known from the start; the others are learned from drops (and quests). */
  starter?: boolean;
  /** Where its pattern drops. */
  biome?: BiomeId;
}

const base = (b: GearBase): GearBase => b;

export const GEAR_BASES: Record<GearBaseId, GearBase> = {
  elmoCouro: base({
    id: 'elmoCouro',
    name: L('itens.gear.gearBases.elmoCouro.name'),
    type: 'cabeca',
    icon: '🪖',
    look: 'elmo',
    color: 0x8a5a35,
    stats: { defesa: 2 },
    level: 1,
    materials: [
      ['couro', 3],
      ['fibra', 2],
    ],
    brilhos: 10,
    starter: true,
  }),
  tiaraCristal: base({
    id: 'tiaraCristal',
    name: L('itens.gear.gearBases.tiaraCristal.name'),
    type: 'cabeca',
    icon: '👑',
    look: 'tiara',
    color: 0x9fe8ff,
    stats: { mente: 3 },
    element: 'agua',
    level: 6,
    materials: [
      ['cristalGelo', 3],
      ['pedraFerro', 1],
    ],
    brilhos: 30,
    biome: 'gelido',
  }),
  chifreiraEscama: base({
    id: 'chifreiraEscama',
    name: L('itens.gear.gearBases.chifreiraEscama.name'),
    type: 'cabeca',
    icon: '🦏',
    look: 'chifreira',
    color: 0xd9803a,
    stats: { forca: 2, defesa: 1 },
    heat: 4,
    level: 10,
    materials: [
      ['escama', 4],
      ['pedraFerro', 2],
    ],
    brilhos: 45,
    biome: 'brasa',
  }),
  garraPedra: base({
    id: 'garraPedra',
    name: L('itens.gear.gearBases.garraPedra.name'),
    type: 'arma',
    icon: '🪨',
    look: 'garra',
    color: 0x8d8d8d,
    stats: { forca: 3 },
    level: 1,
    materials: [
      ['pedraFerro', 3],
      ['fibra', 2],
    ],
    brilhos: 12,
    starter: true,
  }),
  cajadoRaiz: base({
    id: 'cajadoRaiz',
    name: L('itens.gear.gearBases.cajadoRaiz.name'),
    type: 'arma',
    icon: '🪄',
    look: 'cajado',
    color: 0x7a5332,
    stats: { mente: 3 },
    level: 1,
    materials: [
      ['fibra', 4],
      ['couro', 1],
    ],
    brilhos: 12,
    starter: true,
  }),
  escudoCouro: base({
    id: 'escudoCouro',
    name: L('itens.gear.gearBases.escudoCouro.name'),
    type: 'arma',
    icon: '🛡️',
    look: 'escudo',
    color: 0x9a6a40,
    stats: { defesa: 3 },
    level: 3,
    materials: [
      ['couro', 4],
      ['pedraFerro', 1],
    ],
    brilhos: 18,
    biome: 'verdejante',
  }),
  laminaGelo: base({
    id: 'laminaGelo',
    name: L('itens.gear.gearBases.laminaGelo.name'),
    type: 'arma',
    icon: '🗡️',
    look: 'lamina',
    color: 0xbfeaff,
    stats: { forca: 3, velocidade: 1 },
    element: 'agua',
    level: 8,
    materials: [
      ['cristalGelo', 4],
      ['pedraFerro', 2],
    ],
    brilhos: 40,
    biome: 'gelido',
  }),
  cetroAmbar: base({
    id: 'cetroAmbar',
    name: L('itens.gear.gearBases.cetroAmbar.name'),
    type: 'arma',
    icon: '🔱',
    look: 'cajado',
    color: 0xffa53a,
    stats: { mente: 4 },
    element: 'fogo',
    level: 12,
    materials: [
      ['ambar', 3],
      ['areiaVitrea', 2],
    ],
    brilhos: 55,
    biome: 'brasa',
  }),
  coleteFibra: base({
    id: 'coleteFibra',
    name: L('itens.gear.gearBases.coleteFibra.name'),
    type: 'tronco',
    icon: '🦺',
    look: 'colete',
    color: 0xb9a26a,
    stats: { defesa: 2, velocidade: 1 },
    level: 1,
    materials: [['fibra', 5]],
    brilhos: 8,
    starter: true,
  }),
  couracaCouro: base({
    id: 'couracaCouro',
    name: L('itens.gear.gearBases.couracaCouro.name'),
    type: 'tronco',
    icon: '🧥',
    look: 'couraca',
    color: 0x7a4a2a,
    stats: { defesa: 4 },
    level: 5,
    materials: [
      ['couro', 5],
      ['pedraFerro', 2],
    ],
    brilhos: 30,
    biome: 'verdejante',
  }),
  mantoNeve: base({
    id: 'mantoNeve',
    name: L('itens.gear.gearBases.mantoNeve.name'),
    type: 'tronco',
    icon: '🧣',
    look: 'manto',
    color: 0xe8f4ff,
    stats: { defesa: 3, mente: 2 },
    cold: 8,
    level: 8,
    materials: [
      ['cristalGelo', 3],
      ['couro', 3],
    ],
    brilhos: 40,
    biome: 'gelido',
  }),
  peitoralEscama: base({
    id: 'peitoralEscama',
    name: L('itens.gear.gearBases.peitoralEscama.name'),
    type: 'tronco',
    icon: '🐉',
    look: 'couraca',
    color: 0xd9803a,
    stats: { defesa: 5, forca: 1 },
    heat: 6,
    level: 12,
    materials: [
      ['escama', 5],
      ['ambar', 1],
    ],
    brilhos: 60,
    biome: 'brasa',
  }),
  grevasCouro: base({
    id: 'grevasCouro',
    name: L('itens.gear.gearBases.grevasCouro.name'),
    type: 'pernas',
    icon: '🩳',
    look: 'grevas',
    color: 0x8a5a35,
    stats: { defesa: 2 },
    level: 1,
    materials: [['couro', 3]],
    brilhos: 8,
    starter: true,
  }),
  faixasVento: base({
    id: 'faixasVento',
    name: L('itens.gear.gearBases.faixasVento.name'),
    type: 'pernas',
    icon: '🎐',
    look: 'faixa',
    color: 0x9fd8c8,
    stats: { velocidade: 3 },
    element: 'vento',
    level: 6,
    materials: [
      ['fibra', 4],
      ['cristalGelo', 1],
    ],
    brilhos: 25,
    biome: 'verdejante',
  }),
  grevasPedra: base({
    id: 'grevasPedra',
    name: L('itens.gear.gearBases.grevasPedra.name'),
    type: 'pernas',
    icon: '🧱',
    look: 'grevas',
    color: 0x8d8d8d,
    stats: { defesa: 4 },
    level: 10,
    materials: [
      ['pedraFerro', 5],
      ['couro', 2],
    ],
    brilhos: 45,
    biome: 'brasa',
  }),
  botasCouro: base({
    id: 'botasCouro',
    name: L('itens.gear.gearBases.botasCouro.name'),
    type: 'pes',
    icon: '🥾',
    look: 'botas',
    color: 0x7a4a2a,
    stats: { velocidade: 2 },
    level: 1,
    materials: [
      ['couro', 2],
      ['fibra', 2],
    ],
    brilhos: 8,
    starter: true,
  }),
  sandaliasAreia: base({
    id: 'sandaliasAreia',
    name: L('itens.gear.gearBases.sandaliasAreia.name'),
    type: 'pes',
    icon: '🩴',
    look: 'sandalia',
    color: 0xe9d39b,
    stats: { velocidade: 3 },
    heat: 5,
    level: 8,
    materials: [
      ['areiaVitrea', 3],
      ['couro', 1],
    ],
    brilhos: 30,
    biome: 'brasa',
  }),
  botasCristal: base({
    id: 'botasCristal',
    name: L('itens.gear.gearBases.botasCristal.name'),
    type: 'pes',
    icon: '❄️',
    look: 'botas',
    color: 0x9fe8ff,
    stats: { velocidade: 2, defesa: 2 },
    cold: 5,
    level: 10,
    materials: [
      ['cristalGelo', 3],
      ['pedraFerro', 2],
    ],
    brilhos: 40,
    biome: 'gelido',
  }),
};

export const GEAR_BASE_IDS = Object.keys(GEAR_BASES) as GearBaseId[];
export const isGearBaseId = (v: unknown): v is GearBaseId => typeof v === 'string' && v in GEAR_BASES;
export const STARTER_RECIPES: GearBaseId[] = GEAR_BASE_IDS.filter((id) => GEAR_BASES[id].starter);

// ---------- Affixes ----------

export type AffixId = StatId | 'vida' | 'critico' | 'vampiro' | 'elemental' | 'abrigo' | 'frescor' | 'energia' | 'reflexo';

export interface AffixDef {
  id: AffixId;
  /** Word added to the item name ("Couraça Firme"). */
  word: string;
  /** Value range at level 1 and at level 30 (linear in between). */
  min: [number, number];
  max: [number, number];
  /** How the value reads: "+3 de Força", "+6% de crítico". */
  text: (v: number, el?: ElementId) => string;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const EL_NAME: Record<ElementId, string> = {
  fogo: L('itens.gear.elName.fogo'),
  agua: L('itens.gear.elName.agua'),
  vento: L('itens.gear.elName.vento'),
  terra: L('itens.gear.elName.terra'),
  luz: L('itens.gear.elName.luz'),
  sombra: L('itens.gear.elName.sombra'),
};

export const AFFIXES: Record<AffixId, AffixDef> = {
  forca: { id: 'forca', word: L('itens.gear.affixes.forca.word'), min: [1, 4], max: [2, 8], text: (v) => t('itens.gear.geral.forca', { v }) },
  velocidade: {
    id: 'velocidade',
    word: L('itens.gear.affixes.velocidade.word'),
    min: [1, 4],
    max: [2, 8],
    text: (v) => t('itens.gear.geral.velocidade', { v }),
  },
  defesa: { id: 'defesa', word: L('itens.gear.affixes.defesa.word'), min: [1, 4], max: [2, 8], text: (v) => t('itens.gear.geral.defesa', { v }) },
  mente: { id: 'mente', word: L('itens.gear.affixes.mente.word'), min: [1, 4], max: [2, 8], text: (v) => t('itens.gear.geral.mente', { v }) },
  vida: {
    id: 'vida',
    word: L('itens.gear.affixes.vida.word'),
    min: [0.03, 0.06],
    max: [0.06, 0.12],
    text: (v) => t('itens.gear.geral.vida_maxima', { pct: pct(v) }),
  },
  critico: {
    id: 'critico',
    word: L('itens.gear.affixes.critico.word'),
    min: [0.02, 0.04],
    max: [0.04, 0.08],
    text: (v) => t('itens.gear.geral.chance_critico', { pct: pct(v) }),
  },
  vampiro: {
    id: 'vampiro',
    word: L('itens.gear.affixes.vampiro.word'),
    min: [0.02, 0.03],
    max: [0.03, 0.06],
    text: (v) => t('itens.gear.geral.dano_vira_vida', { pct: pct(v) }),
  },
  elemental: {
    id: 'elemental',
    word: L('itens.gear.affixes.elemental.word'),
    min: [0.05, 0.1],
    max: [0.1, 0.2],
    text: (v, el) => t('itens.gear.geral.dano', { pct: pct(v), valor: el ? EL_NAME[el] : 'elemento' }),
  },
  abrigo: { id: 'abrigo', word: L('itens.gear.affixes.abrigo.word'), min: [3, 6], max: [5, 10], text: (v) => t('itens.gear.geral.aguenta_mais_frio', { v }) },
  frescor: {
    id: 'frescor',
    word: L('itens.gear.affixes.frescor.word'),
    min: [3, 6],
    max: [5, 10],
    text: (v) => t('itens.gear.geral.aguenta_mais_calor', { v }),
  },
  energia: {
    id: 'energia',
    word: L('itens.gear.affixes.energia.word'),
    min: [0.06, 0.12],
    max: [0.12, 0.24],
    text: (v) => t('itens.gear.geral.regeneracao_energia', { pct: pct(v) }),
  },
  reflexo: {
    id: 'reflexo',
    word: L('itens.gear.affixes.reflexo.word'),
    min: [0.05, 0.08],
    max: [0.08, 0.15],
    text: (v) => t('itens.gear.geral.recarga_esquiva', { pct: pct(v) }),
  },
};
export const AFFIX_IDS = Object.keys(AFFIXES) as AffixId[];
export const isAffixId = (v: unknown): v is AffixId => typeof v === 'string' && v in AFFIXES;

// ---------- Runewords ----------

export interface RunewordDef {
  id: string;
  name: string;
  /** Runes in socket order (any tier). */
  runes: RuneFamily[];
  description: string;
  bonus: {
    stats?: Partial<Stats>;
    melee?: number;
    spell?: number;
    defense?: number;
    maxHp?: number;
    speed?: number;
    crit?: number;
    lifesteal?: number;
    energyRegen?: number;
    element?: Partial<Record<ElementId, number>>;
  };
}

export const RUNEWORDS: readonly RunewordDef[] = [
  {
    id: 'fornalha',
    name: L('itens.gear.runewords.fornalha.name'),
    runes: ['runaBrasa', 'runaForca'],
    description: L('itens.gear.runewords.fornalha.description'),
    bonus: { element: { fogo: 0.2 }, melee: 0.08 },
  },
  {
    id: 'mareMansa',
    name: L('itens.gear.runewords.mareMansa.name'),
    runes: ['runaMare', 'runaMente', 'runaMare'],
    description: L('itens.gear.runewords.mareMansa.description'),
    bonus: { element: { agua: 0.25 }, energyRegen: 0.2 },
  },
  {
    id: 'rajada',
    name: L('itens.gear.runewords.rajada.name'),
    runes: ['runaVento', 'runaVento', 'runaMente'],
    description: L('itens.gear.runewords.rajada.description'),
    bonus: { speed: 0.1, crit: 0.06 },
  },
  {
    id: 'muralha',
    name: L('itens.gear.runewords.muralha.name'),
    runes: ['runaCasca', 'runaCasca', 'runaForca'],
    description: L('itens.gear.runewords.muralha.description'),
    bonus: { defense: 0.2, maxHp: 0.1 },
  },
  {
    id: 'brasaViva',
    name: L('itens.gear.runewords.brasaViva.name'),
    runes: ['runaBrasa', 'runaVento'],
    description: L('itens.gear.runewords.brasaViva.description'),
    bonus: { crit: 0.08, lifesteal: 0.03 },
  },
  {
    id: 'clarividencia',
    name: L('itens.gear.runewords.clarividencia.name'),
    runes: ['runaMente', 'runaMente', 'runaMente'],
    description: L('itens.gear.runewords.clarividencia.description'),
    bonus: { spell: 0.15, stats: { mente: 3 } },
  },
];

// ---------- Forge economy ----------

/** Brilhos to pull a rune out of a socket (the rune comes back intact). */
export const unsocketCost = (tier: number): number => 15 * tier;
/** Brilhos to fuse 3 runes of a tier into one of the next. */
export const fuseCost = (tier: number): number => 25 * tier;
/** Chance that a wild drops the pattern of a gear piece of its biome. */
export const PATTERN_DROP = 0.06;
/** Chance that a wild drops a finished gear piece. */
export const GEAR_DROP = 0.05;
export const GEAR_BAG = 30;

// ---------- Forge grades (phase 32) ----------

/** Grau de um material: o regional (grau 2) e o raro (grau 3) deixam a peça melhor. */
export type MaterialGrade = 1 | 2 | 3;
export const MATERIAL_GRADE: Partial<Record<ItemId, MaterialGrade>> = {
  fibra: 1,
  couro: 1,
  pedraFerro: 1,
  cristalGelo: 2,
  escama: 2,
  areiaVitrea: 2,
  ambar: 3,
  musgoBrejo: 2,
  pedraVento: 2,
  minerioEstelar: 3,
};
export const materialGradeOf = (id: ItemId): MaterialGrade => MATERIAL_GRADE[id] ?? 1;

/**
 * Refino: um material de grau maior que, se estiver na bolsa, é gasto na forja da receita.
 * A peça sai no grau desse material (mais nível de peça e mais chance de raridade).
 */
export const FORGE_REFINO: Partial<Record<GearBaseId, { item: ItemId; qty: number }>> = {
  elmoCouro: { item: 'cristalGelo', qty: 1 },
  couracaCouro: { item: 'escama', qty: 1 },
  tiaraCristal: { item: 'ambar', qty: 1 },
  laminaGelo: { item: 'ambar', qty: 1 },
};
/** Levels the piece gains per grade above 1, and the rarity luck it adds. */
export const REFINO_LEVELS = 2;
export const REFINO_LUCK = 0.1;

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(
  GEAR_SLOTS,
  SLOT_LABEL,
  SLOT_ICON,
  RARITY_IDS,
  RARITIES,
  GEAR_BASES,
  GEAR_BASE_IDS,
  STARTER_RECIPES,
  EL_NAME,
  AFFIXES,
  AFFIX_IDS,
  RUNEWORDS,
  PATTERN_DROP,
  GEAR_DROP,
  GEAR_BAG,
  MATERIAL_GRADE,
  FORGE_REFINO,
  REFINO_LEVELS,
  REFINO_LUCK,
);
