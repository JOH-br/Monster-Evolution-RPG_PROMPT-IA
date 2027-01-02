import type { ElementId } from './elements';
import type { LineageId } from './lineages';

import { L, ativarTextos } from '../i18n';
/** How the monster moves: chosen when it hatches, never changes. */
export type BaseId = 'bipede' | 'quadrupede' | 'cauda' | 'nuvem' | 'lesma';
export const BASE_IDS: readonly BaseId[] = ['bipede', 'quadrupede', 'cauda', 'nuvem', 'lesma'];

export interface BaseMods {
  /** Multiplies the walking speed. */
  speed: number;
  sprint: number;
  swim: number;
  /** Extra defense, as a fraction (0.15 = +15%). */
  defense: number;
  /** Rise over run it can climb. */
  maxSlope: number;
  /** Floats over water instead of swimming. */
  waterWalk: boolean;
  /** Extra melee reach (metres). */
  reach: number;
  /** Bonus to weapon power with two weapons equipped. */
  dualWeapon: number;
  /** Can fly with wings (fase 30): needs the wings part and the "voo" branch too. */
  flight: boolean;
}

export interface BaseDef {
  id: BaseId;
  name: string;
  icon: string;
  description: string;
  /** What it is good at, in one line for the creation screen. */
  trait: string;
  mods: BaseMods;
}

const mods = (m: Partial<BaseMods>): BaseMods => ({
  speed: 1,
  sprint: 1.7,
  swim: 0.55,
  defense: 0,
  maxSlope: 1.5,
  waterWalk: false,
  reach: 0,
  dualWeapon: 0,
  flight: false,
  ...m,
});

export const BASES: Record<BaseId, BaseDef> = {
  bipede: {
    id: 'bipede',
    name: L('criaturas.body.bases.bipede.name'),
    icon: '🦶',
    description: L('criaturas.body.bases.bipede.description'),
    trait: L('criaturas.body.bases.bipede.trait'),
    mods: mods({ dualWeapon: 0.15, flight: true }),
  },
  quadrupede: {
    id: 'quadrupede',
    name: L('criaturas.body.bases.quadrupede.name'),
    icon: '🐾',
    description: L('criaturas.body.bases.quadrupede.description'),
    trait: L('criaturas.body.bases.quadrupede.trait'),
    mods: mods({ sprint: 2.05, swim: 0.5 }),
  },
  cauda: {
    id: 'cauda',
    name: L('criaturas.body.bases.cauda.name'),
    icon: '〰️',
    description: L('criaturas.body.bases.cauda.description'),
    trait: L('criaturas.body.bases.cauda.trait'),
    mods: mods({ speed: 0.95, sprint: 1.6, swim: 1.05, reach: 0.7 }),
  },
  nuvem: {
    id: 'nuvem',
    name: L('criaturas.body.bases.nuvem.name'),
    icon: '☁️',
    description: L('criaturas.body.bases.nuvem.description'),
    trait: L('criaturas.body.bases.nuvem.trait'),
    mods: mods({ speed: 0.86, sprint: 1.5, swim: 1, waterWalk: true, flight: true }),
  },
  lesma: {
    id: 'lesma',
    name: L('criaturas.body.bases.lesma.name'),
    icon: '🐌',
    description: L('criaturas.body.bases.lesma.description'),
    trait: L('criaturas.body.bases.lesma.trait'),
    mods: mods({ speed: 0.8, sprint: 1.45, swim: 0.6, defense: 0.15, maxSlope: 2.8 }),
  },
};

export const isBaseId = (v: unknown): v is BaseId => typeof v === 'string' && (BASE_IDS as readonly string[]).includes(v);

/** Base given to monsters from saves made before bases existed. */
export const LEGACY_BASE: Record<LineageId, BaseId> = {
  fera: 'quadrupede',
  aurora: 'bipede',
  mare: 'cauda',
  umbra: 'bipede',
  ventania: 'nuvem',
  rochedo: 'lesma',
};

// ---------- Body parts ----------

export type PartSlot = 'cabeca' | 'chifres' | 'orelhas' | 'bracos' | 'costas' | 'cauda';
export const PART_SLOTS: readonly PartSlot[] = ['cabeca', 'chifres', 'orelhas', 'bracos', 'costas', 'cauda'];

