import { clamp } from '../core/math';
import { hashCell, mulberry32, type Rng } from '../core/rng';
import { ELEMENT_IDS, type ElementId, type StatId } from '../data/elements';
import { elementMultiplier, train } from './combat';
import type { MonsterState } from './monster';

import { L, ativarTextos } from '../i18n';
/**
 * Training grounds (phase 9): six minigames around the clearing. Each run scores points;
 * the score gives a medal (bronze, prata, ouro) and the medal gives training progress and XP.
 * Repeating a ground on the same in-game day gives less each time.
 */

export type GroundId = 'forca' | 'defesa' | 'agilidade' | 'mente' | 'magia' | 'habilidade';
export const GROUND_IDS: readonly GroundId[] = ['forca', 'defesa', 'agilidade', 'mente', 'magia', 'habilidade'];

export interface GroundDef {
  id: GroundId;
  name: string;
  icon: string;
  /** What it trains, for the sign. */
  trains: string;
  howTo: string;
  x: number;
  z: number;
  /** Seconds of a run. */
  duration: number;
  /** Score for bronze, prata, ouro. */
  medals: [number, number, number];
  unit: string;
}

/** In-game day length (phase 11 day/night uses the same clock). */
export const DAY_SECONDS = 1200;
export const dayOf = (clock: number): number => Math.floor(clock / DAY_SECONDS);

/** Around the clearing (spawn at 0, 4), inside the tree-free radius, away from the NPCs and the campfire. */
export const GROUNDS: Record<GroundId, GroundDef> = {
  forca: {
    id: 'forca',
    name: L('sistemas.training.grounds.forca.name'),
    icon: '🪨',
    trains: L('sistemas.training.grounds.forca.trains'),
    howTo: L('sistemas.training.grounds.forca.howTo'),
    x: 13,
    z: 9,
    duration: 25,
    medals: [6, 10, 14],
    unit: 'rochas',
  },
  defesa: {
    id: 'defesa',
    name: L('sistemas.training.grounds.defesa.name'),
    icon: '🌊',
    trains: L('sistemas.training.grounds.defesa.trains'),
    howTo: L('sistemas.training.grounds.defesa.howTo'),
    x: -12,
    z: 13,
    duration: 25,
    medals: [12, 17, 21],
    unit: 's',
  },
  agilidade: {
    id: 'agilidade',
    name: L('sistemas.training.grounds.agilidade.name'),
    icon: '⭕',
    trains: L('sistemas.training.grounds.agilidade.trains'),
    howTo: L('sistemas.training.grounds.agilidade.howTo'),
    x: 0,
    z: 15,
    duration: 30,
    medals: [6, 9, 12],
    unit: 'argolas',
  },
  mente: {
    id: 'mente',
    name: L('sistemas.training.grounds.mente.name'),
    icon: '🔷',
    trains: L('sistemas.training.grounds.mente.trains'),
    howTo: L('sistemas.training.grounds.mente.howTo'),
    x: 15,
    z: -2,
    duration: 60,
    medals: [3, 5, 7],
    unit: 'rodadas',
  },
  magia: {
    id: 'magia',
    name: L('sistemas.training.grounds.magia.name'),
    icon: '🎯',
    trains: L('sistemas.training.grounds.magia.trains'),
    howTo: L('sistemas.training.grounds.magia.howTo'),
    x: -15,
    z: 4,
    duration: 30,
    medals: [8, 14, 20],
    unit: 'pontos',
  },
  habilidade: {
    id: 'habilidade',
    name: L('sistemas.training.grounds.habilidade.name'),
    icon: '🥋',
    trains: L('sistemas.training.grounds.habilidade.trains'),
    howTo: L('sistemas.training.grounds.habilidade.howTo'),
    x: 9,
    z: 15,
    duration: 30,
    medals: [3, 5, 7],
    unit: 'combos',
  },
};

export const MEDAL_LABEL = [
  L('sistemas.training.medalLabel.0'),
  L('sistemas.training.medalLabel.1'),
  L('sistemas.training.medalLabel.2'),
  L('sistemas.training.medalLabel.3'),
] as const;
export const MEDAL_ICON = ['·', '🥉', '🥈', '🥇'] as const;

