import { PART_SLOT_LABEL, PART_SLOTS, PARTS, type PartSlot } from '../data/body';
import { ELEMENTS, STAT_IDS, STAT_LABEL, type StatId } from '../data/elements';
import { LINEAGES } from '../data/lineages';
import { branchLabel, MAX_MERGES, type MergeOffer, type MergeResult } from '../systems/merge';
import type { MonsterState } from '../systems/monster';
import { el, Screen } from './dom';

import { t as tr } from '../i18n';
export interface ChooseView {
  name: string;
  index: number;
  level: number;
  /** Archetype it is turning into (merges 1 and 2), or null. */
  becomes: string | null;
  lineageChange: string | null;
  reasons: string[];
  monster: MonsterState;
  slot: PartSlot | null;
  offers: MergeOffer[];
  onSlot: (slot: PartSlot | null) => void;
  onPick: (i: number) => void;
}

/** replaceChildren without the optional (null) pieces. */
const present = (...xs: Array<Node | string | null>): Array<Node | string> => xs.filter((x): x is Node | string => x !== null);

const bonusText = (b: Partial<Record<StatId, number>>): string =>
  STAT_IDS.filter((k) => b[k])
    .map((k) => `+${b[k]} ${STAT_LABEL[k]}`)
    .join(' · ');

/** The merge moment: "something is happening", then the mutation choice, then what it became. */
export class EvolutionScreen extends Screen {
  private readonly card: HTMLElement;

  constructor(private readonly onDone: () => void) {
    const card = el('div', {
      class: 'evo-card',
      role: 'dialog',
      'aria-live': 'polite',
    });
    super('evolution-screen', card);
    this.card = card;
  }

  /** First beat: the monster is changing. */
  begin(name: string): void {
    this.card.replaceChildren(
      el('p', { class: 'evo-kicker' }, tr('interface.evolutionScreen.begin.o_que')),
      el('h2', { class: 'evo-title' }, tr('interface.evolutionScreen.begin.esta_evoluindo', { name })),
    );
    this.root.classList.remove('done', 'choosing');
    this.show();
  }

  /** Second beat: pick the slot (or the suggested mix) and one of the offers. */
  choose(v: ChooseView): void {
    const m = v.monster;
    const chip = (slot: PartSlot | null) =>
      el(
        'button',
        {
          type: 'button',
          class: `merge-slot ${v.slot === slot ? 'selected' : ''}`,
          'data-slot': slot ?? 'auto',
          'aria-pressed': String(v.slot === slot),
          onclick: () => v.onSlot(slot),
        },
        slot
          ? el('span', {}, PART_SLOT_LABEL[slot], el('small', {}, PARTS[m.parts[slot].id].name))
          : el('span', {}, tr('interface.evolutionScreen.chip.sugeridas'), el('small', {}, tr('interface.evolutionScreen.chip.cada_parte'))),
      );
    this.card.replaceChildren(
      ...present(
        el('p', { class: 'evo-kicker' }, tr('interface.evolutionScreen.choose.mesclagem_nivel', { valor: v.index + 1, MAX_MERGES, level: v.level })),
        el(
          'h2',
          { class: 'evo-title' },
          v.becomes
            ? tr('interface.evolutionScreen.choose.vai_virar', { nome: v.name, becomes: v.becomes })
            : tr('interface.evolutionScreen.choose.esta_mesclando', { nome: v.name }),
        ),
        v.lineageChange ? el('p', { class: 'evo-desc' }, v.lineageChange) : null,
        v.reasons.length ? el('ul', { class: 'evo-reasons' }, ...v.reasons.map((t) => el('li', {}, t))) : null,
        el('h3', { class: 'mini-title' }, tr('interface.evolutionScreen.choose.escolha_parte_vai_mudar')),
        el(
          'div',
          {
            class: 'merge-slots',
            role: 'group',
            'aria-label': tr('interface.evolutionScreen.choose.parte_corpo'),
          },
          chip(null),
          ...PART_SLOTS.map((s) => chip(s)),
        ),
        v.offers.length
          ? el(
              'div',
              { class: 'merge-offers' },
              ...v.offers.map((o, i) => {
                const p = PARTS[o.gene.id];
                const elDef = o.gene.element ? ELEMENTS[o.gene.element] : null;
                const branch = branchLabel(o.branch);
                return el(
                  'button',
                  {
                    type: 'button',
                    class: 'merge-offer',
                    'data-offer': String(i),
                    onclick: () => v.onPick(i),
                  },
                  el(
                    'span',
                    { class: 'merge-slot-name' },
                    PART_SLOT_LABEL[o.slot],
                    el('small', {}, tr('interface.evolutionScreen.choose.lugar', { nome: PARTS[m.parts[o.slot].id].name })),
                  ),
                  el('strong', { class: 'merge-part' }, p.name),
                  el(
                    'span',
                    { class: 'merge-tags' },
                    elDef ? el('span', { class: 'tag', style: `--tag:${elDef.color}` }, elDef.name) : null,
                    el('span', { class: 'tag' }, tr('interface.evolutionScreen.choose.parte_nivel', { tier: o.gene.tier })),
                  ),
                  el('span', { class: 'merge-bonus' }, bonusText(o.bonus) || tr('interface.evolutionScreen.choose.sem_bonus_status')),
                  branch ? el('span', { class: 'merge-branch' }, tr('interface.evolutionScreen.choose.abre_ramo', { branch })) : null,
                  el('small', { class: 'merge-desc' }, p.description),
                  el('ul', { class: 'merge-why' }, ...o.reasons.map((r) => el('li', {}, r))),
                );
              }),
            )
          : el('p', { class: 'muted' }, tr('interface.evolutionScreen.choose.nada_novo_esta_parte')),
      ),
    );
    this.root.classList.remove('done');
    this.root.classList.add('choosing');
    this.show();
  }

