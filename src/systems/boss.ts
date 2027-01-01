/**
 * Boss fights (phase 12): phases by HP, special attacks telegraphed on the ground, lingering hazards,
 * a checkpoint at the start of the current phase, and rewards. Pure: the game draws and applies it.
 */
import { clamp } from '../core/math';
import type { Rng } from '../core/rng';
import {
  ATTACK_POWER,
  BOSS_CREATURES,
  BOSS_GROWTH,
  BOSSES,
  CHARGE_LENGTH,
  CHARGE_WIDTH,
  HAZARD_DPS,
  HAZARD_TIME,
  PHASE_ROAR,
  PISAO_RADIUS,
  RAIN_RADIUS,
  rematchLevel,
  TELEGRAPH,
  type BossAttack,
  type BossDef,
  type BossId,
  type HazardKind,
} from '../data/bosses';
import type { Rarity } from '../data/gear';
import type { WildState } from './wild';

/**
 * Contra o spam: o chefe aprende a habilidade que se repete. Os primeiros `free` golpes seguidos da mesma
 * habilidade que acertam o chefe são livres; cada golpe a mais tira `step` do dano dela (até `max`).
 * Trocar de habilidade zera a conta. Vale para o golpe básico e para as magias, então repetir o mesmo botão
 * deixa de compensar.
 */
export const ADAPT = { free: 2, step: 0.12, max: 0.48 } as const;
/** Depois deste tempo de luta o chefe enfurece: o intervalo entre os golpes especiais cai para `cdMult`. */
export const ENRAGE = { after: 75, cdMult: 0.65 } as const;

export interface Telegraph {
  id: number;
  attack: BossAttack;
  kind: 'circle' | 'line';
  x: number;
  z: number;
  /** Circle radius, or half the width of a line. */
  r: number;
  dx: number;
  dz: number;
  len: number;
  /** Seconds left before it lands. */
  t: number;
  total: number;
}

export interface Hazard {
  id: number;
  kind: HazardKind;
  x: number;
  z: number;
  r: number;
  ttl: number;
  tick: number;
}

export interface BossFight {
  boss: BossId;
  wildId: number;
  phase: number;
  /** Seconds to the next special attack. */
  cd: number;
  telegraphs: Telegraph[];
  hazards: Hazard[];
  /** The charge after an "investida" lands. */
  dash: { dx: number; dz: number; left: number } | null;
  nextId: number;
  /** Special attacks used in this phase; the first one is always the phase's signature move. */
  order: number;
  last: BossAttack | null;
  /** Earlier wins: rematches are harder. */
  wins: number;
  cx: number;
  cz: number;
  /** Segundos de luta até agora (o cronômetro da fúria). */
  time: number;
  enraged: boolean;
  /** A habilidade repetida seguida e quantas vezes (ver ADAPT). Só estado da luta, nunca salvo. */
  adapt: { key: string | null; n: number };
}

export interface BossStep {
  /** Raw damage to the player (before defense), one entry per hit. */
  /** `who`: 0 = the player it aims at, k = others[k - 1] (co-op). */
  hits: Array<{ raw: number; attack: BossAttack | 'hazard'; who: number }>;
  started: Telegraph[];
  landed: Telegraph[];
  phaseChanged: number | null;
  /** Wilds to call now. */
  summon: number;
  /** The boss stands still this step (winding up a stomp or a charge). */
  rooted: boolean;
  /** O cronômetro da fúria acabou neste passo. */
  enraged: boolean;
}

export const PLAYER_RADIUS = 0.45;
export const DASH_SPEED = 30;

export function startFight(boss: BossId, wildId: number, cx: number, cz: number, wins: number): BossFight {
  return {
    boss,
    wildId,
    phase: 0,
    cd: 2.5,
    telegraphs: [],
    hazards: [],
    dash: null,
    nextId: 1,
    order: 0,
    last: null,
    wins,
    cx,
    cz,
    time: 0,
    enraged: false,
    adapt: { key: null, n: 0 },
  };
}

/**
 * O jogador usou uma habilidade (golpe básico ou magia, pelo id). Devolve true no golpe em que o chefe começa a
 * se acostumar, para o jogo avisar uma vez só.
 */
export function noteBossSkill(f: BossFight, key: string): boolean {
  if (f.adapt.key === key) f.adapt.n++;
  else f.adapt = { key, n: 1 };
  return f.adapt.n === ADAPT.free + 1;
}

/** Fator de dano que o chefe dá a uma habilidade: 1 quando ela não se repete, menos a cada repetição. */
export function bossSkillMult(f: BossFight, key: string): number {
  if (f.adapt.key !== key) return 1;
  return 1 - clamp((f.adapt.n - ADAPT.free) * ADAPT.step, 0, ADAPT.max);
}

/** Phase for a share of HP: the last phase whose threshold the HP is at or under. */
export function phaseAt(def: BossDef, share: number): number {
  let p = 0;
  def.phases.forEach((ph, i) => {
    if (share <= ph.at + 1e-9) p = i;
  });
  return p;
}

