/**
 * Luz e escuridão por célula (fase 31). Função pura, lida pelo jogo e pelo render:
 * - a luz do dia vem do relógio (`daylight` de `systems/worldtime.ts`), com um piso de noite;
 * - a copa da floresta faz sombra: onde a mata é densa, o sol chega mais fraco (só de dia);
 * - fontes de luz (tocha, fogo) somam luz com queda quadrática até o raio delas.
 * O resultado fica entre 0 (escuro) e 1 (claro). Nada disso é salvo: sai do relógio, do mapa e do fogo.
 */
import { clamp } from '../core/math';
import { EM_CHAMAS, type GradeFogo } from './fogo';

/** Luz que sobra de noite, sem fonte nenhuma (0 = breu). */
export const LUZ_MIN_NOITE = 0.12;
/** Quanto a copa densa tira do sol (0 = nada, 1 = tudo). */
export const SOMBRA_COPA = 0.6;
/** Raio (células) da vizinhança que a copa projeta sobre uma célula. */
export const RAIO_COPA = 2;

export interface FonteDeLuz {
  x: number;
  z: number;
  /** Alcance em metros. */
  raio: number;
  /** Luz no centro da fonte (0 a 1). */
  intensidade: number;
}

/** Tocha do jogador e brasa de fogo: valores de base. */
export const TOCHA: Omit<FonteDeLuz, 'x' | 'z'> = { raio: 9, intensidade: 0.7 };
export const BRASA: Omit<FonteDeLuz, 'x' | 'z'> = { raio: 6, intensidade: 0.9 };

/**
 * Sombra da copa sobre uma célula (0 a 1): média da densidade florestal numa vizinhança de
 * `RAIO_COPA` células, em torno de (ix, iz) numa grade n × n.
 */
export function sombraDaCopa(densidade: ArrayLike<number>, n: number, ix: number, iz: number): number {
  let soma = 0;
  let k = 0;
  for (let dz = -RAIO_COPA; dz <= RAIO_COPA; dz++) {
    for (let dx = -RAIO_COPA; dx <= RAIO_COPA; dx++) {
      const jx = ix + dx;
      const jz = iz + dz;
      if (jx < 0 || jz < 0 || jx >= n || jz >= n) continue;
      soma += densidade[jz * n + jx];
      k++;
    }
  }
  return k ? clamp(soma / k, 0, 1) : 0;
}

/**
 * Nível de luz (0 a 1) num ponto. `luzDoDia` vem de `daylight(hora)`, `sombra` de `sombraDaCopa`.
 * A copa só faz sombra com o sol: de noite ela não muda nada.
 */
export function luzEm(o: { luzDoDia: number; sombra: number; fontes: readonly FonteDeLuz[]; x: number; z: number }): number {
  const dia = clamp(o.luzDoDia, 0, 1);
  const ambiente = LUZ_MIN_NOITE + (1 - LUZ_MIN_NOITE) * dia;
  let l = ambiente * (1 - SOMBRA_COPA * clamp(o.sombra, 0, 1) * dia);
  for (const f of o.fontes) {
    const d = Math.hypot(f.x - o.x, f.z - o.z);
    if (d >= f.raio) continue;
    const q = 1 - d / f.raio;
    l += f.intensidade * q * q;
  }
  return clamp(l, 0, 1);
}

/** Fontes de luz de uma grade de fogo: cada célula em chamas acende uma brasa no centro dela. */
export function fontesDoFogo(g: GradeFogo, x0: number, z0: number, tamanho: number): FonteDeLuz[] {
  const out: FonteDeLuz[] = [];
  for (let iz = 0; iz < g.n; iz++) {
    for (let ix = 0; ix < g.n; ix++) {
      if (g.estado[iz * g.n + ix] !== EM_CHAMAS) continue;
      out.push({ x: x0 + (ix + 0.5) * tamanho, z: z0 + (iz + 0.5) * tamanho, ...BRASA });
    }
  }
  return out;
}
