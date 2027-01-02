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

import { t, L, ativarTextos } from '../i18n';
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const TEMPER_LABEL = {
  nobre: L('interface.treeScreen.temperLabel.nobre'),
  bravio: L('interface.treeScreen.temperLabel.bravio'),
  neutro: L('interface.treeScreen.temperLabel.neutro'),
} as const;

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
        el('div', { class: 'panel-head' }, el('h2', { id: 'tree-title' }, L('interface.treeScreen.fixo.genealogia'))),
        status,
        el('h3', { class: 'mini-title' }, L('interface.treeScreen.fixo.arquetipos_descobertos')),
        body,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-arvore', onclick: () => onClose() },
            L('interface.treeScreen.fixo.fechar'),
          ),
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
        el('small', {}, t('interface.treeScreen.lineage.eclosao_nv_1')),
        el('strong', {}, first.stage === 1 ? first.name : t('interface.treeScreen.lineage.filhote')),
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
            el('small', {}, t('interface.treeScreen.lineage.mesclagem_nv', { valor: i + 1, level: r.level })),
            el('strong', {}, titled(SPECIES[r.archetype].name, i + 2)),
            el('span', {}, `${PART_SLOT_LABEL[r.slot]}: ${p.name}${r.element ? ` de ${ELEMENTS[r.element].name}` : ''}`),
          ),
        );
      } else if (i < m.merges) {
        nodes.push(
          el(
            'li',
            { class: 'gen-node done' },
            el('small', {}, t('interface.treeScreen.lineage.mesclagem', { valor: i + 1 })),
            el('strong', {}, t('interface.treeScreen.lineage.antes_v2')),
            el('span', {}, t('interface.treeScreen.lineage.partes_forma_antiga')),
          ),
        );
      } else {
        nodes.push(
          el(
            'li',
            { class: `gen-node ahead ${i === m.merges ? 'next' : ''}` },
            el('small', {}, t('interface.treeScreen.lineage.mesclagem', { valor: i + 1 })),
            el('strong', {}, t('interface.treeScreen.lineage.nivel', { valor: MERGE_LEVELS[i] })),
            el('span', {}, '?'),
          ),
        );
      }
    }
    return el('ol', { class: 'gen-line', 'aria-label': t('interface.treeScreen.lineage.linha_genealogia') }, ...nodes);
  }

  private partsCard(s: Session): HTMLElement {
    const m = s.monster;
    return el(
      'div',
      { class: 'tend-card' },
      el('h3', { class: 'mini-title' }, t('interface.treeScreen.partsCard.corpo')),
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
            el(
              'span',
              { class: 'part-tier', 'aria-label': t('interface.treeScreen.partsCard.nivel_parte', { tier: g.tier }) },
              '●'.repeat(g.tier) + '○'.repeat(4 - g.tier),
            ),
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
    const children: Array<HTMLElement> = [el('h3', { class: 'mini-title' }, t('interface.treeScreen.likelyCard.ofertas_provaveis'))];
    if (next === null) {
      children.push(el('p', {}, t('interface.treeScreen.likelyCard.4_mesclagens_ja_foram')));
    } else {
      children.push(
        el('p', { class: 'muted' }, t('interface.treeScreen.likelyCard.mesclagem_nivel_muda_afinidade', { next })),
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
        {
          class: 'care-meter',
          role: 'meter',
          'aria-label': t('interface.treeScreen.likelyCard.cuidado'),
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuenow': pct,
        },
        el('span', { class: 'care-label' }, t('interface.treeScreen.likelyCard.temperamento', { valor: TEMPER_LABEL[temperOf(m)] })),
        el(
          'span',
          { class: 'care-track' },
          el('span', { class: 'care-fill', style: `width:${pct}%` }),
          el('span', { class: 'care-mark m45' }),
          el('span', { class: 'care-mark m60' }),
        ),
        el('small', {}, t('interface.treeScreen.likelyCard.desmaios_nobre_puxa_coroa', { desmaios: m.care.desmaios })),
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
        t('interface.treeScreen.render.estagio_5_linhagem', {
          archetypeName: archetypeName(m),
          nome: BASES[m.base].name,
          bodyStage: bodyStage(m),
          nome2: LINEAGES[m.lineage].name,
        }),
        next
          ? t('interface.treeScreen.render.proxima_mesclagem_nivel_agora', { next, level: m.level })
          : t('interface.treeScreen.render.todas_mesclagens_feitas'),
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

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TEMPER_LABEL);
