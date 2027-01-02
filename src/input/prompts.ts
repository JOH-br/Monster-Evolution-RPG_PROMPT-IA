import { GAMEPAD_BUTTONS, GAMEPAD_LABEL, keyName, type ActionId, type Bindings } from './bindings';

import { t, L, ativarTextos } from '../i18n';
/** What the player last touched: prompts follow it (phase 20). */
export type InputDevice = 'teclado' | 'controle' | 'toque';
export const INPUT_DEVICES: readonly InputDevice[] = ['teclado', 'controle', 'toque'];
export const DEVICE_LABEL: Record<InputDevice, string> = {
  teclado: L('sistemas.prompts.deviceLabel.teclado'),
  controle: L('sistemas.prompts.deviceLabel.controle'),
  toque: L('sistemas.prompts.deviceLabel.toque'),
};

/** Gamepad button (standard mapping) of each action, the inverse of GAMEPAD_BUTTONS. */
export const PAD_BUTTON_OF: Partial<Record<ActionId, number>> = Object.fromEntries(
  Object.entries(GAMEPAD_BUTTONS).map(([i, a]) => [a as ActionId, Number(i)]),
) as Partial<Record<ActionId, number>>;

/** Actions with no button of their own on the pad: how to reach them there. */
const PAD_OTHER: Partial<Record<ActionId, string>> = {
  frente: L('sistemas.prompts.padOther.frente'),
  tras: L('sistemas.prompts.padOther.tras'),
  esquerda: L('sistemas.prompts.padOther.esquerda'),
  direita: L('sistemas.prompts.padOther.direita'),
  correr: 'L3',
  equipamento: L('sistemas.prompts.padOther.equipamento'),
  habilidades: L('sistemas.prompts.padOther.habilidades'),
  arvore: L('sistemas.prompts.padOther.arvore'),
  diario: L('sistemas.prompts.padOther.diario'),
  codex: L('sistemas.prompts.padOther.codex'),
  receitas: L('sistemas.prompts.padOther.receitas'),
  lore: L('sistemas.prompts.padOther.lore'),
  companheiro: L('sistemas.prompts.padOther.companheiro'),
  foto: L('sistemas.prompts.padOther.foto'),
  emote: L('sistemas.prompts.padOther.emote'),
  sandbox: L('sistemas.prompts.padOther.sandbox'),
};

/**
 * Fase 32: sem botão livre no controle, os dois golpes novos dividem um botão e valem pelo contexto.
 * A barra mostra o botão colorido; a regra vai na nota (tela Controles e avisos).
 */
const PAD_CONTEXTO: Partial<Record<ActionId, { pad: number; nota: string }>> = {
  golpePesado: { pad: 3, nota: L('sistemas.prompts.padContexto.golpePesado') },
  aparar: { pad: 1, nota: L('sistemas.prompts.padContexto.aparar') },
};

/** How each action is done on a touch screen. */
export const TOUCH_HOW: Record<ActionId, string> = {
  frente: L('sistemas.prompts.touchHow.frente'),
  tras: L('sistemas.prompts.touchHow.tras'),
  esquerda: L('sistemas.prompts.touchHow.esquerda'),
  direita: L('sistemas.prompts.touchHow.direita'),
  correr: L('sistemas.prompts.touchHow.correr'),
  pular: L('sistemas.prompts.touchHow.pular'),
  voar: L('sistemas.prompts.touchHow.voar'),
  atacar: '💥',
  golpePesado: '🔨',
  magia1: L('sistemas.prompts.touchHow.magia1'),
  magia2: L('sistemas.prompts.touchHow.magia2'),
  habilidade1: L('sistemas.prompts.touchHow.habilidade1'),
  habilidade2: L('sistemas.prompts.touchHow.habilidade2'),
  esquivar: '💨',
  aparar: '🛡',
  travarAlvo: L('sistemas.prompts.touchHow.travarAlvo'),
  descansar: '💤',
  interagir: L('sistemas.prompts.touchHow.interagir'),
  comer: L('sistemas.prompts.touchHow.comer'),
  beber: L('sistemas.prompts.touchHow.beber'),
  bolsa: '🎒',
  equipamento: L('sistemas.prompts.touchHow.equipamento'),
  habilidades: L('sistemas.prompts.touchHow.habilidades'),
  arvore: L('sistemas.prompts.touchHow.arvore'),
  mapa: L('sistemas.prompts.touchHow.mapa'),
  diario: L('sistemas.prompts.touchHow.diario'),
  codex: L('sistemas.prompts.touchHow.codex'),
  receitas: L('sistemas.prompts.touchHow.receitas'),
  lore: L('sistemas.prompts.touchHow.lore'),
  companheiro: L('sistemas.prompts.touchHow.companheiro'),
  foto: L('sistemas.prompts.touchHow.foto'),
  emote: '😀',
  sandbox: L('sistemas.prompts.touchHow.sandbox'),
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
    return { text: PAD_OTHER[action] ?? t('sistemas.prompts.promptFor.start'), kind: 'route' };
  }
  if (device === 'toque') return { text: TOUCH_HOW[action], kind: 'touch' };
  return { text: keyName(bindings[action][0] ?? '?'), kind: 'key' };
}

/** Plain text of a prompt, for toasts: "R", "botão B", "💤". */
export function promptText(device: InputDevice, bindings: Bindings, action: ActionId): string {
  const p = promptFor(device, bindings, action);
  if (p.kind !== 'pad') return p.text;
  return p.nota ? t('sistemas.prompts.promptText.botaoNota', { text: p.text, nota: p.nota }) : t('sistemas.prompts.promptText.botao', { text: p.text });
}

/** Device of a DOM event, or null when it says nothing (synthetic clicks). */
export function deviceOfPointer(pointerType: string): InputDevice | null {
  if (pointerType === 'touch' || pointerType === 'pen') return 'toque';
  if (pointerType === 'mouse') return 'teclado';
  return null;
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(INPUT_DEVICES, DEVICE_LABEL, PAD_BUTTON_OF, PAD_OTHER, PAD_CONTEXTO, TOUCH_HOW);
