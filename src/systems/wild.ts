import { clamp, wrapAngle } from '../core/math';
import { randRange, type Rng } from '../core/rng';
import type { SpellEffect } from '../data/spells';
import { CREATURES, ELITE_AFFIXES, ELITE_MIN_LEVEL, type BossId, type CreatureId, type EliteAffix } from '../data/bosses';
import { STATUS_IDS, STATUS_RULES, type StatusId } from '../data/statusRules';
import { wildsOfBiome } from '../data/wild';
import type { BiomaId } from '../world/regioes';
import type { BiomeId } from '../world/biomes';
import { SAFE_RADIUS, wildLevelAt, wildStats } from './combat';
import { blindMiss, EFFECT_STATUS, expireStacks, landStatus, slowFactor, stackOf } from './status';

export type WildMode = 'vagar' | 'perseguir' | 'preparar' | 'voltar' | 'morto';

/** A wild monster. Plain data; the renderer only reads it. */
export interface WildState {
  id: number;
  species: CreatureId;
  /** Elite affixes (phase 12), or null for a common wild. */
  elite: EliteAffix[] | null;
  /** Set on a boss (its fight is driven by systems/boss). */
  boss: BossId | null;
  /** Multiplies the species speed (Veloz, boss phases). */
  speedMult: number;
  /** Seconds since it was last hurt (Regenerador). */
  calm: number;
  /** Cannot be hurt while > 0 (a boss roaring between phases). */
  invulnT: number;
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
  /** Queimando: damage over time. */
  burnT: number;
  burnDps: number;
  /** Encharcado: half speed (and a second water hit freezes). */
  slowT: number;
  /** Congelado / atordoado: cannot move or bite. */
  freezeT: number;
  stunT: number;
  /** Cego: most bites miss. */
  blindT: number;
  /** Envenenado: damage over time that stacks with a burn. */
  poisonT: number;
  poisonDps: number;
  /** Phase 32: stacks of each status (up to 3). Read with stackOf() in systems/status. */
  stacks: Record<StatusId, number>;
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
  /** Biome used to pick the species at spawn time; the border strips move with the day (fase 31). Also the swamp and the plateau. */
  spawnBiomeAt?(x: number, z: number): BiomaId;
}

export interface WildContext {
  px: number;
  pz: number;
  /** False while the player is fainted or in a menu. */
  playerTargetable: boolean;
  /** Centre of the clearing: wilds never go in. */
  safeX: number;
  safeZ: number;
  /** More safe circles (the villages, phase 11). */
  zones?: readonly SafeZone[];
  /** Aggro radius multiplier (night makes them bolder). */
  aggroMult?: number;
  /** Fase 32 (bando): anda até este ponto em vez de ir no jogador (atirador, curandeiro, quem espera a vez). */
  destino?: { x: number; z: number };
  /** Fase 32 (bando): sem token de ataque, não prepara mordida. */
  semMordida?: boolean;
  dt: number;
  rng: Rng;
}

export interface SafeZone {
  x: number;
  z: number;
  r: number;
}

const inZone = (zones: readonly SafeZone[] | undefined, x: number, z: number, pad = 0): SafeZone | null => {
  if (!zones) return null;
  for (const zn of zones) if (Math.hypot(x - zn.x, z - zn.z) < zn.r + pad) return zn;
  return null;
};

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
export const BLIND_MISS = 0.6;

export function createWild(id: number, species: CreatureId, level: number, x: number, z: number, rng: Rng): WildState {
  const st = wildStats(CREATURES[species], level);
  return {
    id,
    species,
    elite: null,
    boss: null,
    speedMult: 1,
    calm: 99,
    invulnT: 0,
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
    freezeT: 0,
    stunT: 0,
    blindT: 0,
    poisonT: 0,
    poisonDps: 0,
    stacks: Object.fromEntries(STATUS_IDS.map((id) => [id, 0])) as Record<StatusId, number>,
    knockX: 0,
    knockZ: 0,
    moved: 0,
    deadT: 0,
  };
}

const alive = (w: WildState) => w.mode !== 'morto';

// ---------- Elites ----------

