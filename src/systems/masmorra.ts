/**
 * Masmorras curtas com quebra-cabeças (fase 31). Regras puras sobre a grade da masmorra:
 * alavancas, placas de pressão, blocos empurráveis, portas com condição ou sequência, e obstáculos
 * que um elemento abre (gelo e cipó com fogo, ponte de terra, turbina de vento, cristal de luz).
 *
 * As mesmas funções servem ao jogo (a cada quadro) e ao resolvedor (`resolverMasmorra`), que prova
 * em teste que cada masmorra tem solução só com o que há dentro dela.
 */
import type { ElementId } from '../data/elements';
import { MASMORRAS, type MasmorraDef } from '../data/masmorras';
import type { MasmorraId } from '../data/lugares31';
import { lerGrade, type GradeEspaco } from '../world/espacos';

import { t as tr } from '../i18n';
/** Lado de um ladrilho de masmorra (m). */
export const LADRILHO_MASMORRA = 2;
/** Altura do chão e do fundo do fosso (m). */
export const ALTURA_FOSSO = -3;

export type Direcao = 'n' | 's' | 'l' | 'o';
export const DIRECOES: readonly Direcao[] = ['n', 's', 'l', 'o'];
export const PASSO: Record<Direcao, [number, number]> = { n: [0, -1], s: [0, 1], l: [1, 0], o: [-1, 0] };

/** Peças com estado, pela ordem de leitura da grade (linha a linha, da esquerda para a direita). */
export interface Pecas {
  alavancas: Array<{ i: number; j: number }>;
  placas: Array<{ i: number; j: number }>;
  portas: Array<{ i: number; j: number }>;
  fontes: Array<{ i: number; j: number }>;
  lajes: Array<{ i: number; j: number }>;
  turbinas: Array<{ i: number; j: number }>;
  cristais: Array<{ i: number; j: number }>;
  baus: Array<{ i: number; j: number }>;
  /** Para cada laje, os ladrilhos de fosso que a ponte dela cobre (o fosso ligado à laje). */
  fossoDaLaje: number[][];
  inicio: { i: number; j: number };
  fim: { i: number; j: number };
}

export interface MasmorraEstado {
  def: MasmorraDef;
  W: number;
  H: number;
  pecas: Pecas;
  /** Posição dos blocos, como índice j * W + i. */
  blocos: number[];
  alavancas: boolean[];
  /** Progresso da sequência de cada porta que tem sequência (0 nas outras). */
  sequencia: number[];
  /** Portas de sequência que já abriram de vez. */
  sequenciaFeita: boolean[];
  /** Obstáculos destruídos (gelo e cipó), por índice de ladrilho. */
  destruidos: Set<number>;
  pontes: boolean[];
  turbinas: boolean[];
  cristais: boolean[];
  baus: boolean[];
  /** Carga de elemento que o jogador tirou de uma fonte (uma por vez). */
  carga: ElementId | null;
  /** Masmorra já concluída numa visita anterior: todas as portas abrem. */
  feita: boolean;
}

const idx = (W: number, i: number, j: number) => j * W + i;