export const PART_SLOT_LABEL: Record<PartSlot, string> = {
  cabeca: L('criaturas.body.partSlotLabel.cabeca'),
  chifres: L('criaturas.body.partSlotLabel.chifres'),
  orelhas: L('criaturas.body.partSlotLabel.orelhas'),
  bracos: L('criaturas.body.partSlotLabel.bracos'),
  costas: L('criaturas.body.partSlotLabel.costas'),
  cauda: L('criaturas.body.partSlotLabel.cauda'),
};

export type PartId =
  // cabeça
  | 'redonda'
  | 'focinho'
  | 'bico'
  | 'mandibula'
  | 'elmo'
  // chifres
  | 'semChifre'
  | 'chifres'
  | 'antenas'
  | 'crista'
  | 'coroa'
  | 'galhada'
  // orelhas
  | 'orelha'
  | 'barbatana'
  | 'asinha'
  // braços
  | 'semBraco'
  | 'patinhas'
  | 'garras'
  | 'laminas'
  | 'punhos'
  | 'tentaculos'
  // costas
  | 'lisa'
  | 'asas'
  | 'espinhos'
  | 'carapaca'
  | 'nadadeira'
  | 'chamas'
  // cauda
  | 'curta'
  | 'clava'
  | 'leque'
  | 'ferrao'
  | 'tocha'
  // exclusive: one per boss (phase 12)
  | 'galhadaAncestral'
  | 'mantoGelo'
  | 'caudaVulcao'
  | 'asasVazio';

export interface PartDef {
  id: PartId;
  slot: PartSlot;
  name: string;
  /** Element it leans to (mutation offers prefer parts of the monster's elements). */
  element: ElementId | null;
  /** Small stat bonus per tier. */
  bonus: Partial<Record<'forca' | 'velocidade' | 'defesa' | 'mente', number>>;
  /** Skill branch it opens (phase 9). */
  branch: string | null;
  description: string;
}

const part = (
  id: PartId,
  slot: PartSlot,
  name: string,
  element: ElementId | null,
  bonus: PartDef['bonus'],
  branch: string | null,
  description: string,
): PartDef => ({ id, slot, name, element, bonus, branch, description });

