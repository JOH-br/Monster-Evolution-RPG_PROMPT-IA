/**
 * Portas do mundo aberto para os espaços internos da fase 31: entradas das masmorras, portas das
 * casas das aldeias e a entrada da Toca. O jogo pergunta `entradaPerto` para mostrar "Entrar".
 */
import { ENTRADA_ALCANCE, ENTRADAS_MASMORRA, MASMORRA_IDS, TOCA_ENTRADA, type MasmorraId } from '../data/lugares31';
import { VILLAGE_IDS, VILLAGES } from '../data/places';
import { CASA_ALCANCE, casasDaAldeia, interiorDaCasa, type InteriorCasa } from '../world/casas';
import { chaoDoEspaco, type ChaoEspaco } from '../world/espacos';
import { criarEstado, gradeDaMasmorra, inicioDe, type MasmorraEstado } from './masmorra';
import { MASMORRAS } from '../data/masmorras';
import type { MundoState } from './mundo';
import { gradeDaToca, TOCA_PORTA } from './toca';

export type Entrada =
  | { tipo: 'masmorra'; id: MasmorraId; x: number; z: number }
  | { tipo: 'casa'; id: string; x: number; z: number }
  | { tipo: 'toca'; id: 'toca'; x: number; z: number };

/** Todas as portas do mundo aberto. */
export function todasAsEntradas(): Entrada[] {
  return [
    ...MASMORRA_IDS.map((id) => ({ tipo: 'masmorra' as const, id, x: ENTRADAS_MASMORRA[id].x, z: ENTRADAS_MASMORRA[id].z })),
    ...VILLAGE_IDS.flatMap((v) => casasDaAldeia(VILLAGES[v]).map((c) => ({ tipo: 'casa' as const, id: c.id, x: c.porta.x, z: c.porta.z }))),
    { tipo: 'toca', id: 'toca', x: TOCA_ENTRADA.x, z: TOCA_ENTRADA.z },
  ];
}

const ALCANCE = { masmorra: ENTRADA_ALCANCE, casa: CASA_ALCANCE, toca: ENTRADA_ALCANCE };

/** A porta mais perto de (x, z) ao alcance, ou null. */
export function entradaPerto(x: number, z: number): Entrada | null {
  let melhor: Entrada | null = null;
  let d = Infinity;
  for (const e of todasAsEntradas()) {
    const dd = Math.hypot(e.x - x, e.z - z);
    if (dd <= ALCANCE[e.tipo] && dd < d) {
      d = dd;
      melhor = e;
    }
  }
  return melhor;
}

/** Espaço de uma masmorra pronto para o jogo: estado do quebra-cabeça, chão e ponto de início. */
export function abrirMasmorra(id: MasmorraId, mundo: MundoState, jogador: () => number | null): { estado: MasmorraEstado; chao: ChaoEspaco; inicio: number } {
  const estado = criarEstado(MASMORRAS[id], mundo.masmorras[id]?.feita === true);
  return { estado, chao: chaoDoEspaco(gradeDaMasmorra(estado, jogador)), inicio: inicioDe(estado) };
}

/** Interior de uma casa pelo id (`vale-2`), ou null se a id não existe. */
export function abrirCasa(id: string): { interior: InteriorCasa; chao: ChaoEspaco } | null {
  for (const v of VILLAGE_IDS) {
    const casa = casasDaAldeia(VILLAGES[v]).find((c) => c.id === id);
    if (casa) {
      const interior = interiorDaCasa(casa, VILLAGES[v].biome);
      return { interior, chao: chaoDoEspaco(interior.grade) };
    }
  }
  return null;
}

/** A Toca como espaço: chão, e onde o jogador aparece (em frente à porta). */
export function abrirToca(mundo: MundoState): { chao: ChaoEspaco; inicio: { x: number; z: number } } {
  const g = gradeDaToca(mundo.toca);
  // Grade com borda: o ladrilho (i, j) da sala é (i + 1, j + 1) na grade.
  const x = (TOCA_PORTA.i + 1 - (g.W - 1) / 2) * g.ladrilho;
  const z = (TOCA_PORTA.j + 1 - (g.H - 1) / 2) * g.ladrilho;
  return { chao: chaoDoEspaco(g), inicio: { x, z } };
}
