import { el, Screen } from './dom';

import { t, L } from '../i18n';
export interface PauseActions {
  onResume: () => void;
  onSettings: () => void;
  onTree: () => void;
  onSkills: () => void;
  onEquip: () => void;
  onJournal: () => void;
  onAchievements: () => void;
  onMap: () => void;
  onPhoto: () => void;
  onNgPlus: () => void;
  onCoop: () => void;
  onQuit: () => void;
  onSandbox: () => void;
  /** Phase 20. */
  onControls: () => void;
  onEmotes: () => void;
}

export class PauseMenu extends Screen {
  private readonly sandboxBtn: HTMLButtonElement;
  private readonly quitBtn: HTMLButtonElement;
  private readonly ownOnly: HTMLElement[];

  constructor(actions: PauseActions) {
    const sandboxBtn = el(
      'button',
      { class: 'btn hidden', type: 'button', 'data-action': 'abrir-sandbox', onclick: () => actions.onSandbox() },
      L('interface.pauseMenu.fixo.painel_sandbox_f1'),
    );
    super(
      'pause-screen',
      el(
        'div',
        { class: 'panel panel-narrow', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pause-title' },
        el('h2', { id: 'pause-title' }, L('interface.pauseMenu.fixo.pausado')),
        el(
          'nav',
          { class: 'menu-col' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'retomar', onclick: () => actions.onResume() },
            L('interface.pauseMenu.fixo.retomar'),
          ),
          sandboxBtn,
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'habilidades', onclick: () => actions.onSkills() },
            L('interface.pauseMenu.fixo.habilidades'),
          ),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'equipamento', onclick: () => actions.onEquip() },
            L('interface.pauseMenu.fixo.equipamento'),
          ),
          el('button', { class: 'btn', type: 'button', 'data-action': 'diario', onclick: () => actions.onJournal() }, L('interface.pauseMenu.fixo.diario')),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'conquistas', onclick: () => actions.onAchievements() },
            L('interface.pauseMenu.fixo.conquistas'),
          ),
          el('button', { class: 'btn', type: 'button', 'data-action': 'mapa', onclick: () => actions.onMap() }, L('interface.pauseMenu.fixo.mapa')),
          el('button', { class: 'btn', type: 'button', 'data-action': 'coop', onclick: () => actions.onCoop() }, L('interface.pauseMenu.fixo.co_op_local')),
          el('button', { class: 'btn', type: 'button', 'data-action': 'arvore', onclick: () => actions.onTree() }, L('interface.pauseMenu.fixo.genealogia')),
          el('button', { class: 'btn', type: 'button', 'data-action': 'foto', onclick: () => actions.onPhoto() }, L('interface.pauseMenu.fixo.modo_foto')),
          el('button', { class: 'btn', type: 'button', 'data-action': 'emotes', onclick: () => actions.onEmotes() }, L('interface.pauseMenu.fixo.emotes')),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'controles', onclick: () => actions.onControls() },
            L('interface.pauseMenu.fixo.controles'),
          ),
          el(
            'button',
            { class: 'btn btn-primary hidden', type: 'button', 'data-action': 'novo-jogo-mais', onclick: () => actions.onNgPlus() },
            L('interface.pauseMenu.fixo.novo_jogo'),
          ),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'configuracoes', onclick: () => actions.onSettings() },
            L('interface.pauseMenu.fixo.configuracoes'),
          ),
          el(
            'button',
            { class: 'btn btn-ghost', type: 'button', 'data-action': 'sair', onclick: () => actions.onQuit() },
            L('interface.pauseMenu.fixo.salvar_sair'),
          ),
          el('p', { class: 'muted net-note hidden' }, L('interface.pauseMenu.fixo.sala_outra_pessoa_jogo')),
        ),
        el('p', { class: 'muted pause-note' }, L('interface.pauseMenu.fixo.jogo_salva_sozinho_todos')),
      ),
    );
    this.sandboxBtn = sandboxBtn;
    this.quitBtn = this.root.querySelector<HTMLButtonElement>('[data-action=sair]')!;
    this.ownOnly = ['habilidades', 'equipamento', 'diario', 'conquistas', 'mapa', 'coop', 'arvore'].map((a) =>
      this.root.querySelector<HTMLElement>(`[data-action=${a}]`)!,
    );
  }

  /** LAN remote (phase 14): only resume, settings and leaving the room. */
  /** Shown once every boss is beaten (phase 15). */
  setNgPlus(on: boolean): void {
    this.root.querySelector('[data-action=novo-jogo-mais]')?.classList.toggle('hidden', !on);
  }

  setRemote(on: boolean): void {
    for (const b of this.ownOnly) b.classList.toggle('hidden', on);
    this.root.querySelector('.net-note')?.classList.toggle('hidden', !on);
    this.quitBtn.textContent = on ? t('interface.pauseMenu.setRemote.sair_sala') : t('interface.pauseMenu.setRemote.salvar_sair');
  }

  setSandbox(on: boolean): void {
    this.sandboxBtn.classList.toggle('hidden', !on);
  }
}