export const PARTS: Record<PartId, PartDef> = {
  redonda: part('redonda', 'cabeca', L('criaturas.body.parts.redonda.name'), null, { mente: 1 }, null, L('criaturas.body.parts.redonda.description')),
  focinho: part('focinho', 'cabeca', L('criaturas.body.parts.focinho.name'), 'terra', { forca: 1 }, 'mordida', L('criaturas.body.parts.focinho.description')),
  bico: part('bico', 'cabeca', L('criaturas.body.parts.bico.name'), 'vento', { velocidade: 1 }, 'bicada', L('criaturas.body.parts.bico.description')),
  mandibula: part(
    'mandibula',
    'cabeca',
    L('criaturas.body.parts.mandibula.name'),
    'sombra',
    { forca: 1 },
    'mordida',
    L('criaturas.body.parts.mandibula.description'),
  ),
  elmo: part('elmo', 'cabeca', L('criaturas.body.parts.elmo.name'), 'terra', { defesa: 1 }, 'cabecada', L('criaturas.body.parts.elmo.description')),

  semChifre: part('semChifre', 'chifres', L('criaturas.body.parts.semChifre.name'), null, {}, null, L('criaturas.body.parts.semChifre.description')),
  chifres: part('chifres', 'chifres', L('criaturas.body.parts.chifres.name'), 'fogo', { forca: 1 }, 'investida', L('criaturas.body.parts.chifres.description')),
  antenas: part('antenas', 'chifres', L('criaturas.body.parts.antenas.name'), 'luz', { mente: 1 }, 'faisca', L('criaturas.body.parts.antenas.description')),
  crista: part('crista', 'chifres', L('criaturas.body.parts.crista.name'), 'agua', { velocidade: 1 }, null, L('criaturas.body.parts.crista.description')),
  coroa: part('coroa', 'chifres', L('criaturas.body.parts.coroa.name'), 'luz', { mente: 1, defesa: 1 }, 'faisca', L('criaturas.body.parts.coroa.description')),
  galhada: part(
    'galhada',
    'chifres',
    L('criaturas.body.parts.galhada.name'),
    'terra',
    { forca: 1, defesa: 1 },
    'investida',
    L('criaturas.body.parts.galhada.description'),
  ),

  orelha: part('orelha', 'orelhas', L('criaturas.body.parts.orelha.name'), null, { velocidade: 1 }, null, L('criaturas.body.parts.orelha.description')),
  barbatana: part(
    'barbatana',
    'orelhas',
    L('criaturas.body.parts.barbatana.name'),
    'agua',
    { velocidade: 1 },
    null,
    L('criaturas.body.parts.barbatana.description'),
  ),
  asinha: part('asinha', 'orelhas', L('criaturas.body.parts.asinha.name'), 'vento', { velocidade: 1 }, null, L('criaturas.body.parts.asinha.description')),

  semBraco: part('semBraco', 'bracos', L('criaturas.body.parts.semBraco.name'), null, {}, null, L('criaturas.body.parts.semBraco.description')),
  patinhas: part('patinhas', 'bracos', L('criaturas.body.parts.patinhas.name'), null, { velocidade: 1 }, null, L('criaturas.body.parts.patinhas.description')),
  garras: part('garras', 'bracos', L('criaturas.body.parts.garras.name'), 'fogo', { forca: 2 }, 'garra', L('criaturas.body.parts.garras.description')),
  laminas: part(
    'laminas',
    'bracos',
    L('criaturas.body.parts.laminas.name'),
    'vento',
    { forca: 1, velocidade: 1 },
    'garra',
    L('criaturas.body.parts.laminas.description'),
  ),
  punhos: part(
    'punhos',
    'bracos',
    L('criaturas.body.parts.punhos.name'),
    'terra',
    { forca: 1, defesa: 1 },
    'soco',
    L('criaturas.body.parts.punhos.description'),
  ),
  tentaculos: part(
    'tentaculos',
    'bracos',
    L('criaturas.body.parts.tentaculos.name'),
    'agua',
    { mente: 1, velocidade: 1 },
    'chicote',
    L('criaturas.body.parts.tentaculos.description'),
  ),

  lisa: part('lisa', 'costas', L('criaturas.body.parts.lisa.name'), null, {}, null, L('criaturas.body.parts.lisa.description')),
  asas: part('asas', 'costas', L('criaturas.body.parts.asas.name'), 'vento', { velocidade: 2 }, 'voo', L('criaturas.body.parts.asas.description')),
  espinhos: part(
    'espinhos',
    'costas',
    L('criaturas.body.parts.espinhos.name'),
    'terra',
    { defesa: 2 },
    'espinho',
    L('criaturas.body.parts.espinhos.description'),
  ),
  carapaca: part(
    'carapaca',
    'costas',
    L('criaturas.body.parts.carapaca.name'),
    'agua',
    { defesa: 2 },
    'escudo',
    L('criaturas.body.parts.carapaca.description'),
  ),
  nadadeira: part(
    'nadadeira',
    'costas',
    L('criaturas.body.parts.nadadeira.name'),
    'agua',
    { velocidade: 1, defesa: 1 },
    null,
    L('criaturas.body.parts.nadadeira.description'),
  ),
  chamas: part('chamas', 'costas', L('criaturas.body.parts.chamas.name'), 'fogo', { mente: 1, forca: 1 }, 'aura', L('criaturas.body.parts.chamas.description')),

  curta: part('curta', 'cauda', L('criaturas.body.parts.curta.name'), null, { velocidade: 1 }, null, L('criaturas.body.parts.curta.description')),
  clava: part('clava', 'cauda', L('criaturas.body.parts.clava.name'), 'terra', { forca: 2 }, 'rabada', L('criaturas.body.parts.clava.description')),
  leque: part('leque', 'cauda', L('criaturas.body.parts.leque.name'), 'luz', { mente: 2 }, 'faisca', L('criaturas.body.parts.leque.description')),
  ferrao: part(
    'ferrao',
    'cauda',
    L('criaturas.body.parts.ferrao.name'),
    'sombra',
    { forca: 1, velocidade: 1 },
    'veneno',
    L('criaturas.body.parts.ferrao.description'),
  ),
  tocha: part('tocha', 'cauda', L('criaturas.body.parts.tocha.name'), 'fogo', { mente: 1, forca: 1 }, 'aura', L('criaturas.body.parts.tocha.description')),

  galhadaAncestral: part(
    'galhadaAncestral',
    'chifres',
    L('criaturas.body.parts.galhadaAncestral.name'),
    'terra',
    { forca: 2, defesa: 2 },
    'investida',
    L('criaturas.body.parts.galhadaAncestral.description'),
  ),
  mantoGelo: part(
    'mantoGelo',
    'costas',
    L('criaturas.body.parts.mantoGelo.name'),
    'agua',
    { defesa: 3, mente: 1 },
    'escudo',
    L('criaturas.body.parts.mantoGelo.description'),
  ),
  caudaVulcao: part(
    'caudaVulcao',
    'cauda',
    L('criaturas.body.parts.caudaVulcao.name'),
    'fogo',
    { forca: 2, mente: 2 },
    'rabada',
    L('criaturas.body.parts.caudaVulcao.description'),
  ),
  asasVazio: part(
    'asasVazio',
    'costas',
    L('criaturas.body.parts.asasVazio.name'),
    'sombra',
    { velocidade: 3, mente: 2 },
    'voo',
    L('criaturas.body.parts.asasVazio.description'),
  ),
};

