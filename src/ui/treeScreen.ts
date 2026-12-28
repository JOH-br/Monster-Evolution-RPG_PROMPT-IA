import { BASES, PART_SLOT_LABEL, PART_SLOTS, PARTS } from '../data/body';
import { ELEMENTS } from '../data/elements';
import { LINEAGE_IDS, LINEAGES } from '../data/lineages';
import { SPECIES, treeOfLineage, type SpeciesDef } from '../data/species';
import { careScore } from '../systems/evolution';
import { archetypeName, branchLabel, likelyOffers, MAX_MERGES, MERGE_LEVELS, nextMergeLevel, temperOf, titled } from '../systems/merge';
import { bodyStage, speciesOf } from '../systems/monster';
import type { Session } from '../systems/session';
import { el, Screen } from './dom';
import { affinityRadar, statsRadar } from './monsterCharts';

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const TEMPER_LABEL = { nobre: 'Nobre (bem cuidado)', bravio: 'Bravio (vida dura)', neutro: 'Equilibrado' } as const;

/**
 * Genealogy (T): the merges so far, the body part by part, the radars, the likely offers of the next merge
 * and the archetypes found (the 30 old forms, now names of archetypes).
 */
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
        el('div', { class: 'panel-head' }, el('h2', { id: 'tree-title' }, 'Genealogia')),
        status,
        el('h3', { class: 'mini-title' }, 'Arquétipos descobertos'),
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

  /** Hatching, each merge done, then the merges still ahead. */
  private lineage(s: Session): HTMLElement {
    const m = s.monster;
    const first = SPECIES[s.codex[0]] ?? speciesOf(m);
    const nodes: HTMLElement[] = [
      el(
        'li',
        { class: 'gen-node done' },
        el('small', {}, 'Eclosão · nv 1'),
        el('strong', {}, first.stage === 1 ? first.name : 'Filhote'),
        el('span', {}, BASES[m.base].name),
      ),
    ];
    for (let i = 0; i < MAX_MERGES; i++) {
      const r = m.history[i];
      if (r) {
        const p = PARTS[r.part];
        nodes.push(
          el(
            'li',
            { class: 'gen-node done', 'data-merge': String(i + 1) },
            el('small', {}, `Mesclagem ${i + 1} · nv ${r.level}`),
            el('strong', {}, titled(SPECIES[r.archetype].name, i + 2)),
            el('span', {}, `${PART_SLOT_LABEL[r.slot]}: ${p.name}${r.element ? ` de ${ELEMENTS[r.element].name}` : ''}`),
          ),
        );
      } else if (i < m.merges) {
        nodes.push(
          el(
            'li',
            { class: 'gen-node done' },
            el('small', {}, `Mesclagem ${i + 1}`),
            el('strong', {}, 'Antes da v2'),
            el('span', {}, 'Partes da forma antiga'),
          ),
        );
      } else {
        nodes.push(
          el(
            'li',
            { class: `gen-node ahead ${i === m.merges ? 'next' : ''}` },
            el('small', {}, `Mesclagem ${i + 1}`),
            el('strong', {}, `Nível ${MERGE_LEVELS[i]}`),
            el('span', {}, '?'),
          ),
        );
      }
    }
    return el('ol', { class: 'gen-line', 'aria-label': 'Linha da genealogia' }, ...nodes);
  }

  private partsCard(s: Session): HTMLElement {
    const m = s.monster;
    return el(
      'div',
      { class: 'tend-card' },
      el('h3', { class: 'mini-title' }, 'Corpo'),
      el(
        'ul',
        { class: 'part-list' },
        ...PART_SLOTS.map((slot) => {
          const g = m.parts[slot];
          const p = PARTS[g.id];
          const branch = branchLabel(p.branch);
          return el(
            'li',
            { 'data-part-slot': slot },
            el('span', { class: 'part-slot' }, PART_SLOT_LABEL[slot]),
            el('strong', {}, p.name),
            el('span', { class: 'part-tier', 'aria-label': `Nível de parte ${g.tier}` }, '●'.repeat(g.tier) + '○'.repeat(4 - g.tier)),
            g.element ? el('span', { class: 'tag', style: `--tag:${ELEMENTS[g.element].color}` }, ELEMENTS[g.element].name) : el('span', {}),
            branch ? el('small', {}, `ramo ${branch}`) : el('small', {}),
          );
        }),
      ),
    );
  }

  /** What the next merge will probably offer, and why. */
  private likelyCard(s: Session): HTMLElement {
    const m = s.monster;
    const next = nextMergeLevel(m);
    const care = careScore(m);
    const pct = Math.round(care * 100);
    const children: Array<HTMLElement> = [el('h3', { class: 'mini-title' }, 'Ofertas prováveis')];
    if (next === null) {
      children.push(el('p', {}, 'As 4 mesclagens já foram feitas.'));
    } else {
      children.push(
        el('p', { class: 'muted' }, `Na mesclagem do nível ${next}. Muda com a afinidade, os status, o cuidado e as essências.`),
        el(
          'ol',
          { class: 'likely-list' },
          ...likelyOffers(m, 5).map((o) =>
            el(
              'li',
              { title: o.reasons.join(' ') },
              el('span', {}, `${PART_SLOT_LABEL[o.slot]}: `, el('strong', {}, o.part.name)),
              el('span', { class: 'likely-bar' }, el('span', { style: `width:${Math.round(o.chance * 100)}%` })),
              el('small', {}, `${Math.round(o.chance * 100)}%`),
            ),
          ),
        ),
      );
    }
    children.push(
      el(
        'div',
        { class: 'care-meter', role: 'meter', 'aria-label': 'Cuidado', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct },
        el('span', { class: 'care-label' }, `Temperamento: ${TEMPER_LABEL[temperOf(m)]}`),
        el(
          'span',
          { class: 'care-track' },
          el('span', { class: 'care-fill', style: `width:${pct}%` }),
          el('span', { class: 'care-mark m45' }),
          el('span', { class: 'care-mark m60' }),
        ),
        el('small', {}, `Desmaios: ${m.care.desmaios} · Nobre puxa coroa, asas, carapaça; Bravio puxa espinhos, lâminas, ferrão`),
      ),
    );
    return el('div', { class: 'tend-card' }, ...children);
  }

  render(): void {
    const s = this.get();
    const m = s.monster;
    const sp = speciesOf(m);
    const known = new Set(s.codex);
    const next = nextMergeLevel(m);
    this.status.replaceChildren(
      el(
        'p',
        {},
        el('strong', {}, m.name),
        ` · ${archetypeName(m)} · ${BASES[m.base].name} · estágio ${bodyStage(m)} de 5 · linhagem ${LINEAGES[m.lineage].name}. `,
        next ? `Próxima mesclagem no nível ${next} (agora ${m.level}).` : 'Todas as mesclagens feitas.',
      ),
      this.lineage(s),
      el('div', { class: 'tree-charts' }, affinityRadar(m), statsRadar(s), this.likelyCard(s), this.partsCard(s)),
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
                  seen ? el('span', {}) : el('small', {}, this.hint(f)),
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
