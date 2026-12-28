import { el, Screen } from './dom';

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
      'Painel do sandbox (F1)',
    );
    super(
      'pause-screen',
      el(
        'div',
        { class: 'panel panel-narrow', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pause-title' },
        el('h2', { id: 'pause-title' }, 'Pausado'),
        el(
          'nav',
          { class: 'menu-col' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'retomar', onclick: () => actions.onResume() }, 'Retomar'),
          sandboxBtn,
          el('button', { class: 'btn', type: 'button', 'data-action': 'habilidades', onclick: () => actions.onSkills() }, 'Habilidades'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'equipamento', onclick: () => actions.onEquip() }, 'Equipamento'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'diario', onclick: () => actions.onJournal() }, 'Diário'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'conquistas', onclick: () => actions.onAchievements() }, 'Conquistas'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'mapa', onclick: () => actions.onMap() }, 'Mapa'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'coop', onclick: () => actions.onCoop() }, 'Co-op local'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'arvore', onclick: () => actions.onTree() }, 'Genealogia'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'foto', onclick: () => actions.onPhoto() }, 'Modo foto'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'emotes', onclick: () => actions.onEmotes() }, 'Emotes'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'controles', onclick: () => actions.onControls() }, 'Controles'),
          el('button', { class: 'btn btn-primary hidden', type: 'button', 'data-action': 'novo-jogo-mais', onclick: () => actions.onNgPlus() }, 'Novo Jogo+'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'configuracoes', onclick: () => actions.onSettings() }, 'Configurações'),
          el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'sair', onclick: () => actions.onQuit() }, 'Salvar e sair'),
          el('p', { class: 'muted net-note hidden' }, 'Na sala de outra pessoa o jogo não para: os menus do monstro ficam para quando você jogar o seu save.'),
        ),
        el('p', { class: 'muted pause-note' }, 'O jogo salva sozinho. Todos os comandos estão em Controles.'),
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
    this.quitBtn.textContent = on ? 'Sair da sala' : 'Salvar e sair';
  }

  setSandbox(on: boolean): void {
    this.sandboxBtn.classList.toggle('hidden', !on);
  }
}
