import { el, Screen } from './dom';

export interface TitleActions {
  onNewGame: () => void;
  onContinue: () => void;
  onSettings: () => void;
  onSlots: () => void;
  onSandbox: () => void;
  /** LAN (phase 14): take a monster into someone's room on the same network. */
  onJoinRoom: () => void;
  /** Phase 20: the controls on every device. */
  onControls: () => void;
}

export const GAME_VERSION = 'v3.0';

export class TitleScreen extends Screen {
  private readonly continueBtn: HTMLButtonElement;
  private readonly continueInfo: HTMLElement;
  private readonly menu: HTMLElement;
  private readonly confirm: HTMLElement;

  constructor(actions: TitleActions) {
    const continueInfo = el('small', { class: 'continue-info' });
    const continueBtn = el(
      'button',
      { class: 'btn btn-continue', type: 'button', 'data-action': 'continuar', onclick: () => actions.onContinue() },
      'Continuar',
      continueInfo,
    );
    const confirm = el('div', { class: 'title-confirm hidden', role: 'alertdialog' });
    super(
      'title-screen',
      el(
        'div',
        { class: 'title-card' },
        el('p', { class: 'title-kicker' }, 'RPG de mundo aberto'),
        el('h1', { class: 'title-logo' }, el('span', {}, 'Monster'), el('span', {}, 'Evolution')),
        el('p', { class: 'title-tagline' }, 'Você é o monstro. Como você vive decide no que você se torna.'),
        confirm,
        el(
          'nav',
          { class: 'title-menu' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'novo-jogo', onclick: () => actions.onNewGame() }, 'Novo Jogo'),
          continueBtn,
          el('button', { class: 'btn', type: 'button', 'data-action': 'slots', onclick: () => actions.onSlots() }, 'Slots de save'),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'sandbox', onclick: () => actions.onSandbox() },
            'Sandbox',
            el('small', { class: 'continue-info' }, 'Teste tudo sem mexer no seu save'),
          ),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'galeria', onclick: () => window.location.assign('gallery.html') },
            'Galeria de modelos',
            el('small', { class: 'continue-info' }, 'Antes e depois da nova arte'),
          ),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'entrar-sala', onclick: () => actions.onJoinRoom() },
            'Entrar numa sala',
            el('small', { class: 'continue-info' }, 'Rede local, experimental'),
          ),
          el('button', { class: 'btn', type: 'button', 'data-action': 'controles', onclick: () => actions.onControls() }, 'Controles'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'configuracoes', onclick: () => actions.onSettings() }, 'Configurações'),
        ),
      ),
      el('p', { class: 'title-version' }, GAME_VERSION),
    );
    this.continueBtn = continueBtn;
    this.continueInfo = continueInfo;
    this.menu = this.root.querySelector('.title-menu') as HTMLElement;
    this.confirm = confirm;
  }

  /** Shows who is saved on the Continue button, or disables it. */
  setContinue(summary: { name: string; level: number; species: string } | null): void {
    this.continueBtn.disabled = !summary;
    this.continueBtn.title = summary ? '' : 'Nenhum jogo salvo ainda';
    this.continueInfo.textContent = summary ? `${summary.name}${summary.name !== summary.species ? ` (${summary.species})` : ''} · Nv ${summary.level}` : '';
  }

  setCanContinue(can: boolean): void {
    if (!can) this.setContinue(null);
  }

  /** Asks before something destructive (a new game over a save). */
  ask(text: string, yes: string, onYes: () => void): void {
    this.confirm.replaceChildren(
      el('p', {}, text),
      el(
        'div',
        { class: 'title-confirm-actions' },
        el('button', { class: 'btn', type: 'button', 'data-action': 'cancelar', onclick: () => this.closeAsk() }, 'Cancelar'),
        el(
          'button',
          {
            class: 'btn btn-danger',
            type: 'button',
            'data-action': 'confirmar',
            onclick: () => {
              this.closeAsk();
              onYes();
            },
          },
          yes,
        ),
      ),
    );
    this.menu.classList.add('hidden');
    this.confirm.classList.remove('hidden');
    (this.confirm.querySelector('[data-action=cancelar]') as HTMLElement).focus();
  }

  closeAsk(): void {
    this.confirm.classList.add('hidden');
    this.menu.classList.remove('hidden');
  }

  override show(): void {
    this.closeAsk();
    super.show();
  }
}
