import type { PartId, PartSlot } from './body';
import type { ElementId } from './elements';
import type { GearBaseId } from './gear';
import { WILD_SPECIES, type WildSpeciesDef, type WildSpeciesId } from './wild';
import { CRIATURAS_CHEFES, type ChefeId } from './chefes';

// ---------- Elites (phase 12) ----------

export type EliteAffix = 'blindado' | 'veloz' | 'furioso' | 'vampirico' | 'regenerador' | 'espinhoso';
export const ELITE_AFFIXES: readonly EliteAffix[] = ['blindado', 'veloz', 'furioso', 'vampirico', 'regenerador', 'espinhoso'];

export const ELITE_AFFIX: Record<EliteAffix, { name: string; icon: string; text: string }> = {
  blindado: { name: 'Blindado', icon: '🛡️', text: 'defesa muito maior' },
  veloz: { name: 'Veloz', icon: '💨', text: 'corre e morde mais rápido' },
  furioso: { name: 'Furioso', icon: '💢', text: 'morde mais forte' },
  vampirico: { name: 'Vampírico', icon: '🩸', text: 'cura com as mordidas' },
  regenerador: { name: 'Regenerador', icon: '💚', text: 'recupera vida se ninguém bate nele' },
  espinhoso: { name: 'Espinhoso', icon: '🌵', text: 'quem bate de perto se fere' },
};

/** Chance that a wild spawned at level 3+ is an elite. */
export const ELITE_CHANCE = 0.07;
export const ELITE_MIN_LEVEL = 3;
/** Rewards: XP and Brilhos times this, plus a rare drop and an essence. */
export const ELITE_REWARD = 3;
export const ELITE_SIZE = 1.25;
/** Part of melee damage an Espinhoso sends back. */
export const THORNS = 0.18;

// ---------- Bosses ----------

export type BossId = 'guardiaoVale' | 'guardiaoGelo' | 'guardiaoBrasa' | 'vazio';
export const BOSS_IDS: readonly BossId[] = ['guardiaoVale', 'guardiaoGelo', 'guardiaoBrasa', 'vazio'];

/** Special attacks. Every one is telegraphed on the ground first. */
export type BossAttack = 'pisao' | 'investida' | 'chuva' | 'invocar';
export type HazardKind = 'pedra' | 'gelo' | 'lava' | 'sombra';

export interface BossPhase {
  /** The phase starts when HP drops to this share. */
  at: number;
  name: string;
  attacks: BossAttack[];
  /** Seconds between special attacks. */
  every: number;
  /** Circles in a "chuva". */
  rain: number;
  /** Wilds called by "invocar". */
  summon: number;
  speed: number;
  /** "Chuva" leaves this behind for a while. */
  hazard: HazardKind | null;
}

export interface BossDef {
  id: BossId;
  name: string;
  title: string;
  element: ElementId;
  /** Level of the first fight; rematches go higher. */
  level: number;
  /** The guardian sleeps until the monster reaches this level. */
  minLevel: number;
  /** The fight starts inside this circle around the arena (BOSS_ARENAS). */
  arena: number;
  phases: BossPhase[];
  /** Wild species it calls for help. */
  minion: WildSpeciesId;
  /** First victory. */
  reward: { skillPoints: number; essences: number; gear: GearBaseId; mutation: { slot: PartSlot; part: PartId } };
  /** Music: root note (Hz) of its battle theme. */
  music: number;
  intro: string;
}

const phase = (at: number, name: string, attacks: BossAttack[], every: number, o: Partial<BossPhase> = {}): BossPhase => ({
  at,
  name,
  attacks,
  every,
  rain: 3,
  summon: 0,
  speed: 1,
  hazard: null,
  ...o,
});

