/**
 * Dinâmica de terreno por bloco (fase 31). Funções puras sobre a grade de alturas de um bloco
 * (n × n vértices, a mesma da malha), sem Three.js:
 * - erosão térmica: solo acima do talude escorrega para o vizinho mais baixo (massa conservada);
 * - escoamento: cada célula manda a água para o vizinho mais baixo (D8);
 * - poças: a chuva junta água na parte mais funda do bloco, até uma superfície plana;
 * - chuva e evaporação: o volume de água só muda pela chuva que cai e pelo que evapora.
 * As bordas do bloco ficam fixas (são os valores do campo), então dois blocos vizinhos continuam
 * iguais na divisa. Tudo sai da semente e do bloco: o mesmo bloco dá sempre o mesmo resultado.
 */

/** Inclinação (altura por metro) acima da qual o solo cede. Abaixo disso a encosta fica como está. */
export const TALUDE = 1.6;
/** Fração do excesso de altura que escorrega a cada passo (metade vai para cada lado do par). */
export const TAXA_EROSAO = 0.4;
/** Passos de erosão por bloco: poucos, para o custo caber no worker (ver o roteiro de QA). */
export const PASSOS_EROSAO = 12;
/** Profundidade (m) a partir da qual a água bloqueia o andar. Uma lâmina mais fina não tira o pé do chão. */
export const PROFUNDIDADE_BLOQUEIO = 0.15;

/** Índice de (ix, iz) numa grade n × n. */
const idx = (ix: number, iz: number, n: number): number => iz * n + ix;
const interior = (ix: number, iz: number, n: number): boolean => ix > 0 && iz > 0 && ix < n - 1 && iz < n - 1;

/**
 * Erosão térmica de uma grade de alturas. `step` é a distância entre vértices (m). As bordas não mudam.
 * Cada passo calcula todas as trocas a partir da grade anterior, então a ordem das células não importa.
 * A soma das alturas do interior fica igual (o que sai de um vértice entra em outro interior).
 */
export function erosaoTermica(h: Float64Array, n: number, step: number, passos = PASSOS_EROSAO, talude = TALUDE): Float64Array {
  let cur = Float64Array.from(h);
  const delta = new Float64Array(cur.length);
  const limite = talude * step;
  for (let p = 0; p < passos; p++) {
    delta.fill(0);
    for (let iz = 1; iz < n - 1; iz++) {
      for (let ix = 1; ix < n - 1; ix++) {
        const i = idx(ix, iz, n);
        for (const [dx, dz] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ] as const) {
          const jx = ix + dx;
          const jz = iz + dz;
          if (!interior(jx, jz, n)) continue; // a borda é fixa: nada entra nem sai por ela
          const j = idx(jx, jz, n);
          const excesso = cur[i] - cur[j] - limite;
          // Só o mais alto manda, e só o que passa do talude. Cada par é tratado uma vez.
          if (excesso <= 0) continue;
          const a = (TAXA_EROSAO * excesso) / 2;
          delta[i] -= a;
          delta[j] += a;
        }
      }
    }
    const next = Float64Array.from(cur);
    for (let k = 0; k < next.length; k++) next[k] += delta[k];
    cur = next;
  }
  return cur;
}

/**
 * Para onde a água de uma célula escorre: o vizinho mais baixo (8 vizinhos, com a diagonal mais longe).
 * Devolve -1 se a célula é um mínimo local (a água para ali e vira poça).
 */
export function escoamento(h: Float64Array, n: number, ix: number, iz: number): number {
  let best = -1;
  let bestSlope = 0;
  const here = h[idx(ix, iz, n)];
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      const jx = ix + dx;
      const jz = iz + dz;
      if (jx < 0 || jz < 0 || jx >= n || jz >= n) continue;
      const dist = dx !== 0 && dz !== 0 ? Math.SQRT2 : 1;
      const slope = (here - h[idx(jx, jz, n)]) / dist;
      if (slope > bestSlope) {
        bestSlope = slope;
        best = idx(jx, jz, n);
      }
    }
  }
  return best;
}