/** Lê as peças da grade de uma masmorra. */
export function lerPecas(def: MasmorraDef): Pecas {
  const g = lerGrade(def.grade);
  const p: Pecas = {
    alavancas: [],
    placas: [],
    portas: [],
    fontes: [],
    lajes: [],
    turbinas: [],
    cristais: [],
    baus: [],
    fossoDaLaje: [],
    inicio: { i: -1, j: -1 },
    fim: { i: -1, j: -1 },
  };
  for (let j = 0; j < g.H; j++) {
    for (let i = 0; i < g.W; i++) {
      const c = g.at(i, j);
      if (c === 'L') p.alavancas.push({ i, j });
      else if (c === 'P') p.placas.push({ i, j });
      else if (c === 'D') p.portas.push({ i, j });
      else if (c === 'F') p.fontes.push({ i, j });
      else if (c === 'R') p.lajes.push({ i, j });
      else if (c === 'T') p.turbinas.push({ i, j });
      else if (c === 'C') p.cristais.push({ i, j });
      else if (c === '$') p.baus.push({ i, j });
      else if (c === 'S') p.inicio = { i, j };
      else if (c === 'X') p.fim = { i, j };
    }
  }
  // O fosso de cada laje: os ladrilhos '~' ligados (4 vizinhos) a algum vizinho da laje.
  for (const l of p.lajes) {
    const visto = new Set<number>();
    const fila: Array<[number, number]> = [];
    for (const [di, dj] of Object.values(PASSO)) if (g.at(l.i + di, l.j + dj) === '~') fila.push([l.i + di, l.j + dj]);
    while (fila.length) {
      const [i, j] = fila.pop()!;
      const k = idx(g.W, i, j);
      if (visto.has(k) || g.at(i, j) !== '~') continue;
      visto.add(k);
      for (const [di, dj] of Object.values(PASSO)) fila.push([i + di, j + dj]);
    }
    p.fossoDaLaje.push([...visto].sort((a, b) => a - b));
  }
  return p;
}

/** Estado inicial ao entrar. `feita`: já concluída, então as portas ficam abertas. */
export function criarEstado(def: MasmorraDef, feita = false): MasmorraEstado {
  const g = lerGrade(def.grade);
  const pecas = lerPecas(def);
  const blocos: number[] = [];
  for (let j = 0; j < g.H; j++) for (let i = 0; i < g.W; i++) if (g.at(i, j) === 'B') blocos.push(idx(g.W, i, j));
  return {
    def,
    W: g.W,
    H: g.H,
    pecas,
    blocos,
    alavancas: pecas.alavancas.map(() => false),
    sequencia: pecas.portas.map(() => 0),
    sequenciaFeita: pecas.portas.map(() => false),
    destruidos: new Set(),
    pontes: pecas.lajes.map(() => false),
    turbinas: pecas.turbinas.map(() => false),
    cristais: pecas.cristais.map(() => false),
    baus: pecas.baus.map(() => false),
    carga: null,
    feita,
  };
}

export const masmorraPorId = (id: MasmorraId): MasmorraDef => MASMORRAS[id];

const celula = (m: MasmorraEstado, i: number, j: number): string => (i >= 0 && j >= 0 && i < m.W && j < m.H ? m.def.grade[j][i] : '#');

/** Se a placa k está apertada: o jogador ou um bloco em cima. */
export function placaApertada(m: MasmorraEstado, k: number, jogador: number | null): boolean {
  const p = m.pecas.placas[k];
  const t = idx(m.W, p.i, p.j);
  return t === jogador || m.blocos.includes(t);
}

/** Valor de um sinal da condição de uma porta: `p0` placa, `l0` alavanca, `t0` turbina, `c0` cristal. */
function sinal(m: MasmorraEstado, s: string, jogador: number | null): boolean {
  const k = Number(s.slice(1));
  switch (s[0]) {
    case 'p':
      return placaApertada(m, k, jogador);
    case 'l':
      return m.alavancas[k] === true;
    case 't':
      return m.turbinas[k] === true;
    case 'c':
      return m.cristais[k] === true;
    default:
      return false;
  }
}

/** Se a porta k está aberta agora. Uma porta com o jogador no vão não fecha. */
export function portaAberta(m: MasmorraEstado, k: number, jogador: number | null): boolean {
  if (m.feita) return true;
  const regra = m.def.portas[k];
  const p = m.pecas.portas[k];
  if (jogador === idx(m.W, p.i, p.j)) return true;
  if (regra.sequencia) return m.sequenciaFeita[k];
  return (regra.quando ?? []).every((s) => sinal(m, s, jogador));
}

