/**
 * LAN play (phase 14) messages. The host runs the world (wilds, combat, loot, bosses, survival); each
 * remote player moves its own monster and sends where it is and which buttons it pressed. Everything
 * that comes off the network is untrusted: the readers below rebuild each message field by field,
 * clamp numbers, cap lengths and drop anything they do not know.
 */
import { BOSS_IDS, CREATURES, ELITE_AFFIXES, type BossAttack, type BossId, type CreatureId, type EliteAffix, type HazardKind } from '../data/bosses';
import type { WildMode } from '../systems/wild';
import type { ToastKind } from '../ui/toast';

export const NET_VERSION = 1;
/** A save is a few dozen KB; anything near this is not a save. */
export const MAX_SAVE_TEXT = 400_000;
export const MAX_MESSAGE = 600_000;
/** Snapshots per second from the host, positions per second from a remote player. */
export const SNAPSHOT_HZ = 15;
export const INPUT_HZ = 20;
/** Fastest a monster can legally move (dash included), m/s. */
export const MAX_SPEED = 26;
const WORLD = 260;

// ---------- Shapes ----------

export interface NetPose {
  x: number;
  y: number;
  z: number;
  /** Facing (rad), camera yaw (rad, aims the attacks), speed (m/s), on the ground, in water. */
  f: number;
  cy: number;
  s: number;
  g: boolean;
  w: boolean;
}

export interface NetHero extends NetPose {
  i: number;
  /** Seconds left down (0 = standing), revive progress (s). */
  dn: number;
  rv: number;
  hp: number;
  mhp: number;
  en: number;
  men: number;
  /** Counts host-side teleports (faint, revive spot): the remote snaps to the host's position when it changes. */
  warp: number;
}

export interface NetWild {
  id: number;
  sp: CreatureId;
  lv: number;
  x: number;
  z: number;
  f: number;
  m: WildMode;
  hp: number;
  mhp: number;
  el: EliteAffix[] | null;
  b: BossId | null;
  dt: number;
}

export interface NetTelegraph {
  id: number;
  attack: BossAttack;
  kind: 'circle' | 'line';
  x: number;
  z: number;
  r: number;
  dx: number;
  dz: number;
  len: number;
  t: number;
  total: number;
}

export interface NetHazard {
  id: number;
  kind: HazardKind;
  x: number;
  z: number;
  r: number;
  ttl: number;
}

export interface NetBoss {
  id: BossId;
  level: number;
  hp: number;
  mhp: number;
  phase: number;
  immune: boolean;
  tel: NetTelegraph[];
  haz: NetHazard[];
}

export interface NetDuel {
  players: number[];
  hp: number[];
  max: number[];
  countdown: number;
}

/** Visual-only events: damage numbers, projectiles, bursts and rings. */
export type NetFx =
  | { k: 'float'; text: string; cls: 'float-hit' | 'float-crit' | 'float-miss'; x: number; y: number; z: number }
  /** A projectile: colour, start, direction, speed (m/s) and range (m). */
  | { k: 'shot'; c: number; x: number; y: number; z: number; yaw: number; sp: number; rg: number }
  | { k: 'burst'; c: number; x: number; y: number; z: number; s: number }
  | { k: 'ring'; c: number; x: number; y: number; z: number; r: number };

export type ClientMsg =
  | { t: 'ola'; v: number; save: string }
  /** k: the last host move of this monster we have seen (older poses are dropped). */
  | ({ t: 'pos'; k: number } & NetPose)
  | { t: 'acao'; a: string }
  | { t: 'tchau' };

export type HostMsg =
  | { t: 'bemvindo'; i: number }
  | { t: 'fim'; motivo: string }
  | { t: 'quadro'; c: number; p: boolean; h: NetHero[]; w: NetWild[]; b: NetBoss | null; d: NetDuel | null }
  /** Partners' looks: a monster wrapped in a fresh session (no bag, no wallet). */
  | { t: 'elenco'; h: Array<{ i: number; look: string }> }
  /** The remote player's own save, as the host keeps it (written on the remote device). */
  | { t: 'voce'; save: string }
  | { t: 'aviso'; text: string; kind: ToastKind }
  | { t: 'fx'; fx: NetFx[] };

// ---------- Readers ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v: unknown, lo: number, hi: number, d = 0): number => Math.round(num(v, lo, hi, d));
const bool = (v: unknown): boolean => v === true;
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | null =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null;
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);

