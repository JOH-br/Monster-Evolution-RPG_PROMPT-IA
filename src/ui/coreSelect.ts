import { CORE_IDS, CORES, type CoreId } from '../data/cores';
import { LINEAGE_IDS, LINEAGES } from '../data/lineages';
import { el, Screen } from './dom';

import { t, L } from '../i18n';
export interface CoreSelectActions {
  onPick: (core: CoreId) => void;
  onBack: () => void;
}

/** Three cores to choose from. The card shows the leaning, never the numbers. */
export class CoreSelectScreen extends Screen {
  constructor(actions: CoreSelectActions) {
    const cards = CORE_IDS.map((id) => {
      const core = CORES[id];
      const leaning = LINEAGE_IDS.filter((l) => core.lineageWeights[l] >= 0.4).map((l) => LINEAGES[l].name);
      const [c1, c2, c3] = core.colors;
      return el(
        'button',
        { class: 'core-card', type: 'button', 'data-core': id, onclick: () => actions.onPick(id) },
        el('span', {
          class: 'core-orb',
          style: `--c1:${c1};--c2:${c2};--c3:${c3}`,
          'aria-hidden': 'true',
        }),
        el('span', { class: 'core-name' }, core.name),
        el('span', { class: 'core-flavor' }, core.flavor),
        el('span', { class: 'core-leaning' }, t('interface.coreSelect.fixo.tende', { lista: leaning.join(' · ') })),
      );
    });
    super(
      'core-screen',
      el(
        'div',
        { class: 'core-wrap' },
        el('h2', { class: 'screen-title' }, L('interface.coreSelect.fixo.escolha_nucleo')),
        el('p', { class: 'screen-sub' }, L('interface.coreSelect.fixo.nucleo_nao_decide_quem')),
        el('div', { class: 'core-grid' }, ...cards),
        el(
          'button',
          { class: 'btn btn-ghost', type: 'button', 'data-action': 'voltar', onclick: () => actions.onBack() },
          L('interface.coreSelect.fixo.voltar'),
        ),
      ),
    );
  }
}
