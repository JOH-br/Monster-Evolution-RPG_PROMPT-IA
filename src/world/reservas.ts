/**
 * Lugares reservados da fase 31 (entradas de masmorra, arenas, Toca, ninhos e totens novos): o
 * cenário dos blocos não nasce dentro deles. Folga de 3 m além do raio de cada lugar.
 */
import { lugaresFase31 } from '../data/lugares31';
import { TOTEMS } from '../data/places';

const FOLGA = 3;

const CIRCULOS: ReadonlyArray<{ x: number; z: number; r2: number }> = [
  ...lugaresFase31().map((l) => ({ x: l.x, z: l.z, r2: (l.raio + FOLGA) ** 2 })),
  ...[TOTEMS.brejo, TOTEMS.planaltoVento].map((t) => ({ x: t.x, z: t.z, r2: (3.5 + FOLGA) ** 2 })),
];

/** Verdadeiro se (x, z) cai num lugar reservado da fase 31. */
export function reservadoFase31(x: number, z: number): boolean {
  for (const c of CIRCULOS) {
    const dx = x - c.x;
    const dz = z - c.z;
    if (dx * dx + dz * dz < c.r2) return true;
  }
  return false;
}

/** Os círculos, para o jogo somar à lista de lugares livres de cenário do centro (`clear`). */
export function circulosReservados(): Array<{ x: number; z: number; r: number }> {
  return CIRCULOS.map((c) => ({ x: c.x, z: c.z, r: Math.sqrt(c.r2) }));
}
