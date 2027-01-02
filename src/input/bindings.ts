import { t, L, ativarTextos } from '../i18n';
/** Every action a key, a gamepad button or a touch button can trigger. */
export type ActionId =
  | 'frente'
  | 'tras'
  | 'esquerda'
  | 'direita'
  | 'correr'
  | 'pular'
  | 'voar'
  | 'atacar'
  | 'golpePesado'
  | 'magia1'
  | 'magia2'
  | 'habilidade1'
  | 'habilidade2'
  | 'esquivar'
  | 'aparar'
  | 'travarAlvo'
  | 'descansar'
  | 'interagir'
  | 'comer'
  | 'beber'
  | 'bolsa'
  | 'equipamento'
  | 'habilidades'
  | 'arvore'
  | 'mapa'
  | 'diario'
  | 'codex'
  | 'receitas'
  | 'lore'
  | 'companheiro'
  | 'foto'
  | 'emote'
  | 'sandbox'
  | 'pausar';

/** Movement keys are held, the rest are one-shot actions. */
export const MOVE_ACTIONS: readonly ActionId[] = ['frente', 'tras', 'esquerda', 'direita', 'correr', 'pular'];

export const ACTION_LABEL: Record<ActionId, string> = {
  frente: L('sistemas.bindings.actionLabel.frente'),
  tras: L('sistemas.bindings.actionLabel.tras'),
  esquerda: L('sistemas.bindings.actionLabel.esquerda'),
  direita: L('sistemas.bindings.actionLabel.direita'),
  correr: L('sistemas.bindings.actionLabel.correr'),
  pular: L('sistemas.bindings.actionLabel.pular'),
  voar: L('sistemas.bindings.actionLabel.voar'),
  atacar: L('sistemas.bindings.actionLabel.atacar'),
  golpePesado: L('sistemas.bindings.actionLabel.golpePesado'),
  magia1: L('sistemas.bindings.actionLabel.magia1'),
  magia2: L('sistemas.bindings.actionLabel.magia2'),
  habilidade1: L('sistemas.bindings.actionLabel.habilidade1'),
  habilidade2: L('sistemas.bindings.actionLabel.habilidade2'),
  esquivar: L('sistemas.bindings.actionLabel.esquivar'),
  aparar: L('sistemas.bindings.actionLabel.aparar'),
  travarAlvo: L('sistemas.bindings.actionLabel.travarAlvo'),
  descansar: L('sistemas.bindings.actionLabel.descansar'),
  interagir: L('sistemas.bindings.actionLabel.interagir'),
  comer: L('sistemas.bindings.actionLabel.comer'),
  beber: L('sistemas.bindings.actionLabel.beber'),
  bolsa: L('sistemas.bindings.actionLabel.bolsa'),
  equipamento: L('sistemas.bindings.actionLabel.equipamento'),
  habilidades: L('sistemas.bindings.actionLabel.habilidades'),
  arvore: L('sistemas.bindings.actionLabel.arvore'),
  mapa: L('sistemas.bindings.actionLabel.mapa'),
  diario: L('sistemas.bindings.actionLabel.diario'),
  codex: L('sistemas.bindings.actionLabel.codex'),
  receitas: L('sistemas.bindings.actionLabel.receitas'),
  lore: L('sistemas.bindings.actionLabel.lore'),
  companheiro: L('sistemas.bindings.actionLabel.companheiro'),
  foto: L('sistemas.bindings.actionLabel.foto'),
  emote: L('sistemas.bindings.actionLabel.emote'),
  sandbox: L('sistemas.bindings.actionLabel.sandbox'),
  pausar: L('sistemas.bindings.actionLabel.pausar'),
};

export const ACTION_IDS = Object.keys(ACTION_LABEL) as ActionId[];

export type Bindings = Record<ActionId, string[]>;

/** Default keyboard layout (KeyboardEvent.code). Esc always pauses and is not listed. */
export const DEFAULT_BINDINGS: Bindings = {
  frente: ['KeyW', 'ArrowUp'],
  tras: ['KeyS', 'ArrowDown'],
  esquerda: ['KeyA', 'ArrowLeft'],
  direita: ['KeyD', 'ArrowRight'],
  correr: ['ShiftLeft', 'ShiftRight'],
  pular: ['Space'],
  voar: ['KeyV'],
  atacar: ['Digit1'],
  golpePesado: ['KeyX'],
  magia1: ['Digit2'],
  magia2: ['Digit3'],
  habilidade1: ['Digit4'],
  habilidade2: ['Digit5'],
  esquivar: ['KeyC', 'AltLeft'],
  aparar: ['KeyZ'],
  travarAlvo: ['KeyQ'],
  descansar: ['KeyR'],
  interagir: ['KeyE'],
  comer: ['KeyF'],
  beber: ['KeyG'],
  bolsa: ['KeyI', 'Tab'],
  equipamento: ['KeyU'],
  habilidades: ['KeyK'],
  arvore: ['KeyT'],
  mapa: ['KeyM'],
  diario: ['KeyJ'],
  codex: ['KeyB'],
  receitas: ['KeyO'],
  lore: ['KeyL'],
  companheiro: ['KeyN'],
  foto: ['F2'],
  emote: ['KeyH'],
  sandbox: ['F1'],
  pausar: ['KeyP'],
};

