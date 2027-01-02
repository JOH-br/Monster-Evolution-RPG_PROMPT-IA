import { clamp } from '../core/math';
import type { Affinity } from '../data/elements';
import type { CareKey, MonsterState, SurvivalState } from './monster';

import { L, ativarTextos } from '../i18n';
export const BODY_TEMP_NORMAL = 37;

/** Full to empty in 20 minutes (fome) and 12 minutes (sede) at walking pace. */
export const FOME_DRAIN = 100 / (20 * 60);
export const SEDE_DRAIN = 100 / (12 * 60);
export const DRINK_RATE = 12;
/** Seconds for the body to cover about 63% of the way to its target temperature. */
export const BODY_TEMP_TAU = 60;
/** HP per second lost to hypothermia or hyperthermia: even the frailest hatchling lasts over 3 minutes in deep cold. */
export const THERMAL_DAMAGE = 0.3;

export type ThermalState = 'hipotermia' | 'frio' | 'normal' | 'calor' | 'hipertermia';

export interface Environment {
  /** Air temperature in degrees Celsius. */
  ambientC: number;
  inWater: boolean;
  drinking: boolean;
  /** 0 standing, 1 walking, about 1.7 sprinting. */
  exertion: number;
}

/** Comfortable air temperature range. Fire and earth affinity resist cold; water and wind resist heat. */
export interface Tolerance {
  coldLimit: number;
  heatLimit: number;
}

export function toleranceFor(affinity: Affinity, mods: ToleranceMods = NO_MODS): Tolerance {
  return {
    coldLimit: 10 - affinity.fogo * 0.15 - affinity.terra * 0.05 - mods.cold,
    heatLimit: 30 + affinity.agua * 0.12 + affinity.vento * 0.08 + mods.heat,
  };
}

/** Extra tolerance in degrees from runes, drinks and the like. */
export interface ToleranceMods {
  cold: number;
  heat: number;
}
const NO_MODS: ToleranceMods = { cold: 0, heat: 0 };

/** Optional modifiers for one survival step. */
export interface SurvivalOptions {
  /** Affinity including runes (defaults to the monster's own). */
  affinity?: Affinity;
  mods?: ToleranceMods;
  /** Multiplier on natural regeneration and the drain of hunger/thirst (resting). */
  restRegen?: number;
  restDrain?: number;
}

/** Body temperature the monster drifts towards in this environment. */
export function targetBodyTemp(env: Environment, tol: Tolerance): number {
  let t = BODY_TEMP_NORMAL;
  if (env.ambientC < tol.coldLimit) t -= (tol.coldLimit - env.ambientC) * 0.22;
  else if (env.ambientC > tol.heatLimit) t += (env.ambientC - tol.heatLimit) * 0.25;
  if (env.inWater) t -= 1.5;
  if (env.exertion > 1.2) t += 0.8;
  return clamp(t, 31, 42.5);
}

export function thermalState(t: number): ThermalState {
  if (t < 35) return 'hipotermia';
  if (t < 36.3) return 'frio';
  if (t <= 37.8) return 'normal';
  if (t <= 39) return 'calor';
  return 'hipertermia';
}

export type Condition = 'faminto' | 'inanicao' | 'sedento' | 'desidratado' | 'bebendo' | Exclude<ThermalState, 'normal'>;

export const CONDITION_LABEL: Record<Condition, string> = {
  faminto: L('sistemas.survival.conditionLabel.faminto'),
  inanicao: L('sistemas.survival.conditionLabel.inanicao'),
  sedento: L('sistemas.survival.conditionLabel.sedento'),
  desidratado: L('sistemas.survival.conditionLabel.desidratado'),
  bebendo: L('sistemas.survival.conditionLabel.bebendo'),
  frio: L('sistemas.survival.conditionLabel.frio'),
  hipotermia: L('sistemas.survival.conditionLabel.hipotermia'),
  calor: L('sistemas.survival.conditionLabel.calor'),
  hipertermia: L('sistemas.survival.conditionLabel.hipertermia'),
};

/** Conditions that hurt (shown in red). */
export const BAD_CONDITIONS: ReadonlySet<Condition> = new Set(['inanicao', 'desidratado', 'hipotermia', 'hipertermia']);

export function conditionsOf(s: SurvivalState, drinking: boolean): Condition[] {
  const out: Condition[] = [];
  if (s.fome <= 0) out.push('inanicao');
  else if (s.fome < 25) out.push('faminto');
  if (s.sede <= 0) out.push('desidratado');
  else if (s.sede < 25) out.push('sedento');
  const th = thermalState(s.temperatura);
  if (th !== 'normal') out.push(th);
  if (drinking) out.push('bebendo');
  return out;
}

