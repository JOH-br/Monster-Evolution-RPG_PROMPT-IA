/**
 * A Toca do monstro (fase 31): uma sala de 12 × 10 ladrilhos de 1 m que o jogador decora com o que
 * acha e forja. Regras puras:
 * - a peça cabe na sala e não sobrepõe outra da mesma camada (tapete fica embaixo de móvel);
 * - peça de parede só encostada numa parede, nunca na porta;
 * - a porta e o ladrilho em frente a ela ficam livres de móveis;
 * - todo móvel continua alcançável a partir da porta (ninguém se tranca na própria casa);
 * - no máximo 40 peças.
 * A decoração vai no save (`session.mundo.toca`).
 */
import type { BossId } from '../data/bosses';
import { isPecaId, PECAS, type PecaDef, type PecaId } from '../data/decoracao';
import type { ItemId } from '../data/items';
import type { MasmorraId } from '../data/lugares31';
import type { GradeEspaco } from '../world/espacos';

export const TOCA_W = 12;
export const TOCA_H = 10;
/** Ladrilho da porta (parede sul) e o ladrilho em frente a ela. */
export const TOCA_PORTA = { i: 6, j: TOCA_H - 1 } as const;
export const TOCA_MAX_PECAS = 40;
export const CONFORTO_MAX = 100;

export interface PecaColocada {
  peca: PecaId;
  i: number;
  j: number;
  /** 0 = sem girar, 1 = girada 90° (troca largura e fundo). */
  rot: 0 | 1;
}

export interface TocaState {
  pecas: PecaColocada[];
  /** Peças já feitas e tiradas da sala, guardadas para pôr de novo sem pagar. */
  guardadas: Partial<Record<PecaId, number>>;
}

/** Toca nova: a cama de palha encostada na parede norte. */
export function criarToca(): TocaState {
  return { pecas: [{ peca: 'camaPalha', i: 1, j: 0, rot: 0 }], guardadas: {} };
}

/** Ladrilhos que uma peça ocupa. */
export function ocupa(c: PecaColocada): Array<{ i: number; j: number }> {
  const def = PECAS[c.peca];
  const w = c.rot ? def.d : def.w;
  const d = c.rot ? def.w : def.d;
  const out: Array<{ i: number; j: number }> = [];
  for (let dj = 0; dj < d; dj++) for (let di = 0; di < w; di++) out.push({ i: c.i + di, j: c.j + dj });
  return out;
}

const naBorda = (t: { i: number; j: number }) => t.i === 0 || t.j === 0 || t.i === TOCA_W - 1 || t.j === TOCA_H - 1;
const ehPorta = (t: { i: number; j: number }) => t.i === TOCA_PORTA.i && (t.j === TOCA_PORTA.j || t.j === TOCA_PORTA.j - 1);

export type Motivo = 'fora' | 'sobrepoe' | 'parede' | 'porta' | 'tranca' | 'limite' | 'custo' | 'requisito' | 'peca';

/** Confere se a peça pode ficar ali, dada a Toca atual. Devolve null se pode, ou o motivo. */
export function motivoParaNaoColocar(t: TocaState, c: PecaColocada): Motivo | null {
  if (!isPecaId(c.peca)) return 'peca';
  if (t.pecas.length >= TOCA_MAX_PECAS) return 'limite';
  const def = PECAS[c.peca];
  const cel = ocupa(c);
  if (cel.some((x) => x.i < 0 || x.j < 0 || x.i >= TOCA_W || x.j >= TOCA_H)) return 'fora';
  if (def.camada === 'parede') {
    // Toda a peça encostada na mesma parede, e nunca na porta.
    const norte = cel.every((x) => x.j === 0);
    const sul = cel.every((x) => x.j === TOCA_H - 1);
    const oeste = cel.every((x) => x.i === 0);
    const leste = cel.every((x) => x.i === TOCA_W - 1);
    if (!(norte || sul || oeste || leste) || !cel.every(naBorda)) return 'parede';
    if (cel.some((x) => x.j === TOCA_PORTA.j && Math.abs(x.i - TOCA_PORTA.i) <= 1)) return 'porta';
  } else if (def.camada === 'movel' && cel.some(ehPorta)) {
    return 'porta';
  }
  const mesma = t.pecas.filter((o) => PECAS[o.peca].camada === def.camada);
  const usados = new Set(mesma.flatMap((o) => ocupa(o).map((x) => x.j * TOCA_W + x.i)));
  if (cel.some((x) => usados.has(x.j * TOCA_W + x.i))) return 'sobrepoe';
  if (def.camada === 'movel' && !tudoAlcancavel([...t.pecas, c])) return 'tranca';
  return null;
}

