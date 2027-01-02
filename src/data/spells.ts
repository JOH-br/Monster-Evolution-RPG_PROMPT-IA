import type { ElementId } from './elements';

import { L, ativarTextos } from '../i18n';
/**
 * Every active skill uses this shape: the element spells and the body skills (phase 9).
 * projetil: flies forward; area: ring around the monster; cura: heals + hurts around; dreno: bite that heals;
 * golpe: melee cone; investida: dash forward and hit what is in front; buff: a timed boost on the monster.
 */
export type SpellKind = 'projetil' | 'area' | 'cura' | 'dreno' | 'golpe' | 'investida' | 'buff';
/** On-hit effects. queimar = Queimando, lento = Encharcado, congelar, atordoar, cegar, envenenar; empurrar = knockback. */
export type SpellEffect = 'queimar' | 'lento' | 'empurrar' | 'congelar' | 'atordoar' | 'cegar' | 'envenenar';
export type SelfBuff = 'casco' | 'furia' | 'aura';

export interface SpellDef {
  id: string;
  /** Null for plain physical skills. */
  element: ElementId | null;
  name: string;
  icon: string;
  description: string;
  kind: SpellKind;
  /** Energy cost. */
  cost: number;
  /** Seconds before it can be cast again. */
  cooldown: number;
  /** Multiplier on the spell power (which comes from Mente). */
  power: number;
  /** Projectile speed (m/s) and reach (m), or the radius for area spells. */
  speed: number;
  range: number;
  radius: number;
  effect?: SpellEffect;
  /** Healing as a fraction of max HP (cura) or of the damage dealt (dreno). */
  heal?: number;
  /** Which stat drives the damage: Mente for spells (default), Força for body skills. */
  uses?: 'forca' | 'mente';
  /** Half-angle of a golpe / investida cone (radians). */
  arc?: number;
  /** Knockback speed on hit. */
  knock?: number;
  /** Number of hits of a golpe (each at `power`). */
  hits?: number;
  /** Self buff of a 'buff' skill and how long it lasts. */
  buff?: SelfBuff;
  buffTime?: number;
}

/** One spell per element. The monster knows the spells of its two strongest affinities. */
export const SPELLS: Record<ElementId, SpellDef> = {
  fogo: {
    id: 'bolaDeFogo',
    element: 'fogo',
    name: L('criaturas.spells.fogo.bolaDeFogo.name'),
    icon: '🔥',
    description: L('criaturas.spells.fogo.bolaDeFogo.description'),
    kind: 'projetil',
    cost: 12,
    cooldown: 1.2,
    power: 1,
    speed: 22,
    range: 26,
    radius: 0.9,
    effect: 'queimar',
  },
  agua: {
    id: 'jatoDagua',
    element: 'agua',
    name: L('criaturas.spells.agua.jatoDagua.name'),
    icon: '💧',
    description: L('criaturas.spells.agua.jatoDagua.description'),
    kind: 'projetil',
    cost: 10,
    cooldown: 1,
    power: 0.85,
    speed: 26,
    range: 24,
    radius: 0.9,
    effect: 'lento',
  },
  vento: {
    id: 'laminaDeVento',
    element: 'vento',
    name: L('criaturas.spells.vento.laminaDeVento.name'),
    icon: '🌀',
    description: L('criaturas.spells.vento.laminaDeVento.description'),
    kind: 'projetil',
    cost: 8,
    cooldown: 0.7,
    power: 0.8,
    speed: 36,
    range: 32,
    radius: 0.8,
  },
  terra: {
    id: 'tremor',
    element: 'terra',
    name: L('criaturas.spells.terra.tremor.name'),
    icon: '🪨',
    description: L('criaturas.spells.terra.tremor.description'),
    kind: 'area',
    cost: 16,
    cooldown: 3,
    power: 1.1,
    speed: 0,
    range: 0,
    radius: 5,
    effect: 'empurrar',
  },
  luz: {
    id: 'lampejo',
    element: 'luz',
    name: L('criaturas.spells.luz.lampejo.name'),
    icon: '✨',
    description: L('criaturas.spells.luz.lampejo.description'),
    kind: 'cura',
    cost: 18,
    cooldown: 4,
    power: 0.6,
    speed: 0,
    range: 0,
    radius: 4,
    heal: 0.18,
  },
  sombra: {
    id: 'mordidaSombria',
    element: 'sombra',
    name: L('criaturas.spells.sombra.mordidaSombria.name'),
    icon: '🌑',
    description: L('criaturas.spells.sombra.mordidaSombria.description'),
    kind: 'dreno',
    cost: 12,
    cooldown: 1.5,
    power: 1,
    speed: 0,
    range: 3.6,
    radius: 0,
    heal: 0.5,
  },
};

const body = (id: string, name: string, icon: string, description: string, kind: SpellKind, extra: Partial<SpellDef>): SpellDef => ({
  id,
  element: null,
  name,
  icon,
  description,
  kind,
  cost: 8,
  cooldown: 4,
  power: 1.3,
  speed: 0,
  range: 3,
  radius: 0,
  uses: 'forca',
  arc: 0.9,
  ...extra,
});

