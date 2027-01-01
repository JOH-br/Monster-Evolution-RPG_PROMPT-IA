import { hashCell, mulberry32 } from '../core/rng';
import type { ItemId } from '../data/items';
import type { BiomeId } from './biomes';
import { CHUNK_SIZE } from './chunks';
import { LEGACY_REACH } from './bushes';
import type { RegiaoId } from './regioes';
import type { WorldField } from './worldField';

/** Ore veins: the forge's materials, one kind per biome. Deterministic per world. */
export interface Vein {
  id: string;
  x: number;
  y: number;
  z: number;
  biome: BiomeId;
  /** Fase 31: material próprio (veios dos biomas novos e dos meteoros). Sem ele, vale o do bioma. */
  material?: ItemId;
  /** Fase 31: cor dos cristais (sRGB). Sem ela, vale a do bioma. */
  cor?: number;
}

/** Fase 31: material e cor dos veios dos biomas novos. */
export const VEIO_REGIAO: Record<RegiaoId, { material: ItemId; cor: number }> = {
  pantano: { material: 'musgoBrejo', cor: 0x7fbf5a },
  planalto: { material: 'pedraVento', cor: 0xe8d9a8 },
};

/** Material que um veio dá. */
export const materialDoVeio = (v: Vein): ItemId => v.material ?? VEIN_MATERIAL[v.biome];
/** Cor dos cristais de um veio. */
export const corDoVeio = (v: Vein): number => v.cor ?? VEIN_COLOR[v.biome];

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

/** Chance that a block beyond the v3 core has a vein at all. */
const CHUNK_VEIN_CHANCE = 0.3;

/**
 * The vein of one block beyond the v3 core (fase 31), or none. Pure: the same seed and block always
 * give the same vein, and its id holds the block, so the harvest state in the save still finds it.
 */
export function chunkVeins(world: WorldField, cx: number, cz: number): Vein[] {
  const rng = mulberry32(hashCell(cx, cz, world.config.seed ^ 0x7e1a5));
  const x = cx * CHUNK_SIZE + rng() * CHUNK_SIZE;
  const z = cz * CHUNK_SIZE + rng() * CHUNK_SIZE;
  if (rng() > CHUNK_VEIN_CHANCE) return [];
  if (Math.hypot(x, z) < LEGACY_REACH) return [];
  const s = world.sample(x, z);
  const biome = (Object.keys(s.weights) as BiomeId[]).reduce((b, k) => (s.weights[k] > s.weights[b] ? k : b), 'verdejante' as BiomeId);
  if (s.weights[biome] < 0.7) return [];
  if (s.height < world.waterLevel + 0.6 || world.slopeAt(x, z) > 0.9) return [];
  const regiao: RegiaoId | null = s.regiao.pantano > 0.5 ? 'pantano' : s.regiao.planalto > 0.5 ? 'planalto' : null;
  if (regiao) return [{ id: `veio-${cx}_${cz}`, x, y: s.height, z, biome, ...VEIO_REGIAO[regiao] }];
  return [{ id: `veio-${cx}_${cz}`, x, y: s.height, z, biome }];
}