/** Ladrilho sólido para o jogador. */
export function solidoParaJogador(m: MasmorraEstado, i: number, j: number, jogador: number | null): boolean {
  const c = celula(m, i, j);
  const t = idx(m.W, i, j);
  switch (c) {
    case '#':
    case 'L':
    case 'F':
    case 'T':
    case 'C':
    case '$':
      return true;
    case 'G':
    case 'V':
      return !m.destruidos.has(t);
    case '~':
      return !pontePorCima(m, t);
    case 'D':
      return !portaAberta(
        m,
        m.pecas.portas.findIndex((p) => p.i === i && p.j === j),
        jogador,
      );
    default:
      return m.blocos.includes(t);
  }
}

function pontePorCima(m: MasmorraEstado, t: number): boolean {
  return m.pecas.fossoDaLaje.some((f, k) => m.pontes[k] && f.includes(t));
}

/** Onde um bloco pode entrar: chão livre (inclusive placa, laje e ponte), nunca porta, fosso aberto ou outro bloco. */
function livreParaBloco(m: MasmorraEstado, i: number, j: number): boolean {
  const c = celula(m, i, j);
  const t = idx(m.W, i, j);
  if (m.blocos.includes(t)) return false;
  if (c === '.' || c === 'P' || c === 'R' || c === 'B') return true;
  if (c === '~') return pontePorCima(m, t);
  if (c === 'G' || c === 'V') return m.destruidos.has(t);
  return false;
}

/**
 * O jogador, no ladrilho `de`, anda um ladrilho na direção `dir`. Se houver um bloco na frente, ele é
 * empurrado (se houver espaço atrás). Devolve o novo ladrilho do jogador (o mesmo, se não deu).
 */
export function andar(m: MasmorraEstado, de: number, dir: Direcao): number {
  const i = de % m.W;
  const j = Math.floor(de / m.W);
  const [di, dj] = PASSO[dir];
  const ti = i + di;
  const tj = j + dj;
  const t = idx(m.W, ti, tj);
  const b = m.blocos.indexOf(t);
  if (b >= 0) {
    if (!livreParaBloco(m, ti + di, tj + dj)) return de;
    m.blocos[b] = idx(m.W, ti + di, tj + dj);
    return t;
  }
  return solidoParaJogador(m, ti, tj, de) ? de : t;
}

export type ResultadoUso = { ok: true; oque: string } | { ok: false; motivo: string };

/**
 * O jogador, no ladrilho `de`, usa o que está no ladrilho `alvo` (vizinho ou o próprio, no caso da laje).
 * `elementos`: magias que o monstro tem (atalho: não precisa de carga da fonte).
 */
