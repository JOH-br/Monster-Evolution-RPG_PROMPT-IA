import { hashCell, mulberry32 } from '../core/rng';
import { CHUNK_SIZE } from './chunks';
import type { WorldField } from './worldField';

/** Bushes and veins of the v3 map stay within this distance of the centre (v3 generation radius). */
export const LEGACY_REACH = 230;

export interface Bush {
  id: string;
  x: number;
  y: number;
  z: number;
}

/** Fruit bushes in the temperate fields, a renewable food source. Deterministic per world. */
export function generateBushes(world: WorldField, count = 40): Bush[] {
  const rng = mulberry32((world.config.seed ^ 0xb05e5) >>> 0);
  const out: Bush[] = [];
  let tries = 0;
  while (out.length < count && tries < count * 60) {
    tries++;
    const r = 16 + Math.sqrt(rng()) * 150;
    const a = rng() * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const s = world.sample(x, z);
    if (s.weights.verdejante < 0.6 || s.height < world.waterLevel + 0.8) continue;
    if (world.slopeAt(x, z) > 0.8) continue;
    if (out.some((b) => Math.hypot(b.x - x, b.z - z) < 8)) continue;
    out.push({ id: `arbusto-${out.length}`, x, y: s.height, z });
  }
  // The first bush always sits close to the clearing so new players find one.
  out.unshift({ id: 'arbusto-clareira', x: 5, y: world.heightAt(5, 9), z: 9 });
  return out;
}

/**
 * The bush of one block beyond the v3 core (fase 31), or none. Two tries per block, at most one bush.
 * The id holds the block, so the harvest state in the save still finds it.
 */
export function chunkBushes(world: WorldField, cx: number, cz: number): Bush[] {
  const rng = mulberry32(hashCell(cx, cz, world.config.seed ^ 0xb05e5));
  const out: Bush[] = [];
  for (let k = 0; k < 2 && out.length === 0; k++) {
    const x = cx * CHUNK_SIZE + rng() * CHUNK_SIZE;
    const z = cz * CHUNK_SIZE + rng() * CHUNK_SIZE;
    const wantsBush = rng() < 0.5;
    if (!wantsBush || Math.hypot(x, z) < LEGACY_REACH) continue;
    const s = world.sample(x, z);
    if (s.weights.verdejante < 0.6 || s.height < world.waterLevel + 0.8) continue;
    if (world.slopeAt(x, z) > 0.8) continue;
    out.push({ id: `arbusto-${cx}_${cz}-${k}`, x, y: s.height, z });
  }
  return out;
}
