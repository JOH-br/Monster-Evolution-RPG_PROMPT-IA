import { el, Screen } from './dom';

export interface PauseActions {
  onResume: () => void;
  onSettings: () => void;
  onTree: () => void;
  onQuit: () => void;
}

export class PauseMenu extends Screen {
  constructor(actions: PauseActions, touch: boolean) {
    const help = touch
      ? ['Polegar esquerdo: mover', 'Arraste à direita: câmera', '💥 atacar · ícones: magias · 💤 descansar', '🎒 bolsa · o jogo salva sozinho']
      : [
          'WASD / setas: mover · Shift: correr · Espaço: pular',
          'Mouse: câmera · roda: zoom',
          '1 ou clique: Investida · 2 e 3: magias · R: descansar',
          'E: falar/colher · I: bolsa · F/G: comer/beber · T: árvore',
          'Esc: pausar · o jogo salva sozinho',
        ];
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
          el('button', { class: 'btn', type: 'button', 'data-action': 'arvore', onclick: () => actions.onTree() }, 'Árvore de evolução'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'configuracoes', onclick: () => actions.onSettings() }, 'Configurações'),
          el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'sair', onclick: () => actions.onQuit() }, 'Salvar e sair'),
        ),
        el('ul', { class: 'controls-help' }, ...help.map((h) => el('li', {}, h))),
      ),
    );
  }
}