/** One active skill per body branch (the part that opens it). Numbers are rank 1; upgrades raise them. */
export const BRANCH_SKILLS: Record<string, SpellDef> = {
  mordida: body(
    'mordidaForte',
    L('criaturas.spells.branchSkills.mordida.mordidaForte.name'),
    '🦷',
    L('criaturas.spells.branchSkills.mordida.mordidaForte.description'),
    'golpe',
    { power: 1.7, cooldown: 4, range: 2.8, arc: 0.7 },
  ),
  bicada: body(
    'bicadaTripla',
    L('criaturas.spells.branchSkills.bicada.bicadaTripla.name'),
    '🐦',
    L('criaturas.spells.branchSkills.bicada.bicadaTripla.description'),
    'golpe',
    { power: 0.65, hits: 3, cooldown: 5, range: 2.6, arc: 0.6 },
  ),
  cabecada: body('cabecada', L('criaturas.spells.branchSkills.cabecada.name'), '🪖', L('criaturas.spells.branchSkills.cabecada.description'), 'golpe', {
    power: 1.3,
    effect: 'atordoar',
    cooldown: 6,
    range: 2.5,
    arc: 0.6,
    knock: 4,
  }),
  investida: body(
    'arremetida',
    L('criaturas.spells.branchSkills.investida.arremetida.name'),
    '🐂',
    L('criaturas.spells.branchSkills.investida.arremetida.description'),
    'investida',
    { power: 1.25, cooldown: 6, range: 7, arc: 0.8, knock: 7, cost: 10 },
  ),
  faisca: body('faisca', L('criaturas.spells.branchSkills.faisca.name'), '⚡', L('criaturas.spells.branchSkills.faisca.description'), 'projetil', {
    element: 'luz',
    uses: 'mente',
    power: 0.75,
    speed: 30,
    range: 24,
    radius: 0.8,
    effect: 'cegar',
    cooldown: 3,
  }),
  garra: body('rasgo', L('criaturas.spells.branchSkills.garra.rasgo.name'), '🐾', L('criaturas.spells.branchSkills.garra.rasgo.description'), 'golpe', {
    power: 1.35,
    arc: 1.4,
    cooldown: 4,
    range: 3,
  }),
  soco: body(
    'socoSismico',
    L('criaturas.spells.branchSkills.soco.socoSismico.name'),
    '👊',
    L('criaturas.spells.branchSkills.soco.socoSismico.description'),
    'golpe',
    { power: 1.5, effect: 'atordoar', cooldown: 6, range: 2.6, arc: 0.7 },
  ),
  chicote: body(
    'chicotada',
    L('criaturas.spells.branchSkills.chicote.chicotada.name'),
    '🪢',
    L('criaturas.spells.branchSkills.chicote.chicotada.description'),
    'golpe',
    { element: 'agua', power: 1.1, range: 5.2, arc: 0.35, effect: 'lento', cooldown: 4 },
  ),
  voo: body('rasante', L('criaturas.spells.branchSkills.voo.rasante.name'), '🪽', L('criaturas.spells.branchSkills.voo.rasante.description'), 'investida', {
    power: 1.2,
    range: 6,
    arc: Math.PI,
    radius: 3,
    cooldown: 7,
    cost: 10,
  }),
  espinho: body(
    'explosaoDeEspinhos',
    L('criaturas.spells.branchSkills.espinho.explosaoDeEspinhos.name'),
    '🌵',
    L('criaturas.spells.branchSkills.espinho.explosaoDeEspinhos.description'),
    'area',
    { element: 'terra', power: 1.0, radius: 3.6, cooldown: 6, cost: 12 },
  ),
  escudo: body('casco', L('criaturas.spells.branchSkills.escudo.casco.name'), '🛡️', L('criaturas.spells.branchSkills.escudo.casco.description'), 'buff', {
    buff: 'casco',
    buffTime: 5,
    cooldown: 14,
    cost: 10,
  }),
  aura: body(
    'auraArdente',
    L('criaturas.spells.branchSkills.aura.auraArdente.name'),
    '🔥',
    L('criaturas.spells.branchSkills.aura.auraArdente.description'),
    'buff',
    { element: 'fogo', uses: 'mente', buff: 'aura', buffTime: 6, power: 0.35, radius: 3.2, cooldown: 14, cost: 14 },
  ),
  rabada: body('rabada', L('criaturas.spells.branchSkills.rabada.name'), '🌀', L('criaturas.spells.branchSkills.rabada.description'), 'area', {
    power: 1.2,
    radius: 3.2,
    knock: 9,
    effect: 'empurrar',
    cooldown: 6,
  }),
  veneno: body(
    'ferroada',
    L('criaturas.spells.branchSkills.veneno.ferroada.name'),
    '🦂',
    L('criaturas.spells.branchSkills.veneno.ferroada.description'),
    'golpe',
    { element: 'sombra', power: 0.9, effect: 'envenenar', range: 3, arc: 0.6, cooldown: 5 },
  ),
};

/** The basic melee attack every monster has. */
export const INVESTIDA = {
  name: L('criaturas.spells.investida.name'),
  icon: '💥',
  cooldown: 0.55,
  range: 2.7,
  /** Half-angle of the hit cone, radians. */
  arc: 1.15,
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(SPELLS, BRANCH_SKILLS, INVESTIDA);
