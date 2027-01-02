import type { EstacaoId } from '../data/receitas';
import * as THREE from 'three';
import { smoothstep } from '../core/math';
import { CAMPFIRE, type NpcId } from '../data/npcs';
import { type MonsterState } from '../systems/monster';
import { type Condition } from '../systems/survival';
import { type ToastKind } from '../ui/toast';
import { type BossId } from '../data/bosses';
import { LanPeer } from '../net/peer';
import { type NetBoss, type NetHero } from '../net/protocol';
import { DAY_SECONDS, dayOf, type GroundId } from '../systems/training';
import { type Vein } from '../world/veins';
import { type Bush } from '../world/bushes';
import { Hero } from '../hero';
import { type TotemId } from '../data/places';
import { type VillageBoardId } from '../data/villageLife';
import { START_HOUR } from '../systems/worldtime';

import { L, ativarTextos } from '../i18n';
export type GameMode = 'title' | 'creating' | 'playing' | 'paused' | 'menu';

export const STEP_DISTANCE = 1.7;
export const AUTOSAVE_EVERY = 20;
/** Model size per evolution stage. */
export const STAGE_SCALE = [1, 1.35, 1.75, 1.9, 2.05];

/** LAN host (phase 14): one link per remote player. */
export interface RemoteLink {
  peer: LanPeer;
  /** Last accepted position and when (ms). */
  last: { x: number; z: number; at: number };
  /** Metres walked since the last frame (training and survival). */
  metres: number;
  bucket: { tokens: number; at: number };
  mergeWarned: boolean;
  /** The hero's warp count last seen: a host-side teleport resets the movement check. */
  warp: number;
}

/** LAN remote: the link to the host and what it showed last. */
export interface NetClient {
  peer: LanPeer;
  slot: 1 | 2 | 3;
  /** Our place in the host's game (1-3). */
  index: number;
  joined: boolean;
  warp: number;
  sendT: number;
  paused: boolean;
  others: Map<number, { hero: Hero; to: NetHero; lookKey: string }>;
  looks: Map<number, string>;
  boss: NetBoss | null;
  music: string;
  lookKey: string;
}
export const EVOLVE_REVEAL = 2.6;
/** Dodge: metres, seconds of dash, seconds of invulnerability, cooldown. */
export const DODGE = { distance: 4.6, time: 0.22, iframes: 0.36, cooldown: 1.1 };
export const LOCK_RANGE = 26;
/** Speed used to turn movement into "exertion" for hunger and thirst. */
export const NOMINAL_WALK = 6;
export const NPC_REACH = 3.2;
export const CAMPFIRE_MAX_C = 28;
export const BUSH_REACH = 2.4;
/** Where the monster hatches and wakes after fainting: facing the campfire. */
export const SPAWN = { x: 0, z: 4 };

/** Places the sandbox can teleport to. */
export const SANDBOX_POINTS: Array<{ id: string; label: string; x: number; z: number }> = [
  { id: 'clareira', label: L('jogo.comum.sandboxPoints.clareira.label'), x: SPAWN.x, z: SPAWN.z },
  { id: 'campos', label: L('jogo.comum.sandboxPoints.campos.label'), x: 60, z: 20 },
  { id: 'gelido', label: L('jogo.comum.sandboxPoints.gelido.label'), x: 0, z: -150 },
  { id: 'brasa', label: L('jogo.comum.sandboxPoints.brasa.label'), x: 0, z: 150 },
];

/** Message shown when a condition starts. */
export const CONDITION_TOAST: Partial<Record<Condition, [string, ToastKind]>> = {
  faminto: [L('jogo.comum.conditionToast.faminto.0'), 'warn'],
  inanicao: [L('jogo.comum.conditionToast.inanicao.0'), 'bad'],
  sedento: [L('jogo.comum.conditionToast.sedento.0'), 'warn'],
  desidratado: [L('jogo.comum.conditionToast.desidratado.0'), 'bad'],
  frio: [L('jogo.comum.conditionToast.frio.0'), 'warn'],
  hipotermia: [L('jogo.comum.conditionToast.hipotermia.0'), 'bad'],
  calor: [L('jogo.comum.conditionToast.calor.0'), 'warn'],
  hipertermia: [L('jogo.comum.conditionToast.hipertermia.0'), 'bad'],
};