export function medalFor(id: GroundId, score: number): number {
  const [b, p, o] = GROUNDS[id].medals;
  return score >= o ? 3 : score >= p ? 2 : score >= b ? 1 : 0;
}

/** Share of the reward for the n-th run of the day (0-based). */
const DAY_FALLOFF = [1, 0.6, 0.35, 0.2, 0.1];
export const runMultiplier = (runsToday: number): number => DAY_FALLOFF[Math.min(runsToday, DAY_FALLOFF.length - 1)];

/** Training points (100 = +1 stat) and XP per medal. */
const MEDAL_POINTS = [0, 60, 120, 200];
const MEDAL_XP = [5, 15, 30, 50];

const GROUND_STATS: Record<GroundId, Array<[StatId, number]>> = {
  forca: [['forca', 1]],
  defesa: [['defesa', 1]],
  agilidade: [['velocidade', 1]],
  mente: [['mente', 1]],
  magia: [['mente', 0.6]],
  habilidade: [
    ['forca', 0.6],
    ['velocidade', 0.6],
  ],
};

export interface TrainingReward {
  medal: number;
  mult: number;
  xp: number;
  /** Stat points gained right away (each 100 training points = +1). */
  ups: Partial<Record<StatId, number>>;
  /** Affinity gained (magia ground). */
  affinity?: { element: ElementId; amount: number };
}

/**
 * Applies the reward of a finished run: training progress (with the daily fall-off), the best medal,
 * and the run count. Returns the XP for the caller to add (level-ups live in progression).
 */
export function rewardRun(m: MonsterState, id: GroundId, score: number, clock: number, element: ElementId | null = null): TrainingReward {
  const day = dayOf(clock);
  if (m.trainingLog.day !== day) m.trainingLog = { day, runs: {}, best: m.trainingLog.best };
  const runs = m.trainingLog.runs[id] ?? 0;
  const mult = runMultiplier(runs);
  const medal = medalFor(id, score);
  const ups: Partial<Record<StatId, number>> = {};
  for (const [st, share] of GROUND_STATS[id]) {
    const n = train(m, st, MEDAL_POINTS[medal] * share * mult);
    if (n) ups[st] = n;
  }
  let affinity: TrainingReward['affinity'];
  if (id === 'magia' && element && medal > 0) {
    const amount = medal * 1.5 * mult;
    m.affinity[element] = clamp(m.affinity[element] + amount, 0, 100);
    affinity = { element, amount };
  }
  m.trainingLog.runs[id] = runs + 1;
  m.trainingLog.best[id] = Math.max(m.trainingLog.best[id] ?? 0, medal);
  return { medal, mult, xp: Math.round(MEDAL_XP[medal] * mult), ups, affinity };
}

/** Runs already done today on a ground. */
export const runsToday = (m: MonsterState, id: GroundId, clock: number): number => (m.trainingLog.day === dayOf(clock) ? (m.trainingLog.runs[id] ?? 0) : 0);

// ---------- Minigame state (pure; the scene draws it) ----------

export interface Point {
  x: number;
  z: number;
}

/** Rochas: rocks with 2-3 hit points around the ground; a broken rock comes back elsewhere. */
export interface RocksState {
  rocks: Array<Point & { hp: number; id: number }>;
  next: number;
  rng: Rng;
}

export function rocksStart(seed: number, cx: number, cz: number): RocksState {
  const st: RocksState = { rocks: [], next: 0, rng: mulberry32(seed) };
  for (let i = 0; i < 4; i++) st.rocks.push(newRock(st, cx, cz));
  return st;
}

function newRock(st: RocksState, cx: number, cz: number): RocksState['rocks'][number] {
  const a = st.rng() * Math.PI * 2;
  const r = 2.5 + st.rng() * 3.5;
  return { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, hp: 2 + Math.floor(st.rng() * 2), id: st.next++ };
}

/** A melee swing at (px, pz) facing `facing`: rocks in reach lose 1 HP. Returns rocks broken. */
export function rocksHit(st: RocksState, px: number, pz: number, facing: number, reach: number, cx: number, cz: number): number {
  let broken = 0;
  for (let i = 0; i < st.rocks.length; i++) {
    const r = st.rocks[i];
    const d = Math.hypot(r.x - px, r.z - pz);
    if (d > reach + 0.6) continue;
    const ang = Math.atan2(r.x - px, r.z - pz);
    if (d > 0.9 && Math.abs(Math.atan2(Math.sin(ang - facing), Math.cos(ang - facing))) > 1.2) continue;
    r.hp -= 1;
    if (r.hp <= 0) {
      broken++;
      st.rocks[i] = newRock(st, cx, cz);
    }
  }
  return broken;
}

