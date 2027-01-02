import { ELEMENTS, STAT_IDS, STAT_LABEL, type Stats } from '../data/elements';
import { GEAR_BAG, GEAR_BASES, GEAR_SLOTS, RARITIES, SLOT_ICON, SLOT_LABEL, slotsFor, unsocketCost, type GearSlot } from '../data/gear';
import { ITEMS, type RuneId } from '../data/items';
import { affixText, baseStatsOf, compareGear, findGear, gearName, runewordOf, type GearItem } from '../systems/gear';
import { effectiveStats, gearOf, type Session } from '../systems/session';
import { el, Screen } from './dom';
import { radarChart } from './radar';

import { t as tr, L, fmtListaOu } from '../i18n';
export interface EquipActions {
  get: () => { session: Session; free: boolean; dual: number };
  equip: (uid: number, slot: GearSlot) => void;
  unequip: (slot: GearSlot) => void;
  socket: (uid: number, socket: number, rune: RuneId) => void;
  unsocket: (uid: number, socket: number) => void;
  close: () => void;
}

const sign = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0');

/** Equipment (U): the six slots, the gear bag, a piece's details with the green/red comparison and a radar preview, and rune sockets. */
export class EquipScreen extends Screen {
  private readonly slotsEl: HTMLElement;
  private readonly bagEl: HTMLElement;
  private readonly detailEl: HTMLElement;
  private readonly summaryEl: HTMLElement;
  private readonly noteEl: HTMLElement;
  private selected: number | null = null;
  private picking: number | null = null;

