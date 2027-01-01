/**
 * Economia viva (phase 32): cada compra sobe o preço de um item e cada venda o derruba, dentro de ±30%,
 * e o desvio se recupera sozinho com os dias do jogo. Pure: a tela e a bolsa leem e escrevem aqui.
 */
import { ITEMS, SELL_SHARE, type ItemId } from '../data/items';
import { MARKET } from '../data/market';

export interface MarketState {
  /** The in-game day the pressures were last settled to. */
  day: number;
  /** Deviation of each item's price from its base, as a fraction (-0.3..0.3). Only non-zero entries are kept. */
  pressure: Partial<Record<ItemId, number>>;
}

export const emptyMarket = (): MarketState => ({ day: 0, pressure: {} });

/** The deviation a price has on `day`, with the days since the last settle already recovered (does not change the state). */
export function pressureOf(m: MarketState, id: ItemId, day: number): number {
  const p = m.pressure[id] ?? 0;
  const room = Math.max(0, day - m.day) * MARKET.recoverPerDay;
  if (p > 0) return Math.max(0, p - room);
  return Math.min(0, p + room);
}

/** Brings every deviation up to `day` (the days that passed recover). */
export function settleMarket(m: MarketState, day: number): void {
  for (const id of Object.keys(m.pressure) as ItemId[]) {
    const p = pressureOf(m, id, day);
    if (p === 0) delete m.pressure[id];
    else m.pressure[id] = p;
  }
  m.day = Math.max(m.day, day);
}

/**
 * Records a trade: buying pushes the price up, selling pushes it down, each unit by MARKET.stepPerUnit,
 * never past MARKET.limit. Settles the market to `day` first.
 */
export function tradeMarket(m: MarketState, id: ItemId, qty: number, kind: 'comprar' | 'vender', day: number): void {
  settleMarket(m, day);
  const sign = kind === 'comprar' ? 1 : -1;
  const p = Math.max(-MARKET.limit, Math.min(MARKET.limit, (m.pressure[id] ?? 0) + sign * qty * MARKET.stepPerUnit));
  if (Math.abs(p) < 1e-9) delete m.pressure[id];
  else m.pressure[id] = p;
}

/** Price of one unit now: what the merchant charges (comprar) or pays (vender). Never below 1 Brilho. */
export function priceOf(m: MarketState, id: ItemId, day: number, kind: 'comprar' | 'vender'): number {
  const mult = 1 + pressureOf(m, id, day);
  if (kind === 'comprar') return Math.max(1, Math.round(ITEMS[id].value * mult));
  return Math.max(1, Math.floor(ITEMS[id].value * SELL_SHARE * mult));
}
