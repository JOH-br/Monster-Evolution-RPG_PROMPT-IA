/**
 * Correntes de ar dos pilares de vento (fase 30, no Planalto dos Ventos da fase 31). Regra pura, sem
 * Three.js: cada pilar de pedra (`PropKind` 'pilarVento') levanta uma coluna de ar. Dentro dela, quem
 * voa sobe sem gastar fôlego (fora de combate; a regra de fôlego está em `systems/flight`).
 *
 * Forma da coluna:
 * - núcleo de raio `nucleoBase + nucleoPorEscala × escala` com força cheia, borda suave até `borda` × o raio;
 * - força = `forca` × fator do vento local (vento ÷ `ventoReferencia`, entre `fatorMin` e `fatorMax`);
 * - na altura: cheia até `alturaCheia` e some em linha até o teto do voo, então o monstro se acomoda
 *   um pouco abaixo do teto em vez de bater nele.
 * Determinística: mesmo pilar, mesmo ponto, mesma altura e mesmo vento, mesma subida.
 */
import { clamp, smoothstep } from '../core/math';
import { FLIGHT } from './flight';

export const CORRENTE = {
  nucleoBase: 3,
  nucleoPorEscala: 1.5,
  /** A força some entre o núcleo e este múltiplo do raio. */
  borda: 1.5,
  /** Subida no núcleo (m/s) com o vento de referência. */
  forca: 3.5,
  ventoReferencia: 8,
  fatorMin: 0.6,
  fatorMax: 1.2,
  /** Até esta altura (m) acima do terreno a coluna sobe com força cheia. */
  alturaCheia: 8,
} as const;

/** Escala máxima de um pilar (`SCALE_RANGE` de `world/props`). */
const ESCALA_MAX = 1.6;

/** Raio de busca (m) em volta do jogador que cobre a maior coluna possível. */
export const RAIO_BUSCA_CORRENTE = Math.ceil((CORRENTE.nucleoBase + CORRENTE.nucleoPorEscala * ESCALA_MAX) * CORRENTE.borda);

/** O que a regra precisa de um pilar (um `Prop` serve). */
export interface PilarDeVento {
  kind: string;
  x: number;
  z: number;
  scale: number;
}

/** Raio do núcleo da coluna de um pilar dessa escala (m). */
export const raioDaCorrente = (escala: number): number => CORRENTE.nucleoBase + CORRENTE.nucleoPorEscala * escala;

/** Fator do vento local (m/s, já com o multiplicador da região) na força da coluna. */
export const fatorDoVento = (vento: number): number => clamp(Math.max(0, vento) / CORRENTE.ventoReferencia, CORRENTE.fatorMin, CORRENTE.fatorMax);

/** Perfil na altura acima do terreno: 1 até `alturaCheia`, 0 no teto do voo. */
export function perfilNaAltura(altura: number): number {
  if (altura <= CORRENTE.alturaCheia) return 1;
  return clamp((FLIGHT.teto - altura) / (FLIGHT.teto - CORRENTE.alturaCheia), 0, 1);
}

/** Perfil na distância ao centro do pilar: 1 no núcleo, some na borda. */
export function perfilRadial(distancia: number, escala: number): number {
  const r = raioDaCorrente(escala);
  if (distancia <= r) return 1;
  return 1 - smoothstep(r, r * CORRENTE.borda, distancia);
}

/**
 * Subida (m/s) das correntes em (x, z), na altura `altura` acima do terreno, com o vento local `vento`.
 * Com mais de um pilar perto, vale a coluna mais forte (as colunas não se somam).
 */
export function correnteEm(pilares: readonly PilarDeVento[], x: number, z: number, altura: number, vento: number): number {
  const perfilAltura = perfilNaAltura(altura);
  if (perfilAltura <= 0) return 0;
  let melhor = 0;
  for (const p of pilares) {
    if (p.kind !== 'pilarVento') continue;
    const radial = perfilRadial(Math.hypot(x - p.x, z - p.z), p.scale);
    if (radial > melhor) melhor = radial;
  }
  return melhor * CORRENTE.forca * fatorDoVento(vento) * perfilAltura;
}