export interface Poca {
  /** Superfície da água (m, mesma escala da altura). */
  nivel: number;
  /** 1 onde há água (célula do interior com altura abaixo da superfície, ligada à parte mais funda). */
  agua: Uint8Array;
  /** Volume que ficou na poça (m³). Nunca passa do volume dado. */
  preenchido: number;
  /** Volume que não coube e transborda pela borda mais baixa (sai do bloco). */
  transbordo: number;
}

/**
 * Enche a parte mais funda do bloco com `volume` m³ (cada célula tem `area` m²). A superfície é plana e
 * fica ligada à célula mais funda do interior. Não chega à borda: o nível máximo é a altura da borda mais
 * baixa, então nenhuma poça forma um degrau no limite do bloco. Se o volume passa desse nível, o excesso
 * transborda e sai (o volume total nunca cresce do nada).
 */
export function enchePoca(h: Float64Array, n: number, volume: number, area: number): Poca {
  const agua = new Uint8Array(n * n);
  if (!(volume > 0)) return { nivel: Number.NaN, agua, preenchido: 0, transbordo: 0 };

  let seed = -1;
  let hmin = Number.POSITIVE_INFINITY;
  let wcap = Number.POSITIVE_INFINITY;
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const v = h[idx(ix, iz, n)];
      if (interior(ix, iz, n)) {
        if (v < hmin) {
          hmin = v;
          seed = idx(ix, iz, n);
        }
      } else if (v < wcap) wcap = v;
    }
  }
  if (seed < 0) return { nivel: Number.NaN, agua, preenchido: 0, transbordo: volume };

  // Volume que cabe até um nível w: soma de (w - h) das células do interior ligadas à semente com h < w.
  const flood = (w: number, mark?: Uint8Array): number => {
    const seen = new Uint8Array(n * n);
    const stack = [seed];
    seen[seed] = 1;
    let v = 0;
    while (stack.length) {
      const c = stack.pop() as number;
      v += (w - h[c]) * area;
      if (mark) mark[c] = 1;
      const ix = c % n;
      const iz = (c - ix) / n;
      for (const [dx, dz] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ] as const) {
        const jx = ix + dx;
        const jz = iz + dz;
        if (!interior(jx, jz, n)) continue;
        const j = idx(jx, jz, n);
        if (seen[j] || h[j] >= w) continue;
        seen[j] = 1;
        stack.push(j);
      }
    }
    return v;
  };

  const cheio = flood(wcap);
  if (volume >= cheio) {
    flood(wcap, agua);
    return { nivel: wcap, agua, preenchido: cheio, transbordo: volume - cheio };
  }
  // O volume cresce com o nível: busca binária por 60 passos dá o nível com erro muito abaixo de 1 mm.
  let lo = hmin;
  let hi = wcap;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    if (flood(mid) < volume) lo = mid;
    else hi = mid;
  }
  flood(hi, agua);
  return { nivel: hi, agua, preenchido: flood(hi), transbordo: 0 };
}

/**
 * Volume de água depois de um passo: a chuva (mm/s) cai sobre a área e a evaporação tira uma fração
 * por segundo. Nunca fica negativo, e a chuva não cria água além do que cai.
 */
export function volumeAposChuva(volume: number, chuvaMmPorS: number, dt: number, area: number, evaporacaoPorS: number): number {
  const entra = (Math.max(0, chuvaMmPorS) / 1000) * area * dt;
  const sai = volume * (1 - Math.exp(-Math.max(0, evaporacaoPorS) * dt));
  return Math.max(0, volume + entra - sai);
}

/** A água bloqueia o andar quando a lâmina passa do limite: o chão molhado não bloqueia. */
export const aguaBloqueia = (profundidade: number): boolean => profundidade > PROFUNDIDADE_BLOQUEIO;
