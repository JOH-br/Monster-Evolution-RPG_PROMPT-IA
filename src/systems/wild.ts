import { clamp, wrapAngle } from '../core/math';
import { randRange, type Rng } from '../core/rng';
import type { SpellEffect } from '../data/spells';
import { WILD_SPECIES, wildOfBiome, type WildSpeciesId } from '../data/wild';
import type { BiomeId } from '../world/biomes';
import { SAFE_RADIUS, wildLevelAt, wildStats } from './combat';

export type WildMode = 'vagar' | 'perseguir' | 'preparar' | 'voltar' | 'morto';

/** A wild monster. Plain data; the renderer only reads it. */
export interface WildState {
  id: number;
  species: WildSpeciesId;
  level: number;
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  homeX: number;
  homeZ: number;
  mode: WildMode;
  /** Time left in the current wander leg. */
  timer: number;
  targetX: number;
  targetZ: number;
  attackCd: number;
  /** Wind-up before a bite: the player can step away. */
  windup: number;
  /** Passive species fight back for this long after being hit. */
  angry: number;
  burnT: number;
  burnDps: number;
  slowT: number;
  knockX: number;
  knockZ: number;
  /** Speed this frame (for the walk animation). */
  moved: number;
  /** Seconds since it fainted (for the fade-out). */
  deadT: number;
}

export interface WildGround {
  heightAt(x: number, z: number): number;
  readonly waterLevel: number;
  readonly limit: number;
  /** Pushes a circle out of trees and rocks. */
  resolve(x: number, z: number, r: number): { x: number; z: number };
}

export interface SpawnGround extends WildGround {
  slopeAt(x: number, z: number): number;
  biomeAt(x: number, z: number): BiomeId;
}

export interface WildContext {
  px: number;
  pz: number;
  /** False while the player is fainted or in a menu. */
  playerTargetable: boolean;
  /** Centre of the clearing: wilds never go in. */
  safeX: number;
  safeZ: number;
  dt: number;
  rng: Rng;
}

export interface WildStep {
  /** Damage before the player's defense, when a bite lands. */
  bite?: number;
  /** Fainted this step (e.g. from a burn). */
  died?: boolean;
  /** Just started the wind-up (for a warning sound). */
  windup?: boolean;
}

export const LEASH = 38;
export const BITE_RANGE = 2.3;
export const BITE_COOLDOWN = 1.6;
export const WINDUP = 0.55;
export const BODY_RADIUS = 0.7;

export function createWild(id: number, species: WildSpeciesId, level: number, x: number, z: number, rng: Rng): WildState {
  const st = wildStats(WILD_SPECIES[species], level);
  return {
    id,
    species,
    level,
    x,
    z,
    facing: rng() * Math.PI * 2,
    hp: st.maxHp,
    maxHp: st.maxHp,
    attack: st.attack,
    defense: st.defense,
    homeX: x,
    homeZ: z,
    mode: 'vagar',
    timer: rng() * 2,
    targetX: x,
    targetZ: z,
    attackCd: 0,
    windup: 0,
    angry: 0,
    burnT: 0,
    burnDps: 0,
    slowT: 0,
    knockX: 0,
    knockZ: 0,
    moved: 0,
    deadT: 0,
  };
}

const alive = (w: WildState) => w.mode !== 'morto';

