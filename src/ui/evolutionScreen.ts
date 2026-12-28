import { STAT_IDS, STAT_LABEL } from '../data/elements';
import { LINEAGES } from '../data/lineages';
import type { EvolutionResult } from '../systems/evolution';
import { el, Screen } from './dom';

/** The evolution moment: "something is happening" while the model glows, then the result with the reasons. */
export class EvolutionScreen extends Screen {
  private readonly card: HTMLElement;

  constructor(private readonly onDone: () => void) {
    const card = el('div', { class: 'evo-card', role: 'dialog', 'aria-live': 'polite' });
    super('evolution-screen', card);
    this.card = card;
  }

  /** First beat: the monster is changing. */
  begin(name: string): void {
    this.card.replaceChildren(el('p', { class: 'evo-kicker' }, 'O quê?!'), el('h2', { class: 'evo-title' }, `${name} está evoluindo…`));
    this.root.classList.remove('done');
    this.show();
  }

  /** Second beat: what it became and why. */
  reveal(r: EvolutionResult, reasons: string[]): void {
    const lineageChanged = r.from.lineage !== r.to.lineage;
    this.card.replaceChildren(
      el('p', { class: 'evo-kicker' }, `Estágio ${r.to.stage}${lineageChanged ? ` · linhagem ${LINEAGES[r.to.lineage].name}` : ''}`),
      el('h2', { class: 'evo-title' }, `${r.from.name} evoluiu para ${r.to.name}!`),
      el('p', { class: 'evo-desc' }, r.to.description),
      el('h3', { class: 'mini-title' }, 'Por quê'),
      el('ul', { class: 'evo-reasons' }, ...reasons.map((t) => el('li', {}, t))),
      el(
        'div',
        { class: 'evo-gains' },
        ...STAT_IDS.map((k) => el('span', {}, `${STAT_LABEL[k]} `, el('b', {}, `+${r.gains[k]}`))),
      ),
      el(
        'div',
        { class: 'panel-actions' },
        el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'evo-continuar', onclick: () => this.onDone() }, 'Continuar'),
      ),
    );
    this.root.classList.add('done');
    this.show();
  }
}
