/**
 * Estado salvo da fase 31: a Toca decorada, as masmorras feitas e os ovos de ninho pegos.
 * Fica em `session.mundo`. Save antigo (sem o campo) abre com a Toca nova e nada feito.
 * Os eventos do mundo (meteoros, migração, ninhos ativos) não são salvos: saem da semente e do
 * relógio; o que o jogador colheu deles vai em `session.harvested`, como os veios.
 */
import type { BossId } from '../data/bosses';
import { isPecaId, PECAS, type PecaId } from '../data/decoracao';
import type { ItemId } from '../data/items';
import { MASMORRA_IDS, type MasmorraId } from '../data/lugares31';
import { addItem, countOf, removeItem, type Inventory } from './inventory';
import { colocarPeca, criarToca, tocaDoSave, tirarPeca, type ContextoToca, type Motivo, type PecaColocada, type TocaState } from './toca';

import { t } from '../i18n';
export interface MasmorraProgresso {
  feita: boolean;
  /** O baú da masmorra já foi aberto (a recompensa sai uma vez só). */
  bau: boolean;
}

export interface MundoState {
  toca: TocaState;
  masmorras: Partial<Record<MasmorraId, MasmorraProgresso>>;
  /** Ovos de ninho pegos no total (libera o Ninho vazio da Toca). */
  ovos: number;
}

export function criarMundo(): MundoState {
  return { toca: criarToca(), masmorras: {}, ovos: 0 };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Lê o estado da fase 31 de um save, validando cada campo. Qualquer coisa estranha vira o padrão. */
export function mundoDoSave(v: unknown): MundoState {
  if (!isObj(v)) return criarMundo();
  const masmorras: MundoState['masmorras'] = {};
  const m = isObj(v.masmorras) ? v.masmorras : {};
  for (const id of MASMORRA_IDS) {
    const p = m[id];
    if (!isObj(p)) continue;
    const feita = p.feita === true;
    const bau = p.bau === true;
    if (feita || bau) masmorras[id] = { feita, bau };
  }
  const ovos = Math.max(0, Math.min(9999, Math.floor(Number(v.ovos) || 0)));
  return { toca: tocaDoSave(v.toca), masmorras, ovos };
}

export const masmorrasFeitas = (m: MundoState): MasmorraId[] => MASMORRA_IDS.filter((id) => m.masmorras[id]?.feita);

/** Marca a masmorra como feita. Devolve true só na primeira vez (conquista, diário). */
export function concluirMasmorra(m: MundoState, id: MasmorraId): boolean {
  const p = m.masmorras[id] ?? { feita: false, bau: false };
  const primeira = !p.feita;
  m.masmorras[id] = { ...p, feita: true };
  return primeira;
}

/** Abre o baú da masmorra: a recompensa sai uma vez só. Devolve o que entrou na bolsa. */
export function abrirBauDaMasmorra(
  m: MundoState,
  id: MasmorraId,
  inv: Inventory,
  recompensa: ReadonlyArray<{ item: ItemId; qtd: number }>,
): Array<[ItemId, number]> {
  const p = m.masmorras[id] ?? { feita: false, bau: false };
  if (p.bau) return [];
  const got: Array<[ItemId, number]> = [];
  for (const r of recompensa) {
    const n = addItem(inv, r.item, r.qtd);
    if (n > 0) got.push([r.item, n]);
  }
  m.masmorras[id] = { ...p, bau: true };
  return got;
}

/** Contexto da Toca a partir da bolsa e do que o jogador já fez. */
export function contextoToca(m: MundoState, inv: Inventory, chefesVencidos: readonly BossId[]): ContextoToca {
  return {
    quantos: (item) => countOf(inv, item),
    gastar: (item, qtd) => {
      removeItem(inv, item, qtd);
    },
    chefes: chefesVencidos,
    masmorras: masmorrasFeitas(m),
    ovos: m.ovos,
  };
}

/** Atalhos para a tela de decoração. */
export function decorar(m: MundoState, inv: Inventory, chefes: readonly BossId[], c: PecaColocada): Motivo | null {
  return colocarPeca(m.toca, c, contextoToca(m, inv, chefes));
}

export const guardarPeca = (m: MundoState, n: number): boolean => tirarPeca(m.toca, n);

/** Peças que a tela de decoração mostra: todas, com o que falta para cada uma. */
export function catalogoParaTela(m: MundoState, inv: Inventory, chefes: readonly BossId[]): Array<{ id: PecaId; guardadas: number; falta: string | null }> {
  const ctx = contextoToca(m, inv, chefes);
  return (Object.keys(PECAS) as PecaId[]).filter(isPecaId).map((id) => {
    const def = PECAS[id];
    const guardadas = m.toca.guardadas[id] ?? 0;
    let falta: string | null = null;
    if (guardadas === 0) {
      const r = def.requisito;
      if (r && r.tipo === 'chefe' && !ctx.chefes.includes(r.id)) falta = t('sistemas.mundo.catalogoParaTela.venca_chefe');
      else if (r && r.tipo === 'masmorra' && !ctx.masmorras.includes(r.id)) falta = t('sistemas.mundo.catalogoParaTela.conclua_masmorra');
      else if (r && r.tipo === 'ovos' && ctx.ovos < r.qtd) falta = t('sistemas.mundo.catalogoParaTela.pegue_ovo_ninho');
      else if (def.custo.some((k) => ctx.quantos(k.item) < k.qtd)) falta = t('sistemas.mundo.catalogoParaTela.faltam_materiais');
    }
    return { id, guardadas, falta };
  });
}
