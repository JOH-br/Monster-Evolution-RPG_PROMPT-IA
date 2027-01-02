import type { ElementId } from '../data/elements';
import type { SpellEffect } from '../data/spells';
import { BLIND_MISS_BY_STACK, CONTROL_STATUS, SLOW_BY_STACK, STACK_TIME_BONUS, STATUS_RULES, type StatusId } from '../data/statusRules';
import type { WildState } from './wild';

import { t, L, ativarTextos } from '../i18n';
export type { StatusId } from '../data/statusRules';

export const STATUS_LABEL: Record<StatusId, string> = {
  queimando: L('sistemas.status.statusLabel.queimando'),
  encharcado: L('sistemas.status.statusLabel.encharcado'),
  congelado: L('sistemas.status.statusLabel.congelado'),
  atordoado: L('sistemas.status.statusLabel.atordoado'),
  cego: L('sistemas.status.statusLabel.cego'),
  envenenado: L('sistemas.status.statusLabel.envenenado'),
};

export const STATUS_ICON: Record<StatusId, string> = {
  queimando: '🔥',
  encharcado: '💧',
  congelado: '❄️',
  atordoado: '💫',
  cego: '🌫️',
  envenenado: '☠️',
};

/** Effect of a hit -> the status it causes (empurrar is only knockback). */
export const EFFECT_STATUS: Partial<Record<SpellEffect, StatusId>> = {
  queimar: 'queimando',
  lento: 'encharcado',
  congelar: 'congelado',
  atordoar: 'atordoado',
  cegar: 'cego',
  envenenar: 'envenenado',
};

/** The timer (seconds left) of each status on a wild. */
export const STATUS_TIMER: Record<StatusId, 'burnT' | 'slowT' | 'freezeT' | 'stunT' | 'blindT' | 'poisonT'> = {
  queimando: 'burnT',
  encharcado: 'slowT',
  congelado: 'freezeT',
  atordoado: 'stunT',
  cego: 'blindT',
  envenenado: 'poisonT',
};

/** Statuses a wild has right now. */
export function statusesOf(w: WildState): StatusId[] {
  return (Object.keys(STATUS_TIMER) as StatusId[]).filter((id) => w[STATUS_TIMER[id]] > 0);
}

/** Stacks a status has right now (at least 1 while it is active, 0 when it is not). */
export function stackOf(w: WildState, id: StatusId): number {
  return w[STATUS_TIMER[id]] > 0 ? Math.max(1, w.stacks[id]) : 0;
}

/** Removes a status and its stacks. */
export function clearStatus(w: WildState, id: StatusId): void {
  w[STATUS_TIMER[id]] = 0;
  w.stacks[id] = 0;
}

/**
 * Puts a status on a wild, following its rule in data: the statuses it cancels go, the stacks grow
 * (up to maxStacks), and the timer is renewed. Control statuses last longer with each extra stack.
 * Returns the stacks after the hit.
 */
export function landStatus(w: WildState, id: StatusId): number {
  const rule = STATUS_RULES[id];
  for (const c of rule.cancels) clearStatus(w, c);
  const prev = stackOf(w, id);
  const stacks = Math.min(rule.maxStacks, prev + 1);
  w.stacks[id] = stacks;
  const extra = CONTROL_STATUS.includes(id) ? 1 + STACK_TIME_BONUS * (stacks - 1) : 1;
  w[STATUS_TIMER[id]] = rule.seconds * extra;
  return stacks;
}

/** Forgets the stacks of every status whose timer has run out. */
export function expireStacks(w: WildState): void {
  for (const id of Object.keys(STATUS_TIMER) as StatusId[]) if (w[STATUS_TIMER[id]] <= 0) w.stacks[id] = 0;
}

/** Speed left to an encharcado wild with `stacks` stacks (1 when it is not wet). */
export const slowFactor = (stacks: number): number => SLOW_BY_STACK[Math.min(SLOW_BY_STACK.length - 1, Math.max(0, stacks))];

/** Chance that a blind wild misses a bite with `stacks` stacks. */
export const blindMiss = (stacks: number): number => BLIND_MISS_BY_STACK[Math.min(BLIND_MISS_BY_STACK.length - 1, Math.max(0, stacks))];

export interface Combo {
  name: string;
  /** Damage multiplier of the hit that triggered it. */
  mult: number;
  /** Extra effect on the target. */
  effect?: SpellEffect;
  /** Spreads this effect to wilds within SPREAD_RADIUS. */
  spread?: SpellEffect;
}

export const SPREAD_RADIUS = 4;

/**
 * Elemental combos, read before the hit lands (and clearing what they consume):
 * fogo on Encharcado = Vapor; água on Encharcado = Congelar; terra on Congelado = Estilhaçar;
 * vento on Queimando = Redemoinho de Fogo (spreads the burn); sombra on Cego = Emboscada; luz on Envenenado = Purificação.
 */
export function elementCombo(w: WildState, element: ElementId | null): Combo | null {
  if (!element) return null;
  if (element === 'fogo' && w.slowT > 0) {
    clearStatus(w, 'encharcado');
    return { name: t('sistemas.status.elementCombo.vapor'), mult: 1.5 };
  }
  if (element === 'agua' && w.slowT > 0 && w.freezeT <= 0) {
    return { name: t('sistemas.status.elementCombo.congelou'), mult: 1, effect: 'congelar' };
  }
  if (element === 'terra' && w.freezeT > 0) {
    clearStatus(w, 'congelado');
    return { name: t('sistemas.status.elementCombo.estilhacar'), mult: 2 };
  }
  if (element === 'vento' && w.burnT > 0) {
    return { name: t('sistemas.status.elementCombo.redemoinho_fogo'), mult: 1.3, spread: 'queimar' };
  }
  if (element === 'sombra' && w.blindT > 0) {
    return { name: t('sistemas.status.elementCombo.emboscada'), mult: 1.6 };
  }
  if (element === 'luz' && w.poisonT > 0) {
    clearStatus(w, 'envenenado');
    return { name: t('sistemas.status.elementCombo.purificacao'), mult: 1.8 };
  }
  return null;
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(STATUS_LABEL, STATUS_ICON, EFFECT_STATUS, STATUS_TIMER, SPREAD_RADIUS);