export function usar(m: MasmorraEstado, de: number, alvo: number, elementos: readonly ElementId[] = []): ResultadoUso {
  const ai = alvo % m.W;
  const aj = Math.floor(alvo / m.W);
  const di = Math.abs(ai - (de % m.W));
  const dj = Math.abs(aj - Math.floor(de / m.W));
  if (di + dj > 1) return { ok: false, motivo: 'longe' };
  const c = celula(m, ai, aj);
  const tem = (e: ElementId) => elementos.includes(e) || m.carga === e;
  const gasta = (e: ElementId) => {
    if (!elementos.includes(e) && m.carga === e) m.carga = null;
  };
  const achar = (lista: Array<{ i: number; j: number }>) => lista.findIndex((p) => p.i === ai && p.j === aj);
  switch (c) {
    case 'L': {
      const k = achar(m.pecas.alavancas);
      puxarAlavanca(m, k);
      return { ok: true, oque: m.alavancas[k] ? tr('sistemas.masmorra.usar.alavanca_ligada') : tr('sistemas.masmorra.usar.alavanca_desligada') };
    }
    case 'F': {
      const k = achar(m.pecas.fontes);
      m.carga = m.def.fontes[k];
      return { ok: true, oque: tr('sistemas.masmorra.usar.carga', { carga: m.carga }) };
    }
    case 'G':
    case 'V': {
      if (m.destruidos.has(alvo)) return { ok: false, motivo: 'nada' };
      if (!tem('fogo')) return { ok: false, motivo: tr('sistemas.masmorra.usar.precisa_fogo') };
      gasta('fogo');
      m.destruidos.add(alvo);
      return { ok: true, oque: c === 'G' ? tr('sistemas.masmorra.usar.gelo_derretido') : tr('sistemas.masmorra.usar.cipo_queimado') };
    }
    case 'R': {
      const k = achar(m.pecas.lajes);
      if (m.pontes[k]) return { ok: false, motivo: 'nada' };
      if (!tem('terra')) return { ok: false, motivo: tr('sistemas.masmorra.usar.precisa_terra') };
      gasta('terra');
      m.pontes[k] = true;
      return { ok: true, oque: tr('sistemas.masmorra.usar.ponte_pedra') };
    }
    case 'T': {
      const k = achar(m.pecas.turbinas);
      if (m.turbinas[k]) return { ok: false, motivo: 'nada' };
      if (!tem('vento')) return { ok: false, motivo: tr('sistemas.masmorra.usar.precisa_vento') };
      gasta('vento');
      m.turbinas[k] = true;
      return { ok: true, oque: tr('sistemas.masmorra.usar.turbina_girando') };
    }
    case 'C': {
      const k = achar(m.pecas.cristais);
      if (m.cristais[k]) return { ok: false, motivo: 'nada' };
      if (!tem('luz')) return { ok: false, motivo: tr('sistemas.masmorra.usar.precisa_luz') };
      gasta('luz');
      m.cristais[k] = true;
      return { ok: true, oque: tr('sistemas.masmorra.usar.cristal_aceso') };
    }
    case '$': {
      const k = achar(m.pecas.baus);
      if (m.baus[k]) return { ok: false, motivo: 'vazio' };
      m.baus[k] = true;
      return { ok: true, oque: tr('sistemas.masmorra.usar.bau_aberto') };
    }
    default:
      return { ok: false, motivo: 'nada' };
  }
}

/**
 * Puxa a alavanca k. Se ela faz parte da sequência de alguma porta: ligar na ordem certa avança;
 * fora de ordem, todas as alavancas daquela sequência voltam (errou, reinicia).
 */
export function puxarAlavanca(m: MasmorraEstado, k: number): void {
  m.alavancas[k] = !m.alavancas[k];
  const nome = `l${k}`;
  m.def.portas.forEach((regra, p) => {
    const seq = regra.sequencia;
    if (!seq || m.sequenciaFeita[p] || !seq.includes(nome)) return;
    if (m.alavancas[k] && seq[m.sequencia[p]] === nome) {
      m.sequencia[p]++;
      if (m.sequencia[p] === seq.length) m.sequenciaFeita[p] = true;
    } else {
      m.sequencia[p] = 0;
      for (const s of seq) m.alavancas[Number(s.slice(1))] = false;
    }
  });
}

/** Chegou ao final (altar ou arena). */
export const chegouAoFim = (m: MasmorraEstado, jogador: number): boolean => jogador === idx(m.W, m.pecas.fim.i, m.pecas.fim.j);

/** Ladrilho de início, como índice. */
export const inicioDe = (m: MasmorraEstado): number => idx(m.W, m.pecas.inicio.i, m.pecas.inicio.j);

/** A grade da masmorra no formato dos espaços (colisão e altura), lida do estado a cada chamada. */
export function gradeDaMasmorra(m: MasmorraEstado, jogador: () => number | null): GradeEspaco {
  return {
    W: m.W,
    H: m.H,
    ladrilho: LADRILHO_MASMORRA,
    solido: (i, j) => solidoParaJogador(m, i, j, jogador()),
    altura: (i, j) => (celula(m, i, j) === '~' && !pontePorCima(m, idx(m.W, i, j)) ? ALTURA_FOSSO : 0),
  };
}

// ---------- Resolvedor (teste de que cada masmorra tem solução) ----------