/** Argolas: one ring at a time; pass within RING_RADIUS of its centre before it times out. */
export const RING_RADIUS = 1.4;
export const RING_TIME = 4.5;

export interface RingsState {
  ring: Point;
  t: number;
  rng: Rng;
  passed: number;
}

export function ringsStart(seed: number, cx: number, cz: number): RingsState {
  const st: RingsState = { ring: { x: cx, z: cz }, t: RING_TIME, rng: mulberry32(seed), passed: 0 };
  st.ring = nextRing(st, cx, cz, cx, cz);
  return st;
}

function nextRing(st: RingsState, cx: number, cz: number, fromX: number, fromZ: number): Point {
  for (let i = 0; i < 8; i++) {
    const a = st.rng() * Math.PI * 2;
    const r = 2.5 + st.rng() * 3;
    const p = { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r };
    if (Math.hypot(p.x - fromX, p.z - fromZ) > 4) return p;
  }
  return { x: cx + 5, z: cz };
}

/** Advances the rings; returns true when the player just passed one. */
export function ringsStep(st: RingsState, dt: number, px: number, pz: number, cx: number, cz: number): boolean {
  st.t -= dt;
  if (Math.hypot(px - st.ring.x, pz - st.ring.z) < RING_RADIUS) {
    st.passed++;
    st.ring = nextRing(st, cx, cz, px, pz);
    st.t = Math.max(2.2, RING_TIME - st.passed * 0.15);
    return true;
  }
  if (st.t <= 0) {
    st.ring = nextRing(st, cx, cz, px, pz);
    st.t = Math.max(2.2, RING_TIME - st.passed * 0.15);
  }
  return false;
}

/** Cachoeira: a wave every WAVE_EVERY seconds pushes outward; defense softens it. Score = seconds inside. */
export const FALL_RADIUS = 2.6;
export const WAVE_EVERY = 2.2;
export const wavePush = (defesa: number): number => 15 / (1 + defesa / 30);

/** Runas: Simon-style memory of 4 runes. Round n shows n + 2 runes. */
export interface RunesState {
  seq: number[];
  round: number;
  /** Runes typed so far in this round. */
  typed: number;
  /** 'show' while the sequence plays, 'input' while waiting, 'over' after a mistake. */
  phase: 'show' | 'input' | 'over';
  rng: Rng;
}

export const RUNE_COUNT = 4;
export const RUNE_SYMBOLS = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ'];

export function runesStart(seed: number): RunesState {
  const st: RunesState = { seq: [], round: 0, typed: 0, phase: 'show', rng: mulberry32(seed) };
  for (let i = 0; i < 3; i++) st.seq.push(Math.floor(st.rng() * RUNE_COUNT));
  return st;
}

/** The player presses rune `k`. Returns 'ok', 'round' (round complete), or 'wrong'. */
export function runesPress(st: RunesState, k: number): 'ok' | 'round' | 'wrong' | 'ignored' {
  if (st.phase !== 'input') return 'ignored';
  if (st.seq[st.typed] !== k) {
    st.phase = 'over';
    return 'wrong';
  }
  st.typed++;
  if (st.typed < st.seq.length) return 'ok';
  st.round++;
  st.typed = 0;
  st.seq.push(Math.floor(st.rng() * RUNE_COUNT));
  st.phase = 'show';
  return 'round';
}

/** Alvos: elemental targets on posts; a hit scores by how strong the element is against the target. */
export interface TargetsState {
  targets: Array<Point & { element: ElementId; id: number }>;
  next: number;
  rng: Rng;
}

export function targetsStart(seed: number, cx: number, cz: number): TargetsState {
  const st: TargetsState = { targets: [], next: 0, rng: mulberry32(seed) };
  for (let i = 0; i < 3; i++) st.targets.push(newTarget(st, cx, cz, i));
  return st;
}

