/**
 * Interior das casas das aldeias (fase 31). Cada aldeia tem 4 casas, nas mesmas posições que
 * `buildVillage` (render/worldModels.ts) desenha. Entrar pela porta troca o chão para o interior:
 * uma sala redonda de 7 m, com móveis que variam pela casa (sempre os mesmos para a mesma casa)
 * e pelo bioma da aldeia. Puro, sem Three.js.
 */
import { hashString, mulberry32 } from '../core/rng';
import type { VillageDef } from '../data/places';
import type { BiomeId } from './biomes';
import type { GradeEspaco } from './espacos';

/** Ângulos e raios das casas em volta do centro da aldeia (iguais aos do modelo 3D). */
export const CASA_ANGULOS = [0.4, 1.9, 3.3, 4.6] as const;
export const CASA_RAIO_COLISAO = 1.9;
/** Distância do centro da casa até a porta (m), como no modelo. */
export const CASA_PORTA = 1.72;
/** Distância da porta em que o jogo oferece "Entrar". */
export const CASA_ALCANCE = 1.6;

export interface CasaNoMundo {
  id: string;
  aldeia: VillageDef['id'];
  indice: number;
  x: number;
  z: number;
  /** Rotação do modelo (a porta olha para o centro da aldeia). */
  rot: number;
  porta: { x: number; z: number };
}

export function casasDaAldeia(v: VillageDef): CasaNoMundo[] {
  return CASA_ANGULOS.map((a, i) => {
    const r = 9 + (i % 2) * 1.5;
    const x = v.x + Math.cos(a) * r;
    const z = v.z + Math.sin(a) * r;
    const rot = Math.atan2(v.x - x, v.z - z);
    return { id: `${v.id}-${i}`, aldeia: v.id, indice: i, x, z, rot, porta: { x: x + Math.sin(rot) * CASA_PORTA, z: z + Math.cos(rot) * CASA_PORTA } };
  });
}

// ---------- Interior ----------

export const INTERIOR_N = 9;
/** Raio da sala (m): ladrilhos com o centro além disso são parede. */
export const INTERIOR_RAIO = 3.6;
/** Ladrilho da porta (lado sul) e o primeiro ladrilho dentro. */
export const INTERIOR_PORTA = { i: 4, j: INTERIOR_N - 1 } as const;

export type MovelCasa = 'cama' | 'mesa' | 'banco' | 'bau' | 'estante' | 'lareira' | 'fogao' | 'jarro' | 'tapete' | 'tear' | 'vaso';

export interface MovelColocado {
  tipo: MovelCasa;
  i: number;
  j: number;
  w: number;
  d: number;
  /** Cor principal (sRGB). */
  cor: number;
  solido: boolean;
}

export interface InteriorCasa {
  id: string;
  bioma: BiomeId;
  moveis: MovelColocado[];
  grade: GradeEspaco;
  /** Onde o jogador aparece (ladrilho em frente à porta) e a porta de saída, em coordenadas locais. */
  inicio: { x: number; z: number };
  saida: { x: number; z: number };
}

const CENTRO = (INTERIOR_N - 1) / 2;
/** Ladrilho dentro da sala redonda (o vão da porta, na parede sul, também conta). */
const dentroDaSala = (i: number, j: number) => Math.hypot(i - CENTRO, j - CENTRO) <= INTERIOR_RAIO || (i === INTERIOR_PORTA.i && j === INTERIOR_PORTA.j);

/** Aquecimento e cor da parede por bioma (a do modelo de fora). */
const CALOR: Record<BiomeId, MovelCasa> = { gelido: 'lareira', verdejante: 'fogao', brasa: 'jarro' };
const COR: Record<MovelCasa, number> = {
  cama: 0xd8c27a,
  mesa: 0x8a6b45,
  banco: 0xa07a50,
  bau: 0x7a5332,
  estante: 0x6b4a30,
  lareira: 0x8d8479,
  fogao: 0xb9794a,
  jarro: 0x6fa0c8,
  tapete: 0xc9a25a,
  tear: 0x9a7a5a,
  vaso: 0x5c9e43,
};

/** Lugares encostados na parede, onde os móveis podem ir (nunca perto da porta). */
const VAGAS_PAREDE: ReadonlyArray<[number, number]> = [
  [4, 1],
  [2, 1],
  [6, 1],
  [1, 3],
  [7, 3],
  [1, 5],
  [7, 5],
  [2, 7],
  [6, 7],
];

