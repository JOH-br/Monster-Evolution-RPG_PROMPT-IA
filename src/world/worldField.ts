import { clamp, lerp, smoothstep } from '../core/math';
import { BIOMES, type BiomeId, type BiomeWeights } from './biomes';
import { Noise2D } from './noise';
import {
  alturaPantano,
  alturaPlanalto,
  biomaDominante,
  ILHA_ALTURA,
  ilhaPantano,
  BIOMAS,
  MASCARA,
  MASCARA_WARP,
  pesoMascara,
  SEM_REGIAO,
  type BiomaId,
  type PesosRegiao,
} from './regioes';

export interface WorldConfig {
  seed: number;
  /** Side of the square world, in metres. */
  size: number;
  waterLevel: number;
}

/**
 * Meia-largura do mapa da v3 (480 m). Clima e cordilheira antiga usam esta medida, assim o centro
 * de 480 m fica idêntico ao da v3 (mesma semente, mesma altura, mesmo bioma e mesma temperatura).
 */
export const LEGACY_HALF = 240;

/** Mapa da fase 31: 1024 m, em blocos de 64 m (ver `src/world/chunks.ts`). */
export const DEFAULT_WORLD: WorldConfig = { seed: 20261227, size: 1024, waterLevel: 0 };

/** Height of the flat spawn clearing at the centre of the map. */
export const SPAWN_HEIGHT = 3;

export interface WorldSample {
  height: number;
  /** -1 = cold north, +1 = hot south. */
  climate: number;
  weights: BiomeWeights;
  /** Fase 31: peso dos biomas novos (0 em todo o centro de 480 m). */
  regiao: PesosRegiao;
}

/** Fim da descida da cordilheira da v3 (m do centro). Era 400 m; 340 m libera chão no anel. */
export const RIDGE_END = LEGACY_HALF + 100;
/** A borda do mapa começa nesta fração da meia-largura. Era 0,8; 0,88 dá mais vale no anel. */
export const BORDER_START = 0.88;
/** Menor |x| onde alguma região nova pode começar (antes do ruído da borda). */
const REGIAO_MIN_X = Math.min(MASCARA.pantano.x0, MASCARA.planalto.x0) - MASCARA_WARP;

/** Biome blend for a climate value. The weights always add up to 1. */
export function weightsFromClimate(climate: number): BiomeWeights {
  const gelido = 1 - smoothstep(-0.5, -0.2, climate);
  const brasa = smoothstep(0.2, 0.5, climate);
  return { gelido, brasa, verdejante: Math.max(0, 1 - gelido - brasa) };
}

export function biomeFromClimate(climate: number): BiomeId {
  if (climate < -0.35) return 'gelido';
  if (climate > 0.35) return 'brasa';
  return 'verdejante';
}

/**
 * The whole open world as pure functions of (x, z): height, biome and temperature.
 * North (-z) is cold, south (+z) is hot, the middle band is temperate and holds the spawn.
 * Mountains ring the border so the edge of the map reads as natural. The v3 map (480 m) keeps its
 * own ridge at its old edge, which slopes down to the new land beyond it (fase 31).
 */
export class WorldField {
  readonly half: number;
  /** Players and props stay inside |x|, |z| <= limit. */
  readonly limit: number;
  readonly waterLevel: number;
  private readonly relief: Noise2D;
  private readonly detail: Noise2D;
  private readonly climateNoise: Noise2D;

  constructor(readonly config: WorldConfig = DEFAULT_WORLD) {
    this.half = config.size / 2;
    this.limit = this.half - 18;
    this.waterLevel = config.waterLevel;
    this.relief = new Noise2D(config.seed);
    this.detail = new Noise2D((config.seed ^ 0x9e3779b9) >>> 0);
    this.climateNoise = new Noise2D(config.seed + 7919);
  }

  climateAt(x: number, z: number): number {
    return (z / LEGACY_HALF) * 1.15 + this.climateNoise.fbm(x * 0.005, z * 0.005, 3) * 0.35;
  }

  /**
   * Peso dos biomas novos em (x, z). Zero dentro dos 480 m da v3 (o ruído da borda não chega lá).
   * A borda das regiões ondula com o ruído de detalhe, para não ser uma linha reta.
   */
  regiaoAt(x: number, z: number): PesosRegiao {
    if (Math.abs(x) < REGIAO_MIN_X) return SEM_REGIAO;
    const warp = this.detail.noise(x * 0.012 + 13, z * 0.012 - 7) * MASCARA_WARP;
    const pantano = pesoMascara('pantano', x, z, warp);
    const planalto = pesoMascara('planalto', x, z, warp);
    return pantano === 0 && planalto === 0 ? SEM_REGIAO : { pantano, planalto };
  }