function newTarget(st: TargetsState, cx: number, cz: number, slot: number): TargetsState['targets'][number] {
  // Toward the clearing (+x), fanned out.
  const a = Math.PI / 2 + (slot - 1) * 0.6 + (st.rng() - 0.5) * 0.25;
  const r = 7 + st.rng() * 3;
  return { x: cx + Math.sin(a) * r, z: cz + Math.cos(a) * r, element: ELEMENT_IDS[Math.floor(st.rng() * ELEMENT_IDS.length)], id: st.next++ };
}

/** Points for hitting a target with an element: strong 3, neutral 1, weak 0. */
export function targetPoints(attack: ElementId | null, target: ElementId): number {
  const m = elementMultiplier(attack, target);
  return m > 1 ? 3 : m < 1 ? 0 : 1;
}

/** A spell flies from (px, pz) along `yaw` with `range`: the first target near the line is hit. */
export function targetsShot(
  st: TargetsState,
  px: number,
  pz: number,
  yaw: number,
  range: number,
  element: ElementId | null,
  cx: number,
  cz: number,
): { points: number; target: ElementId } | null {
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  let best = -1;
  let bestAlong = Infinity;
  st.targets.forEach((t, i) => {
    const vx = t.x - px;
    const vz = t.z - pz;
    const along = vx * dx + vz * dz;
    if (along < 0 || along > range) return;
    const off = Math.abs(vx * dz - vz * dx);
    if (off < 1.2 && along < bestAlong) {
      best = i;
      bestAlong = along;
    }
  });
  if (best < 0) return null;
  const t = st.targets[best];
  const points = targetPoints(element, t.element);
  st.targets[best] = newTarget(st, cx, cz, best);
  return { points, target: t.element };
}

/** Bonecos: a sequence like atacar → ativa → atacar, each step within COMBO_WINDOW of the last. */
export type ComboStep = 'atacar' | 'ativa' | 'esquivar';
export const COMBO_WINDOW = 2;
export const COMBO_LABEL: Record<ComboStep, string> = {
  atacar: L('sistemas.training.comboLabel.atacar'),
  ativa: L('sistemas.training.comboLabel.ativa'),
  esquivar: L('sistemas.training.comboLabel.esquivar'),
};

export interface ComboState {
  seq: ComboStep[];
  step: number;
  since: number;
  done: number;
  rng: Rng;
}

const COMBOS: ComboStep[][] = [
  ['atacar', 'atacar', 'ativa'],
  ['atacar', 'esquivar', 'atacar'],
  ['ativa', 'atacar', 'atacar'],
  ['esquivar', 'ativa', 'atacar'],
  ['atacar', 'ativa', 'esquivar', 'atacar'],
];

export function comboStart(seed: number): ComboState {
  const rng = mulberry32(seed);
  return { seq: COMBOS[Math.floor(rng() * COMBOS.length)], step: 0, since: 0, done: 0, rng };
}

/** An action near the dummy. Returns 'step', 'combo' (sequence complete), or 'reset'. */
export function comboAction(st: ComboState, action: ComboStep): 'step' | 'combo' | 'reset' {
  if (st.step > 0 && st.since > COMBO_WINDOW) st.step = 0;
  if (st.seq[st.step] !== action) {
    st.step = st.seq[0] === action ? 1 : 0;
    st.since = 0;
    return 'reset';
  }
  st.step++;
  st.since = 0;
  if (st.step < st.seq.length) return 'step';
  st.done++;
  st.step = 0;
  st.seq = COMBOS[Math.floor(st.rng() * COMBOS.length)];
  return 'combo';
}

/** Seed of a run: different each run, the same for the same monster, ground and run count. */
export const runSeed = (m: MonsterState, id: GroundId, runs: number): number => hashCell(GROUND_IDS.indexOf(id), runs + m.level * 31, m.seed);

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(
  GROUND_IDS,
  DAY_SECONDS,
  GROUNDS,
  MEDAL_LABEL,
  MEDAL_ICON,
  DAY_FALLOFF,
  MEDAL_POINTS,
  MEDAL_XP,
  GROUND_STATS,
  RING_RADIUS,
  RING_TIME,
  FALL_RADIUS,
  WAVE_EVERY,
  RUNE_COUNT,
  RUNE_SYMBOLS,
  COMBO_WINDOW,
  COMBO_LABEL,
  COMBOS,
);