/** Ladrilhos bloqueados por móveis. */
function bloqueio(pecas: readonly PecaColocada[]): Set<number> {
  return new Set(pecas.filter((o) => PECAS[o.peca].camada === 'movel').flatMap((o) => ocupa(o).map((x) => x.j * TOCA_W + x.i)));
}

/** Todo móvel tem um ladrilho livre vizinho que se alcança andando a partir da porta. */
export function tudoAlcancavel(pecas: readonly PecaColocada[]): boolean {
  const bloq = bloqueio(pecas);
  const inicio = TOCA_PORTA.j * TOCA_W + TOCA_PORTA.i;
  if (bloq.has(inicio)) return false;
  const visto = new Set<number>([inicio]);
  const fila = [inicio];
  while (fila.length) {
    const k = fila.pop()!;
    const i = k % TOCA_W;
    const j = Math.floor(k / TOCA_W);
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= TOCA_W || nj >= TOCA_H) continue;
      const nk = nj * TOCA_W + ni;
      if (visto.has(nk) || bloq.has(nk)) continue;
      visto.add(nk);
      fila.push(nk);
    }
  }
  return pecas
    .filter((o) => PECAS[o.peca].camada === 'movel')
    .every((o) =>
      ocupa(o).some(({ i, j }) =>
        [
          [i + 1, j],
          [i - 1, j],
          [i, j + 1],
          [i, j - 1],
        ].some(([a, b]) => visto.has(b * TOCA_W + a)),
      ),
    );
}

/** O que o jogador tem e já fez, para pagar o custo e conferir o requisito de uma peça. */
export interface ContextoToca {
  quantos(item: ItemId): number;
  gastar(item: ItemId, qtd: number): void;
  chefes: readonly BossId[];
  masmorras: readonly MasmorraId[];
  ovos: number;
}

export function requisitoCumprido(def: PecaDef, ctx: ContextoToca): boolean {
  const r = def.requisito;
  if (!r) return true;
  if (r.tipo === 'chefe') return ctx.chefes.includes(r.id);
  if (r.tipo === 'masmorra') return ctx.masmorras.includes(r.id);
  return ctx.ovos >= r.qtd;
}

/** Se dá para fazer (ou já há uma guardada) uma peça agora. */
export function podeFazer(t: TocaState, id: PecaId, ctx: ContextoToca): boolean {
  if ((t.guardadas[id] ?? 0) > 0) return true;
  const def = PECAS[id];
  if (!requisitoCumprido(def, ctx)) return false;
  // Troféus e a peça inicial são únicos: só uma de cada na Toca.
  if ((def.origem === 'trofeu' || def.origem === 'inicial') && t.pecas.some((o) => o.peca === id)) return false;
  return def.custo.every((c) => ctx.quantos(c.item) >= c.qtd);
}

/**
 * Põe uma peça: usa uma guardada se houver; senão paga o custo (e confere o requisito).
 * Devolve null se deu certo, ou o motivo.
 */
