import type { ElementId } from '../data/elements';
import type { SpellEffect } from '../data/spells';
import type { WildState } from './wild';

export type StatusId = 'queimando' | 'encharcado' | 'congelado' | 'atordoado' | 'cego' | 'envenenado';

export const STATUS_LABEL: Record<StatusId, string> = {
  queimando: 'Queimando',
  encharcado: 'Encharcado',
  congelado: 'Congelado',
  atordoado: 'Atordoado',
  cego: 'Cego',
  envenenado: 'Envenenado',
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

/** Statuses a wild has right now. */
export function statusesOf(w: WildState): StatusId[] {
  const out: StatusId[] = [];
  if (w.burnT > 0) out.push('queimando');
  if (w.slowT > 0) out.push('encharcado');
  if (w.freezeT > 0) out.push('congelado');
  if (w.stunT > 0) out.push('atordoado');
  if (w.blindT > 0) out.push('cego');
  if (w.poisonT > 0) out.push('envenenado');
  return out;
}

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
    w.slowT = 0;
    return { name: 'Vapor', mult: 1.5 };
  }
  if (element === 'agua' && w.slowT > 0 && w.freezeT <= 0) {
    return { name: 'Congelou', mult: 1, effect: 'congelar' };
  }
  if (element === 'terra' && w.freezeT > 0) {
    w.freezeT = 0;
    return { name: 'Estilhaçar', mult: 2 };
  }
  if (element === 'vento' && w.burnT > 0) {
    return { name: 'Redemoinho de Fogo', mult: 1.3, spread: 'queimar' };
  }
  if (element === 'sombra' && w.blindT > 0) {
    return { name: 'Emboscada', mult: 1.6 };
  }
  if (element === 'luz' && w.poisonT > 0) {
    w.poisonT = 0;
    return { name: 'Purificação', mult: 1.8 };
  }
  return null;
}