/** Boss mutations: never offered in a merge, only won. */
export const EXCLUSIVE_PARTS: readonly PartId[] = ['galhadaAncestral', 'mantoGelo', 'caudaVulcao', 'asasVazio'];
/** Exclusive parts are drawn like a regular part, bigger and tinted by their element. */
export const RENDER_AS: Partial<Record<PartId, PartId>> = { galhadaAncestral: 'galhada', mantoGelo: 'espinhos', caudaVulcao: 'clava', asasVazio: 'asas' };
export const renderPart = (id: PartId): PartId => RENDER_AS[id] ?? id;

export const PART_IDS = Object.keys(PARTS) as PartId[];

/** Parts that mean "nothing grown here yet": never offered as a mutation. */
export const EMPTY_PARTS: readonly PartId[] = ['semChifre', 'semBraco', 'lisa'];

/** Skill branches opened by parts (the skill tree of phase 9 grows from them). */
export const BRANCH_LABEL: Record<string, string> = {
  mordida: L('criaturas.body.branchLabel.mordida'),
  bicada: L('criaturas.body.branchLabel.bicada'),
  cabecada: L('criaturas.body.branchLabel.cabecada'),
  investida: L('criaturas.body.branchLabel.investida'),
  faisca: L('criaturas.body.branchLabel.faisca'),
  garra: L('criaturas.body.branchLabel.garra'),
  soco: L('criaturas.body.branchLabel.soco'),
  chicote: L('criaturas.body.branchLabel.chicote'),
  voo: L('criaturas.body.branchLabel.voo'),
  espinho: L('criaturas.body.branchLabel.espinho'),
  escudo: L('criaturas.body.branchLabel.escudo'),
  aura: L('criaturas.body.branchLabel.aura'),
  rabada: L('criaturas.body.branchLabel.rabada'),
  veneno: L('criaturas.body.branchLabel.veneno'),
};
export const isPartId = (v: unknown): v is PartId => typeof v === 'string' && v in PARTS;
export const partsOfSlot = (slot: PartSlot): PartDef[] => PART_IDS.map((id) => PARTS[id]).filter((p) => p.slot === slot);

/** One part on the body: which one, how developed (1..4) and its element tint. */
export interface PartGene {
  id: PartId;
  tier: number;
  element: ElementId | null;
}

export type BodyParts = Record<PartSlot, PartGene>;

/** Colours of the body (sRGB hex). */
export interface Palette {
  body: number;
  belly: number;
  accent: number;
  core: number;
}

/** Everything the 3D model needs to build a creature. */
export interface Genome {
  base: BaseId;
  parts: BodyParts;
  palette: Palette;
  /** 1..5. Bigger stages stand up straighter and grow limbs. */
  stage: number;
  /** Body proportions (around 1). */
  bulk: number;
  /** Hue of the elemental glow (sRGB hex). */
  glow: number;
  /** Small proportions from the monster's seed (each around 1): no two look exactly alike. */
  shape?: { head: number; limbs: number; tail: number };
  /**
   * Semente extra do rosto (opcional): dois da mesma espécie com sementes diferentes têm rostos diferentes.
   * O genoma não é salvo (sai do estado do monstro), então este campo não muda o save.
   */
  faceSeed?: number;
  /** Tinta por parte, do editor de aparência (fase 36). Sai da aparência salva, não do genoma. */
  tint?: Partial<Record<PartSlot, number>>;
}

export const gene = (id: PartId, tier = 1, element: ElementId | null = null): PartGene => ({ id, tier, element });

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(BASE_IDS, BASES, LEGACY_BASE, PART_SLOTS, PART_SLOT_LABEL, PARTS, EXCLUSIVE_PARTS, RENDER_AS, PART_IDS, EMPTY_PARTS, BRANCH_LABEL);
