import type { ActionId } from '../input/bindings';
import type { Prompt } from '../input/prompts';
import { tipParts, type Tip } from '../systems/tips';
import type { InputDevice } from '../input/prompts';
import { el } from './dom';
import { keyChip } from './keyChip';

import { t as tr } from '../i18n';
/** A small card that shows one first-time tip at a time (phase 20). */
export class TipBox {
  readonly root = el('div', { class: 'tip-box hidden', role: 'status', 'aria-live': 'polite' });
  private timer = 0;
  private tip: Tip | null = null;

  constructor(private readonly promptOf: (a: ActionId) => Prompt) {}

  get current(): Tip | null {
    return this.tip;
  }

  show(tip: Tip, device: InputDevice): void {
    this.tip = tip;
    this.timer = 9;
    this.render(device);
    this.root.classList.remove('hidden');
  }

  /** Redraws the caps for another device. */
  render(device: InputDevice): void {
    const t = this.tip;
    if (!t) return;
    const body = el('p', {});
    let lastCap = '';
    for (const part of tipParts(t.text(device))) {
      if ('text' in part) {
        body.append(part.text);
        lastCap = '';
        continue;
      }
      const p = this.promptOf(part.action);
      // On a pad the four move keys are one stick: show it once.
      if (p.text === lastCap) continue;
      lastCap = p.text;
      body.append(keyChip(p));
    }
    this.root.replaceChildren(
      el('div', { class: 'tip-head' }, el('span', { class: 'tip-icon' }, '💡'), el('strong', {}, t.title)),
      body,
      el(
        'button',
        {
          class: 'tip-close',
          type: 'button',
          'aria-label': tr('interface.tipBox.render.fechar_dica'),
          'data-action': 'fechar-dica',
          onclick: () => this.close(),
        },
        '✕',
      ),
    );
  }

  close(): void {
    this.tip = null;
    this.root.classList.add('hidden');
  }

  update(dt: number): void {
    if (!this.tip) return;
    this.timer -= dt;
    if (this.timer <= 0) this.close();
  }
}
