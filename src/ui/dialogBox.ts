import { el, Screen } from './dom';

export interface DialogOption {
  label: string;
  action: string;
  primary?: boolean;
}

/** Bottom dialog box: speaker, one line of text and options. */
export class DialogBox extends Screen {
  private readonly speaker: HTMLElement;
  private readonly role: HTMLElement;
  private readonly text: HTMLElement;
  private readonly options: HTMLElement;
  private onPick: (action: string) => void = () => undefined;

  constructor() {
    const speaker = el('span', { class: 'dialog-speaker' });
    const role = el('span', { class: 'dialog-role' });
    const text = el('p', { class: 'dialog-text' });
    const options = el('div', { class: 'dialog-options' });
    super(
      'dialog-screen',
      el('div', { class: 'dialog-box', role: 'dialog', 'aria-live': 'polite' }, el('div', { class: 'dialog-head' }, speaker, role), text, options),
    );
    this.speaker = speaker;
    this.role = role;
    this.text = text;
    this.options = options;
  }

  open(speaker: string, role: string, text: string, options: DialogOption[], onPick: (action: string) => void): void {
    this.speaker.textContent = speaker;
    this.role.textContent = role;
    this.text.textContent = text;
    this.onPick = onPick;
    this.options.replaceChildren(
      ...options.map((o, i) =>
        el(
          'button',
          {
            class: `btn ${o.primary ? 'btn-primary' : ''}`,
            type: 'button',
            'data-dialog': o.action,
            onclick: () => this.onPick(o.action),
          },
          `${i + 1}. ${o.label}`,
        ),
      ),
    );
    this.show();
  }

  /** Keyboard shortcut: 1..9 picks an option. */
  pickByIndex(i: number): boolean {
    const btn = this.options.querySelectorAll('button')[i];
    if (!btn) return false;
    btn.click();
    return true;
  }
}