function copiar(m: MasmorraEstado): MasmorraEstado {
  return {
    ...m,
    blocos: [...m.blocos],
    alavancas: [...m.alavancas],
    sequencia: [...m.sequencia],
    sequenciaFeita: [...m.sequenciaFeita],
    destruidos: new Set(m.destruidos),
    pontes: [...m.pontes],
    turbinas: [...m.turbinas],
    cristais: [...m.cristais],
    baus: [...m.baus],
  };
}

const bits = (v: boolean[]) => v.map((b) => (b ? '1' : '0')).join('');

function chave(m: MasmorraEstado, jogador: number): string {
  return [
    jogador,
    [...m.blocos].sort((a, b) => a - b).join('.'),
    bits(m.alavancas),
    m.sequencia.join('.'),
    bits(m.sequenciaFeita),
    [...m.destruidos].sort((a, b) => a - b).join('.'),
    bits(m.pontes),
    bits(m.turbinas),
    bits(m.cristais),
    m.carga ?? '-',
  ].join('|');
}

export type Passo = { tipo: 'andar'; dir: Direcao } | { tipo: 'usar'; alvo: number };

export interface Solucao {
  passos: Passo[];
  /** Estados visitados pela busca. */
  visitados: number;
}

/**
 * Busca em largura sobre o estado inteiro da masmorra. Devolve a solução mais curta (em passos) ou
 * null. `travarPortas`: prova de que o final não é alcançável sem abrir nenhuma porta.
 */
export function resolverMasmorra(def: MasmorraDef, o: { elementos?: readonly ElementId[]; travarPortas?: boolean; limite?: number } = {}): Solucao | null {
  const elementos = o.elementos ?? [];
  const limite = o.limite ?? 400000;
  const inicial = criarEstado(def);
  if (o.travarPortas) inicial.def = { ...def, portas: def.portas.map(() => ({ quando: ['x0'] })) };
  const j0 = inicioDe(inicial);
  // Fila com ponteiro para o pai: a solução é remontada só no fim (sem copiar a lista de passos).
  const fila: Array<{ m: MasmorraEstado; j: number; pai: number; passo: Passo | null }> = [{ m: inicial, j: j0, pai: -1, passo: null }];
  const visto = new Set<string>([chave(inicial, j0)]);
  let cabeca = 0;
  while (cabeca < fila.length && visto.size < limite) {
    const atual = cabeca++;
    const { m, j } = fila[atual];
    if (chegouAoFim(m, j)) {
      const passos: Passo[] = [];
      for (let k = atual; fila[k].passo; k = fila[k].pai) passos.unshift(fila[k].passo!);
      return { passos, visitados: visto.size };
    }
    const vizinhos: Array<{ m: MasmorraEstado; j: number; passo: Passo }> = [];
    for (const dir of DIRECOES) {
      const n = copiar(m);
      const nj = andar(n, j, dir);
      if (nj !== j) vizinhos.push({ m: n, j: nj, passo: { tipo: 'andar', dir } });
    }
    const alvos = [j, ...DIRECOES.map((d) => j + PASSO[d][0] + PASSO[d][1] * m.W)];
    for (const alvo of alvos) {
      const c = celula(m, alvo % m.W, Math.floor(alvo / m.W));
      if (!'LFGVRTC'.includes(c)) continue;
      const n = copiar(m);
      if (usar(n, j, alvo, elementos).ok) vizinhos.push({ m: n, j, passo: { tipo: 'usar', alvo } });
    }
    for (const v of vizinhos) {
      const k = chave(v.m, v.j);
      if (visto.has(k)) continue;
      visto.add(k);
      fila.push({ m: v.m, j: v.j, pai: atual, passo: v.passo });
    }
    // Libera o estado já expandido (a fila guarda só o que falta remontar).
    (fila[atual] as { m: MasmorraEstado | null }).m = null;
  }
  return null;
}

/** Nomes curtos dos elementos que uma masmorra pede (pelas fontes dela). */
export const elementosDaMasmorra = (def: MasmorraDef): ElementId[] => [...new Set(def.fontes)];