export const BOSSES: Record<BossId, BossDef> = {
  guardiaoVale: {
    id: 'guardiaoVale',
    name: 'Guardião do Vale',
    title: 'O bosque que esqueceu',
    element: 'terra',
    level: 9,
    minLevel: 8,
    arena: 22,
    phases: [
      phase(1, 'Raízes', ['pisao', 'investida'], 4.2),
      phase(0.5, 'Galhos partidos', ['pisao', 'investida', 'chuva', 'invocar'], 3.2, { rain: 4, summon: 2, speed: 1.15, hazard: 'pedra' }),
    ],
    minion: 'rasteiro',
    reward: { skillPoints: 2, essences: 2, gear: 'grevasPedra', mutation: { slot: 'chifres', part: 'galhadaAncestral' } },
    music: 110,
    intro: 'O chão treme. O Guardião do Vale abre os olhos cinzentos.',
  },
  guardiaoGelo: {
    id: 'guardiaoGelo',
    name: 'Guardião do Gelo',
    title: 'A serpente do lago parado',
    element: 'agua',
    level: 15,
    minLevel: 14,
    arena: 22,
    phases: [
      phase(1, 'Água parada', ['chuva', 'investida'], 4, { rain: 3, hazard: 'gelo' }),
      phase(0.66, 'Lago rachado', ['chuva', 'investida', 'pisao'], 3.4, { rain: 4, hazard: 'gelo', speed: 1.1 }),
      phase(0.33, 'Nevasca', ['chuva', 'pisao', 'invocar', 'investida'], 2.7, { rain: 6, summon: 2, hazard: 'gelo', speed: 1.2 }),
    ],
    minion: 'geadinho',
    reward: { skillPoints: 2, essences: 2, gear: 'botasCristal', mutation: { slot: 'costas', part: 'mantoGelo' } },
    music: 98,
    intro: 'O gelo do lago estala. Algo enorme se enrola embaixo dele.',
  },
  guardiaoBrasa: {
    id: 'guardiaoBrasa',
    name: 'Guardião da Brasa',
    title: 'O fogo que não sabe parar',
    element: 'fogo',
    level: 15,
    minLevel: 14,
    arena: 22,
    phases: [
      phase(1, 'Brasa', ['investida', 'pisao'], 3.8),
      phase(0.66, 'Labareda', ['investida', 'pisao', 'chuva'], 3.2, { rain: 4, hazard: 'lava', speed: 1.1 }),
      phase(0.33, 'Erupção', ['chuva', 'investida', 'invocar', 'pisao'], 2.5, { rain: 6, summon: 2, hazard: 'lava', speed: 1.25 }),
    ],
    minion: 'escaldante',
    reward: { skillPoints: 2, essences: 2, gear: 'cetroAmbar', mutation: { slot: 'cauda', part: 'caudaVulcao' } },
    music: 104,
    intro: 'A cratera ferve. O Guardião da Brasa se levanta da lava.',
  },
  vazio: {
    id: 'vazio',
    name: 'O Vazio',
    title: 'O que come os elementos',
    element: 'sombra',
    level: 24,
    minLevel: 22,
    arena: 24,
    phases: [
      phase(1, 'Fenda', ['chuva', 'investida'], 3.4, { rain: 4, hazard: 'sombra' }),
      phase(0.66, 'Fome', ['chuva', 'pisao', 'invocar', 'investida'], 3, { rain: 5, summon: 3, hazard: 'sombra', speed: 1.15 }),
      phase(0.33, 'Silêncio', ['chuva', 'investida', 'pisao', 'invocar'], 2.2, { rain: 7, summon: 2, hazard: 'sombra', speed: 1.3 }),
    ],
    minion: 'escaldante',
    reward: { skillPoints: 3, essences: 3, gear: 'tiaraCristal', mutation: { slot: 'costas', part: 'asasVazio' } },
    music: 82,
    intro: 'A Fenda se abre como um olho. O Vazio olha para você.',
  },
};

/** Damage of each special attack, times the boss's bite. */
export const ATTACK_POWER: Record<BossAttack, number> = { pisao: 1.5, investida: 1.6, chuva: 1.1, invocar: 0 };
/** Telegraph time (seconds) before each attack lands. */
export const TELEGRAPH: Record<BossAttack, number> = { pisao: 1.15, investida: 0.95, chuva: 1.35, invocar: 0.8 };
export const PISAO_RADIUS = 5.5;
export const CHARGE_LENGTH = 15;
export const CHARGE_WIDTH = 2.8;
export const RAIN_RADIUS = 2.6;
export const HAZARD_TIME = 7;
/** Hazard damage per second, times the boss's bite. */
export const HAZARD_DPS = 0.35;
/** Seconds the boss roars (and cannot be hurt) between phases. */
export const PHASE_ROAR = 1.6;
/** Leaving this far past the arena ends the fight (the boss heals). */
export const ARENA_LEASH = 16;

/** Rematch: each win makes the next fight harder. */
export const rematchLevel = (def: BossDef, wins: number): number => Math.min(30, def.level + wins * 5);
export const rematchHp = (wins: number): number => 1 + wins * 0.3;

/** Bosses as creatures: they share the wild model, AI and hit rules. */
const bossCreature = (id: BossId, base: Omit<WildSpeciesDef, 'id' | 'name' | 'element' | 'temperament' | 'aggroRadius' | 'drops'>): WildSpeciesDef => ({
  id: id as unknown as WildSpeciesId,
  name: BOSSES[id].name,
  element: BOSSES[id].element,
  temperament: 'agressivo',
  aggroRadius: 40,
  drops: [],
  ...base,
});