  constructor(private readonly actions: EquipActions) {
    const slotsEl = el('div', { class: 'gear-slots', role: 'group', 'aria-label': L('interface.equipScreen.fixo.equipado') });
    const bagEl = el('div', { class: 'gear-bag', role: 'list', 'aria-label': L('interface.equipScreen.fixo.mochila_equipamentos') });
    const detailEl = el('div', { class: 'gear-detail', 'aria-live': 'polite' });
    const summaryEl = el('p', { class: 'gear-summary muted' });
    const noteEl = el('p', { class: 'gear-note', role: 'status', 'aria-live': 'polite' });
    super(
      'equip-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'equip-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'equip-title' }, L('interface.equipScreen.fixo.equipamento'))),
        slotsEl,
        summaryEl,
        el('div', { class: 'gear-columns' }, el('div', {}, el('h3', { class: 'mini-title' }, L('interface.equipScreen.fixo.mochila')), bagEl), detailEl),
        noteEl,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-equipamento', onclick: () => actions.close() },
            L('interface.equipScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.slotsEl = slotsEl;
    this.bagEl = bagEl;
    this.detailEl = detailEl;
    this.summaryEl = summaryEl;
    this.noteEl = noteEl;
  }

  override show(): void {
    this.noteEl.textContent = '';
    this.picking = null;
    const { session } = this.actions.get();
    if (this.selected === null || !findGear(session.gear, this.selected))
      this.selected = session.gear.bag[0]?.uid ?? Object.values(session.gear.equipped)[0]?.uid ?? null;
    this.render();
    super.show();
  }

  note(text: string): void {
    this.noteEl.textContent = text;
  }

  select(uid: number | null): void {
    this.selected = uid;
    this.picking = null;
    this.render();
  }

  render(): void {
    const { session: s, dual } = this.actions.get();
    const g = s.gear;
    this.slotsEl.replaceChildren(
      ...GEAR_SLOTS.map((slot) => {
        const it = g.equipped[slot];
        return el(
          'button',
          {
            class: `gear-slot ${it ? `rar-${it.rarity}` : 'empty'} ${it && it.uid === this.selected ? 'selected' : ''}`,
            type: 'button',
            'data-slot': slot,
            onclick: () => (it ? this.select(it.uid) : this.note(tr('interface.equipScreen.render.vazio_escolha_peca_mochila', { valor: SLOT_LABEL[slot] }))),
          },
          el('span', { class: 'gear-slot-label' }, SLOT_LABEL[slot]),
          el('span', { class: 'gear-icon', 'aria-hidden': 'true' }, it ? GEAR_BASES[it.base].icon : SLOT_ICON[slot]),
          el('span', { class: 'gear-slot-name' }, it ? gearName(it) : tr('interface.equipScreen.render.vazio')),
        );
      }),
    );
    const bonus = gearOf(s);
    const parts: string[] = [];
    if (bonus.runewords.length) parts.push(tr('interface.equipScreen.render.palavras_runicas', { lista: bonus.runewords.join(', ') }));
    if (dual > 0 && g.equipped.arma1 && g.equipped.arma2) parts.push(tr('interface.equipScreen.render.duas_armas_nas_armas', { n: Math.round(dual * 100) }));
    else if (dual > 0) parts.push(tr('interface.equipScreen.render.corpo_bipede_arma_cada', { n: Math.round(dual * 100) }));
    this.summaryEl.textContent = parts.join(' ');

    this.bagEl.replaceChildren(
      ...(g.bag.length
        ? g.bag.map((it) =>
            el(
              'button',
              {
                class: `gear-item rar-${it.rarity} ${it.uid === this.selected ? 'selected' : ''}`,
                type: 'button',
                role: 'listitem',
                'data-uid': String(it.uid),
                onclick: () => this.select(it.uid),
              },
              el('span', { class: 'gear-icon', 'aria-hidden': 'true' }, GEAR_BASES[it.base].icon),
              el(
                'span',
                { class: 'gear-item-text' },
                el('strong', {}, gearName(it)),
                el(
                  'small',
                  {},
                  tr('interface.equipScreen.render.nv', {
                    nome: RARITIES[it.rarity].name,
                    lista: fmtListaOu(slotsFor(GEAR_BASES[it.base].type).map((x) => SLOT_LABEL[x])),
                    level: it.level,
                  }),
                ),
              ),
            ),
          )
        : [el('p', { class: 'muted' }, tr('interface.equipScreen.render.nada_guardado_ferreiro_malho'))]),
      el('p', { class: 'muted gear-count' }, `${g.bag.length}/${GEAR_BAG}`),
    );
    this.renderDetail(s, dual);
  }

  private renderDetail(s: Session, dual: number): void {
    const it = this.selected !== null ? findGear(s.gear, this.selected) : null;
    if (!it) {
      this.detailEl.replaceChildren(el('p', { class: 'muted' }, tr('interface.equipScreen.renderDetail.escolha_peca_ver_detalhes')));
      return;
    }
    const b = GEAR_BASES[it.base];
    const wornSlot = GEAR_SLOTS.find((sl) => s.gear.equipped[sl]?.uid === it.uid) ?? null;
    const r = RARITIES[it.rarity];
    const st = baseStatsOf(it);
    const lines = [
      ...STAT_IDS.filter((k) => st[k]).map((k) => tr('interface.equipScreen.renderDetail.de', { valor: st[k], valor2: STAT_LABEL[k] })),
      ...(b.element ? [tr('interface.equipScreen.renderDetail.4_afinidade_8_dano', { nome: ELEMENTS[b.element].name })] : []),
      ...(b.cold ? [tr('interface.equipScreen.renderDetail.aguenta_mais_frio', { cold: b.cold })] : []),
      ...(b.heat ? [tr('interface.equipScreen.renderDetail.aguenta_mais_calor', { heat: b.heat })] : []),
    ];
    const word = runewordOf(it);
    const sockets = it.sockets.map((rune, i) =>
      el(
        'div',
        { class: `socket ${rune ? 'filled' : 'empty'}`, 'data-socket': String(i) },
        el('span', { class: 'socket-icon', 'aria-hidden': 'true' }, rune ? ITEMS[rune].icon : '◇'),
        el('span', {}, rune ? ITEMS[rune].name : tr('interface.equipScreen.renderDetail.encaixe_vazio')),
        rune
          ? el(
              'button',
              { class: 'btn btn-small', type: 'button', 'data-unsocket': String(i), onclick: () => this.actions.unsocket(it.uid, i) },
              this.actions.get().free
                ? tr('interface.equipScreen.renderDetail.tirar')
                : tr('interface.equipScreen.renderDetail.tirar2', { unsocketCost: unsocketCost(ITEMS[rune].tier ?? 1) }),
            )
          : el(
              'button',
              { class: 'btn btn-small', type: 'button', 'data-socket-pick': String(i), onclick: () => this.pick(i) },
              tr('interface.equipScreen.renderDetail.encaixar_runa'),
            ),
      ),
    );
    const picker = this.picking !== null ? this.runePicker(s, it, this.picking) : null;

    // Comparison: what changes if this piece goes on (pieces in the bag only).
    const targets = wornSlot ? [] : slotsFor(b.type);
    const compareSlot = targets.find((sl) => !s.gear.equipped[sl]) ?? targets[0] ?? null;
    let compareBox: HTMLElement | null = null;
    if (compareSlot) {
      const cmp = compareGear(s.gear, it, compareSlot, dual);
      const replacing = s.gear.equipped[compareSlot];
      compareBox = el(
        'div',
        { class: 'gear-compare' },
        el(
          'h4',
          {},
          replacing
            ? tr('interface.equipScreen.renderDetail.trocando', { gearName: gearName(replacing), valor: SLOT_LABEL[compareSlot] })
            : tr('interface.equipScreen.renderDetail.vazio', { valor: SLOT_LABEL[compareSlot] }),
        ),
        el(
          'ul',
          { class: 'compare-list' },
          ...STAT_IDS.map((k) => {
            const d = cmp.stats[k];
            return el(
              'li',
              { class: d > 0 ? 'up' : d < 0 ? 'down' : 'same', 'data-stat': k },
              el('span', {}, STAT_LABEL[k]),
              el('strong', {}, `${d > 0 ? '▲' : d < 0 ? '▼' : '='} ${sign(d)}`),
            );
          }),
        ),
        this.previewRadar(s, cmp.stats),
      );
    }
    const actions = el(
      'div',
      { class: 'panel-actions' },
      ...(wornSlot
        ? [
            el(
              'button',
              { class: 'btn', type: 'button', 'data-action': 'guardar-peca', onclick: () => this.actions.unequip(wornSlot) },
              tr('interface.equipScreen.renderDetail.guardar'),
            ),
          ]
        : targets.map((sl) =>
            el(
              'button',
              { class: 'btn btn-primary', type: 'button', 'data-equip-slot': sl, onclick: () => this.actions.equip(it.uid, sl) },
              targets.length > 1
                ? tr('interface.equipScreen.renderDetail.equipar', { valor: SLOT_LABEL[sl] })
                : tr('interface.equipScreen.renderDetail.equipar2'),
            ),
          )),
    );
    this.detailEl.replaceChildren(
      el(
        'div',
        { class: `gear-card rar-${it.rarity}` },
        el(
          'div',
          { class: 'gear-card-head' },
          el('span', { class: 'gear-icon big', 'aria-hidden': 'true' }, b.icon),
          el(
            'div',
            {},
            el('h3', {}, gearName(it)),
            el(
              'span',
              { class: 'rarity-chip', style: `--rar:${r.color}` },
              tr('interface.equipScreen.renderDetail.nv', { nome: r.name, level: it.level, valor: wornSlot ? ` · ${SLOT_LABEL[wornSlot]}` : '' }),
            ),
          ),
        ),
        el('ul', { class: 'gear-lines' }, ...lines.map((t) => el('li', {}, t)), ...it.affixes.map((a) => el('li', { class: 'affix' }, affixText(a)))),
        it.sockets.length
          ? el('div', { class: 'sockets' }, ...sockets)
          : el('p', { class: 'muted' }, tr('interface.equipScreen.renderDetail.sem_encaixes_runa')),
        word
          ? el('p', { class: 'runeword on' }, tr('interface.equipScreen.renderDetail.palavra_runica', { nome: word.name, description: word.description }))
          : it.sockets.length > 1
            ? el('p', { class: 'runeword muted' }, tr('interface.equipScreen.renderDetail.runas_ordem_certa_formam'))
            : null,
        picker,
      ),
      ...[compareBox, actions].filter((x): x is HTMLElement => !!x),
    );
  }

  private pick(i: number): void {
    this.picking = this.picking === i ? null : i;
    this.render();
  }

  private runePicker(s: Session, it: GearItem, socket: number): HTMLElement {
    const runes = new Map<RuneId, number>();
    for (const st of s.inventory.slots) if (st && ITEMS[st.id].kind === 'runa') runes.set(st.id as RuneId, (runes.get(st.id as RuneId) ?? 0) + st.qty);
    if (!runes.size) return el('p', { class: 'rune-picker muted' }, tr('interface.equipScreen.runePicker.nenhuma_runa_bolsa_fivela'));
    return el(
      'div',
      { class: 'rune-picker', role: 'group', 'aria-label': tr('interface.equipScreen.runePicker.escolha_runa') },
      ...[...runes.entries()].map(([id, q]) =>
        el(
          'button',
          { class: 'btn btn-small', type: 'button', 'data-rune-pick': id, onclick: () => this.actions.socket(it.uid, socket, id) },
          `${ITEMS[id].icon} ${ITEMS[id].name} ×${q}`,
        ),
      ),
    );
  }

  /** Solid: stats now. Dashed: with the piece. */
  private previewRadar(s: Session, delta: Stats): HTMLElement {
    const eff = effectiveStats(s);
    const next = { ...eff };
    for (const k of STAT_IDS) next[k] += delta[k];
    const edge = Math.max(20, ...STAT_IDS.map((k) => Math.max(eff[k], next[k]))) * 1.1;
    return radarChart(
      STAT_IDS.map((k) => ({ label: STAT_LABEL[k], value: eff[k] / edge, detail: delta[k] ? `${eff[k]} → ${next[k]}` : String(eff[k]) })),
      {
        title: tr('interface.equipScreen.previewRadar.status'),
        size: 200,
        compare: { values: STAT_IDS.map((k) => next[k] / edge), label: tr('interface.equipScreen.previewRadar.peca'), base: 'agora' },
      },
    );
  }
}
