/**
 * Biomas novos da fase 31 (complemento da seção 14): o Brejo das Brumas (pântano, leste) e o
 * Planalto dos Ventos (oeste). Ficam só no anel fora dos 480 m da v3, então o centro não muda.
 *
 * O tipo `BiomeId` (3 biomas) continua como está, porque clima, música, missões e save usam
 * `Record<BiomeId, …>`. Aqui entra o tipo maior `BiomaId`, e cada bioma novo tem um "pai": o
 * `biomeAt` antigo devolve o pai, e o `biomaAt` novo devolve o bioma de verdade.
 */
import { smoothstep } from '../core/math';
import { BIOMES, type BiomeId } from './biomes';

import { L, ativarTextos, comTextos } from '../i18n';
export type RegiaoId = 'pantano' | 'planalto';
export type BiomaId = BiomeId | RegiaoId;
export const REGIAO_IDS: readonly RegiaoId[] = ['pantano', 'planalto'];
export const BIOMA_IDS: readonly BiomaId[] = ['gelido', 'verdejante', 'brasa', 'pantano', 'planalto'];

export interface BiomaDef {
  id: BiomaId;
  name: string;
  /** Bioma antigo que o código atual vê no lugar deste (clima, música, selvagens). */
  pai: BiomeId;
  baseTempC: number;
  /** Cores do chão (sRGB): principal e variação. */
  ground: number;
  groundAlt: number;
  skyTop: number;
  skyHorizon: number;
  uiColor: string;
  /** Névoa de 0 a 1: 0 = a do clima, 1 = neblina fechada. */
  nevoa: number;
  /** Multiplicador da força do vento da região. */
  vento: number;
}

const antigo = (id: BiomeId, nevoa: number, vento: number): BiomaDef => comTextos(BIOMES[id], { pai: id, nevoa, vento });

export const BIOMAS: Record<BiomaId, BiomaDef> = {
  gelido: antigo('gelido', 0.1, 1),
  verdejante: antigo('verdejante', 0, 1),
  brasa: antigo('brasa', 0.05, 1),
  pantano: {
    id: 'pantano',
    name: L('sistemas.regioes.biomas.pantano.name'),
    pai: 'verdejante',
    baseTempC: 24,
    ground: 0x4f6a35,
    groundAlt: 0x6b5a3a,
    skyTop: 0x5d7480,
    skyHorizon: 0xa9b8a6,
    uiColor: '#8fbf8a',
    nevoa: 0.65,
    vento: 0.35,
  },
  planalto: {
    id: 'planalto',
    name: L('sistemas.regioes.biomas.planalto.name'),
    pai: 'verdejante',
    baseTempC: 14,
    ground: 0xc8b46a,
    groundAlt: 0xa99a5c,
    skyTop: 0x4a8fe0,
    skyHorizon: 0xd8e8f4,
    uiColor: '#f0d98a',
    nevoa: 0,
    vento: 2.4,
  },
};

/** Cor da pedra dos degraus do planalto e da lama do pântano (sRGB). */
export const PEDRA_PLANALTO = 0xb08a5a;
export const LAMA_PANTANO = 0x5a4a32;

/**
 * Máscaras das regiões. `x0` → `x1`: rampa de entrada no eixo x (o pântano no leste, o planalto no
 * oeste, medido em |x|). `zc`, `meia`: faixa de z onde a região é cheia; depois, 40 m de transição.
 */
export const MASCARA: Record<RegiaoId, { lado: 1 | -1; x0: number; x1: number; zc: number; meia: number }> = {
  pantano: { lado: 1, x0: 312, x1: 352, zc: -65, meia: 115 },
  planalto: { lado: -1, x0: 288, x1: 332, zc: -62, meia: 108 },
};
/** Largura da transição em z, em metros. */
export const MASCARA_BORDA = 40;
/** Maior deslocamento da borda pelo ruído (m). Com ele, nenhuma máscara chega aos 240 m da v3. */
export const MASCARA_WARP = 22;

export interface PesosRegiao {
  pantano: number;
  planalto: number;
}

export const SEM_REGIAO: Readonly<PesosRegiao> = Object.freeze({ pantano: 0, planalto: 0 });

/** Peso de uma máscara em (x, z), dado o deslocamento de ruído da borda. */
export function pesoMascara(id: RegiaoId, x: number, z: number, warp: number): number {
  const m = MASCARA[id];
  const ax = x * m.lado + warp;
  if (ax <= m.x0) return 0;
  const dz = Math.abs(z - m.zc + warp * 0.5);
  return smoothstep(m.x0, m.x1, ax) * (1 - smoothstep(m.meia, m.meia + MASCARA_BORDA, dz));
}

/** Relevo do pântano: chão quase plano, com cerca de 30% abaixo da água (poças e canais). */
export function alturaPantano(fino: number, largo: number): number {
  return 0.1 + fino * 2.6 + largo * 0.7;
}

/**
 * Ilhas secas do pântano: montes baixos onde ficam o totem, a arena, a entrada da cisterna e os
 * ninhos. Dentro do raio o chão sobe até pelo menos 1,6 m; a borda desce em 8 m até o brejo.
 */
export const ILHAS_PANTANO: ReadonlyArray<{ x: number; z: number; r: number }> = [
  { x: 398, z: -32, r: 8 },
  { x: 420, z: -142, r: 22 },
  { x: 444, z: 18, r: 9 },
  { x: 362, z: -172, r: 6 },
  { x: 462, z: -78, r: 6 },
];
export const ILHA_BORDA = 8;
export const ILHA_ALTURA = 1.6;

/** Quanto (0 a 1) o ponto está numa ilha do pântano. */
export function ilhaPantano(x: number, z: number): number {
  let best = 0;
  for (const i of ILHAS_PANTANO) {
    const d = Math.hypot(x - i.x, z - i.z);
    if (d < i.r + ILHA_BORDA) best = Math.max(best, 1 - smoothstep(i.r, i.r + ILHA_BORDA, d));
  }
  return best;
}

/** Degrau dos terraços do planalto (m). */
export const DEGRAU_PLANALTO = 3;

/** Relevo do planalto: mesa a cerca de 24 m, em terraços de 3 m com rampa suave entre eles. */
export function alturaPlanalto(largo: number, fino: number): number {
  const base = 24 + largo * 9;
  const t = base / DEGRAU_PLANALTO;
  const f = t - Math.floor(t);
  return (Math.floor(t) + smoothstep(0.5, 0.95, f)) * DEGRAU_PLANALTO + fino * 0.35;
}

/** Bioma dominante, dado o bioma do clima e os pesos das regiões. */
export function biomaDominante(clima: BiomeId, r: PesosRegiao): BiomaId {
  if (r.pantano > 0.5) return 'pantano';
  if (r.planalto > 0.5) return 'planalto';
  return clima;
}

/** Bioma antigo (pai) de um bioma: o pântano e o planalto contam como verdejante nas tabelas da v3. */
export const biomaPai = (b: BiomaId): BiomeId => BIOMAS[b].pai;

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(
  REGIAO_IDS,
  BIOMA_IDS,
  BIOMAS,
  PEDRA_PLANALTO,
  LAMA_PANTANO,
  MASCARA,
  MASCARA_BORDA,
  MASCARA_WARP,
  SEM_REGIAO,
  ILHAS_PANTANO,
  ILHA_BORDA,
  ILHA_ALTURA,
  DEGRAU_PLANALTO,
);