  sample(x: number, z: number): WorldSample {
    const climate = this.climateAt(x, z);
    const regiao = this.regiaoAt(x, z);
    const clima = weightsFromClimate(climate);
    const rp = regiao.pantano + regiao.planalto;
    // Nas regiões novas, o código antigo vê o bioma-pai (verdejante) no lugar do clima.
    const w = rp > 0 ? blendParent(clima, regiao) : clima;

    let h = this.relief.fbm(x * 0.0075, z * 0.0075, 5) * 18 + 3.5;
    if (w.gelido > 0) h += w.gelido * (Math.abs(this.detail.fbm(x * 0.02, z * 0.02, 3)) * 14 + 2);
    if (w.brasa > 0) {
      const warp = this.detail.noise(x * 0.03, z * 0.03);
      h += w.brasa * ((Math.sin(x * 0.07 + z * 0.02 + warp * 2.5) * 0.5 + 0.5) * 2.4 + 1.8);
    }

    const r = Math.hypot(x, z);
    h = lerp(SPAWN_HEIGHT, h, smoothstep(14, 46, r));

    const m = Math.max(Math.abs(x), Math.abs(z));
    // Cordilheira da borda da v3; fora dos 480 m ela desce até sumir, para o terreno novo ser alcançável.
    h += smoothstep(0.8, 1, m / LEGACY_HALF) * 46 * (1 - smoothstep(LEGACY_HALF, RIDGE_END, m));
    // Biomas novos (fase 31): o relevo da região substitui o do clima, já com a cordilheira descida.
    if (regiao.pantano > 0) {
      let hp = alturaPantano(this.detail.fbm(x * 0.04, z * 0.04, 3), this.relief.noise(x * 0.01 + 7, z * 0.01));
      const ilha = ilhaPantano(x, z);
      if (ilha > 0) hp += (Math.max(hp, ILHA_ALTURA) - hp) * ilha;
      h += (hp - h) * regiao.pantano;
    }
    if (regiao.planalto > 0)
      h += (alturaPlanalto(this.relief.fbm(x * 0.012 + 31, z * 0.012 - 5, 3), this.detail.noise(x * 0.08, z * 0.08)) - h) * regiao.planalto;
    // Borda do mapa atual.
    h += smoothstep(BORDER_START, 1, m / this.half) * 46;

    return { height: h, climate, weights: w, regiao };
  }

  heightAt(x: number, z: number): number {
    return this.sample(x, z).height;
  }

  /** Bioma antigo (3 biomas). Nas regiões novas devolve o bioma-pai, para o código atual continuar coerente. */
  biomeAt(x: number, z: number): BiomeId {
    const b = this.biomaAt(x, z);
    return BIOMAS[b].pai;
  }

  /** Fase 31: o bioma de verdade, com o pântano e o planalto. */
  biomaAt(x: number, z: number): BiomaId {
    const clima = biomeFromClimate(this.climateAt(x, z));
    const r = this.regiaoAt(x, z);
    return r === SEM_REGIAO ? clima : biomaDominante(clima, r);
  }

  biomeWeightsAt(x: number, z: number): BiomeWeights {
    const clima = weightsFromClimate(this.climateAt(x, z));
    const r = this.regiaoAt(x, z);
    return r === SEM_REGIAO ? clima : blendParent(clima, r);
  }

  /** Ambient air temperature in degrees Celsius: biome blend, colder with altitude, small local variation. */
  temperatureAt(x: number, z: number): number {
    const s = this.sample(x, z);
    let base: number;
    const rp = s.regiao.pantano + s.regiao.planalto;
    if (rp > 0) {
      // Fase 31: o clima de fundo vale o que sobra das regiões novas.
      const c = weightsFromClimate(s.climate);
      const antigo = c.gelido * BIOMES.gelido.baseTempC + c.verdejante * BIOMES.verdejante.baseTempC + c.brasa * BIOMES.brasa.baseTempC;
      base = antigo * (1 - rp) + s.regiao.pantano * BIOMAS.pantano.baseTempC + s.regiao.planalto * BIOMAS.planalto.baseTempC;
    } else {
      base = s.weights.gelido * BIOMES.gelido.baseTempC + s.weights.verdejante * BIOMES.verdejante.baseTempC + s.weights.brasa * BIOMES.brasa.baseTempC;
    }
    const altitude = Math.max(0, s.height - 6) * 0.35;
    const local = this.detail.noise(x * 0.01 + 50, z * 0.01) * 2.5;
    return base - altitude + local;
  }

  /** Steepness as rise over run, measured over 1 metre. */
  slopeAt(x: number, z: number): number {
    const dx = this.heightAt(x + 0.5, z) - this.heightAt(x - 0.5, z);
    const dz = this.heightAt(x, z + 0.5) - this.heightAt(x, z - 0.5);
    return Math.hypot(dx, dz);
  }

  clampToBounds(v: number): number {
    return clamp(v, -this.limit, this.limit);
  }
}

/** Pesos antigos numa região nova: o clima vale o que sobra, e o resto vai para o bioma-pai (verdejante). */
function blendParent(c: BiomeWeights, r: PesosRegiao): BiomeWeights {
  const rp = Math.min(1, r.pantano + r.planalto);
  return { gelido: c.gelido * (1 - rp), brasa: c.brasa * (1 - rp), verdejante: c.verdejante * (1 - rp) + rp };
}
