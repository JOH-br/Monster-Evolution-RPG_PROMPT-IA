import type { ElementId } from './elements';
import type { LineageId } from './lineages';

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
    name: 'Bípede',
    icon: '🦶',
    description: 'Anda em duas pernas e fica de pé ao crescer.',
    trait: 'Usa duas armas melhor que ninguém.',
    mods: mods({ dualWeapon: 0.15, flight: true }),
  },
  quadrupede: {
    id: 'quadrupede',
    name: 'Quadrúpede',
    icon: '🐾',
    description: 'Quatro patas firmes no chão.',
    trait: 'A corrida mais rápida.',
    mods: mods({ sprint: 2.05, swim: 0.5 }),
  },
  cauda: {
    id: 'cauda',
    name: 'Cauda',
    icon: '〰️',
    description: 'Desliza sobre uma cauda longa, como uma serpente.',
    trait: 'Nada muito bem e dá bote de longe.',
    mods: mods({ speed: 0.95, sprint: 1.6, swim: 1.05, reach: 0.7 }),
  },
  nuvem: {
    id: 'nuvem',
    name: 'Nuvem',
    icon: '☁️',
    description: 'Flutua num corpo de névoa.',
    trait: 'Passa por cima da água, mas é mais lento.',
    mods: mods({ speed: 0.86, sprint: 1.5, swim: 1, waterWalk: true, flight: true }),
  },
  lesma: {
    id: 'lesma',
    name: 'Lesma',
    icon: '🐌',
    description: 'Um pé macio que gruda em qualquer chão.',
    trait: 'Mais defesa e sobe ladeiras íngremes.',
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
  cabeca: 'Cabeça',
  chifres: 'Chifres',
  orelhas: 'Orelhas',
  bracos: 'Braços',
  costas: 'Costas',
  cauda: 'Cauda',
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
  redonda: part('redonda', 'cabeca', 'Cabeça redonda', null, { mente: 1 }, null, 'Simples e simpática.'),
  focinho: part('focinho', 'cabeca', 'Focinho', 'terra', { forca: 1 }, 'mordida', 'Faro bom e mordida forte.'),
  bico: part('bico', 'cabeca', 'Bico', 'vento', { velocidade: 1 }, 'bicada', 'Bicadas rápidas e precisas.'),
  mandibula: part('mandibula', 'cabeca', 'Mandíbula', 'sombra', { forca: 1 }, 'mordida', 'Uma boca grande demais.'),
  elmo: part('elmo', 'cabeca', 'Cabeça de elmo', 'terra', { defesa: 1 }, 'cabecada', 'Um crânio duro como pedra.'),

  semChifre: part('semChifre', 'chifres', 'Sem chifres', null, {}, null, 'Nada na cabeça.'),
  chifres: part('chifres', 'chifres', 'Chifres', 'fogo', { forca: 1 }, 'investida', 'Dois chifres para empurrar.'),
  antenas: part('antenas', 'chifres', 'Antenas', 'luz', { mente: 1 }, 'faisca', 'Captam o que ninguém ouve.'),
  crista: part('crista', 'chifres', 'Crista', 'agua', { velocidade: 1 }, null, 'Corta a água e o vento.'),
  coroa: part('coroa', 'chifres', 'Coroa', 'luz', { mente: 1, defesa: 1 }, 'faisca', 'Pontas que brilham sozinhas.'),
  galhada: part('galhada', 'chifres', 'Galhada', 'terra', { forca: 1, defesa: 1 }, 'investida', 'Galhos duros de osso.'),

  orelha: part('orelha', 'orelhas', 'Orelhas', null, { velocidade: 1 }, null, 'Escutam longe.'),
  barbatana: part('barbatana', 'orelhas', 'Barbatanas', 'agua', { velocidade: 1 }, null, 'Ajudam a nadar.'),
  asinha: part('asinha', 'orelhas', 'Asinhas', 'vento', { velocidade: 1 }, null, 'Batem quando está feliz.'),

  semBraco: part('semBraco', 'bracos', 'Sem braços', null, {}, null, 'Ainda não precisa deles.'),
  patinhas: part('patinhas', 'bracos', 'Patinhas', null, { velocidade: 1 }, null, 'Pequenas e ágeis.'),
  garras: part('garras', 'bracos', 'Garras', 'fogo', { forca: 2 }, 'garra', 'Cortam fundo.'),
  laminas: part('laminas', 'bracos', 'Lâminas', 'vento', { forca: 1, velocidade: 1 }, 'garra', 'Braços que viraram lâmina.'),
  punhos: part('punhos', 'bracos', 'Punhos', 'terra', { forca: 1, defesa: 1 }, 'soco', 'Grandes, pesados, certeiros.'),
  tentaculos: part('tentaculos', 'bracos', 'Tentáculos', 'agua', { mente: 1, velocidade: 1 }, 'chicote', 'Alcançam longe e não soltam.'),

  lisa: part('lisa', 'costas', 'Costas lisas', null, {}, null, 'Nada nas costas.'),
  asas: part('asas', 'costas', 'Asas', 'vento', { velocidade: 2 }, 'voo', 'Planam e dão impulso no pulo.'),
  espinhos: part('espinhos', 'costas', 'Espinhos', 'terra', { defesa: 2 }, 'espinho', 'Quem morde se arrepende.'),
  carapaca: part('carapaca', 'costas', 'Carapaça', 'agua', { defesa: 2 }, 'escudo', 'Um casco firme.'),
  nadadeira: part('nadadeira', 'costas', 'Nadadeira', 'agua', { velocidade: 1, defesa: 1 }, null, 'Uma barbatana alta nas costas.'),
  chamas: part('chamas', 'costas', 'Chamas', 'fogo', { mente: 1, forca: 1 }, 'aura', 'Fogo que nunca apaga.'),

  curta: part('curta', 'cauda', 'Cauda curta', null, { velocidade: 1 }, null, 'Balança quando anda.'),
  clava: part('clava', 'cauda', 'Cauda de clava', 'terra', { forca: 2 }, 'rabada', 'Uma bola dura na ponta.'),
  leque: part('leque', 'cauda', 'Cauda de leque', 'luz', { mente: 2 }, 'faisca', 'Abre como um leque colorido.'),
  ferrao: part('ferrao', 'cauda', 'Ferrão', 'sombra', { forca: 1, velocidade: 1 }, 'veneno', 'A ponta arde.'),
  tocha: part('tocha', 'cauda', 'Cauda-tocha', 'fogo', { mente: 1, forca: 1 }, 'aura', 'Uma chama viva na ponta.'),

  galhadaAncestral: part('galhadaAncestral', 'chifres', 'Galhada Ancestral', 'terra', { forca: 2, defesa: 2 }, 'investida', 'Presente do Guardião do Vale: galhos que ainda dão folhas.'),
  mantoGelo: part('mantoGelo', 'costas', 'Manto de Gelo', 'agua', { defesa: 3, mente: 1 }, 'escudo', 'Presente do Guardião do Gelo: cristais que nunca derretem.'),
  caudaVulcao: part('caudaVulcao', 'cauda', 'Cauda Vulcânica', 'fogo', { forca: 2, mente: 2 }, 'rabada', 'Presente do Guardião da Brasa: uma clava de rocha quente.'),
  asasVazio: part('asasVazio', 'costas', 'Asas do Vazio', 'sombra', { velocidade: 3, mente: 2 }, 'voo', 'O que sobrou do Vazio: asas que engolem a luz.'),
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
  mordida: 'Mordida',
  bicada: 'Bicada',
  cabecada: 'Cabeçada',
  investida: 'Investida',
  faisca: 'Faísca',
  garra: 'Garra',
  soco: 'Soco',
  chicote: 'Chicote',
  voo: 'Voo',
  espinho: 'Espinho',
  escudo: 'Escudo',
  aura: 'Aura',
  rabada: 'Rabada',
  veneno: 'Veneno',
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
