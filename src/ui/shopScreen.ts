import { ITEMS, MERCHANT_STOCK, type ItemId } from '../data/items';
import { countOf, summary } from '../systems/inventory';
import { buy, precoCompra, precoVenda, sell, type ActionResult, type Session } from '../systems/session';
import { el, Screen } from './dom';

import { t, L } from '../i18n';
export interface ShopActions {
  get: () => Session;
  changed: (message: string) => void;
  close: () => void;
}

/** How long to hold an item to sell the whole stack. */
export const HOLD_TO_SELL_MS = 600;

/** Merchant screen: buy from her stock, sell anything from the bag. Tap = 1 unit, hold = sell all (with a confirmation). */
export class ShopScreen extends Screen {
  private readonly confirm: HTMLElement;
  private holdTimer: number | null = null;
  /** The hold already fired: the click that follows must not also sell one. */
  private held = false;
  private readonly buyList: HTMLElement;
  private readonly sellList: HTMLElement;
  private readonly wallet: HTMLElement;
  private readonly message: HTMLElement;

  constructor(private readonly actions: ShopActions) {
    const buyList = el('div', { class: 'shop-list', 'data-list': 'comprar' });
    const sellList = el('div', { class: 'shop-list', 'data-list': 'vender' });
    const wallet = el('span', { class: 'wallet' });
    const message = el('p', { class: 'inv-message', 'aria-live': 'polite' });
    const confirm = el('div', { class: 'shop-confirm hidden', role: 'alertdialog', 'aria-modal': 'true' });
    super(
      'shop-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'shop-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'shop-title' }, L('interface.shopScreen.fixo.banca_fivela')), wallet),
        message,
        el(
          'div',
          { class: 'shop-layout' },
          el('section', {}, el('h3', { class: 'mini-title' }, L('interface.shopScreen.fixo.comprar')), buyList),
          el(
            'section',
            {},
            el('h3', { class: 'mini-title' }, L('interface.shopScreen.fixo.vender_preco_muda_vendas')),
            el('p', { class: 'hint shop-tip' }, L('interface.shopScreen.fixo.toque_vende_1_segure')),
            sellList,
          ),
        ),
        confirm,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-loja', onclick: () => actions.close() },
            L('interface.shopScreen.fixo.sair_banca'),
          ),
        ),
      ),
    );
    this.buyList = buyList;
    this.sellList = sellList;
    this.wallet = wallet;
    this.message = message;
    this.confirm = confirm;
  }

  private cancelHold(): void {
    if (this.holdTimer !== null) window.clearTimeout(this.holdTimer);
    this.holdTimer = null;
    this.sellList.querySelectorAll('.holding').forEach((n) => n.classList.remove('holding'));
  }

  /** Alert before selling a whole stack. */
  askSellAll(id: ItemId): void {
    const s = this.actions.get();
    const qty = countOf(s.inventory, id);
    if (qty < 1) return;
    const def = ITEMS[id];
    const total = precoVenda(s, id) * qty;
    const close = () => {
      this.confirm.classList.add('hidden');
      (this.sellList.querySelector(`[data-sell="${id}"]`) as HTMLElement | null)?.focus();
    };
    this.confirm.replaceChildren(
      el(
        'div',
        { class: 'shop-confirm-box' },
        el('p', { class: 'shop-confirm-title' }, t('interface.shopScreen.askSellAll.vender_tudo')),
        el('p', {}, t('interface.shopScreen.askSellAll.por', { qty, icon: def.icon, nome: def.name }), el('strong', {}, `✦ ${total}`), '.'),
        def.kind === 'runa' ? el('p', { class: 'warn-text' }, t('interface.shopScreen.askSellAll.runa_depois_so_comprando')) : null,
        el(
          'div',
          { class: 'title-confirm-actions' },
          el('button', { class: 'btn', type: 'button', 'data-action': 'cancelar-venda', onclick: close }, t('interface.shopScreen.askSellAll.cancelar')),
          el(
            'button',
            {
              class: 'btn btn-danger',
              type: 'button',
              'data-action': 'confirmar-venda',
              onclick: () => {
                this.confirm.classList.add('hidden');
                this.result(sell(s, id, qty));
              },
            },
            t('interface.shopScreen.askSellAll.vender_tudo2'),
          ),
        ),
      ),
    );
    this.confirm.classList.remove('hidden');
    (this.confirm.querySelector('[data-action=cancelar-venda]') as HTMLElement).focus();
  }

  override hide(): void {
    this.cancelHold();
    this.confirm.classList.add('hidden');
    super.hide();
  }

  override show(): void {
    this.message.textContent = t('interface.shopScreen.show.clique_comprar_ou_vender');
    this.message.className = 'inv-message';
    this.render();
    super.show();
  }

  private result(r: ActionResult): void {
    this.message.textContent = r.message;
    this.message.className = `inv-message ${r.ok ? 'ok' : 'err'}`;
    if (r.ok) this.actions.changed(r.message);
    this.render();
  }

  render(): void {
    const s = this.actions.get();
    this.wallet.textContent = t('interface.shopScreen.render.brilhos', { wallet: s.wallet });
    this.buyList.replaceChildren(
      ...MERCHANT_STOCK.map((id) => {
        const def = ITEMS[id];
        const price = precoCompra(s, id);
        return el(
          'button',
          {
            class: `shop-row ${price > s.wallet ? 'cant' : ''}`,
            type: 'button',
            'data-buy': id,
            title: def.description,
            onclick: () => this.result(buy(s, id, 1)),
          },
          el('span', { class: 'shop-icon' }, def.icon),
          el('span', { class: 'shop-name' }, def.name, el('small', {}, t('interface.shopScreen.render.voce_tem', { countOf: countOf(s.inventory, id) }))),
          el('span', { class: 'shop-price' }, `✦ ${price}`),
        );
      }),
    );
    const owned = summary(s.inventory);
    this.sellList.replaceChildren(
      ...(owned.length
        ? owned.map(({ id, qty }) =>
            el(
              'button',
              {
                class: 'shop-row',
                type: 'button',
                'data-sell': id,
                title: t('interface.shopScreen.render.segure_vender_tudo'),
                onpointerdown: (e) => {
                  if ((e as PointerEvent).button > 0) return;
                  this.cancelHold();
                  this.held = false;
                  const row = e.currentTarget as HTMLElement;
                  row.classList.add('holding');
                  this.holdTimer = window.setTimeout(() => {
                    this.holdTimer = null;
                    this.held = true;
                    row.classList.remove('holding');
                    this.askSellAll(id);
                  }, HOLD_TO_SELL_MS);
                },
                onpointerup: () => this.cancelHold(),
                onpointerleave: () => this.cancelHold(),
                onpointercancel: () => this.cancelHold(),
                oncontextmenu: (e) => e.preventDefault(),
                // Keyboard: Shift+Enter sells the whole stack.
                onkeydown: (e) => {
                  const k = e as KeyboardEvent;
                  if (k.key === 'Enter' && k.shiftKey) {
                    k.preventDefault();
                    this.held = true;
                    this.askSellAll(id);
                  }
                },
                onclick: () => {
                  if (this.held) {
                    this.held = false;
                    return;
                  }
                  this.result(sell(s, id, 1));
                },
              },
              el('span', { class: 'shop-icon' }, ITEMS[id].icon),
              el('span', { class: 'shop-name' }, ITEMS[id].name, el('small', {}, `${qty}×`)),
              el('span', { class: 'shop-price' }, `+✦ ${precoVenda(s, id)}`),
            ),
          )
        : [el('p', { class: 'hint' }, t('interface.shopScreen.render.sua_bolsa_esta_vazia'))]),
    );
  }
}