/** Applies damage and status effects. Returns true if this hit made it faint. */
export function damageWild(
  w: WildState,
  amount: number,
  opts: { effect?: SpellEffect; power?: number; fromX?: number; fromZ?: number; knock?: number } = {},
): boolean {
  if (!alive(w)) return false;
  w.hp = Math.max(0, w.hp - amount);
  w.angry = 10;
  if (opts.effect === 'queimar') {
    w.burnT = 3;
    w.burnDps = Math.max(1, (opts.power ?? amount) * 0.12);
  } else if (opts.effect === 'lento') {
    w.slowT = 3;
  }
  const knock = opts.knock ?? (opts.effect === 'empurrar' ? 9 : 0);
  if (knock > 0 && opts.fromX !== undefined && opts.fromZ !== undefined) {
    const dx = w.x - opts.fromX;
    const dz = w.z - opts.fromZ;
    const d = Math.hypot(dx, dz) || 1;
    w.knockX = (dx / d) * knock;
    w.knockZ = (dz / d) * knock;
  }
  if (w.mode === 'vagar' || w.mode === 'voltar') w.mode = 'perseguir';
  if (w.hp <= 0) {
    w.mode = 'morto';
    w.deadT = 0;
    return true;
  }
  return false;
}

/** Moves toward a point, avoiding water, the clearing and props. Returns metres moved. */
function moveToward(w: WildState, tx: number, tz: number, speed: number, ctx: WildContext, ground: WildGround): number {
  const dx = tx - w.x;
  const dz = tz - w.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.05) return 0;
  const step = Math.min(d, speed * ctx.dt);
  let nx = w.x + (dx / d) * step;
  let nz = w.z + (dz / d) * step;
  w.facing = Math.atan2(dx, dz);
  if (ground.heightAt(nx, nz) < ground.waterLevel - 0.25) return 0;
  const ds = Math.hypot(nx - ctx.safeX, nz - ctx.safeZ);
  if (ds < SAFE_RADIUS) {
    nx = ctx.safeX + ((nx - ctx.safeX) / (ds || 1)) * SAFE_RADIUS;
    nz = ctx.safeZ + ((nz - ctx.safeZ) / (ds || 1)) * SAFE_RADIUS;
  }
  const r = ground.resolve(nx, nz, BODY_RADIUS);
  nx = clamp(r.x, -ground.limit, ground.limit);
  nz = clamp(r.z, -ground.limit, ground.limit);
  const moved = Math.hypot(nx - w.x, nz - w.z);
  w.x = nx;
  w.z = nz;
  return moved;
}

function face(w: WildState, x: number, z: number, dt: number): void {
  const want = Math.atan2(x - w.x, z - w.z);
  w.facing += wrapAngle(want - w.facing) * Math.min(1, dt * 10);
}

