import { ELEMENTS } from '../data/elements';
import { LINEAGE_IDS, LINEAGES } from '../data/lineages';
import { treeOfLineage, type SpeciesDef } from '../data/species';
import { careScore, FORM_LABEL, STAGE_LEVEL, tendency } from '../systems/evolution';
import { SPECIES } from '../data/species';
import { affinityRadar, statsRadar } from './monsterCharts';
import { speciesOf } from '../systems/monster';
import type { Session } from '../systems/session';
import { el, Screen } from './dom';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** Evolution tree: every lineage, the forms found so far, hints for the rest and the monster's tendencies. */
export class TreeScreen extends Screen {
  private readonly body: HTMLElement;
  private readonly status: HTMLElement;

  constructor(
    private readonly get: () => Session,
    private readonly hint: (sp: SpeciesDef) => string,
    onClose: () => void,
  ) {
    const body = el('div', { class: 'tree-grid' });
    const status = el('div', { class: 'tree-status' });
    super(
      'tree-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tree-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'tree-title' }, 'Árvore de evolução')),
        status,
        body,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-arvore', onclick: () => onClose() }, 'Fechar'),
        ),
      ),
    );
    this.body = body;
    this.status = status;
  }

  override show(): void {
    this.render();
    super.show();
  }

  /** Where the monster is heading: the path it would take if it evolved now. */
  private tendencyCard(s: Session, care: number): HTMLElement {
    const m = s.monster;
    const plan = tendency(m);
    const known = new Set(s.codex);
    const careWord = care >= 0.6 ? 'bom' : care >= 0.45 ? 'irregular' : 'ruim';
    const pct = Math.round(care * 100);
    const children: Array<HTMLElement | string> = [el('h3', { class: 'mini-title' }, 'Tendência agora')];
    if (!plan) {
      children.push(el('p', {}, 'Forma final: não evolui mais.'));
    } else {
      const to = SPECIES[plan.to];
      const form = to.form ? FORM_LABEL[to.form] : '';
      children.push(
        el('p', { class: 'tend-form' }, el('strong', {}, known.has(to.id) ? to.name : '???'), ` · caminho ${form}`, plan.lineage !== m.lineage ? ` (linhagem ${LINEAGES[plan.lineage].name})` : ''),
        el('ul', { class: 'evo-reasons' }, ...plan.reasons.map((r) => el('li', {}, r))),
      );
    }
    children.push(
      el(
        'div',
        { class: 'care-meter', role: 'meter', 'aria-label': 'Cuidado', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct },
        el('span', { class: 'care-label' }, `Cuidado: ${careWord}`),
        el('span', { class: 'care-track' }, el('span', { class: 'care-fill', style: `width:${pct}%` }), el('span', { class: 'care-mark m45' }), el('span', { class: 'care-mark m60' })),
        el('small', {}, `Desmaios: ${m.care.desmaios} · abaixo da 1ª marca: Sombrio · acima da 2ª e até 1 desmaio: Nobre`),
      ),
    );
    return el('div', { class: 'tend-card' }, ...children);
  }

  render(): void {
    const s = this.get();
    const m = s.monster;
    const sp = speciesOf(m);
    const known = new Set(s.codex);
    const next = sp.stage === 1 ? STAGE_LEVEL[2] : sp.stage === 2 ? STAGE_LEVEL[3] : null;
    const care = careScore(m);
    this.status.replaceChildren(
      el(
        'p',
        {},
        el('strong', {}, `${m.name}`),
        ` · ${sp.name}, estágio ${sp.stage} · linhagem ${LINEAGES[sp.lineage].name}. `,
        next ? `Próxima evolução no nível ${next} (agora ${m.level}).` : 'Forma final.',
      ),
      el(
        'div',
        { class: 'tree-charts' },
        affinityRadar(m),
        statsRadar(s),
        this.tendencyCard(s, care),
      ),
    );
    this.body.replaceChildren(
      ...LINEAGE_IDS.map((l) => {
        const forms = treeOfLineage(l);
        const col = (stage: 1 | 2 | 3) =>
          el(
            'div',
            { class: 'tree-stage' },
            ...forms
              .filter((f) => f.stage === stage)
              .map((f) => {
                const seen = known.has(f.id);
                return el(
                  'div',
                  {
                    class: `tree-node ${seen ? 'seen' : 'unknown'} ${f.id === m.speciesId ? 'current' : ''}`,
                    'data-species': f.id,
                    title: seen ? f.description : this.hint(f),
                  },
                  el('span', { class: 'tree-dot', style: seen ? `background:${hex(f.look.body)};border-color:${hex(f.look.core)}` : '' }),
                  el('span', { class: 'tree-name' }, seen ? f.name : '???'),
                  seen ? null : el('small', {}, this.hint(f)),
                );
              }),
          );
        return el(
          'section',
          { class: `tree-lineage ${l === sp.lineage ? 'mine' : ''}` },
          el('h3', {}, LINEAGES[l].name, el('small', {}, ` ${ELEMENTS[LINEAGES[l].elements[0]].name}`)),
          col(1),
          col(2),
          col(3),
        );
      }),
    );
  }
}