  /** Third beat: what it became, the new part and the gains. */
  reveal(r: MergeResult, name: string, reasons: string[]): void {
    const evo = r.evolution;
    const p = PARTS[r.offer.gene.id];
    const branch = branchLabel(r.offer.branch);
    const lineageChanged = !!evo && evo.from.lineage !== evo.to.lineage;
    this.card.replaceChildren(
      ...present(
        el(
          'p',
          { class: 'evo-kicker' },
          tr('interface.evolutionScreen.reveal.estagio', {
            stage: r.stage,
            valor: lineageChanged && evo ? tr('interface.evolutionScreen.reveal.linhagem', { nome: LINEAGES[evo.to.lineage].name }) : '',
          }),
        ),
        el(
          'h2',
          { class: 'evo-title' },
          evo
            ? tr('interface.evolutionScreen.reveal.evoluiu', { nome: evo.from.name, nome2: evo.to.name })
            : tr('interface.evolutionScreen.reveal.agora', { name, archetype: r.archetype }),
        ),
        evo ? el('p', { class: 'evo-desc' }, evo.to.description) : null,
        el(
          'p',
          { class: 'evo-part' },
          tr('interface.evolutionScreen.reveal.nova_parte'),
          el('strong', {}, `${p.name}${r.offer.gene.element ? ` de ${ELEMENTS[r.offer.gene.element].name}` : ''}`),
          ` (${PART_SLOT_LABEL[r.offer.slot]})`,
          branch ? tr('interface.evolutionScreen.reveal.abre_ramo', { branch }) : '',
        ),
        reasons.length ? el('h3', { class: 'mini-title' }, tr('interface.evolutionScreen.reveal.por')) : null,
        reasons.length ? el('ul', { class: 'evo-reasons' }, ...reasons.map((t) => el('li', {}, t))) : null,
        el('div', { class: 'evo-gains' }, ...STAT_IDS.map((k) => el('span', {}, `${STAT_LABEL[k]} `, el('b', {}, `+${r.gains[k]}`)))),
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            {
              class: 'btn btn-primary',
              type: 'button',
              'data-action': 'evo-continuar',
              onclick: () => this.onDone(),
            },
            tr('interface.evolutionScreen.reveal.continuar'),
          ),
        ),
      ),
    );
    this.root.classList.remove('choosing');
    this.root.classList.add('done');
    this.show();
  }
}
