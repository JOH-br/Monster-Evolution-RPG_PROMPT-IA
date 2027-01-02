import type { Prompt } from '../input/prompts';
import { el } from './dom';
import { keyChip } from './keyChip';

import { L } from '../i18n';
export interface ActionSlot {
  /** Action sent to the game when pressed. */
  action: string;
  /** Key cap, pad button or touch hint (phase 20: follows the last device used). */
  key: Prompt;
  icon: string;
  label: string;
  /** Energy cost, shown under the icon. */
  cost?: number;
}

export interface SlotState {
  /** 0 = ready, 1 = just used. */
  cooldown: number;
  /** Not enough energy, nothing to eat, etc. */
  disabled?: boolean;
  active?: boolean;
}

interface SlotView {
  btn: HTMLButtonElement;
  icon: HTMLElement;
  label: HTMLElement;
  cost: HTMLElement;
  slot: ActionSlot;
}

/** Desktop action bar: attack, two spells, rest, eat, drink, interact. Clickable, with cooldown sweep. */
export class ActionBar {
  readonly root = el('div', { class: 'action-bar hidden', role: 'toolbar', 'aria-label': L('interface.actionBar.root.acoes') });
  private views: SlotView[] = [];

  constructor(private readonly onAction: (action: string) => void) {}

  setSlots(slots: ActionSlot[]): void {
    const same =
      slots.length === this.views.length &&
      slots.every(
        (s, i) =>
          s.action === this.views[i].slot.action &&
          s.icon === this.views[i].slot.icon &&
          s.label === this.views[i].slot.label &&
          s.key.text === this.views[i].slot.key.text,
      );
    if (same) return;
    this.views = slots.map((slot) => {
      const icon = el('span', { class: 'ab-icon' }, slot.icon);
      const label = el('span', { class: 'ab-label' }, slot.label);
      const cost = el('span', { class: 'ab-cost' }, slot.cost ? `${slot.cost}` : '');
      const btn = el(
        'button',
        {
          class: 'ab-slot',
          type: 'button',
          title: `${slot.label} (${slot.key.text})`,
          'data-slot-action': slot.action,
          onclick: (e) => {
            (e.currentTarget as HTMLElement).blur();
            this.onAction(slot.action);
          },
        },
        el('span', { class: 'ab-key' }, keyChip(slot.key)),
        icon,
        cost,
        label,
      );
      return { btn, icon, label, cost, slot };
    });
    this.root.replaceChildren(...this.views.map((v) => v.btn));
  }

  update(states: Record<string, SlotState>): void {
    for (const v of this.views) {
      const st = states[v.slot.action];
      if (!st) continue;
      v.btn.style.setProperty('--cd', st.cooldown.toFixed(3));
      v.btn.classList.toggle('cooling', st.cooldown > 0);
      v.btn.classList.toggle('disabled', !!st.disabled);
      v.btn.classList.toggle('active', !!st.active);
    }
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }
}
