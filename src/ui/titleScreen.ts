import { el, Screen } from './dom';

export interface TitleActions {
  onNewGame: () => void;
  onContinue: () => void;
  onSettings: () => void;
}

export const GAME_VERSION = 'v0.4 · Fase 4';

export class TitleScreen extends Screen {
  private readonly continueBtn: HTMLButtonElement;

  constructor(actions: TitleActions) {
    const continueBtn = el(
      'button',
      { class: 'btn', type: 'button', 'data-action': 'continuar', onclick: () => actions.onContinue() },
      'Continuar',
    );
    super(
      'title-screen',
      el(
        'div',
        { class: 'title-card' },
        el('p', { class: 'title-kicker' }, 'RPG de mundo aberto'),
        el('h1', { class: 'title-logo' }, el('span', {}, 'Monster'), el('span', {}, 'Evolution')),
        el('p', { class: 'title-tagline' }, 'Você é o monstro. Como você vive decide no que você se torna.'),
        el(
          'nav',
          { class: 'title-menu' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'novo-jogo', onclick: () => actions.onNewGame() }, 'Novo Jogo'),
          continueBtn,
          el('button', { class: 'btn', type: 'button', 'data-action': 'configuracoes', onclick: () => actions.onSettings() }, 'Configurações'),
        ),
      ),
      el('p', { class: 'title-version' }, GAME_VERSION),
    );
    this.continueBtn = continueBtn;
  }

  setCanContinue(can: boolean): void {
    this.continueBtn.disabled = !can;
    this.continueBtn.title = can ? '' : 'Nenhum jogo salvo ainda';
  }
}
