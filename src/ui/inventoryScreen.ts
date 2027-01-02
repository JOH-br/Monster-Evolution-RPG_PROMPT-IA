import { STAT_IDS, STAT_LABEL } from '../data/elements';
import { BUFF_LABEL, ITEMS, type ItemDef } from '../data/items';
import { removeItem, unequipRune } from '../systems/inventory';
import { effectiveStats, precoVenda, type ActionResult, type Session } from '../systems/session';
import { el, Screen } from './dom';
import { statsRadar } from './monsterCharts';

import { t, L } from '../i18n';
export interface InventoryActions {
  get: () => Session;
  use: (slot: number) => ActionResult;
  changed: (message?: string) => void;
  close: () => void;
}

function effectText(def: ItemDef): string {
  const parts: string[] = [];
  const e = def.effect;
  if (e?.fome) parts.push(t('interface.inventoryScreen.effectText.fome', { fome: e.fome }));
  if (e?.sede) parts.push(t('interface.inventoryScreen.effectText.sede', { sede: e.sede }));
  if (e?.hp) parts.push(t('interface.inventoryScreen.effectText.vida', { hp: e.hp }));
  if (e?.energia) parts.push(t('interface.inventoryScreen.effectText.energia', { energia: e.energia }));
  if (e?.buff) parts.push(t('interface.inventoryScreen.effectText.por_min', { valor: BUFF_LABEL[e.buff.id], n: Math.round(e.buff.seconds / 60) }));
  const r = def.rune;
  if (r?.stats) for (const [k, v] of Object.entries(r.stats)) parts.push(`${STAT_LABEL[k as keyof typeof STAT_LABEL]} +${v}`);
  if (r?.cold) parts.push(t('interface.inventoryScreen.effectText.resiste_ao_frio_c', { cold: r.cold }));
  if (r?.heat) parts.push(t('interface.inventoryScreen.effectText.resiste_ao_calor_c', { heat: r.heat }));
  return parts.join(' · ');
}

/** Bag: 24 slots, 2 rune slots, details and actions for the selected item. */
export class InventoryScreen extends Screen {
  private readonly grid: HTMLElement;
  private readonly runes: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly wallet: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly message: HTMLElement;
  private selected = -1;