/** Vida, mordida e defesa do chefe no seu nível, pela curva própria (BOSS_GROWTH). */
export function bossStats(boss: BossId, level: number): { maxHp: number; attack: number; defense: number } {
  const c = BOSS_CREATURES[boss];
  const g = level - 1;
  return {
    maxHp: Math.round(c.hp * (1 + g * BOSS_GROWTH.hp)),
    attack: c.attack * (1 + g * BOSS_GROWTH.attack),
    defense: c.defense + g * BOSS_GROWTH.defense,
  };
}

/** Prepara o chefe: stats do seu nível, vida para as revanches, casa no centro da arena. */
export function setupBoss(w: WildState, boss: BossId, wins: number, hpMult: number): WildState {
  const st = bossStats(boss, w.level);
  w.boss = boss;
  w.attack = st.attack;
  w.defense = st.defense;
  w.maxHp = Math.round(st.maxHp * hpMult);
  w.hp = w.maxHp;
  w.mode = 'perseguir';
  w.angry = 999;
  w.speedMult = BOSSES[boss].phases[0].speed;
  void wins;
  return w;
}

export const bossLevel = (boss: BossId, wins: number): number => rematchLevel(BOSSES[boss], wins);

export function insideTelegraph(t: Telegraph, px: number, pz: number): boolean {
  if (t.kind === 'circle') return Math.hypot(px - t.x, pz - t.z) < t.r + PLAYER_RADIUS;
  const rx = px - t.x;
  const rz = pz - t.z;
  const along = rx * t.dx + rz * t.dz;
  const perp = Math.abs(rx * t.dz - rz * t.dx);
  return along >= -1 && along <= t.len + 1 && perp < t.r + PLAYER_RADIUS;
}

/** One step of the fight. The wild's own AI (chase and bite) runs too, unless `rooted`. */
export interface BossCtx {
  px: number;
  pz: number;
  dt: number;
  rng: Rng;
  targetable: boolean;
  /** Co-op: the other players, who can be caught by the same marks. */
  others?: ReadonlyArray<{ x: number; z: number; targetable: boolean }>;
}

/** Everyone who can be hit: the aimed player first, then the others. */
const bodies = (ctx: BossCtx) => [{ x: ctx.px, z: ctx.pz, targetable: ctx.targetable }, ...(ctx.others ?? [])];

export function stepBoss(f: BossFight, w: WildState, ctx: BossCtx): BossStep {
  const out: BossStep = { hits: [], started: [], landed: [], phaseChanged: null, summon: 0, rooted: false, enraged: false };
  if (w.mode === 'morto') {
    f.telegraphs = [];
    f.hazards = [];
    f.dash = null;
    return out;
  }
  const def = BOSSES[f.boss];
  const dt = ctx.dt;

  f.time += dt;
  if (!f.enraged && f.time >= ENRAGE.after) {
    f.enraged = true;
    out.enraged = true;
  }

  // Phase change: roar, cannot be hurt, clears the board, may call help.
  const target = phaseAt(def, w.hp / w.maxHp);
  if (target > f.phase) {
    f.phase = target;
    const ph = def.phases[target];
    w.invulnT = PHASE_ROAR;
    w.speedMult = ph.speed;
    f.telegraphs = [];
    f.dash = null;
    f.cd = PHASE_ROAR + 0.8;
    f.order = 0;
    out.phaseChanged = target;
    out.summon += ph.summon;
  }
  const ph = def.phases[f.phase];

  // The charge.
  if (f.dash) {
    const step = Math.min(f.dash.left, DASH_SPEED * dt);
    w.x += f.dash.dx * step;
    w.z += f.dash.dz * step;
    w.facing = Math.atan2(f.dash.dx, f.dash.dz);
    f.dash.left -= step;
    if (f.dash.left <= 0.01) f.dash = null;
    out.rooted = true;
  }
  // Stay in the arena.
  const dc = Math.hypot(w.x - f.cx, w.z - f.cz);
  if (dc > def.arena) {
    w.x = f.cx + ((w.x - f.cx) / dc) * def.arena;
    w.z = f.cz + ((w.z - f.cz) / dc) * def.arena;
  }

  // Telegraphs land.
  for (let i = f.telegraphs.length - 1; i >= 0; i--) {
    const t = f.telegraphs[i];
    t.t -= dt;
    if (t.attack === 'pisao' || t.attack === 'investida') out.rooted = true;
    if (t.t > 0) continue;
    f.telegraphs.splice(i, 1);
    out.landed.push(t);
    if (t.attack === 'invocar') {
      out.summon += Math.max(1, ph.summon);
      continue;
    }
    bodies(ctx).forEach((b, who) => {
      if (b.targetable && insideTelegraph(t, b.x, b.z)) out.hits.push({ raw: w.attack * ATTACK_POWER[t.attack], attack: t.attack, who });
    });
    if (t.attack === 'investida') f.dash = { dx: t.dx, dz: t.dz, left: t.len };
    if (t.attack === 'chuva' && ph.hazard) f.hazards.push({ id: f.nextId++, kind: ph.hazard, x: t.x, z: t.z, r: t.r, ttl: HAZARD_TIME, tick: 0.5 });
  }

  // Hazards hurt every half second.
  for (let i = f.hazards.length - 1; i >= 0; i--) {
    const h = f.hazards[i];
    h.ttl -= dt;
    h.tick -= dt;
    if (h.tick <= 0) {
      h.tick += 0.5;
      bodies(ctx).forEach((b, who) => {
        if (b.targetable && Math.hypot(b.x - h.x, b.z - h.z) < h.r + PLAYER_RADIUS) out.hits.push({ raw: w.attack * HAZARD_DPS * 0.5, attack: 'hazard', who });
      });
    }
    if (h.ttl <= 0) f.hazards.splice(i, 1);
  }

  // Next special attack.
  if (w.invulnT <= 0 && !f.dash) f.cd -= dt;
  const near = Math.hypot(ctx.px - f.cx, ctx.pz - f.cz) < def.arena + 8;
  if (f.cd <= 0 && ctx.targetable && near && !f.telegraphs.length) {
    const attack = nextAttack(ph.attacks, f.order, f.last, ctx.rng);
    f.order++;
    f.last = attack;
    f.cd = ph.every * Math.max(0.6, 1 - f.wins * 0.08) * (f.enraged ? ENRAGE.cdMult : 1);
    out.started.push(...telegraphsFor(f, w, attack, ph.rain, ctx));
    f.telegraphs.push(...out.started);
    if (attack === 'pisao' || attack === 'investida') out.rooted = true;
  }
  return out;
}