const CREATURE_IDS = Object.keys(CREATURES) as CreatureId[];
const WILD_MODES: readonly WildMode[] = ['vagar', 'perseguir', 'preparar', 'voltar', 'morto'];
const ATTACKS: readonly BossAttack[] = ['pisao', 'investida', 'chuva', 'invocar'];
const HAZARDS: readonly HazardKind[] = ['pedra', 'gelo', 'lava', 'sombra'];
const TOASTS: readonly ToastKind[] = ['info', 'good', 'warn', 'bad'];
const FLOATS = ['float-hit', 'float-crit', 'float-miss'] as const;

/** Parses a raw data-channel message (string) into JSON, with a size cap. */
export function parseWire(raw: unknown): Obj | null {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return isObj(v) ? v : null;
  } catch {
    return null;
  }
}

export function readPose(o: Obj): NetPose {
  return {
    x: num(o.x, -WORLD, WORLD),
    y: num(o.y, -60, 200),
    z: num(o.z, -WORLD, WORLD),
    f: num(o.f, -1e3, 1e3),
    cy: num(o.cy, -1e3, 1e3),
    s: num(o.s, 0, MAX_SPEED),
    g: bool(o.g),
    w: bool(o.w),
  };
}

/** Host side: what a remote player sent. */
export function readClientMsg(raw: unknown): ClientMsg | null {
  const o = parseWire(raw);
  if (!o) return null;
  switch (o.t) {
    case 'ola':
      if (typeof o.save !== 'string' || o.save.length > MAX_SAVE_TEXT) return null;
      return { t: 'ola', v: int(o.v, 0, 1000), save: o.save };
    case 'pos':
      return { t: 'pos', k: int(o.k, 0, 1e9), ...readPose(o) };
    case 'acao': {
      const a = o.a;
      return typeof a === 'string' && /^[a-zA-Z0-9]{1,24}$/.test(a) ? { t: 'acao', a } : null;
    }
    case 'tchau':
      return { t: 'tchau' };
    default:
      return null;
  }
}

function readHero(v: unknown): NetHero | null {
  if (!isObj(v)) return null;
  const mhp = num(v.mhp, 1, 1e6, 1);
  const men = num(v.men, 1, 1e6, 1);
  return {
    i: int(v.i, 0, 3),
    ...readPose(v),
    dn: num(v.dn, 0, 120),
    rv: num(v.rv, 0, 30),
    hp: num(v.hp, 0, mhp),
    mhp,
    en: num(v.en, 0, men),
    men,
    warp: int(v.warp, 0, 1e9),
  };
}

function readWild(v: unknown): NetWild | null {
  if (!isObj(v)) return null;
  const sp = oneOf(v.sp, CREATURE_IDS);
  const m = oneOf(v.m, WILD_MODES);
  if (!sp || !m) return null;
  const mhp = num(v.mhp, 1, 1e7, 1);
  const el = Array.isArray(v.el)
    ? [
        ...new Set(
          list(v.el, 3)
            .map((a) => oneOf(a, ELITE_AFFIXES))
            .filter((a): a is EliteAffix => !!a),
        ),
      ]
    : null;
  return {
    id: int(v.id, 0, 1e9),
    sp,
    lv: int(v.lv, 1, 99, 1),
    x: num(v.x, -WORLD, WORLD),
    z: num(v.z, -WORLD, WORLD),
    f: num(v.f, -1e3, 1e3),
    m,
    hp: num(v.hp, 0, mhp),
    mhp,
    el: el && el.length ? el : null,
    b: oneOf(v.b, BOSS_IDS),
    dt: num(v.dt, 0, 60),
  };
}

function readBoss(v: unknown): NetBoss | null {
  if (!isObj(v)) return null;
  const id = oneOf(v.id, BOSS_IDS);
  if (!id) return null;
  const mhp = num(v.mhp, 1, 1e7, 1);
  const tel: NetTelegraph[] = [];
  for (const t of list(v.tel, 24)) {
    if (!isObj(t)) continue;
    const attack = oneOf(t.attack, ATTACKS);
    const kind = oneOf(t.kind, ['circle', 'line'] as const);
    if (!attack || !kind) continue;
    const total = num(t.total, 0.05, 30, 1);
    tel.push({
      id: int(t.id, 0, 1e9),
      attack,
      kind,
      x: num(t.x, -WORLD, WORLD),
      z: num(t.z, -WORLD, WORLD),
      r: num(t.r, 0, 40),
      dx: num(t.dx, -1, 1),
      dz: num(t.dz, -1, 1),
      len: num(t.len, 0, 80),
      t: num(t.t, 0, total),
      total,
    });
  }
  const haz: NetHazard[] = [];
  for (const h of list(v.haz, 24)) {
    if (!isObj(h)) continue;
    const kind = oneOf(h.kind, HAZARDS);
    if (!kind) continue;
    haz.push({ id: int(h.id, 0, 1e9), kind, x: num(h.x, -WORLD, WORLD), z: num(h.z, -WORLD, WORLD), r: num(h.r, 0, 40), ttl: num(h.ttl, 0, 60) });
  }
  return { id, level: int(v.level, 1, 99, 1), hp: num(v.hp, 0, mhp), mhp, phase: int(v.phase, 0, 4), immune: bool(v.immune), tel, haz };
}