/** 1 affix, a second from level 8, a third from level 15 (each with a chance). */
export function rollAffixes(level: number, rng: Rng): EliteAffix[] {
  const n = 1 + (level >= 8 && rng() < 0.5 ? 1 : 0) + (level >= 15 && rng() < 0.4 ? 1 : 0);
  const pool = [...ELITE_AFFIXES];
  const out: EliteAffix[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

/** Turns a wild into an elite: 2.25-2.75x HP (fase 32: a base já é 5 vezes mais dura) and what each affix does. */
export function makeElite(w: WildState, affixes: EliteAffix[]): WildState {
  w.elite = [...affixes];
  const hpMult = 2 + affixes.length * 0.25;
  w.maxHp = Math.round(w.maxHp * hpMult);
  w.hp = w.maxHp;
  if (affixes.includes('blindado')) w.defense *= 1.6;
  if (affixes.includes('furioso')) w.attack *= 1.35;
  if (affixes.includes('veloz')) w.speedMult *= 1.35;
  return w;
}

export const canBeElite = (level: number): boolean => level >= ELITE_MIN_LEVEL;
export const hasAffix = (w: WildState, a: EliteAffix): boolean => !!w.elite?.includes(a);
/** Applies damage and status effects. Returns true if this hit made it faint. */
export function damageWild(
  w: WildState,
  amount: number,
  opts: { effect?: SpellEffect; power?: number; fromX?: number; fromZ?: number; knock?: number } = {},
): boolean {
  if (!alive(w) || w.invulnT > 0) return false;
  w.hp = Math.max(0, w.hp - amount);
  w.angry = 10;
  w.calm = 0;
  applyEffect(w, opts.effect, opts.power ?? amount);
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

/** Seconds each effect lasts (the durations live in data/statusRules). */
export const EFFECT_TIME = {
  queimar: STATUS_RULES.queimando.seconds,
  lento: STATUS_RULES.encharcado.seconds,
  congelar: STATUS_RULES.congelado.seconds,
  atordoar: STATUS_RULES.atordoado.seconds,
  cegar: STATUS_RULES.cego.seconds,
  envenenar: STATUS_RULES.envenenado.seconds,
} as const;

/** Puts a status effect on a wild (no damage). Stacks and cancellations follow data/statusRules. */
export function applyEffect(w: WildState, effect: SpellEffect | undefined, power: number): void {
  if (!effect || !alive(w)) return;
  const id = EFFECT_STATUS[effect];
  if (!id) return;
  landStatus(w, id);
  if (effect === 'queimar') w.burnDps = Math.max(1, power * 0.12);
  if (effect === 'envenenar') w.poisonDps = Math.max(1, power * 0.08);
  // Frozen or stunned: the bite being wound up is lost.
  if ((w.freezeT > 0 || w.stunT > 0) && w.mode === 'preparar') {
    w.mode = 'perseguir';
    w.attackCd = Math.max(w.attackCd, 0.6);
  }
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
  const zn = inZone(ctx.zones, nx, nz);
  if (zn) {
    const dz = Math.hypot(nx - zn.x, nz - zn.z) || 1;
    nx = zn.x + ((nx - zn.x) / dz) * zn.r;
    nz = zn.z + ((nz - zn.z) / dz) * zn.r;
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
  const def = CREATURES[w.species];
  w.invulnT = Math.max(0, w.invulnT - dt);
  w.calm += dt;
  if (hasAffix(w, 'regenerador') && w.calm > 3 && w.hp < w.maxHp) w.hp = Math.min(w.maxHp, w.hp + w.maxHp * 0.03 * dt);

  // Status effects: each stack of a burn or a poison adds its damage per second.
  const dot = (w.burnT > 0 ? w.burnDps * stackOf(w, 'queimando') : 0) + (w.poisonT > 0 ? w.poisonDps * stackOf(w, 'envenenado') : 0);
  w.burnT = Math.max(0, w.burnT - dt);
  w.poisonT = Math.max(0, w.poisonT - dt);
  if (dot > 0) {
    w.hp = Math.max(0, w.hp - dot * dt);
    if (w.hp <= 0) {
      w.mode = 'morto';
      w.deadT = 0;
      out.died = true;
      return out;
    }
  }
  w.slowT = Math.max(0, w.slowT - dt);
  w.blindT = Math.max(0, w.blindT - dt);
  expireStacks(w);
  if (w.freezeT > 0 || w.stunT > 0) {
    w.freezeT = Math.max(0, w.freezeT - dt);
    w.stunT = Math.max(0, w.stunT - dt);
    expireStacks(w);
    w.attackCd = Math.max(0, w.attackCd - dt);
    w.moved = 0;
    return out;
  }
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

  const speed = def.speed * w.speedMult * (w.slowT > 0 ? slowFactor(stackOf(w, 'encharcado')) : 1);
  const dp = Math.hypot(ctx.px - w.x, ctx.pz - w.z);
  const dh = Math.hypot(w.homeX - w.x, w.homeZ - w.z);
  const playerSafe = Math.hypot(ctx.px - ctx.safeX, ctx.pz - ctx.safeZ) < SAFE_RADIUS - 2 || !!inZone(ctx.zones, ctx.px, ctx.pz, -2);
  const canTarget = ctx.playerTargetable && !playerSafe;
  const hostile = def.temperament === 'agressivo' || w.angry > 0;
  let moved = 0;

  switch (w.mode) {
    case 'vagar': {
      if (canTarget && ((def.temperament === 'agressivo' && dp < def.aggroRadius * (ctx.aggroMult ?? 1)) || w.angry > 0)) {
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
      if (!ctx.semMordida && dp < BITE_RANGE - 0.3 + (w.boss ? def.size * 0.6 : 0) && w.attackCd <= 0) {
        w.mode = 'preparar';
        w.windup = WINDUP;
        out.windup = true;
        break;
      }
      if (ctx.destino) {
        // Bando: vai até o lugar que a IA do grupo deu, sempre de olho no jogador.
        if (Math.hypot(ctx.destino.x - w.x, ctx.destino.z - w.z) > 0.6) moved = moveToward(w, ctx.destino.x, ctx.destino.z, speed, ctx, ground);
        else face(w, ctx.px, ctx.pz, dt);
      } else if (dp > 1.5) moved = moveToward(w, ctx.px, ctx.pz, speed, ctx, ground);
      else face(w, ctx.px, ctx.pz, dt);
      break;
    }
    case 'preparar': {
      face(w, ctx.px, ctx.pz, dt);
      w.windup -= dt;
      if (w.windup <= 0) {
        // A blind wild misses most bites.
        const reach = BITE_RANGE + 0.4 + (w.boss ? def.size * 0.6 : 0);
        if (canTarget && dp < reach && !(w.blindT > 0 && ctx.rng() < blindMiss(stackOf(w, 'cego')))) {
          out.bite = w.attack;
          if (hasAffix(w, 'vampirico')) w.hp = Math.min(w.maxHp, w.hp + w.attack * 0.6);
        }
        w.attackCd = BITE_COOLDOWN * (hasAffix(w, 'veloz') ? 0.7 : 1);
        w.mode = 'perseguir';
      }
      break;
    }
    case 'voltar': {
      // Bosses keep their wounds (the checkpoint decides their HP).
      if (!w.boss) w.hp = Math.min(w.maxHp, w.hp + w.maxHp * 0.15 * dt);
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
  zones?: readonly SafeZone[],
): { x: number; z: number } | null {
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2;
    const r = randRange(rng, 30, 60);
    const x = px + Math.cos(a) * r;
    const z = pz + Math.sin(a) * r;
    if (Math.abs(x) > ground.limit - 4 || Math.abs(z) > ground.limit - 4) continue;
    if (Math.hypot(x - safeX, z - safeZ) < SAFE_RADIUS + 6) continue;
    if (inZone(zones, x, z, 6)) continue;
    if (ground.heightAt(x, z) < ground.waterLevel + 0.2) continue;
    if (ground.slopeAt(x, z) > 0.9) continue;
    return { x, z };
  }
  return null;
}

/** Species follow the biome; level follows the distance from the clearing. */
export function spawnWildAt(id: number, ground: SpawnGround, x: number, z: number, safeX: number, safeZ: number, rng: Rng): WildState {
  // Fase 31: o pântano e o planalto têm duas espécies; o sorteio só gasta o gerador quando há escolha (a v3 não muda).
  const opcoes = wildsOfBiome(ground.spawnBiomeAt ? ground.spawnBiomeAt(x, z) : ground.biomeAt(x, z));
  const def = opcoes.length > 1 ? opcoes[Math.floor(rng() * opcoes.length) % opcoes.length] : opcoes[0];
  const level = wildLevelAt(Math.hypot(x - safeX, z - safeZ), rng);
  return createWild(id, def.id, level, x, z, rng);
}
