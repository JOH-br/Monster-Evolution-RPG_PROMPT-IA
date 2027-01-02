import { EMOTES, type EmoteId } from '../render/sculpt/sculptCreature';
import { el } from './dom';

import { L } from '../i18n';
/**
 * Emote picker (phase 18): H opens a small bar over the action bar; a click, a tap
 * or keys 1-5 play one. It closes by itself after a few seconds.
 */
export class EmoteBar {
  readonly root = el('div', { class: 'emote-bar hidden', role: 'toolbar', 'aria-label': L('interface.emoteBar.root.emotes') });
  private list: EmoteId[] = [];
  private timer = 0;

  constructor(private readonly onPick: (id: EmoteId) => void) {}

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  /** `keys`: the cap of each of the first five slots on the device in use (empty on touch). */
  toggle(unlocked: EmoteId[], keys: string[] = ['1', '2', '3', '4', '5']): void {
    if (this.open) return this.close();
    this.list = unlocked;
    this.root.replaceChildren(
      ...unlocked.map((id, i) =>
        el(
          'button',
          { class: 'emote-btn', type: 'button', 'data-emote': id, title: EMOTES[id].name, onclick: () => this.pick(i) },
          el('span', { class: 'emote-icon' }, EMOTES[id].icon),
          el('small', {}, keys[i] ? `${keys[i]} · ${EMOTES[id].name}` : EMOTES[id].name),
        ),
      ),
    );
    this.root.classList.remove('hidden');
    this.timer = 6;
  }

  pick(i: number): void {
    const id = this.list[i];
    if (!id) return;
    this.onPick(id);
    this.close();
  }

  close(): void {
    this.root.classList.add('hidden');
  }

  update(dt: number): void {
    if (!this.open) return;
    this.timer -= dt;
    if (this.timer <= 0) this.close();
  }
}