export type Interactable =
  | { kind: 'npc'; id: NpcId }
  | { kind: 'bush'; bush: Bush }
  | { kind: 'ground'; id: GroundId }
  | { kind: 'vein'; vein: Vein }
  | { kind: 'forge'; id: 'forja' }
  | { kind: 'board'; id: 'quadro' }
  | { kind: 'vboard'; id: VillageBoardId }
  | { kind: 'totem'; id: TotemId }
  | { kind: 'altar'; id: BossId }
  | { kind: 'duelo'; id: 'ringue' }
  | { kind: 'fenda'; id: 'fenda' }
  /** Fase 31: portas, ovos de ninho e peças dos espaços internos (jogo/mapa31.ts). */
  | { kind: 'mapa31'; acao: string; rotulo: string; toque: string }
  /** Fase 36: fogueira, caldeirão ou forno. */
  | { kind: 'estacao'; id: EstacaoId }
  /** Fase 36: um selvagem que precisa de ajuda (id do selvagem). */
  | { kind: 'selvagem'; id: number };

/** Seconds into a day for an hour (the sandbox clock slider). */
export const clockAtHour = (clock: number, hour: number): number => dayOf(clock) * DAY_SECONDS + (((hour - START_HOUR + 24) % 24) / 24) * DAY_SECONDS;
/** Noon on day 0: the title screen sky. */
export const TITLE_CLOCK = clockAtHour(0, 12);
export const BOARD_SPEAKER = { name: L('jogo.comum.boardSpeaker.name'), role: L('jogo.comum.boardSpeaker.role') };
/** What a co-op guest's pad can do; menus stay with J1. */
export const GUEST_ACTIONS = new Set<string>([
  'atacar',
  'magia1',
  'magia2',
  'habilidade1',
  'habilidade2',
  'esquivar',
  'aparar',
  'golpePesado',
  'travarAlvo',
  'descansar',
  'comer',
  'beber',
]);
export const MENU_ACTIONS = new Set<string>(['bolsa', 'mapa', 'diario', 'arvore', 'habilidades', 'equipamento', 'sandbox']);

export const randomSeed = (): number => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
};

/** Air temperature with the campfire: it warms up to a cosy 28 °C, never hotter. */
export function airTemperature(ambientC: number, x: number, z: number): number {
  const d = Math.hypot(x - CAMPFIRE.x, z - CAMPFIRE.z);
  const warmth = CAMPFIRE.warmth * (1 - smoothstep(CAMPFIRE.radius * 0.4, CAMPFIRE.radius, d));
  return warmth > 0 && ambientC < CAMPFIRE_MAX_C ? Math.min(CAMPFIRE_MAX_C, ambientC + warmth) : ambientC;
}

/** Same as the care score, but over any amount of history (the sandbox slider shows it). */
export function careRatio(m: MonsterState): number {
  const c = m.care.seconds;
  const bad = c.faminto + c.sedento + c.frio + c.calor;
  const total = c.bemCuidado + bad;
  return total > 0 ? c.bemCuidado / total : 1;
}

export const RIFT_COLOR = 0xb36bff;

/** The Fenda: a standing ring of light with a turning core (the glow crosses the bloom threshold). */
export function buildRiftModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'fenda';
  const bright = new THREE.Color(RIFT_COLOR).multiplyScalar(2.2);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.14, 8, 40), new THREE.MeshBasicMaterial({ color: bright }));
  ring.position.y = 2;
  const core = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2a0f45), transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  core.position.y = 2;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 0.3, 8), new THREE.MeshLambertMaterial({ color: 0x4a4057 }));
  base.position.y = 0.1;
  g.add(ring, core, base);
  g.visible = false;
  return g;
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(
  STEP_DISTANCE,
  AUTOSAVE_EVERY,
  STAGE_SCALE,
  EVOLVE_REVEAL,
  DODGE,
  LOCK_RANGE,
  NOMINAL_WALK,
  NPC_REACH,
  CAMPFIRE_MAX_C,
  BUSH_REACH,
  SPAWN,
  SANDBOX_POINTS,
  CONDITION_TOAST,
  TITLE_CLOCK,
  BOARD_SPEAKER,
  GUEST_ACTIONS,
  MENU_ACTIONS,
  RIFT_COLOR,
);
