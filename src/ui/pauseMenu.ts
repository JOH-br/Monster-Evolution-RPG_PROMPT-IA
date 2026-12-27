import { el, Screen } from './dom';

export interface PauseActions {
  onResume: () => void;
  onSettings: () => void;
  onQuit: () => void;
}

export class PauseMenu extends Screen {
  constructor(actions: PauseActions, touch: boolean) {
    const help = touch
      ? ['Polegar esquerdo: mover', 'Arraste à direita: câmera', 'Pular e Correr: botões à direita']
      : ['WASD / setas: mover', 'Mouse: câmera · roda: zoom', 'Shift: correr · Espaço: pular', 'Esc: pausar'];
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
          el('button', { class: 'btn', type: 'button', 'data-action': 'configuracoes', onclick: () => actions.onSettings() }, 'Configurações'),
          el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'sair', onclick: () => actions.onQuit() }, 'Sair para o título'),
        ),
        el('ul', { class: 'controls-help' }, ...help.map((h) => el('li', {}, h))),
      ),
    );
  }
}
