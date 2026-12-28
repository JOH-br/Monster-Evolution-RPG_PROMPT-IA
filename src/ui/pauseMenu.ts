import { el, Screen } from './dom';

export interface PauseActions {
  onResume: () => void;
  onSettings: () => void;
  onTree: () => void;
  onSkills: () => void;
  onEquip: () => void;
  onJournal: () => void;
  onMap: () => void;
  onCoop: () => void;
  onQuit: () => void;
  onSandbox: () => void;
}

export class PauseMenu extends Screen {
  private readonly sandboxBtn: HTMLButtonElement;

  constructor(actions: PauseActions, touch: boolean) {
    const help = touch
      ? ['Polegar esquerdo: mover', 'Arraste à direita: câmera', '💥 atacar · ícones: habilidades · 💨 esquivar · 💤 descansar', '🎒 bolsa · o jogo salva sozinho']
      : [
          'WASD / setas: mover · Shift: correr · Espaço: pular',
          'Mouse: câmera · roda: zoom',
          '1 ou clique: Investida · 2 a 5: habilidades · R: descansar',
          'E: falar/colher/treinar/minerar · I: bolsa · U: equipamento · F/G: comer/beber · K: habilidades · T: genealogia',
          'C: esquivar · Q: travar alvo · Esc: pausar · o jogo salva sozinho',
          'Controle: analógicos movem e giram · A pula · X ataca · LB/RB magias · Start pausa',
        ];
    const sandboxBtn = el('button', { class: 'btn hidden', type: 'button', 'data-action': 'abrir-sandbox', onclick: () => actions.onSandbox() }, 'Painel do sandbox (F1)');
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
          el('button', { class: 'btn', type: 'button', 'data-action': 'diario', onclick: () => actions.onJournal() }, 'Diário (J)'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'mapa', onclick: () => actions.onMap() }, 'Mapa (M)'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'coop', onclick: () => actions.onCoop() }, 'Co-op local'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'arvore', onclick: () => actions.onTree() }, 'Genealogia'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'configuracoes', onclick: () => actions.onSettings() }, 'Configurações'),
          el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'sair', onclick: () => actions.onQuit() }, 'Salvar e sair'),
        ),
        el('ul', { class: 'controls-help' }, ...help.map((h) => el('li', {}, h))),
      ),
    );
    this.sandboxBtn = sandboxBtn;
  }

  setSandbox(on: boolean): void {
    this.sandboxBtn.classList.toggle('hidden', !on);
  }
}
