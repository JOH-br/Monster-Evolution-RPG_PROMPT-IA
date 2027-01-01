/**
 * Floresta e fogo (fase 31, "floresta" e "fogo"). Funções puras, sem Three.js:
 * - densidade da floresta por célula: vem do bioma e da semente, cai com o fogo e volta devagar com os dias;
 * - fogo: autômato de células (verde, em chamas, cinza). O fogo passa para o vizinho com uma chance que
 *   sobe com o combustível e a secura, e sobe mais para o lado para onde o vento sopra. Cada célula queima
 *   uma vez, depois vira cinza. Água e chuva apagam o fogo. O sorteio vem da semente e do passo, então é
 *   determinístico.
 * A floresta queimada fica cinza até rebrotar (`densidadeAgora`).
 */
import { clamp, smoothstep } from '../core/math';
import { hashCell } from '../core/rng';
import { DAY_SECONDS } from '../systems/training';
import type { BiomeId } from './biomes';
import { Noise2D } from './noise';
import type { WorldField } from './worldField';

/** Densidade típica de cada bioma: campo fechado é mata, gélido tem pinheiros, dunas quase nada. */
const DENSIDADE_BIOMA: Record<BiomeId, number> = { verdejante: 0.55, gelido: 0.4, brasa: 0.03 };
/** Raio (m) em volta do ponto de partida sem floresta, para o jogador ver o chão. */
const RAIO_CLAREIRA = 40;
/** Dias de jogo até uma floresta queimada voltar à densidade cheia. */
export const DIAS_REBROTA = 3;

const ruidoPorSemente = new Map<number, Noise2D>();
function ruidoDaFloresta(seed: number): Noise2D {
  const k = seed ^ 0xf10e57;
  let r = ruidoPorSemente.get(k);
  if (!r) {
    r = new Noise2D(k);
    ruidoPorSemente.set(k, r);
  }
  return r;
}

/** Densidade da floresta (0 a 1) num ponto, antes de qualquer fogo. Pura: mesma semente, mesmo ponto, mesmo valor. */
export function densidadeBase(world: WorldField, x: number, z: number): number {
  const w = world.biomeWeightsAt(x, z);
  const bioma = w.verdejante * DENSIDADE_BIOMA.verdejante + w.gelido * DENSIDADE_BIOMA.gelido + w.brasa * DENSIDADE_BIOMA.brasa;
  // Manchas: o ruído vai de -1 a 1, aqui vira 0 a 1 e multiplica o bioma (clareiras e matas).
  const mancha = clamp(0.5 + 0.5 * ruidoDaFloresta(world.config.seed).fbm(x * 0.02, z * 0.02, 3) * 1.6, 0, 1);
  const longe = smoothstep(RAIO_CLAREIRA * 0.5, RAIO_CLAREIRA, Math.hypot(x, z));
  return clamp(bioma * (0.3 + 1.4 * mancha) * longe, 0, 1);
}

/** Densidade agora: a célula queimada em `cinzaEm` volta aos poucos ao valor base em `DIAS_REBROTA` dias. */
export function densidadeAgora(base: number, cinzaEm: number | undefined, clock: number): number {
  if (cinzaEm === undefined) return base;
  return base * smoothstep(0, 1, (clock - cinzaEm) / (DIAS_REBROTA * DAY_SECONDS));
}

export const VERDE = 0;
export const EM_CHAMAS = 1;
export const CINZA = 2;

/** Passos que uma célula fica em chamas antes de virar cinza. */
export const DURACAO_FOGO = 4;
/** Chance base de passar o fogo para um vizinho, com combustível e secura em 1. */
export const CHANCE_FOGO = 0.45;
/** Quanto o vento de frente aumenta a chance (1 = dobra com vento forte de frente). */
export const PESO_VENTO = 0.6;

export interface GradeFogo {
  n: number;
  /** VERDE, EM_CHAMAS ou CINZA, por célula. */
  estado: Uint8Array;
  /** Passos que resta a cada célula em chamas. */
  restante: Uint8Array;
}