  constructor(private readonly actions: InventoryActions) {
    const grid = el('div', { class: 'inv-grid', role: 'listbox', 'aria-label': L('interface.inventoryScreen.fixo.itens') });
    const runes = el('div', { class: 'inv-runes' });
    const detail = el('div', { class: 'inv-detail' });
    const wallet = el('span', { class: 'wallet' });
    const stats = el('div', { class: 'inv-stats' });
    const message = el('p', { class: 'inv-message', 'aria-live': 'polite' });
    super(
      'inventory-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'inv-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'inv-title' }, L('interface.inventoryScreen.fixo.bolsa')), wallet),
        el(
          'div',
          { class: 'inv-layout' },
          el(
            'div',
            {},
            el('h3', { class: 'mini-title' }, L('interface.inventoryScreen.fixo.runas_equipadas')),
            runes,
            el('h3', { class: 'mini-title' }, L('interface.inventoryScreen.fixo.itens')),
            grid,
          ),
          el('div', { class: 'inv-side' }, detail, message, el('h3', { class: 'mini-title' }, L('interface.inventoryScreen.fixo.status')), stats),
        ),
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-bolsa', onclick: () => actions.close() },
            L('interface.inventoryScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.grid = grid;
    this.runes = runes;
    this.detail = detail;
    this.wallet = wallet;
    this.stats = stats;
    this.message = message;
  }

  override show(): void {
    this.selected = this.actions.get().inventory.slots.findIndex(Boolean);
    this.message.textContent = '';
    this.render();
    super.show();
  }

  private say(r: ActionResult): void {
    this.message.textContent = r.message;
    this.message.className = `inv-message ${r.ok ? 'ok' : 'err'}`;
    this.actions.changed(r.ok ? r.message : undefined);
    this.render();
  }

  render(): void {
    const s = this.actions.get();
    const inv = s.inventory;
    this.wallet.textContent = t('interface.inventoryScreen.render.brilhos', { wallet: s.wallet });

    this.runes.replaceChildren(
      ...inv.equipped.map((id, i) =>
        el(
          'button',
          {
            class: `inv-slot rune-slot ${id ? '' : 'empty'}`,
            type: 'button',
            title: id ? t('interface.inventoryScreen.render.clique_tirar', { nome: ITEMS[id].name }) : t('interface.inventoryScreen.render.vazio'),
            'data-rune-slot': i,
            onclick: () => {
              if (!id) return;
              const r = unequipRune(inv, i);
              this.say({ ok: r.ok, message: r.ok ? t('interface.inventoryScreen.render.voltou_bolsa', { nome: ITEMS[id].name }) : (r.reason ?? '') });
            },
          },
          id ? ITEMS[id].icon : '◇',
        ),
      ),
    );

    if (this.selected >= 0 && !inv.slots[this.selected]) this.selected = -1;
    this.grid.replaceChildren(
      ...inv.slots.map((st, i) =>
        el(
          'button',
          {
            class: `inv-slot ${st ? '' : 'empty'} ${i === this.selected ? 'selected' : ''}`,
            type: 'button',
            role: 'option',
            'aria-selected': String(i === this.selected),
            'data-slot': i,
            title: st ? ITEMS[st.id].name : t('interface.inventoryScreen.render.vazio'),
            onclick: () => {
              this.selected = st ? i : -1;
              this.message.textContent = '';
              this.render();
            },
            ondblclick: () => st && this.say(this.actions.use(i)),
          },
          st ? ITEMS[st.id].icon : '',
          st && st.qty > 1 ? el('span', { class: 'qty' }, String(st.qty)) : null,
        ),
      ),
    );

    const st = this.selected >= 0 ? inv.slots[this.selected] : null;
    if (!st) {
      this.detail.replaceChildren(el('p', { class: 'hint' }, t('interface.inventoryScreen.render.escolha_item_ver_ele')));
    } else {
      const def = ITEMS[st.id];
      const useLabel =
        def.kind === 'runa' ? t('interface.inventoryScreen.render.equipar') : def.kind === 'consumivel' ? t('interface.inventoryScreen.render.usar') : null;
      const effect = effectText(def);
      this.detail.replaceChildren(
        el(
          'div',
          { class: 'inv-detail-head' },
          el('span', { class: 'inv-detail-icon' }, def.icon),
          el(
            'div',
            {},
            el('strong', {}, def.name),
            el('span', { class: 'hint' }, t('interface.inventoryScreen.render.vende_por_cada', { qty: st.qty, precoVenda: precoVenda(s, st.id) })),
          ),
        ),
        el('p', {}, def.description),
        ...(effect ? [el('p', { class: 'effect' }, effect)] : []),
        el(
          'div',
          { class: 'inv-buttons' },
          useLabel
            ? el(
                'button',
                { class: 'btn btn-primary', type: 'button', 'data-action': 'usar-item', onclick: () => this.say(this.actions.use(this.selected)) },
                useLabel,
              )
            : null,
          el(
            'button',
            {
              class: 'btn btn-ghost',
              type: 'button',
              'data-action': 'descartar',
              onclick: () => {
                removeItem(inv, st.id, 1);
                if (!inv.slots[this.selected]) this.selected = -1;
                this.say({ ok: true, message: t('interface.inventoryScreen.render.descartou_1', { nome: def.name }) });
              },
            },
            t('interface.inventoryScreen.render.descartar_1'),
          ),
        ),
      );
    }

    const eff = effectiveStats(s);
    this.stats.replaceChildren(
      statsRadar(s, 200),
      ...STAT_IDS.map((k) => {
        const bonus = eff[k] - s.monster.stats[k];
        return el(
          'div',
          { class: 'stat-row' },
          el('span', {}, STAT_LABEL[k]),
          el('strong', {}, String(eff[k])),
          bonus ? el('span', { class: 'bonus' }, `+${bonus}`) : el('span'),
        );
      }),
      ...s.buffs.map((b) =>
        el('div', { class: 'stat-row buff' }, el('span', {}, BUFF_LABEL[b.id]), el('strong', {}, `${Math.ceil(b.remaining)} s`), el('span')),
      ),
    );
  }
}
