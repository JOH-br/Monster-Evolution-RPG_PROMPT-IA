import { el, Screen } from './dom';

import { t, L } from '../i18n';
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
      L('interface.titleScreen.fixo.continuar'),
      continueInfo,
    );
    const confirm = el('div', { class: 'title-confirm hidden', role: 'alertdialog' });
    super(
      'title-screen',
      el(
        'div',
        { class: 'title-card' },
        el('p', { class: 'title-kicker' }, L('interface.titleScreen.fixo.rpg_mundo_aberto')),
        el('h1', { class: 'title-logo' }, el('span', {}, L('interface.titleScreen.fixo.monster')), el('span', {}, L('interface.titleScreen.fixo.evolution'))),
        el('p', { class: 'title-tagline' }, L('interface.titleScreen.fixo.voce_monstro_como_voce')),
        confirm,
        el(
          'nav',
          { class: 'title-menu' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'novo-jogo', onclick: () => actions.onNewGame() },
            L('interface.titleScreen.fixo.novo_jogo'),
          ),
          continueBtn,
          el('button', { class: 'btn', type: 'button', 'data-action': 'slots', onclick: () => actions.onSlots() }, L('interface.titleScreen.fixo.slots_save')),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'sandbox', onclick: () => actions.onSandbox() },
            L('interface.titleScreen.fixo.sandbox'),
            el('small', { class: 'continue-info' }, L('interface.titleScreen.fixo.teste_tudo_sem_mexer')),
          ),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'galeria', onclick: () => window.location.assign('gallery.html') },
            L('interface.titleScreen.fixo.galeria_modelos'),
            el('small', { class: 'continue-info' }, L('interface.titleScreen.fixo.antes_depois_nova_arte')),
          ),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'entrar-sala', onclick: () => actions.onJoinRoom() },
            L('interface.titleScreen.fixo.entrar_numa_sala'),
            el('small', { class: 'continue-info' }, L('interface.titleScreen.fixo.rede_local_experimental')),
          ),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'controles', onclick: () => actions.onControls() },
            L('interface.titleScreen.fixo.controles'),
          ),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'configuracoes', onclick: () => actions.onSettings() },
            L('interface.titleScreen.fixo.configuracoes'),
          ),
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
    this.continueBtn.title = summary ? '' : t('interface.titleScreen.setContinue.nenhum_jogo_salvo_ainda');
    this.continueInfo.textContent = summary
      ? t('interface.titleScreen.setContinue.nv', {
          nome: summary.name,
          valor: summary.name !== summary.species ? ` (${summary.species})` : '',
          level: summary.level,
        })
      : '';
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
        el('button', { class: 'btn', type: 'button', 'data-action': 'cancelar', onclick: () => this.closeAsk() }, t('interface.titleScreen.ask.cancelar')),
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