export interface AmbienteFogo {
  /** Combustível por célula (0 a 1): a densidade da floresta. */
  combustivel: Float32Array;
  /** 1 onde há água: o fogo não entra e se apaga. */
  agua: Uint8Array;
  /** Secura do ar (0 a 1): a chance sobe com ela. */
  secura: number;
  /** Chovendo no bloco: ninguém pega fogo e o que queima se apaga. */
  chuva: boolean;
  /** Vento (m/s): o fogo corre mais para o lado para onde ele sopra. */
  vx: number;
  vz: number;
}

export function gradeFogo(n: number): GradeFogo {
  return { n, estado: new Uint8Array(n * n), restante: new Uint8Array(n * n) };
}

/** Põe fogo numa célula verde. Célula que não é verde fica como está. */
export function acendeFogo(g: GradeFogo, ix: number, iz: number): GradeFogo {
  const out = { n: g.n, estado: Uint8Array.from(g.estado), restante: Uint8Array.from(g.restante) };
  const i = iz * g.n + ix;
  if (out.estado[i] === VERDE) {
    out.estado[i] = EM_CHAMAS;
    out.restante[i] = DURACAO_FOGO;
  }
  return out;
}

/**
 * Um passo do fogo. Quem está em chamas passa o fogo para cada vizinho verde com uma chance, e depois
 * conta um passo para ser cinza. As chances olham só a grade anterior, então o passo não depende da
 * ordem das células.
 */
export function passoFogo(g: GradeFogo, amb: AmbienteFogo, seed: number, passo: number): GradeFogo {
  const n = g.n;
  const out: GradeFogo = { n, estado: Uint8Array.from(g.estado), restante: Uint8Array.from(g.restante) };
  const vento = Math.hypot(amb.vx, amb.vz);
  const ux = vento > 0 ? amb.vx / vento : 0;
  const uz = vento > 0 ? amb.vz / vento : 0;
  const forcaVento = clamp(vento / 4, 0, 1);
  const secura = clamp(amb.secura, 0, 1);

  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const i = iz * n + ix;
      if (g.estado[i] === EM_CHAMAS) {
        if (amb.chuva || amb.agua[i]) {
          out.estado[i] = CINZA;
          out.restante[i] = 0;
        } else if (g.restante[i] <= 1) {
          out.estado[i] = CINZA;
          out.restante[i] = 0;
        } else out.restante[i] = g.restante[i] - 1;
        continue;
      }
      if (g.estado[i] !== VERDE || amb.chuva || amb.agua[i] || amb.combustivel[i] <= 0) continue;
      // Vizinhos em chamas: cada um tenta passar o fogo para esta célula.
      let k = 0;
      for (const [dx, dz] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ] as const) {
        k++;
        const jx = ix + dx;
        const jz = iz + dz;
        if (jx < 0 || jz < 0 || jx >= n || jz >= n) continue;
        if (g.estado[jz * n + jx] !== EM_CHAMAS) continue;
        // Direção do fogo: de (jx, jz) para (ix, iz). Vento a favor dessa direção ajuda.
        const dirX = -dx;
        const dirZ = -dz;
        const favor = dirX * ux + dirZ * uz;
        const fatorVento = 1 + PESO_VENTO * favor * forcaVento;
        const p = clamp(CHANCE_FOGO * amb.combustivel[i] * (0.15 + 0.85 * secura) * fatorVento, 0, 0.95);
        const r = hashCell(ix, iz, (seed ^ ((passo * 4 + k) * 0x9e3779b1)) >>> 0) / 4294967296;
        if (r < p) {
          out.estado[i] = EM_CHAMAS;
          out.restante[i] = DURACAO_FOGO;
          break;
        }
      }
    }
  }
  return out;
}

/** Quantas células estão em chamas. */
export function celulasEmChamas(g: GradeFogo): number {
  let n = 0;
  for (let i = 0; i < g.estado.length; i++) if (g.estado[i] === EM_CHAMAS) n++;
  return n;
}
