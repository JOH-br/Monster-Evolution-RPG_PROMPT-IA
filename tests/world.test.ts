import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { DEFAULT_WORLD, LEGACY_HALF, SPAWN_HEIGHT, WorldField, weightsFromClimate } from '../src/world/worldField';
import { decorAt, generateProps, PropGrid, SPAWN_CLEAR_RADIUS } from '../src/world/props';
import type { BiomeId } from '../src/world/biomes';

const world = new WorldField(DEFAULT_WORLD);

function grid(step: number, fn: (x: number, z: number) => void, half = world.limit): void {
  for (let z = -half; z <= half; z += step) for (let x = -half; x <= half; x += step) fn(x, z);
}

describe('world field', () => {
  it('is deterministic for a seed and changes with the seed', () => {
    const a = new WorldField(DEFAULT_WORLD);
    const b = new WorldField({ ...DEFAULT_WORLD, seed: DEFAULT_WORLD.seed + 1 });
    expect(a.heightAt(37.5, -81.2)).toBe(world.heightAt(37.5, -81.2));
    expect(b.heightAt(37.5, -81.2)).not.toBe(world.heightAt(37.5, -81.2));
  });

  it('spawns on dry, flat, temperate ground', () => {
    expect(world.heightAt(0, 0)).toBeCloseTo(SPAWN_HEIGHT, 5);
    expect(world.biomeAt(0, 0)).toBe('verdejante');
    expect(world.slopeAt(0, 0)).toBeLessThan(0.05);
  });

  it('has the three biomes, cold north and hot south (v3 core)', () => {
    const count: Record<BiomeId, number> = { gelido: 0, verdejante: 0, brasa: 0 };
    grid(8, (x, z) => count[world.biomeAt(x, z)]++, LEGACY_HALF);
    const total = count.gelido + count.verdejante + count.brasa;
    for (const id of Object.keys(count) as BiomeId[]) expect(count[id] / total).toBeGreaterThan(0.15);
    expect(world.biomeAt(0, -LEGACY_HALF + 5)).toBe('gelido');
    expect(world.biomeAt(0, LEGACY_HALF - 5)).toBe('brasa');
  });

  it('keeps all three biomes on the whole 1024 m map', () => {
    const count: Record<BiomeId, number> = { gelido: 0, verdejante: 0, brasa: 0 };
    grid(16, (x, z) => count[world.biomeAt(x, z)]++);
    const total = count.gelido + count.verdejante + count.brasa;
    for (const id of Object.keys(count) as BiomeId[]) expect(count[id] / total).toBeGreaterThan(0.05);
    expect(world.biomeAt(0, -world.limit + 5)).toBe('gelido');
    expect(world.biomeAt(0, world.limit - 5)).toBe('brasa');
  });

  it('orders temperatures cold < temperate < hot', () => {
    const avg = (z: number) => {
      let sum = 0;
      for (let x = -100; x <= 100; x += 10) sum += world.temperatureAt(x, z);
      return sum / 21;
    };
    const cold = avg(-170);
    const mild = avg(0);
    const hot = avg(170);
    expect(cold).toBeLessThan(5);
    expect(mild).toBeGreaterThan(12);
    expect(mild).toBeLessThan(30);
    expect(hot).toBeGreaterThan(32);
  });

  it('has some lakes but is mostly land (v3 core)', () => {
    let water = 0;
    let total = 0;
    grid(6, (x, z) => {
      total++;
      if (world.heightAt(x, z) < world.waterLevel) water++;
    }, LEGACY_HALF);
    expect(water / total).toBeGreaterThan(0.03);
    expect(water / total).toBeLessThan(0.35);
  });

  it('has lakes and land on the whole map', () => {
    let water = 0;
    let total = 0;
    grid(8, (x, z) => {
      total++;
      if (world.heightAt(x, z) < world.waterLevel) water++;
    });
    expect(water).toBeGreaterThan(0);
    expect(water / total).toBeLessThan(0.35);
  });

  it('rings the map with mountains', () => {
    expect(world.heightAt(0, world.half - 2)).toBeGreaterThan(30);
    expect(world.heightAt(-world.half + 2, 40)).toBeGreaterThan(30);
  });

  it('biome weights always add up to 1', () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 200; i++) {
      const w = weightsFromClimate(rng() * 4 - 2);
      expect(w.gelido + w.verdejante + w.brasa).toBeCloseTo(1, 9);
      expect(Math.min(w.gelido, w.verdejante, w.brasa)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('props', () => {
  const props = generateProps(world);

  it('are deterministic', () => {
    expect(generateProps(world)).toEqual(props);
  });

  it('fill the map without blocking the spawn or standing in water', () => {
    expect(props.length).toBeGreaterThan(300);
    for (const p of props) {
      expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(SPAWN_CLEAR_RADIUS);
      expect(p.y).toBeGreaterThan(world.waterLevel);
      expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeLessThanOrEqual(world.limit);
    }
    const kinds = new Set(props.map((p) => p.kind));
    expect(kinds.has('arvore') && kinds.has('pinheiro') && kinds.has('cacto')).toBe(true);
  });

  it('push a body out of a prop', () => {
    const p = props[0];
    const g = new PropGrid(props);
    const out = g.resolve(p.x + 0.1, p.z, 0.6);
    expect(Math.hypot(out.x - p.x, out.z - p.z)).toBeGreaterThanOrEqual(p.radius + 0.6 - 1e-6);
  });

  it('decoration is deterministic per cell', () => {
    expect(decorAt(world, 3, -4)).toEqual(decorAt(world, 3, -4));
    let found = 0;
    for (let i = -10; i <= 10; i++) if (decorAt(world, i, 2)) found++;
    expect(found).toBeGreaterThan(5);
  });
});

describe('fruit bushes placement', async () => {
  const { generateBushes } = await import('../src/world/bushes');
  const bushes = generateBushes(world);
  it('are deterministic, on dry temperate land, one near the clearing', () => {
    expect(generateBushes(world)).toEqual(bushes);
    expect(bushes.length).toBeGreaterThan(20);
    expect(Math.hypot(bushes[0].x, bushes[0].z)).toBeLessThan(12);
    for (const b of bushes.slice(1)) {
      expect(world.biomeAt(b.x, b.z)).toBe('verdejante');
      expect(b.y).toBeGreaterThan(world.waterLevel);
    }
  });
});
