import { GAMEPAD_BUTTONS, GAMEPAD_LABEL, keyName, type ActionId, type Bindings } from './bindings';

/** What the player last touched: prompts follow it (phase 20). */
export type InputDevice = 'teclado' | 'controle' | 'toque';
export const INPUT_DEVICES: readonly InputDevice[] = ['teclado', 'controle', 'toque'];
export const DEVICE_LABEL: Record<InputDevice, string> = { teclado: 'Teclado e mouse', controle: 'Controle', toque: 'Toque' };

/** Gamepad button (standard mapping) of each action, the inverse of GAMEPAD_BUTTONS. */
export const PAD_BUTTON_OF: Partial<Record<ActionId, number>> = Object.fromEntries(
  Object.entries(GAMEPAD_BUTTONS).map(([i, a]) => [a as ActionId, Number(i)]),
) as Partial<Record<ActionId, number>>;

/** Actions with no button of their own on the pad: how to reach them there. */
const PAD_OTHER: Partial<Record<ActionId, string>> = {
  frente: 'Analógico esq.',
  tras: 'Analógico esq.',
  esquerda: 'Analógico esq.',
  direita: 'Analógico esq.',
  correr: 'L3',
  equipamento: 'Start › Equipamento',
  habilidades: 'Start › Habilidades',
  arvore: 'Start › Genealogia',
  diario: 'Start › Diário',
  codex: 'Start › Diário',
  receitas: 'Start › Receitas',
  lore: 'Start › Lore',
  companheiro: 'Start › Companheiro',
  foto: 'Start › Modo foto',
  emote: 'Start › Emotes',
  sandbox: 'Start › Sandbox',
};

/**
 * Fase 32: sem botão livre no controle, os dois golpes novos dividem um botão e valem pelo contexto.
 * A barra mostra o botão colorido; a regra vai na nota (tela Controles e avisos).
 */
const PAD_CONTEXTO: Partial<Record<ActionId, { pad: number; nota: string }>> = {
  golpePesado: { pad: 3, nota: 'sem nada para interagir' },
  aparar: { pad: 1, nota: 'parado, sem direção' },
};

/** How each action is done on a touch screen. */
export const TOUCH_HOW: Record<ActionId, string> = {
  frente: 'Polegar esquerdo',
  tras: 'Polegar esquerdo',
  esquerda: 'Polegar esquerdo',
  direita: 'Polegar esquerdo',
  correr: 'Botão Correr',
  pular: 'Botão Pular',
  voar: 'Segure Pular no ar',
  atacar: '💥',
  golpePesado: '🔨',
  magia1: 'Ativa 1 (✦)',
  magia2: 'Ativa 2 (✦)',
  habilidade1: 'Ativa 3 (✦)',
  habilidade2: 'Ativa 4 (✦)',
  esquivar: '💨',
  aparar: '🛡',
  travarAlvo: 'Toque no selvagem',
  descansar: '💤',
  interagir: 'Botão de ação',
  comer: '🎒 › Comer',
  beber: '🎒 › Beber',
  bolsa: '🎒',
  equipamento: '⏸ › Equipamento',
  habilidades: '⏸ › Habilidades',
  arvore: '⏸ › Genealogia',
  mapa: '⏸ › Mapa',
  diario: '⏸ › Diário',
  codex: '⏸ › Diário',
  receitas: '⏸ › Receitas',
  lore: '⏸ › Lore',
  companheiro: '⏸ › Companheiro',
  foto: '⏸ › Modo foto',
  emote: '😀',
  sandbox: '⏸ › Sandbox',
  pausar: '⏸',
};

/** One prompt: the text to show and how to draw it. `pad` is the gamepad button index. */
export interface Prompt {
  text: string;
  kind: 'key' | 'pad' | 'touch' | 'route';
  pad?: number;
  /** Quando o botão é dividido com outra ação: em que situação ele faz esta. */
  nota?: string;
}

/** The prompt for an action on a device: "E", the pad's "Y", or the touch button. */
export function promptFor(device: InputDevice, bindings: Bindings, action: ActionId): Prompt {
  if (device === 'controle') {
    const b = PAD_BUTTON_OF[action];
    if (b !== undefined) return { text: GAMEPAD_LABEL[b] ?? `B${b}`, kind: 'pad', pad: b };
    const ctx = PAD_CONTEXTO[action];
    if (ctx) return { text: GAMEPAD_LABEL[ctx.pad], kind: 'pad', pad: ctx.pad, nota: ctx.nota };
    return { text: PAD_OTHER[action] ?? 'Start', kind: 'route' };
  }
  if (device === 'toque') return { text: TOUCH_HOW[action], kind: 'touch' };
  return { text: keyName(bindings[action][0] ?? '?'), kind: 'key' };
}

/** Plain text of a prompt, for toasts: "R", "botão B", "💤". */
export function promptText(device: InputDevice, bindings: Bindings, action: ActionId): string {
  const p = promptFor(device, bindings, action);
  if (p.kind !== 'pad') return p.text;
  return p.nota ? `botão ${p.text} (${p.nota})` : `botão ${p.text}`;
}

/** Device of a DOM event, or null when it says nothing (synthetic clicks). */
export function deviceOfPointer(pointerType: string): InputDevice | null {
  if (pointerType === 'touch' || pointerType === 'pen') return 'toque';
  if (pointerType === 'mouse') return 'teclado';
  return null;
}