export function colocarPeca(t: TocaState, c: PecaColocada, ctx: ContextoToca): Motivo | null {
  const m = motivoParaNaoColocar(t, c);
  if (m) return m;
  const guardada = t.guardadas[c.peca] ?? 0;
  if (guardada > 0) {
    t.guardadas[c.peca] = guardada - 1;
  } else {
    const def = PECAS[c.peca];
    if (!requisitoCumprido(def, ctx)) return 'requisito';
    if (!podeFazer(t, c.peca, ctx)) return 'custo';
    for (const k of def.custo) ctx.gastar(k.item, k.qtd);
  }
  t.pecas.push({ peca: c.peca, i: c.i, j: c.j, rot: c.rot });
  return null;
}

/** Tira a peça n da sala e a guarda (pode pôr de novo sem pagar). */
export function tirarPeca(t: TocaState, n: number): boolean {
  const c = t.pecas[n];
  if (!c) return false;
  const resto = t.pecas.filter((_, k) => k !== n);
  t.pecas = resto;
  t.guardadas[c.peca] = (t.guardadas[c.peca] ?? 0) + 1;
  return true;
}

/**
 * Conforto da Toca, de 0 a 100: cada peça soma o seu valor (repetidas valem a metade), mais 3 por
 * camada usada (chão, móvel, parede) e 2 por peça de luz (até 3). Vira bônus de descanso.
 */
export function confortoDaToca(t: TocaState): number {
  const vistas = new Set<PecaId>();
  let soma = 0;
  let luzes = 0;
  const camadas = new Set<string>();
  for (const c of t.pecas) {
    const def = PECAS[c.peca];
    soma += vistas.has(c.peca) ? def.conforto / 2 : def.conforto;
    vistas.add(c.peca);
    camadas.add(def.camada);
    if (def.luz) luzes++;
  }
  return Math.min(CONFORTO_MAX, Math.round(soma + camadas.size * 3 + Math.min(3, luzes) * 2));
}

/** Multiplicador da recuperação ao dormir na Toca: até +50% com conforto 100. */
export const bonusDescanso = (conforto: number): number => 1 + Math.max(0, Math.min(CONFORTO_MAX, conforto)) / 200;

/** A sala no formato dos espaços: parede em volta (uma borda de 1 ladrilho), móveis sólidos, porta aberta. */
export function gradeDaToca(t: TocaState): GradeEspaco {
  const bloq = bloqueio(t.pecas);
  return {
    W: TOCA_W + 2,
    H: TOCA_H + 2,
    ladrilho: 1,
    solido: (i, j) => {
      const a = i - 1;
      const b = j - 1;
      if (a === TOCA_PORTA.i && b === TOCA_H) return false; // o vão da porta, na parede sul
      if (a < 0 || b < 0 || a >= TOCA_W || b >= TOCA_H) return true;
      return bloq.has(b * TOCA_W + a);
    },
    altura: () => 0,
  };
}

// ---------- Save ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Lê a Toca de um save. Peça desconhecida ou que não cabe é descartada; sem Toca, volta a nova. */
export function tocaDoSave(v: unknown): TocaState {
  if (!isObj(v) || !Array.isArray(v.pecas)) return criarToca();
  const t: TocaState = { pecas: [], guardadas: {} };
  for (const raw of v.pecas) {
    if (!isObj(raw) || !isPecaId(raw.peca)) continue;
    const c: PecaColocada = { peca: raw.peca, i: Math.round(Number(raw.i)), j: Math.round(Number(raw.j)), rot: raw.rot === 1 ? 1 : 0 };
    if (!Number.isFinite(c.i) || !Number.isFinite(c.j)) continue;
    if (motivoParaNaoColocar(t, c) === null) t.pecas.push(c);
  }
  if (isObj(v.guardadas)) {
    for (const [k, n] of Object.entries(v.guardadas)) {
      const q = Math.floor(Number(n));
      if (isPecaId(k) && q > 0) t.guardadas[k] = Math.min(99, q);
    }
  }
  return t;
}
