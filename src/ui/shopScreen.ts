import { buyPrice, ITEMS, MERCHANT_STOCK, sellPrice } from '../data/items';
import { countOf, summary } from '../systems/inventory';
import { buy, sell, type ActionResult, type Session } from '../systems/session';
import { el, Screen } from './dom';

export interface ShopActions {
  get: () => Session;
  changed: (message: string) => void;
  close: () => void;
}

/** Merchant screen: buy from her stock, sell anything from the bag. One unit per click. */
export class ShopScreen extends Screen {
  private readonly buyList: HTMLElement;
  private readonly sellList: HTMLElement;
  private readonly wallet: HTMLElement;
  private readonly message: HTMLElement;

  constructor(private readonly actions: ShopActions) {
    const buyList = el('div', { class: 'shop-list', 'data-list': 'comprar' });
    const sellList = el('div', { class: 'shop-list', 'data-list': 'vender' });
    const wallet = el('span', { class: 'wallet' });
    const message = el('p', { class: 'inv-message', 'aria-live': 'polite' });
    super(
      'shop-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'shop-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'shop-title' }, 'Banca da Fivela'), wallet),
        message,
        el(
          'div',
          { class: 'shop-layout' },
          el('section', {}, el('h3', { class: 'mini-title' }, 'Comprar'), buyList),
          el('section', {}, el('h3', { class: 'mini-title' }, 'Vender (paga 40%)'), sellList),
        ),
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-loja', onclick: () => actions.close() }, 'Sair da banca'),
        ),
      ),
    );
    this.buyList = buyList;
    this.sellList = sellList;
    this.wallet = wallet;
    this.message = message;
  }

  override show(): void {
    this.message.textContent = 'Clique em um item para comprar ou vender uma unidade.';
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
    this.wallet.textContent = `✦ ${s.wallet} Brilhos`;
    this.buyList.replaceChildren(
      ...MERCHANT_STOCK.map((id) => {
        const def = ITEMS[id];
        const price = buyPrice(id);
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
          el('span', { class: 'shop-name' }, def.name, el('small', {}, `Você tem ${countOf(s.inventory, id)}`)),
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
              { class: 'shop-row', type: 'button', 'data-sell': id, onclick: () => this.result(sell(s, id, 1)) },
              el('span', { class: 'shop-icon' }, ITEMS[id].icon),
              el('span', { class: 'shop-name' }, ITEMS[id].name, el('small', {}, `${qty}×`)),
              el('span', { class: 'shop-price' }, `+✦ ${sellPrice(id)}`),
            ),
          )
        : [el('p', { class: 'hint' }, 'Sua bolsa está vazia.')]),
    );
  }
}
