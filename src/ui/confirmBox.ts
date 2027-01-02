import { el, Screen } from './dom';

import { L } from '../i18n';
/** A yes/no question in the game's own style (native confirm dialogs block the game and look foreign). */
export class ConfirmBox extends Screen {
  private readonly title: HTMLElement;
  private readonly text: HTMLElement;
  private readonly ok: HTMLButtonElement;
  private onOk: () => void = () => {};

  constructor(private readonly onClose: () => void) {
    super('confirm-screen');
    this.title = el('h2', {});
    this.text = el('p', { class: 'confirm-text' });
    this.ok = el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'confirmar', onclick: () => this.onOk() }) as HTMLButtonElement;
    this.root.append(
      el(
        'div',
        { class: 'panel confirm-panel' },
        this.title,
        this.text,
        el(
          'div',
          { class: 'confirm-row' },
          this.ok,
          el('button', { class: 'btn', type: 'button', 'data-action': 'cancelar', onclick: () => this.onClose() }, L('interface.confirmBox.fixo.cancelar')),
        ),
      ),
    );
  }

  ask(title: string, text: string, okLabel: string, onOk: () => void): void {
    this.title.textContent = title;
    this.text.textContent = text;
    this.ok.textContent = okLabel;
    this.onOk = onOk;
  }
}
