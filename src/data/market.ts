/**
 * Economia viva (phase 32): o preço de cada item sobe com as compras e cai com as vendas, e volta
 * ao normal em poucos dias do jogo. Os valores são a fração do preço-base.
 */
export const MARKET = {
  /** Maior desvio para cima ou para baixo (30%). */
  limit: 0.3,
  /** Quanto cada unidade comprada (ou vendida) mexe no preço. */
  stepPerUnit: 0.02,
  /** Quanto do desvio volta ao normal a cada dia do jogo (30% some em 3 dias). */
  recoverPerDay: 0.1,
} as const;
