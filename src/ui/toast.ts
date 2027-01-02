import { el } from './dom';

import { t } from '../i18n';
export type ToastKind = 'info' | 'good' | 'warn' | 'bad';

/** Short messages that stack at the top centre and fade out. Repeats of the same text are dropped. */
export class Toasts {
  readonly root = el('div', { class: 'toasts', 'aria-live': 'polite' });
  private readonly recent = new Map<string, number>();

  /**
   * `destaque`: um aviso que não pode sumir empurrado pelos outros (vitória sobre um chefe). Fica mais tempo e,
   * quando passa de 3 avisos, sai antes o mais velho que não é destaque.
   */
  show(text: string, kind: ToastKind = 'info', ms = 3200, destaque = false): void {
    const now = performance.now();
    const last = this.recent.get(text);
    if (last !== undefined && now - last < 8000) return;
    this.recent.set(text, now);
    const node = el('div', { class: `toast toast-${kind}${destaque ? t('interface.toast.show.toast_destaque') : ''}` }, text);
    if (destaque) ms = Math.max(ms, 6500);
    this.root.append(node);
    while (this.root.children.length > 3) {
      const velho = [...this.root.children].find((c) => !c.classList.contains('toast-destaque')) ?? this.root.firstElementChild;
      velho?.remove();
    }
    window.setTimeout(() => {
      node.classList.add('leaving');
      window.setTimeout(() => node.remove(), 400);
    }, ms);
  }

  clear(): void {
    this.root.replaceChildren();
    this.recent.clear();
  }
}