export const BOSS_CREATURES: Record<BossId, WildSpeciesDef> = {
  guardiaoVale: bossCreature('guardiaoVale', {
    biome: 'verdejante',
    hp: 440,
    attack: 13,
    defense: 9,
    speed: 4.6,
    size: 2.3,
    xp: 70,
    brilhos: [40, 60],
    body: {
      base: 'quadrupede',
      stage: 4,
      parts: { cabeca: 'elmo', chifres: 'galhada', orelhas: 'orelha', bracos: 'punhos', costas: 'carapaca', cauda: 'clava' },
    },
    look: {
      body: 0x5e6b3a,
      belly: 0xc8b98a,
      accent: 0x3d2b1a,
      core: 0x9be27a,
      horns: 'galhada',
      ears: 'orelha',
      earScale: 0.9,
      tailScale: 0.9,
      bodyScale: [1.2, 1, 1.25],
    },
  }),
  guardiaoGelo: bossCreature('guardiaoGelo', {
    biome: 'gelido',
    hp: 255,
    attack: 12.4,
    defense: 11,
    speed: 4.8,
    size: 2.4,
    xp: 70,
    brilhos: [55, 80],
    body: {
      base: 'cauda',
      stage: 4,
      parts: { cabeca: 'mandibula', chifres: 'coroa', orelhas: 'barbatana', bracos: 'tentaculos', costas: 'nadadeira', cauda: 'leque' },
    },
    look: {
      body: 0x9fd6f5,
      belly: 0xf2fbff,
      accent: 0x3f7fb8,
      core: 0xbff8ff,
      horns: 'coroa',
      ears: 'barbatana',
      earScale: 1.2,
      tailScale: 1.3,
      bodyScale: [1.1, 1, 1.2],
    },
  }),
  guardiaoBrasa: bossCreature('guardiaoBrasa', {
    biome: 'brasa',
    hp: 400,
    attack: 16,
    defense: 10,
    speed: 5,
    size: 2.4,
    xp: 70,
    brilhos: [55, 80],
    body: {
      base: 'bipede',
      stage: 5,
      parts: { cabeca: 'mandibula', chifres: 'chifres', orelhas: 'orelha', bracos: 'garras', costas: 'chamas', cauda: 'tocha' },
    },
    look: {
      body: 0x7a2416,
      belly: 0xffa14a,
      accent: 0x2a120c,
      core: 0xffe35a,
      horns: 'chifres',
      ears: 'orelha',
      earScale: 0.8,
      tailScale: 1.4,
      bodyScale: [1.15, 1.05, 1.1],
    },
  }),
  vazio: bossCreature('vazio', {
    biome: 'gelido',
    hp: 390,
    attack: 12.6,
    defense: 13,
    speed: 5.2,
    size: 2.7,
    xp: 90,
    brilhos: [100, 140],
    body: {
      base: 'nuvem',
      stage: 5,
      parts: { cabeca: 'redonda', chifres: 'antenas', orelhas: 'asinha', bracos: 'tentaculos', costas: 'asas', cauda: 'ferrao' },
    },
    look: {
      body: 0x2a2238,
      belly: 0x5b4a78,
      accent: 0x0d0a14,
      core: 0xb48cff,
      horns: 'antenas',
      ears: 'asa',
      earScale: 1.1,
      tailScale: 1.2,
      bodyScale: [1.1, 1.1, 1.1],
    },
  }),
};

/**
 * Os chefes crescem numa curva própria, não na dos selvagens (wildStats): por nível acima do 1, vida, ataque e
 * defesa sobem estes valores. O chefe é calibrado contra a curva do jogador no nível recomendado.
 */
export const BOSS_GROWTH = { hp: 0.1, attack: 0.08, defense: 0.7 } as const;

/** Every creature that can be fought: the wild species, the guardians and the new bosses (fase 32). */
export type CreatureId = WildSpeciesId | BossId | ChefeId;
export const CREATURES: Record<CreatureId, WildSpeciesDef> = { ...WILD_SPECIES, ...BOSS_CREATURES, ...CRIATURAS_CHEFES };
export const isBossId = (v: unknown): v is BossId => typeof v === 'string' && (BOSS_IDS as readonly string[]).includes(v);
export const isWildSpecies = (v: CreatureId): v is WildSpeciesId => v in WILD_SPECIES;
