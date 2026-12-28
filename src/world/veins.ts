import { mulberry32 } from '../core/rng';
import type { ItemId } from '../data/items';
import type { BiomeId } from './biomes';
import type { WorldField } from './worldField';

/** Ore veins: the forge's materials, one kind per biome. Deterministic per world. */
export interface Vein {
  id: string;
  x: number;
  y: number;
  z: number;
  biome: BiomeId;
}

export const VEIN_MATERIAL: Record<BiomeId, ItemId> = { verdejante: 'pedraFerro', gelido: 'cristalGelo', brasa: 'ambar' };
export const VEIN_COLOR: Record<BiomeId, number> = { verdejante: 0x9aa0a8, gelido: 0xbfe6ff, brasa: 0xffa040 };
export const VEIN_REGROW = 150;
export const VEIN_REACH = 2.6;

export function generateVeins(world: WorldField, perBiome = 12): Vein[] {
  const rng = mulberry32((world.config.seed ^ 0x7e1a5) >>> 0);
  const out: Vein[] = [];
  const count: Record<BiomeId, number> = { verdejante: 0, gelido: 0, brasa: 0 };
  let tries = 0;
  while (out.length < perBiome * 3 && tries < perBiome * 400) {
    tries++;
    const r = 26 + Math.sqrt(rng()) * 190;
    const a = rng() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const s = world.sample(x, z);
    const biome = (Object.keys(s.weights) as BiomeId[]).reduce((b, k) => (s.weights[k] > s.weights[b] ? k : b), 'verdejante' as BiomeId);
    if (count[biome] >= perBiome || s.weights[biome] < 0.7) continue;
    if (s.height < world.waterLevel + 0.6 || world.slopeAt(x, z) > 0.9) continue;
    if (out.some((v) => Math.hypot(v.x - x, v.z - z) < 12)) continue;
    count[biome]++;
    out.push({ id: `veio-${out.length}`, x, y: s.height, z, biome });
  }
  // One near the forge so the first pieces need no trip.
  out.unshift({ id: 'veio-clareira', x: -12, y: world.heightAt(-12, -14), z: -14, biome: 'verdejante' });
  return out;
}
