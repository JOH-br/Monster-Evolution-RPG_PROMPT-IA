/**
 * Neve por altura e temperatura (fase 31). Função pura: a neve acumula acima de uma linha de altura
 * quando faz frio e neva, e derrete quando esquenta. Não tem estado fora do número da profundidade.
 */
import { clamp } from '../core/math';
import type { WeatherId } from '../systems/worldtime';

/** Acima desta altura (m) a neve fica. Abaixo, o chão nunca junta neve. */
export const LINHA_NEVE = 16;
/** Faixa de altura (m) em que a neve vai de zero até a cheia acima da linha. */
export const FAIXA_NEVE = 10;
/** Profundidade máxima da neve (m). */
export const NEVE_MAX = 0.6;
/** Taxa de acúmulo (m/s) com neve caindo, frio e altura cheia. */
export const ACUMULO_NEVE = 0.02;
/** Taxa de derretimento (m/s) por grau acima de zero. */
export const DEGELO_NEVE = 0.01;

/** Fração de precipitação de neve que cada clima traz. Só a nevasca e o nublado trazem algo. */
export function precipitacaoDeNeve(clima: WeatherId): number {
  if (clima === 'neve') return 1;
  if (clima === 'nublado') return 0.2;
  return 0;
}

/**
 * Profundidade da neve depois de `dt` segundos. Com temperatura abaixo de zero e neve caindo, acumula
 * (mais alto, mais neve). Com temperatura acima de zero, derrete. Sempre entre 0 e `NEVE_MAX`.
 */
export function passoNeve(neve: number, altura: number, tempC: number, precipitacao: number, dt: number): number {
  let n = Math.max(0, neve);
  if (tempC > 0) n -= DEGELO_NEVE * tempC * dt;
  else if (altura >= LINHA_NEVE) {
    const altitude = clamp((altura - LINHA_NEVE) / FAIXA_NEVE, 0, 1);
    n += ACUMULO_NEVE * clamp(precipitacao, 0, 1) * altitude * dt;
  }
  return clamp(n, 0, NEVE_MAX);
}