/** The phase opens with its signature move; after that, any other move than the last one. */
export function nextAttack(attacks: readonly BossAttack[], order: number, last: BossAttack | null, rng: Rng): BossAttack {
  if (order === 0 || attacks.length === 1) return attacks[0];
  const pool = attacks.filter((a) => a !== last);
  return pool[Math.floor(rng() * pool.length)] ?? attacks[0];
}

function telegraphsFor(f: BossFight, w: WildState, attack: BossAttack, rain: number, ctx: { px: number; pz: number; rng: Rng }): Telegraph[] {
  const total = TELEGRAPH[attack];
  const base = { attack, t: total, total, dx: 0, dz: 1, len: 0 };
  if (attack === 'pisao') return [{ ...base, id: f.nextId++, kind: 'circle', x: w.x, z: w.z, r: PISAO_RADIUS }];
  if (attack === 'invocar') return [{ ...base, id: f.nextId++, kind: 'circle', x: w.x, z: w.z, r: 2.2 }];
  if (attack === 'investida') {
    const d = Math.hypot(ctx.px - w.x, ctx.pz - w.z) || 1;
    const dx = (ctx.px - w.x) / d;
    const dz = (ctx.pz - w.z) / d;
    w.facing = Math.atan2(dx, dz);
    return [{ ...base, id: f.nextId++, kind: 'line', x: w.x, z: w.z, r: CHARGE_WIDTH / 2, dx, dz, len: CHARGE_LENGTH }];
  }
  // Chuva: one on the player, the rest around.
  const out: Telegraph[] = [{ ...base, id: f.nextId++, kind: 'circle', x: ctx.px, z: ctx.pz, r: RAIN_RADIUS }];
  for (let i = 1; i < rain; i++) {
    const a = ctx.rng() * Math.PI * 2;
    const r = 2.5 + ctx.rng() * 5;
    out.push({
      ...base,
      id: f.nextId++,
      kind: 'circle',
      x: ctx.px + Math.cos(a) * r,
      z: ctx.pz + Math.sin(a) * r,
      r: RAIN_RADIUS,
      t: total + i * 0.12,
      total: total + i * 0.12,
    });
  }
  return out;
}

/** Fainting in a fight: the boss goes back to the HP it had when the phase began, the board clears. */
export function checkpoint(f: BossFight, w: WildState): void {
  const def = BOSSES[f.boss];
  w.hp = Math.max(w.hp, Math.round(def.phases[f.phase].at * w.maxHp));
  f.telegraphs = [];
  f.hazards = [];
  f.dash = null;
  f.cd = 3;
  w.mode = 'voltar';
}

export interface BossReward {
  xp: number;
  brilhos: number;
  skillPoints: number;
  essences: number;
  gearRarity: Rarity;
  /** The exclusive mutation is offered on the first win only. */
  mutation: boolean;
  first: boolean;
}

export function bossReward(boss: BossId, wins: number, rng: Rng): BossReward {
  const def = BOSSES[boss];
  const c = BOSS_CREATURES[boss];
  const level = rematchLevel(def, wins);
  const first = wins === 0;
  const xp = Math.round(c.xp * (1 + (level - 1) * 0.3) * (first ? 1 : 0.6));
  const brilhos = Math.round(((c.brilhos[0] + c.brilhos[1]) / 2) * (1 + (level - 1) * 0.25) * (first ? 1 : 0.7));
  return {
    xp,
    brilhos,
    skillPoints: first ? def.reward.skillPoints : 0,
    essences: first ? def.reward.essences : 1,
    gearRarity: first || rng() < 0.35 ? 'lendario' : 'epico',
    mutation: first,
    first,
  };
}