function readDuel(v: unknown): NetDuel | null {
  if (!isObj(v)) return null;
  const players = list(v.players, 4).map((x) => int(x, 0, 3));
  const max = list(v.max, 4).map((x) => num(x, 1, 1e6, 1));
  const hp = list(v.hp, 4).map((x, k) => num(x, 0, max[k] ?? 1));
  if (players.length < 2 || hp.length !== players.length || max.length !== players.length) return null;
  return { players, hp, max, countdown: num(v.countdown, -1, 10) };
}

function readFx(v: unknown): NetFx | null {
  if (!isObj(v)) return null;
  const x = num(v.x, -WORLD, WORLD);
  const y = num(v.y, -60, 200);
  const z = num(v.z, -WORLD, WORLD);
  if (v.k === 'float') {
    const cls = oneOf(v.cls, FLOATS);
    const t = text(v.text, 16);
    return cls && t ? { k: 'float', text: t, cls, x, y, z } : null;
  }
  if (typeof v.c !== 'number') return null;
  const c = int(v.c, 0, 0xffffff);
  if (v.k === 'shot') return { k: 'shot', c, x, y, z, yaw: num(v.yaw, -1e3, 1e3), sp: num(v.sp, 1, 80, 20), rg: num(v.rg, 1, 80, 20) };
  if (v.k === 'burst') return { k: 'burst', c, x, y, z, s: num(v.s, 0.1, 3, 0.5) };
  if (v.k === 'ring') return { k: 'ring', c, x, y, z, r: num(v.r, 0, 30) };
  return null;
}

/** Remote side: what the host sent. */
export function readHostMsg(raw: unknown): HostMsg | null {
  const o = parseWire(raw);
  if (!o) return null;
  switch (o.t) {
    case 'bemvindo':
      return { t: 'bemvindo', i: int(o.i, 1, 3, 1) };
    case 'fim':
      return { t: 'fim', motivo: text(o.motivo, 160) };
    case 'quadro':
      return {
        t: 'quadro',
        c: num(o.c, 0, 1e9),
        p: bool(o.p),
        h: list(o.h, 4)
          .map(readHero)
          .filter((h): h is NetHero => !!h),
        w: list(o.w, 64)
          .map(readWild)
          .filter((w): w is NetWild => !!w),
        b: readBoss(o.b),
        d: readDuel(o.d),
      };
    case 'elenco':
      return {
        t: 'elenco',
        h: list(o.h, 4)
          .filter(isObj)
          .map((h) => ({ i: int(h.i, 0, 3), look: text(h.look, MAX_SAVE_TEXT) }))
          .filter((h) => h.look.length > 0),
      };
    case 'voce':
      return typeof o.save === 'string' && o.save.length <= MAX_SAVE_TEXT ? { t: 'voce', save: o.save } : null;
    case 'aviso': {
      const t = text(o.text, 200);
      return t ? { t: 'aviso', text: t, kind: oneOf(o.kind, TOASTS) ?? 'info' } : null;
    }
    case 'fx':
      return {
        t: 'fx',
        fx: list(o.fx, 40)
          .map(readFx)
          .filter((f): f is NetFx => !!f),
      };
    default:
      return null;
  }
}

// ---------- Host-side checks ----------

/**
 * Is a reported move believable? A remote may lag, so the allowance grows with the time since the
 * last accepted position; a jump far beyond it (a cheat or a glitch) is refused and the remote is
 * snapped back.
 */
export function plausibleMove(from: { x: number; z: number }, to: { x: number; z: number }, seconds: number): boolean {
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  return d <= MAX_SPEED * Math.min(2, Math.max(0.05, seconds)) + 1.5;
}

/** At most this many button presses per second from one remote player. */
export const MAX_ACTIONS_PER_SECOND = 12;

/** A small token bucket: true when the action may go through. */
export function takeToken(bucket: { tokens: number; at: number }, now: number): boolean {
  bucket.tokens = Math.min(MAX_ACTIONS_PER_SECOND, bucket.tokens + ((now - bucket.at) / 1000) * MAX_ACTIONS_PER_SECOND);
  bucket.at = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}
