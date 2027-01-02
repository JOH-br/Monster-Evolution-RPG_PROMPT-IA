import type { KeyValueStore } from '../core/storage';
import { PLACAR_MAX } from '../data/fimDeJogo';
import type { RecordeLocal } from './extrasState';
import type { Session } from './session';

import { t as tr } from '../i18n';
/**
 * Placar local (fase 38). Fica no aparelho, numa chave própria, fora dos saves: importar ou apagar um save
 * não apaga o placar. Os recordes que um save traz entram no placar sem duplicar. O placar online é da fase 33,
 * que o dono adiou.
 */
export const PLACAR_KEY = 'mer.placar.v1';

export interface Placar {
  v: 1;
  modos: Record<string, RecordeLocal[]>;
}

export const placarVazio = (): Placar => ({ v: 1, modos: {} });

/** Modos em que menos é melhor (tempo). */
export const menorMelhor = (modo: string): boolean => modo === 'chefes';

export const NOME_MODO = (modo: string): string =>
  modo === 'chefes'
    ? tr('sistemas.placar.NOME_MODO.corrida_chefes')
    : modo === 'semFim'
      ? tr('sistemas.placar.NOME_MODO.fenda_sem_fim')
      : modo === 'fenda'
        ? tr('sistemas.placar.NOME_MODO.fenda')
        : modo.startsWith('semana:')
          ? tr('sistemas.placar.NOME_MODO.desafio_semana')
          : modo;

/** Comparação sem depender do idioma do aparelho: minúsculas, sem acento, por código. */
const chaveNome = (n: string): string =>
  n
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Ordem: pontuação (ou menor tempo); empate, quem fez primeiro; empate no mesmo instante, o nome. */
export function compararRecordes(modo: string): (a: RecordeLocal, b: RecordeLocal) => number {
  const sinal = menorMelhor(modo) ? 1 : -1;
  return (a, b) => {
    if (a.pontos !== b.pontos) return sinal * (a.pontos - b.pontos);
    if (a.em !== b.em) return a.em - b.em;
    const na = chaveNome(a.nome);
    const nb = chaveNome(b.nome);
    return na < nb ? -1 : na > nb ? 1 : 0;
  };
}

const chaveRecorde = (r: RecordeLocal): string => `${r.modo}|${r.nome}|${r.pontos}|${r.em}`;

/**
 * Põe uma entrada no placar do modo, ordena e corta em 10. Devolve a posição (1 = primeiro), ou null se ficou
 * de fora ou já estava lá.
 */
export function registrarNoPlacar(p: Placar, r: RecordeLocal): number | null {
  const lista = (p.modos[r.modo] ??= []);
  if (lista.some((x) => chaveRecorde(x) === chaveRecorde(r))) return null;
  lista.push({ ...r });
  lista.sort(compararRecordes(r.modo));
  if (lista.length > PLACAR_MAX) lista.length = PLACAR_MAX;
  const i = lista.findIndex((x) => chaveRecorde(x) === chaveRecorde(r));
  return i >= 0 ? i + 1 : null;
}

export const topo = (p: Placar, modo: string): RecordeLocal[] => [...(p.modos[modo] ?? [])];

/** Depois de importar um save: os recordes dele entram no placar (sem duplicar). Devolve quantos entraram. */
export function mesclarRecordesDoSave(p: Placar, s: Session): number {
  let n = 0;
  for (const r of s.extras.fim.recordes) if (registrarNoPlacar(p, r) !== null) n++;
  return n;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export function sanitizePlacar(raw: unknown): Placar {
  const p = placarVazio();
  if (!isObj(raw) || !isObj(raw.modos)) return p;
  for (const [modo, lista] of Object.entries(raw.modos).slice(0, 300)) {
    if (!/^[a-zA-Z]+(:\d+)?$/.test(modo) || modo.length > 20 || !Array.isArray(lista)) continue;
    for (const e of lista.slice(0, PLACAR_MAX * 2)) {
      if (!isObj(e) || typeof e.pontos !== 'number' || !Number.isFinite(e.pontos)) continue;
      const nome = typeof e.nome === 'string' && e.nome.trim() ? e.nome.slice(0, 20) : '???';
      const em = typeof e.em === 'number' && Number.isFinite(e.em) ? Math.max(0, Math.round(e.em)) : 0;
      registrarNoPlacar(p, { modo, nome, pontos: Math.max(0, Math.min(1e9, Math.round(e.pontos))), em });
    }
  }
  return p;
}

export function carregarPlacar(store: KeyValueStore): Placar {
  const t = store.get(PLACAR_KEY);
  if (!t) return placarVazio();
  try {
    return sanitizePlacar(JSON.parse(t));
  } catch {
    return placarVazio();
  }
}

export function salvarPlacar(store: KeyValueStore, p: Placar): void {
  store.set(PLACAR_KEY, JSON.stringify(p));
}