/** Readable name of a key code: "KeyW" -> "W", "Digit1" -> "1". */
export function keyName(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return t('sistemas.bindings.keyName.num', { slice: code.slice(6) });
  const named: Record<string, string> = {
    Space: t('sistemas.bindings.keyName.espaco'),
    ShiftLeft: 'Shift',
    ShiftRight: t('sistemas.bindings.keyName.shift_dir'),
    ControlLeft: t('sistemas.bindings.keyName.ctrl'),
    ControlRight: t('sistemas.bindings.keyName.ctrl_dir'),
    AltLeft: 'Alt',
    AltRight: t('sistemas.bindings.keyName.alt_gr'),
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Tab: 'Tab',
    Enter: 'Enter',
    Backspace: 'Backspace',
    Escape: t('sistemas.bindings.keyName.esc'),
  };
  return named[code] ?? code;
}

/** First key of an action, for hints like "E · Falar". */
export const primaryKey = (b: Bindings, action: ActionId): string => keyName(b[action][0] ?? '?');

/** Which action a key code triggers (first match in the action order). */
export function actionForCode(b: Bindings, code: string): ActionId | null {
  for (const id of ACTION_IDS) if (b[id].includes(code)) return id;
  return null;
}

/**
 * Binds `code` as the main key of `action`. If another action used that key, it gets the old main key
 * of `action` instead (a swap), so nothing is left without a key.
 */
export function rebind(b: Bindings, action: ActionId, code: string): Bindings {
  const next = structuredClone(b);
  const old = next[action][0];
  for (const id of ACTION_IDS) {
    if (id === action) continue;
    const i = next[id].indexOf(code);
    if (i >= 0) {
      if (old && !next[id].includes(old)) next[id][i] = old;
      else next[id].splice(i, 1);
      if (next[id].length === 0 && old) next[id] = [old];
    }
  }
  next[action] = [code, ...next[action].filter((c) => c !== code && c !== old)];
  return next;
}

/** Accepts stored bindings and fills anything missing with the defaults. */
export function sanitizeBindings(raw: unknown): Bindings {
  const out = structuredClone(DEFAULT_BINDINGS);
  if (typeof raw !== 'object' || raw === null) return out;
  const r = raw as Record<string, unknown>;
  for (const id of ACTION_IDS) {
    const v = r[id];
    if (Array.isArray(v)) {
      const codes = v.filter((c): c is string => typeof c === 'string' && c.length > 0 && c.length < 24 && c !== 'Escape').slice(0, 3);
      if (codes.length) out[id] = codes;
    }
  }
  return out;
}

/** Standard gamepad layout (W3C "standard" mapping). */
export const GAMEPAD_BUTTONS: Partial<Record<number, ActionId>> = {
  0: 'pular',
  1: 'esquivar',
  2: 'atacar',
  3: 'interagir',
  4: 'magia1',
  5: 'magia2',
  6: 'habilidade1',
  7: 'habilidade2',
  8: 'mapa',
  9: 'pausar',
  10: 'correr',
  11: 'travarAlvo',
  12: 'comer',
  13: 'beber',
  14: 'bolsa',
  15: 'descansar',
};

export const GAMEPAD_LABEL: Record<number, string> = {
  0: 'A',
  1: 'B',
  2: 'X',
  3: 'Y',
  4: 'LB',
  5: 'RB',
  6: 'LT',
  7: 'RT',
  8: L('sistemas.bindings.gamepadLabel.8'),
  9: L('sistemas.bindings.gamepadLabel.9'),
  10: 'L3',
  11: 'R3',
  12: '↑',
  13: '↓',
  14: '←',
  15: '→',
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(MOVE_ACTIONS, ACTION_LABEL, ACTION_IDS, DEFAULT_BINDINGS, GAMEPAD_BUTTONS, GAMEPAD_LABEL);
