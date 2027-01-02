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
  frente: 'Andar para frente',
  tras: 'Andar para trás',
  esquerda: 'Andar para a esquerda',
  direita: 'Andar para a direita',
  correr: 'Correr',
  pular: 'Pular',
  voar: 'Voar (segurar, no ar)',
  atacar: 'Golpe leve (combo)',
  golpePesado: 'Golpe pesado',
  magia1: 'Ativa 1',
  magia2: 'Ativa 2',
  habilidade1: 'Ativa 3',
  habilidade2: 'Ativa 4',
  esquivar: 'Esquivar',
  aparar: 'Aparar',
  travarAlvo: 'Travar alvo',
  descansar: 'Descansar',
  interagir: 'Interagir',
  comer: 'Comer',
  beber: 'Beber',
  bolsa: 'Bolsa',
  equipamento: 'Equipamento',
  habilidades: 'Árvore de habilidades',
  arvore: 'Genealogia',
  mapa: 'Mapa',
  diario: 'Diário de quests',
  codex: 'Bestiário e conquistas',
  receitas: 'Livro de receitas',
  lore: 'Diário de lore',
  companheiro: 'Companheiro',
  foto: 'Modo foto',
  emote: 'Emotes',
  sandbox: 'Painel do sandbox',
  pausar: 'Pausar',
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
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  const named: Record<string, string> = {
    Space: 'Espaço',
    ShiftLeft: 'Shift',
    ShiftRight: 'Shift dir.',
    ControlLeft: 'Ctrl',
    ControlRight: 'Ctrl dir.',
    AltLeft: 'Alt',
    AltRight: 'Alt Gr',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Tab: 'Tab',
    Enter: 'Enter',
    Backspace: 'Backspace',
    Escape: 'Esc',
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
  8: 'Select',
  9: 'Start',
  10: 'L3',
  11: 'R3',
  12: '↑',
  13: '↓',
  14: '←',
  15: '→',
};
