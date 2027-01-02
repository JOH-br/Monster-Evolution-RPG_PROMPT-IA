import { BUFF_EFFECT, BUFF_LABEL, ITEMS, type BuffEffect, type BuffId, type ItemId } from '../data/items';
import { ESTACOES, RECEITA_IDS, RECEITAS, type EstacaoId, type ReceitaId } from '../data/receitas';
import { addItem, countOf, removeItem, spaceFor } from './inventory';
import type { Session } from './session';

import { t } from '../i18n';
/**
 * Culinária e poções (fase 36). Cozinhar troca ingredientes por um item de consumo; comer ou beber usa o
 * caminho normal (session.consume), que liga o efeito como um buff com duração. Frio e calor já entram em
 * toleranceMods; o resto dos efeitos o jogo lê em modificadoresDeEfeito.
 */

export interface Falta {
  item: ItemId;
  tem: number;
  precisa: number;
}

export const conhece = (s: Session, id: ReceitaId): boolean => s.extras.receitas.includes(id);

export function faltasDe(s: Session, id: ReceitaId): Falta[] {
  return RECEITAS[id].ingredientes.map(([item, precisa]) => ({ item, tem: countOf(s.inventory, item), precisa })).filter((f) => f.tem < f.precisa);
}

/** A estação em que o monstro está (o forno da Geada só depois de construído). */
export function estacaoPerto(s: Session, x: number, z: number): EstacaoId | null {
  for (const e of ESTACOES) {
    if (e.obra && !(s.world.builds[e.obra.village] ?? []).includes(e.obra.build)) continue;
    if (Math.hypot(x - e.x, z - e.z) <= e.raio) return e.estacao;
  }
  return null;
}

export interface CozinharResult {
  ok: boolean;
  message: string;
  item?: ItemId;
}

export function cozinhar(s: Session, id: ReceitaId, estacao: EstacaoId | null): CozinharResult {
  const r = RECEITAS[id];
  if (!conhece(s, id)) return { ok: false, message: t('sistemas.culinaria.cozinhar.voce_ainda_nao_sabe') };
  if (estacao !== r.estacao)
    return {
      ok: false,
      message: r.estacao === 'fogueira' ? t('sistemas.culinaria.cozinhar.isso_faz_numa_fogueira') : t('sistemas.culinaria.cozinhar.isso_faz_caldeirao'),
    };
  const falta = faltasDe(s, id)[0];
  if (falta) return { ok: false, message: t('sistemas.culinaria.cozinhar.faltam', { valor: falta.precisa - falta.tem, nome: ITEMS[falta.item].name }) };
  // O resultado precisa caber: se um ingrediente libera um espaço, ele conta.
  const liberados = r.ingredientes.some(([item, n]) => countOf(s.inventory, item) === n);
  if (spaceFor(s.inventory, r.resultado, 1) < 1 && !liberados) return { ok: false, message: t('sistemas.culinaria.cozinhar.bolsa_esta_cheia') };
  for (const [item, n] of r.ingredientes) removeItem(s.inventory, item, n);
  addItem(s.inventory, r.resultado, 1);
  s.extras.cozinhados++;
  return { ok: true, message: t('sistemas.culinaria.cozinhar.pronto', { nome: r.nome }), item: r.resultado };
}

/** As receitas do livro: as conhecidas primeiro, com o que falta. */
export function livro(s: Session): Array<{ id: ReceitaId; conhecida: boolean; faltas: Falta[] }> {
  return RECEITA_IDS.map((id) => ({ id, conhecida: conhece(s, id), faltas: faltasDe(s, id) })).sort((a, b) => Number(b.conhecida) - Number(a.conhecida));
}

// ---------- Efeitos ----------

export interface Modificadores {
  /** Graus a mais de tolerância. */
  frio: number;
  calor: number;
  /** Multiplicadores (1 = normal). */
  nado: number;
  dano: number;
  defesa: number;
  pulo: number;
  /** Multiplicador da queda de fome. */
  fome: number;
  energia: number;
  /** Vida por segundo. */
  regen: number;
  visaoNoturna: boolean;
  quedaLenta: boolean;
}

const soma = (s: Session, k: keyof BuffEffect): number => s.buffs.reduce((n, b) => n + (BUFF_EFFECT[b.id]?.[k] ?? 0), 0);

/** O que os buffs ativos fazem agora. Efeitos de mesmo tipo (de itens diferentes) somam. */
export function modificadoresDeEfeito(s: Session): Modificadores {
  return {
    frio: soma(s, 'cold'),
    calor: soma(s, 'heat'),
    nado: 1 + soma(s, 'nado'),
    dano: 1 + soma(s, 'dano'),
    defesa: 1 + soma(s, 'defesa'),
    pulo: 1 + soma(s, 'pulo'),
    fome: Math.max(0.2, 1 + soma(s, 'fome')),
    energia: 1 + soma(s, 'energia'),
    regen: soma(s, 'regen'),
    visaoNoturna: soma(s, 'visao') > 0,
    quedaLenta: soma(s, 'quedaLenta') > 0,
  };
}

/** Para o HUD: os efeitos ativos com o tempo que falta. */
export const efeitosAtivos = (s: Session): Array<{ id: BuffId; label: string; segundos: number }> =>
  s.buffs.map((b) => ({ id: b.id, label: BUFF_LABEL[b.id], segundos: Math.ceil(b.remaining) }));
