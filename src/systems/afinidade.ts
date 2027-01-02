import { ITEMS, type ItemId } from '../data/items';
import {
  AFINIDADE_MAX,
  CORACOES_HISTORIA,
  CORACOES_MAX,
  GANHO,
  MEMORIA_PRESENTES,
  MORADORES,
  PONTOS_POR_CORACAO,
  REACAO_LABEL,
  type Reacao,
} from '../data/moradores';
import { NPCS, type NpcId } from '../data/npcs';
import { RECEITAS } from '../data/receitas';
import { aprenderReceita, novaAfinidade, somarAfinidade, type AfinidadeNpc } from './extrasState';
import { addItem, countOf, removeItem } from './inventory';
import type { Session } from './session';
import { dayOf } from './training';

import { t } from '../i18n';
/**
 * Afinidade com os moradores (fase 37): conversa do dia, um presente por dia em faixas, dia favorito,
 * corações, histórias curtas e os presentes dos marcos de 3 e 5 corações.
 */

export const afinidadeDe = (s: Session, npc: NpcId): AfinidadeNpc => (s.extras.afinidade[npc] ??= novaAfinidade());
export const coracoes = (pontos: number): number => Math.min(CORACOES_MAX, Math.floor(pontos / PONTOS_POR_CORACAO));
export const coracoesDe = (s: Session, npc: NpcId): number => coracoes(s.extras.afinidade[npc]?.pontos ?? 0);
export const diaDaSemana = (dia: number): number => ((dia % 7) + 7) % 7;

const FAIXAS: readonly Reacao[] = ['amado', 'gosta', 'neutro', 'naoGosta'];

/** Como o morador recebe um item, antes da repetição. */
export function gostoDe(npc: NpcId, item: ItemId): Reacao {
  const m = MORADORES[npc];
  if (m.amados.includes(item)) return 'amado';
  if (m.gosta.includes(item)) return 'gosta';
  if (m.naoGosta.includes(item)) return 'naoGosta';
  return 'neutro';
}

/** A reação de verdade: um item repetido entre os últimos presentes cai uma faixa (neutro não vira "não gostou"). */
export function reacaoA(s: Session, npc: NpcId, item: ItemId): Reacao {
  const base = gostoDe(npc, item);
  const repetido = (s.extras.afinidade[npc]?.ultimos ?? []).includes(item);
  if (!repetido || base === 'neutro' || base === 'naoGosta') return base;
  return FAIXAS[FAIXAS.indexOf(base) + 1];
}

export interface MudancaAfinidade {
  antes: number;
  depois: number;
  /** Corações ganhos agora (para o aviso). */
  coracoesNovos: number;
  /** Histórias que abriram agora. */
  historiasNovas: string[];
  /** Presentes de marco entregues agora. */
  notas: string[];
}

/** Entrega os presentes dos marcos de 3 e 5 corações que ainda faltam. */
function marcos(s: Session, npc: NpcId): string[] {
  const a = afinidadeDe(s, npc);
  const c = coracoes(a.pontos);
  const m = MORADORES[npc];
  const notas: string[] = [];
  if (c >= 3 && !a.marcos.includes(3)) {
    a.marcos.push(3);
    if (m.marco3.receita && aprenderReceita(s.extras, m.marco3.receita))
      notas.push(t('sistemas.afinidade.marcos.receita_nova', { nome: RECEITAS[m.marco3.receita].nome }));
    else if (addItem(s.inventory, m.marco3.item[0], m.marco3.item[1])) notas.push(`${m.marco3.item[1]}× ${ITEMS[m.marco3.item[0]].name}`);
  }
  if (c >= 5 && !a.marcos.includes(5)) {
    a.marcos.push(5);
    if (addItem(s.inventory, m.marco5[0], m.marco5[1])) notas.push(`${m.marco5[1]}× ${ITEMS[m.marco5[0]].name}`);
  }
  return notas;
}

