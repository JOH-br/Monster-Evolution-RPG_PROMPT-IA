import { el } from './dom';

export type ToastKind = 'info' | 'good' | 'warn' | 'bad';

/** Short messages that stack at the top centre and fade out. Repeats of the same text are dropped. */
export class Toasts {
  readonly root = el('div', { class: 'toasts', 'aria-live': 'polite' });
  private readonly recent = new Map<string, number>();

  show(text: string, kind: ToastKind = 'info', ms = 3200): void {
    const now = performance.now();
    const last = this.recent.get(text);
    if (last !== undefined && now - last < 8000) return;
    this.recent.set(text, now);
    const node = el('div', { class: `toast toast-${kind}` }, text);
    this.root.append(node);
    while (this.root.children.length > 3) this.root.firstElementChild?.remove();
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