/** One AI step: wander, notice, chase, wind up, bite, give up and go home. */
export function stepWild(w: WildState, ctx: WildContext, ground: WildGround): WildStep {
  const out: WildStep = {};
  const dt = ctx.dt;
  if (!alive(w)) {
    w.deadT += dt;
    return out;
  }
  const def = WILD_SPECIES[w.species];

  // Status effects
  if (w.burnT > 0) {
    w.burnT -= dt;
    w.hp = Math.max(0, w.hp - w.burnDps * dt);
    if (w.hp <= 0) {
      w.mode = 'morto';
      w.deadT = 0;
      out.died = true;
      return out;
    }
  }
  w.slowT = Math.max(0, w.slowT - dt);
  w.attackCd = Math.max(0, w.attackCd - dt);
  w.angry = Math.max(0, w.angry - dt);
  if (w.knockX || w.knockZ) {
    w.x += w.knockX * dt;
    w.z += w.knockZ * dt;
    const decay = Math.exp(-dt * 6);
    w.knockX = Math.abs(w.knockX * decay) < 0.05 ? 0 : w.knockX * decay;
    w.knockZ = Math.abs(w.knockZ * decay) < 0.05 ? 0 : w.knockZ * decay;
    const r = ground.resolve(w.x, w.z, BODY_RADIUS);
    w.x = clamp(r.x, -ground.limit, ground.limit);
    w.z = clamp(r.z, -ground.limit, ground.limit);
  }

  const speed = def.speed * (w.slowT > 0 ? 0.5 : 1);
  const dp = Math.hypot(ctx.px - w.x, ctx.pz - w.z);
  const dh = Math.hypot(w.homeX - w.x, w.homeZ - w.z);
  const playerSafe = Math.hypot(ctx.px - ctx.safeX, ctx.pz - ctx.safeZ) < SAFE_RADIUS - 2;
  const canTarget = ctx.playerTargetable && !playerSafe;
  const hostile = def.temperament === 'agressivo' || w.angry > 0;
  let moved = 0;

  switch (w.mode) {
    case 'vagar': {
      if (canTarget && ((def.temperament === 'agressivo' && dp < def.aggroRadius) || w.angry > 0)) {
        w.mode = 'perseguir';
        break;
      }
      w.timer -= dt;
      const dt2 = Math.hypot(w.targetX - w.x, w.targetZ - w.z);
      if (w.timer <= 0 || dt2 < 0.3) {
        const a = ctx.rng() * Math.PI * 2;
        const r = randRange(ctx.rng, 2, 10);
        w.targetX = w.homeX + Math.cos(a) * r;
        w.targetZ = w.homeZ + Math.sin(a) * r;
        w.timer = randRange(ctx.rng, 3, 7);
      } else if (dt2 > 0.3 && w.timer < 5) {
        moved = moveToward(w, w.targetX, w.targetZ, speed * 0.4, ctx, ground);
        if (moved === 0) w.timer = 0;
      }
      break;
    }
    case 'perseguir': {
      if (!canTarget || !hostile || dh > LEASH) {
        w.mode = 'voltar';
        w.angry = 0;
        break;
      }
      if (dp < BITE_RANGE - 0.3 && w.attackCd <= 0) {
        w.mode = 'preparar';
        w.windup = WINDUP;
        out.windup = true;
        break;
      }
      if (dp > 1.5) moved = moveToward(w, ctx.px, ctx.pz, speed, ctx, ground);
      else face(w, ctx.px, ctx.pz, dt);
      break;
    }
    case 'preparar': {
      face(w, ctx.px, ctx.pz, dt);
      w.windup -= dt;
      if (w.windup <= 0) {
        if (canTarget && dp < BITE_RANGE + 0.4) out.bite = w.attack;
        w.attackCd = BITE_COOLDOWN;
        w.mode = 'perseguir';
      }
      break;
    }
    case 'voltar': {
      w.hp = Math.min(w.maxHp, w.hp + w.maxHp * 0.15 * dt);
      moved = moveToward(w, w.homeX, w.homeZ, speed, ctx, ground);
      if (dh < 1.5 || moved === 0) {
        w.mode = 'vagar';
        w.timer = 1;
      }
      break;
    }
  }
  w.moved = dt > 0 ? moved / dt : 0;
  return out;
}

/** A point for a new wild: 30-60 m away, on dry flat land, outside the clearing. */
export function pickSpawnPoint(
  ground: SpawnGround,
  rng: Rng,
  px: number,
  pz: number,
  safeX: number,
  safeZ: number,
): { x: number; z: number } | null {
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2;
    const r = randRange(rng, 30, 60);
    const x = px + Math.cos(a) * r;
    const z = pz + Math.sin(a) * r;
    if (Math.abs(x) > ground.limit - 4 || Math.abs(z) > ground.limit - 4) continue;
    if (Math.hypot(x - safeX, z - safeZ) < SAFE_RADIUS + 6) continue;
    if (ground.heightAt(x, z) < ground.waterLevel + 0.2) continue;
    if (ground.slopeAt(x, z) > 0.9) continue;
    return { x, z };
  }
  return null;
}

/** Species follow the biome; level follows the distance from the clearing. */
export function spawnWildAt(id: number, ground: SpawnGround, x: number, z: number, safeX: number, safeZ: number, rng: Rng): WildState {
  const def = wildOfBiome(ground.biomeAt(x, z));
  const level = wildLevelAt(Math.hypot(x - safeX, z - safeZ), rng);
  return createWild(id, def.id, level, x, z, rng);
}
