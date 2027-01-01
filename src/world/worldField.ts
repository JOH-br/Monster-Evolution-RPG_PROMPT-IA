import { clamp, lerp, smoothstep } from '../core/math';
import { BIOMES, type BiomeId, type BiomeWeights } from './biomes';
import { Noise2D } from './noise';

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
}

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

  sample(x: number, z: number): WorldSample {
    const climate = this.climateAt(x, z);
    const w = weightsFromClimate(climate);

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
    h += smoothstep(0.8, 1, m / LEGACY_HALF) * 46 * (1 - smoothstep(LEGACY_HALF, LEGACY_HALF + 160, m));
    // Borda do mapa atual.
    h += smoothstep(0.8, 1, m / this.half) * 46;

    return { height: h, climate, weights: w };
  }

  heightAt(x: number, z: number): number {
    return this.sample(x, z).height;
  }

  biomeAt(x: number, z: number): BiomeId {
    return biomeFromClimate(this.climateAt(x, z));
  }

  biomeWeightsAt(x: number, z: number): BiomeWeights {
    return weightsFromClimate(this.climateAt(x, z));
  }

  /** Ambient air temperature in degrees Celsius: biome blend, colder with altitude, small local variation. */
  temperatureAt(x: number, z: number): number {
    const s = this.sample(x, z);
    const base =
      s.weights.gelido * BIOMES.gelido.baseTempC +
      s.weights.verdejante * BIOMES.verdejante.baseTempC +
      s.weights.brasa * BIOMES.brasa.baseTempC;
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