/** Interior de uma casa: mesma casa, mesmos móveis. A cama e o aquecimento sempre estão lá. */
export function interiorDaCasa(casa: CasaNoMundo, bioma: BiomeId): InteriorCasa {
  const rng = mulberry32(hashString(casa.id) ^ 0x1a7e);
  const vagas = [...VAGAS_PAREDE];
  // Embaralha as vagas pela semente da casa.
  for (let k = vagas.length - 1; k > 0; k--) {
    const r = Math.floor(rng() * (k + 1));
    [vagas[k], vagas[r]] = [vagas[r], vagas[k]];
  }
  const extras: MovelCasa[] = ['estante', 'bau', 'banco', 'tear', 'vaso'];
  const lista: MovelCasa[] = ['cama', CALOR[bioma], 'mesa', extras[Math.floor(rng() * extras.length)], extras[Math.floor(rng() * extras.length)]];
  const moveis: MovelColocado[] = [];
  const ocupado = new Set<number>();
  for (const tipo of lista) {
    for (let k = 0; k < vagas.length; k++) {
      const [i, j] = vagas[k];
      const w = tipo === 'cama' && i !== CENTRO ? 1 : tipo === 'cama' ? 2 : 1;
      const d = tipo === 'cama' && i !== CENTRO ? 2 : 1;
      const cel: number[] = [];
      for (let dj = 0; dj < d; dj++) for (let di = 0; di < w; di++) cel.push((j + dj) * INTERIOR_N + (i + di));
      if (cel.some((c) => ocupado.has(c) || !dentroDaSala(c % INTERIOR_N, Math.floor(c / INTERIOR_N)))) continue;
      const tentativa = [...moveis, { tipo, i, j, w, d, cor: COR[tipo], solido: true }];
      if (!alcancavel(tentativa)) continue;
      moveis.push(tentativa[tentativa.length - 1]);
      for (const c of cel) ocupado.add(c);
      vagas.splice(k, 1);
      break;
    }
  }
  // Tapete no meio, embaixo de tudo (não bloqueia).
  moveis.push({ tipo: 'tapete', i: CENTRO - 1, j: CENTRO - 1, w: 3, d: 3, cor: COR.tapete, solido: false });
  const bloq = bloqueio(moveis);
  const grade: GradeEspaco = {
    W: INTERIOR_N,
    H: INTERIOR_N + 1,
    ladrilho: 1,
    solido: (i, j) => {
      if (i === INTERIOR_PORTA.i && j === INTERIOR_N) return false; // vão da porta
      if (j >= INTERIOR_N || !dentroDaSala(i, j)) return true;
      return bloq.has(j * INTERIOR_N + i);
    },
    altura: () => 0,
  };
  const loc = (i: number, j: number) => ({ x: (i - (grade.W - 1) / 2) * grade.ladrilho, z: (j - (grade.H - 1) / 2) * grade.ladrilho });
  return { id: casa.id, bioma, moveis, grade, inicio: loc(INTERIOR_PORTA.i, INTERIOR_PORTA.j - 1), saida: loc(INTERIOR_PORTA.i, INTERIOR_N) };
}

function bloqueio(moveis: readonly MovelColocado[]): Set<number> {
  const out = new Set<number>();
  for (const m of moveis) {
    if (!m.solido) continue;
    for (let dj = 0; dj < m.d; dj++) for (let di = 0; di < m.w; di++) out.add((m.j + dj) * INTERIOR_N + (m.i + di));
  }
  return out;
}

/** Da porta, anda-se até um ladrilho vizinho de cada móvel. */
export function alcancavel(moveis: readonly MovelColocado[]): boolean {
  const bloq = bloqueio(moveis);
  const inicio = INTERIOR_PORTA.j * INTERIOR_N + INTERIOR_PORTA.i;
  if (bloq.has(inicio) || !dentroDaSala(INTERIOR_PORTA.i, INTERIOR_PORTA.j)) return false;
  const visto = new Set([inicio]);
  const fila = [inicio];
  while (fila.length) {
    const k = fila.pop()!;
    const i = k % INTERIOR_N;
    const j = Math.floor(k / INTERIOR_N);
    for (const [a, b] of [
      [i + 1, j],
      [i - 1, j],
      [i, j + 1],
      [i, j - 1],
    ]) {
      if (a < 0 || b < 0 || a >= INTERIOR_N || b >= INTERIOR_N || !dentroDaSala(a, b)) continue;
      const nk = b * INTERIOR_N + a;
      if (visto.has(nk) || bloq.has(nk)) continue;
      visto.add(nk);
      fila.push(nk);
    }
  }
  return moveis
    .filter((m) => m.solido)
    .every((m) => {
      for (let dj = 0; dj < m.d; dj++)
        for (let di = 0; di < m.w; di++) {
          const i = m.i + di;
          const j = m.j + dj;
          if ([i + 1 + j * INTERIOR_N, i - 1 + j * INTERIOR_N, i + (j + 1) * INTERIOR_N, i + (j - 1) * INTERIOR_N].some((n) => visto.has(n))) return true;
        }
      return false;
    });
}