/** Multiplier on natural HP regeneration (1 = healthy). */
export function regenMultiplier(s: SurvivalState): number {
  let m = 1;
  if (s.fome <= 0) m = 0;
  else if (s.fome < 25) m *= 0.5;
  if (s.sede <= 0) m = 0;
  else if (s.sede < 25) m *= 0.5;
  const th = thermalState(s.temperatura);
  if (th === 'hipotermia' || th === 'hipertermia') m = 0;
  else if (th !== 'normal') m *= 0.4;
  return m;
}

/** Hunger, thirst and extreme temperature drain HP directly (HP per second). */
export function damagePerSecond(s: SurvivalState): number {
  let d = 0;
  if (s.fome <= 0) d += 0.5;
  if (s.sede <= 0) d += 0.5;
  const th = thermalState(s.temperatura);
  if (th === 'hipotermia' || th === 'hipertermia') d += THERMAL_DAMAGE;
  return d;
}

/** Slower when starving, dehydrated or freezing. */
export function speedMultiplier(s: SurvivalState): number {
  const th = thermalState(s.temperatura);
  let m = 1;
  if (s.fome <= 0 || s.sede <= 0) m *= 0.8;
  if (th === 'hipotermia' || th === 'hipertermia') m *= 0.85;
  return m;
}

export interface SurvivalTick {
  conditions: Condition[];
  regen: number;
  fainted: boolean;
}

/** Advances hunger, thirst, body temperature and HP by dt seconds. Mutates the monster. */
export function stepSurvival(m: MonsterState, env: Environment, dt: number, opts: SurvivalOptions = {}): SurvivalTick {
  const s = m.survival;
  const tol = toleranceFor(opts.affinity ?? m.affinity, opts.mods);
  const drain = opts.restDrain ?? 1;
  const thermalBefore = thermalState(s.temperatura);
  const cold = thermalBefore === 'frio' || thermalBefore === 'hipotermia';
  const hot = thermalBefore === 'calor' || thermalBefore === 'hipertermia';
  const effort = 0.8 + Math.max(0, env.exertion) * 0.2 + Math.max(0, env.exertion - 1) * 0.6;

  s.fome = clamp(s.fome - FOME_DRAIN * effort * drain * (cold ? 1.4 : 1) * dt, 0, 100);
  if (env.drinking) s.sede = clamp(s.sede + DRINK_RATE * dt, 0, 100);
  else s.sede = clamp(s.sede - SEDE_DRAIN * effort * drain * (hot ? 1.6 : 1) * dt, 0, 100);

  const target = targetBodyTemp(env, tol);
  s.temperatura += (target - s.temperatura) * (1 - Math.exp(-dt / BODY_TEMP_TAU));

  const regen = regenMultiplier(s) * (opts.restRegen ?? 1);
  const hpDelta = m.maxHp * 0.01 * regen * dt - damagePerSecond(s) * dt;
  m.hp = clamp(m.hp + hpDelta, 0, m.maxHp);

  const conditions = conditionsOf(s, env.drinking);
  logCare(m, conditions, dt);
  return { conditions, regen, fainted: m.hp <= 0 };
}

function logCare(m: MonsterState, conditions: Condition[], dt: number): void {
  const add = (k: CareKey) => (m.care.seconds[k] += dt);
  const has = (c: Condition) => conditions.includes(c);
  if (has('faminto') || has('inanicao')) add('faminto');
  if (has('sedento') || has('desidratado')) add('sedento');
  if (has('frio') || has('hipotermia')) add('frio');
  if (has('calor') || has('hipertermia')) add('calor');
  if (conditions.every((c) => c === 'bebendo')) add('bemCuidado');
}

/** After fainting the monster wakes up at the clearing, weakened but alive. */
export function reviveAfterFaint(m: MonsterState): void {
  m.care.desmaios++;
  m.hp = Math.round(m.maxHp * 0.5);
  m.survival.fome = Math.max(m.survival.fome, 40);
  m.survival.sede = Math.max(m.survival.sede, 40);
  m.survival.temperatura = BODY_TEMP_NORMAL;
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(BODY_TEMP_NORMAL, FOME_DRAIN, SEDE_DRAIN, DRINK_RATE, BODY_TEMP_TAU, THERMAL_DAMAGE, NO_MODS, CONDITION_LABEL, BAD_CONDITIONS);
