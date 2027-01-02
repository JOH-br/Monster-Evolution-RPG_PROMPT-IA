import { el, Screen } from './dom';

import { L } from '../i18n';
/** One block of controls in the sandbox panel. */
export interface SandboxSection {
  title: string;
  rows: HTMLElement[];
}

/** Number field with a label: applies on change (Enter or leaving the field). */
export function sbNumber(label: string, id: string, value: number, min: number, max: number, onSet: (v: number) => void, step = 1): HTMLElement {
  const input = el('input', { id: `sb-${id}`, type: 'number', min, max, step, value: String(Math.round(value * 100) / 100), 'data-sb': id });
  input.addEventListener('change', () => {
    const v = Number(input.value);
    if (Number.isFinite(v)) onSet(Math.min(max, Math.max(min, v)));
  });
  return el('label', { class: 'sb-field', for: `sb-${id}` }, el('span', {}, label), input);
}

/** Range with the current value next to it: applies while dragging. */
export function sbRange(
  label: string,
  id: string,
  value: number,
  min: number,
  max: number,
  step: number,
  format: (v: number) => string,
  onSet: (v: number) => void,
): HTMLElement {
  const out = el('output', {}, format(value));
  const input = el('input', { id: `sb-${id}`, type: 'range', min, max, step, value: String(value), 'data-sb': id });
  input.addEventListener('input', () => {
    const v = Number(input.value);
    out.textContent = format(v);
    onSet(v);
  });
  return el('label', { class: 'sb-field sb-range', for: `sb-${id}` }, el('span', {}, label), input, out);
}

export function sbToggle(label: string, id: string, checked: boolean, onSet: (v: boolean) => void): HTMLElement {
  const input = el('input', { id: `sb-${id}`, type: 'checkbox', checked, 'data-sb': id });
  input.addEventListener('change', () => onSet(input.checked));
  return el('label', { class: 'sb-field sb-toggle', for: `sb-${id}` }, input, el('span', {}, label));
}

export function sbButton(label: string, id: string, onClick: () => void, primary = false): HTMLButtonElement {
  return el('button', { class: `btn btn-small ${primary ? 'btn-primary' : ''}`, type: 'button', 'data-sb': id, onclick: () => onClick() }, label);
}

/** A select plus a quantity and a button (give item, spawn monster...). */
export function sbPicker(
  id: string,
  options: Array<{ value: string; label: string }>,
  qtyLabel: string,
  qty: number,
  maxQty: number,
  action: string,
  onGo: (value: string, qty: number) => void,
): HTMLElement {
  const select = el('select', { 'data-sb': `${id}-select`, 'aria-label': id }, ...options.map((o) => el('option', { value: o.value }, o.label)));
  const n = el('input', { type: 'number', min: 1, max: maxQty, value: String(qty), 'data-sb': `${id}-qty`, 'aria-label': qtyLabel });
  return el(
    'div',
    { class: 'sb-picker' },
    select,
    el('label', { class: 'sb-qty' }, el('span', {}, qtyLabel), n),
    sbButton(action, id, () => onGo(select.value, Math.max(1, Math.min(maxQty, Math.round(Number(n.value) || 1))))),
  );
}

export function sbRow(...children: HTMLElement[]): HTMLElement {
  return el('div', { class: 'sb-row' }, ...children);
}

/**
 * Sandbox panel (F1): every knob to put the monster and the world in any state, so problems can be found fast.
 * The game builds the sections; later phases just add more of them.
 */
export class SandboxPanel extends Screen {
  private readonly body: HTMLElement;
  private readonly log: HTMLElement;

  constructor(
    private readonly sections: () => SandboxSection[],
    onClose: () => void,
  ) {
    const body = el('div', { class: 'sb-body' });
    const log = el('p', { class: 'sb-log', 'aria-live': 'polite' });
    super(
      'sandbox-screen',
      el(
        'div',
        { class: 'panel panel-wide sb-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sb-title' },
        el(
          'div',
          { class: 'panel-head' },
          el('h2', { id: 'sb-title' }, L('interface.sandboxPanel.fixo.sandbox')),
          el('span', { class: 'tag sb-tag' }, L('interface.sandboxPanel.fixo.save_separado_nada_aqui')),
        ),
        log,
        body,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-sandbox', onclick: () => onClose() },
            L('interface.sandboxPanel.fixo.voltar_ao_jogo'),
          ),
        ),
      ),
    );
    this.body = body;
    this.log = log;
  }

  override show(): void {
    this.render();
    super.show();
  }

  /** Feedback line at the top ("Nível 15 aplicado"). */
  note(text: string): void {
    this.log.textContent = text;
  }

  render(): void {
    this.body.replaceChildren(...this.sections().map((s) => el('section', { class: 'sb-section' }, el('h3', {}, s.title), ...s.rows)));
  }
}