/** Soma pontos e devolve o que mudou (corações, histórias e marcos). */
export function ganharAfinidade(s: Session, npc: NpcId, n: number): MudancaAfinidade {
  const antes = afinidadeDe(s, npc).pontos;
  const depois = somarAfinidade(s.extras, npc, n);
  const historiasNovas = CORACOES_HISTORIA.map((h, i) => (coracoes(antes) < h && coracoes(depois) >= h ? MORADORES[npc].historias[i] : null)).filter(
    (x): x is string => !!x,
  );
  return { antes, depois, coracoesNovos: Math.max(0, coracoes(depois) - coracoes(antes)), historiasNovas, notas: marcos(s, npc) };
}

/** A conversa do dia: +2, uma vez por dia. */
export function conversarHoje(s: Session, npc: NpcId): MudancaAfinidade | null {
  const a = afinidadeDe(s, npc);
  const dia = dayOf(s.clock);
  if (a.conversa === dia) return null;
  a.conversa = dia;
  return ganharAfinidade(s, npc, GANHO.conversa);
}

export interface PresenteResult {
  ok: boolean;
  message: string;
  reacao?: Reacao;
  ganho?: number;
  mudanca?: MudancaAfinidade;
}

export const presenteHojeDado = (s: Session, npc: NpcId): boolean => (s.extras.afinidade[npc]?.presente ?? -1) === dayOf(s.clock);
export const diaFavoritoHoje = (s: Session, npc: NpcId): boolean => diaDaSemana(dayOf(s.clock)) === MORADORES[npc].diaFavorito;

/** Um presente por dia por morador. Amado +8, gostou +4, neutro +1, não gostou −2; o dia favorito dobra. */
export function darPresente(s: Session, npc: NpcId, item: ItemId): PresenteResult {
  if (presenteHojeDado(s, npc)) return { ok: false, message: t('sistemas.afinidade.darPresente.ja_ganhou_presente_hoje', { nome: NPCS[npc].name }) };
  if (countOf(s.inventory, item) < 1) return { ok: false, message: t('sistemas.afinidade.darPresente.voce_nao_tem', { nome: ITEMS[item].name }) };
  if (ITEMS[item].kind === 'runa') return { ok: false, message: t('sistemas.afinidade.darPresente.runas_sao_preciosas_demais') };
  const reacao = reacaoA(s, npc, item);
  const base = GANHO[reacao];
  const ganho = diaFavoritoHoje(s, npc) && base > 0 ? base * 2 : base;
  removeItem(s.inventory, item, 1);
  const a = afinidadeDe(s, npc);
  a.presente = dayOf(s.clock);
  a.ultimos = [...a.ultimos, item].slice(-MEMORIA_PRESENTES);
  const mudanca = ganharAfinidade(s, npc, ganho);
  const fala = reacao === 'amado' ? MORADORES[npc].obrigado : `${NPCS[npc].name}: ${REACAO_LABEL[reacao]}`;
  return { ok: true, message: fala, reacao, ganho, mudanca };
}

/** As histórias já abertas de um morador (uma, duas ou três). */
export const historiasAbertas = (s: Session, npc: NpcId): string[] => MORADORES[npc].historias.filter((_, i) => coracoesDe(s, npc) >= CORACOES_HISTORIA[i]);

/** Resumo para a tela de moradores. */
export function resumoMorador(
  s: Session,
  npc: NpcId,
): { pontos: number; coracoes: number; max: number; presenteHoje: boolean; favoritoHoje: boolean; historias: number } {
  const pontos = s.extras.afinidade[npc]?.pontos ?? 0;
  return {
    pontos,
    coracoes: coracoes(pontos),
    max: AFINIDADE_MAX,
    presenteHoje: presenteHojeDado(s, npc),
    favoritoHoje: diaFavoritoHoje(s, npc),
    historias: historiasAbertas(s, npc).length,
  };
}
