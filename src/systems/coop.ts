/**
 * Local co-op (phase 13): split-screen layout, the downed state and revive, shared loot range,
 * boss scaling, duels and pair combos. Pure: the game owns the heroes and applies it.
 */

/** Two players is the official mode; three and four work but are experimental. */
export const MAX_PLAYERS = 4;
export const OFFICIAL_PLAYERS = 2;

/** A downed hero waits this long for help before fainting for real. */
export const DOWN_TIME = 30;
/** Seconds a partner must stay close to get a downed hero up. */
export const REVIVE_TIME = 3;
export const REVIVE_RANGE = 2.6;
/** Share of max HP a revived hero gets back. */
export const REVIVE_HP = 0.4;
/** Seconds of invulnerability after a revive. */
export const REVIVE_GRACE = 2;
/** Every player within this distance of a defeated wild gets their own rewards. */
export const LOOT_RADIUS = 45;
/** Each extra player gives a boss this much more HP. */
export const COOP_BOSS_HP = 0.6;
/** Damage bonus when a combo is triggered on a status applied by another player. */
export const PAIR_COMBO = 1.25;

export const coopBossMult = (players: number): number => 1 + COOP_BOSS_HP * Math.max(0, Math.min(MAX_PLAYERS, players) - 1);

export interface ViewRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type SplitLayout = 'single' | 'vertical' | 'horizontal' | 'grid';

/** Side by side on wide screens, stacked on tall ones; a 2×2 grid for 3 or 4 players. */
export function splitLayout(players: number, width: number, height: number): SplitLayout {
  if (players <= 1) return 'single';
  if (players === 2) return width >= height ? 'vertical' : 'horizontal';
  return 'grid';
}

/** Screen rectangles (pixels, origin top-left) for each player, in player order. */
export function splitViewports(players: number, width: number, height: number): ViewRect[] {
  const layout = splitLayout(players, width, height);
  const W = Math.floor(width / 2);
  const H = Math.floor(height / 2);
  if (layout === 'single') return [{ x: 0, y: 0, w: width, h: height }];
  if (layout === 'vertical')
    return [
      { x: 0, y: 0, w: W, h: height },
      { x: W, y: 0, w: width - W, h: height },
    ];
  if (layout === 'horizontal')
    return [
      { x: 0, y: 0, w: width, h: H },
      { x: 0, y: H, w: width, h: height - H },
    ];
  const cells = [
    { x: 0, y: 0, w: W, h: H },
    { x: W, y: 0, w: width - W, h: H },
    { x: 0, y: H, w: W, h: height - H },
    { x: W, y: H, w: width - W, h: height - H },
  ];
  return cells.slice(0, Math.min(players, MAX_PLAYERS));
}

// ---------- Downed and revive ----------

export interface DownState {
  /** Seconds left before fainting for real; 0 = standing. */
  down: number;
  /** Revive progress (seconds a partner has stayed close). */
  revive: number;
}

export const isDown = (d: DownState): boolean => d.down > 0;

/** Going down: only when someone else is still standing, otherwise it is a normal faint. */
export function goDown(d: DownState, othersStanding: number): boolean {
  if (othersStanding <= 0 || isDown(d)) return false;
  d.down = DOWN_TIME;
  d.revive = 0;
  return true;
}

export type DownStep = 'espera' | 'reviveu' | 'desmaiou' | null;

/**
 * One step for a downed hero. `helpers` = standing partners within REVIVE_RANGE.
 * Help fills the revive bar (more helpers do not stack); without help the bar drains back slowly.
 */
export function stepDown(d: DownState, helpers: number, othersStanding: number, dt: number): DownStep {
  if (!isDown(d)) return null;
  if (othersStanding <= 0) {
    d.down = 0;
    d.revive = 0;
    return 'desmaiou';
  }
  if (helpers > 0) d.revive = Math.min(REVIVE_TIME, d.revive + dt);
  else {
    d.revive = Math.max(0, d.revive - dt * 0.5);
    d.down = Math.max(0, d.down - dt);
  }
  if (d.revive >= REVIVE_TIME) {
    d.down = 0;
    d.revive = 0;
    return 'reviveu';
  }
  if (d.down <= 0) {
    d.revive = 0;
    return 'desmaiou';
  }
  return 'espera';
}

// ---------- Targets and loot ----------

export interface CoopTarget {
  x: number;
  z: number;
  targetable: boolean;
}

/** Index of the nearest target a wild can go for (or -1). Downed and fainted players are not targets. */
export function nearestTarget(x: number, z: number, targets: readonly CoopTarget[]): number {
  let best = -1;
  let bestD = Infinity;
  targets.forEach((t, i) => {
    if (!t.targetable) return;
    const d = Math.hypot(t.x - x, t.z - z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** Players who get their own rewards for a defeat: the one who landed it, and everyone close enough. */
export function lootShare(x: number, z: number, players: ReadonlyArray<{ x: number; z: number; active: boolean }>, killer: number): number[] {
  const out: number[] = [];
  players.forEach((p, i) => {
    if (p.active && (i === killer || Math.hypot(p.x - x, p.z - z) <= LOOT_RADIUS)) out.push(i);
  });
  return out;
}

// ---------- Duel ----------

/** The duel ring near the clearing. */
export const DUEL_RING = { x: 24, z: 26, r: 9 };
export const DUEL_COUNTDOWN = 3;
/** Damage between players is scaled down so a duel lasts a while. */
export const DUEL_DAMAGE = 0.6;

export interface Duel {
  /** Player indexes in the duel. */
  players: number[];
  /** Duel HP per player (separate from real HP: losing a duel costs nothing). */
  hp: number[];
  max: number[];
  countdown: number;
  winner: number | null;
}

export const inRing = (x: number, z: number): boolean => Math.hypot(x - DUEL_RING.x, z - DUEL_RING.z) <= DUEL_RING.r;

export function startDuel(players: number[], maxHp: number[]): Duel {
  return { players: [...players], hp: [...maxHp], max: [...maxHp], countdown: DUEL_COUNTDOWN, winner: null };
}

export const duelLive = (d: Duel): boolean => d.countdown <= 0 && d.winner === null;

/** A hit in the duel. Returns true when it ends the duel. */
export function duelHit(d: Duel, target: number, amount: number): boolean {
  const i = d.players.indexOf(target);
  if (i < 0 || !duelLive(d)) return false;
  d.hp[i] = Math.max(0, d.hp[i] - Math.max(1, Math.round(amount * DUEL_DAMAGE)));
  const standing = d.players.filter((_, k) => d.hp[k] > 0);
  if (standing.length === 1) d.winner = standing[0];
  return d.winner !== null;
}

/** Leaving the ring gives up. Returns true when that ends the duel. */
export function duelForfeit(d: Duel, player: number): boolean {
  const i = d.players.indexOf(player);
  if (i < 0 || d.winner !== null) return false;
  d.hp[i] = 0;
  const standing = d.players.filter((_, k) => d.hp[k] > 0);
  if (standing.length <= 1) d.winner = standing[0] ?? null;
  return standing.length <= 1;
}

// ---------- Pair combos ----------

/** A combo set up by one player and finished by another hits harder. */
export const pairComboMult = (statusBy: number | undefined, by: number): number => (statusBy !== undefined && statusBy !== by ? PAIR_COMBO : 1);
