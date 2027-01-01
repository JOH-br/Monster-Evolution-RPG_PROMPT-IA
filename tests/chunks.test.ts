import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE, chunkDistance, chunkInWorld, chunkKey, chunkOf, chunksOfWorld, type ChunkCoord, LruCache, loadRadiusFor, lodOfDistance, planStreaming } from '../src/world/chunks';
import { buildChunkTerrain, chunkVertexCount, SKIRT_DEPTH } from '../src/world/chunkTerrain';
import { chunkBushes } from '../src/world/bushes';
import { chunkProps, generateProps, LEGACY_PROP_EDGE } from '../src/world/props';
import { chunkVeins } from '../src/world/veins';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';

const world = new WorldField(DEFAULT_WORLD);
const SIZE = DEFAULT_WORLD.size;

/** Applies a plan to a set of loaded blocks, the way the streamer does. */
function apply(loaded: Map<string, ChunkCoord>, plan: { load: ChunkCoord[]; unload: ChunkCoord[] }): void {
  for (const c of plan.unload) loaded.delete(chunkKey(c.cx, c.cz));
  for (const c of plan.load) loaded.set(chunkKey(c.cx, c.cz), c);
}

describe('coordenadas de bloco', () => {
  it('uses 64 m blocks and floors negative coordinates', () => {
    expect(CHUNK_SIZE).toBe(64);
    expect(chunkOf(0, 0)).toEqual({ cx: 0, cz: 0 });
    expect(chunkOf(63.9, 0)).toEqual({ cx: 0, cz: 0 });
    expect(chunkOf(64, 0)).toEqual({ cx: 1, cz: 0 });
    expect(chunkOf(-0.1, -64)).toEqual({ cx: -1, cz: -1 });
    expect(chunkOf(-64, 0)).toEqual({ cx: -1, cz: 0 });
  });

  it('has 16 × 16 blocks on the 1024 m map, all inside the world', () => {
    const all = chunksOfWorld(SIZE);
    expect(all.length).toBe(256);
    expect(all.every((c) => chunkInWorld(c.cx, c.cz, SIZE))).toBe(true);
    expect(chunkInWorld(8, 0, SIZE)).toBe(false);
    expect(chunkInWorld(-8, -8, SIZE)).toBe(true);
    expect(chunkInWorld(-9, 0, SIZE)).toBe(false);
  });

  it('gives the level of detail by distance in blocks', () => {
    expect(lodOfDistance(0.7)).toBe(0);
    expect(lodOfDistance(2)).toBe(1);
    expect(lodOfDistance(5)).toBe(2);
  });

  it('asks for enough blocks to reach the fog of each view distance', () => {
    expect(loadRadiusFor(150)).toBe(3);
    expect(loadRadiusFor(230)).toBe(4);
    expect(loadRadiusFor(320)).toBe(5);
  });
});

describe('carregar e descarregar ao cruzar um bloco', () => {
  const opts = { size: SIZE, loadRadius: 2, unloadRadius: 3 };

  it('loads the new column and unloads the far one when the player crosses into the next block', () => {
    // Start with the unload disc around (10, 10): everything the player may keep.
    const loaded = new Map<string, ChunkCoord>();
    apply(loaded, planStreaming(10, 10, [], { ...opts, loadRadius: opts.unloadRadius }));
    expect(loaded.has(chunkKey(0, 0))).toBe(true);

    // From block (0, 0) to block (1, 0), straight east.
    const plan = planStreaming(100, 10, [...loaded.values()], opts);
    const px = 100;
    for (const c of plan.load) {
      expect(chunkDistance(px, 10, c)).toBeLessThanOrEqual(opts.loadRadius);
      expect(loaded.has(chunkKey(c.cx, c.cz))).toBe(false);
    }
    for (const c of plan.unload) expect(chunkDistance(px, 10, c)).toBeGreaterThan(opts.unloadRadius);
    // The new east column is in, and nothing in the column two blocks west of the old one is left out of range.
    expect(plan.load.some((c) => c.cx === 3 && c.cz === 0)).toBe(true);
    expect(plan.unload.some((c) => c.cx === -3 && c.cz === 0)).toBe(true);
    expect(plan.load.some((c) => c.cx === 4)).toBe(false);

    apply(loaded, plan);
    for (const c of loaded.values()) expect(chunkDistance(px, 10, c)).toBeLessThanOrEqual(opts.unloadRadius);
    for (let cz = -2; cz <= 2; cz++) expect(loaded.has(chunkKey(3, cz))).toBe(chunkDistance(px, 10, { cx: 3, cz }) <= opts.loadRadius);
  });

  it('keeps a block between the load and unload radius without reloading it (hysteresis)', () => {
    // From (32, 32), block (3, 0) is exactly 3 blocks away: past the load radius, not yet past the unload radius.
    const kept: ChunkCoord = { cx: 3, cz: 0 };
    const plan = planStreaming(CHUNK_SIZE / 2, CHUNK_SIZE / 2, [kept], opts);
    expect(plan.unload.some((c) => c.cx === 3)).toBe(false);
    expect(plan.load.some((c) => c.cx === 3 && c.cz === 0)).toBe(false);
  });

  it('unloads blocks that leave the world', () => {
    const plan = planStreaming(0, 0, [{ cx: 8, cz: 0 }], opts);
    expect(plan.unload).toEqual([{ cx: 8, cz: 0 }]);
  });

  it('loads the blocks the player walks toward first', () => {
    // Blocks (1, 0) and (-2, 0) are equally far from the player at (0, 0); the one ahead comes first.
    const plan = planStreaming(0, 0, [], { ...opts, heading: { x: 1, z: 0 } });
    const ahead = plan.load.findIndex((c) => c.cx === 1 && c.cz === 0);
    const behind = plan.load.findIndex((c) => c.cx === -2 && c.cz === 0);
    expect(ahead).toBeGreaterThanOrEqual(0);
    expect(ahead).toBeLessThan(behind);
  });

  it('never holds more blocks than the contract allows (120 terrain geometries at the peak)', () => {
    // The steady state keeps every block within the unload radius, so that is what must stay under 120.
    const radius = loadRadiusFor(320);
    const all = chunksOfWorld(SIZE);
    let peak = 0;
    for (let z = -200; z <= 200; z += 3) {
      for (let x = -200; x <= 200; x += 3) {
        const n = all.filter((c) => chunkDistance(x, z, c) <= radius + 1).length;
        peak = Math.max(peak, n);
      }
    }
    expect(peak).toBeLessThanOrEqual(120);
    expect(peak).toBeGreaterThan(60);
  });
});

describe('cache LRU', () => {
  it('evicts the least recently used entry and returns it', () => {
    const c = new LruCache<number>(2);
    expect(c.set('a', 1)).toBeUndefined();
    expect(c.set('b', 2)).toBeUndefined();
    expect(c.get('a')).toBe(1);
    expect(c.set('c', 3)).toBe(2);
    expect(c.has('b')).toBe(false);
    expect(c.keys()).toEqual(['a', 'c']);
    expect(c.size).toBe(2);
  });

  it('refreshes an entry that is set again', () => {
    const c = new LruCache<number>(2);
    c.set('a', 1);
    c.set('b', 2);
    c.set('a', 9);
    c.set('c', 3);
    expect(c.get('a')).toBe(9);
    expect(c.has('b')).toBe(false);
  });
});

describe('terreno por bloco', () => {
  it('is the same for the same seed and block', () => {
    const a = buildChunkTerrain(world, 2, -3, 16);
    const b = buildChunkTerrain(world, 2, -3, 16);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
    expect(Array.from(a.indices)).toEqual(Array.from(b.indices));
  });

  it('has the vertices and triangles of its level of detail, skirt included', () => {
    for (const seg of [8, 16, 32]) {
      const t = buildChunkTerrain(world, 0, 0, seg);
      expect(t.positions.length).toBe(chunkVertexCount(seg) * 3);
      expect(t.colors.length).toBe(chunkVertexCount(seg) * 3);
      expect(t.normals.length).toBe(chunkVertexCount(seg) * 3);
      expect(t.indices.length).toBe(seg * seg * 6 + 4 * seg * 6);
      const max = chunkVertexCount(seg);
      expect(t.indices.every((i) => i < max)).toBe(true);
    }
  });

  it('puts the grid on world coordinates with the heights of the field', () => {
    const cx = -4;
    const cz = 2;
    const seg = 16;
    const t = buildChunkTerrain(world, cx, cz, seg);
    const n = seg + 1;
    for (const [ix, iz] of [
      [0, 0],
      [5, 9],
      [16, 16],
    ]) {
      const i = (iz * n + ix) * 3;
      const x = cx * CHUNK_SIZE + (ix * CHUNK_SIZE) / seg;
      const z = cz * CHUNK_SIZE + (iz * CHUNK_SIZE) / seg;
      expect(t.positions[i]).toBe(x);
      expect(t.positions[i + 2]).toBe(z);
      expect(t.positions[i + 1]).toBeCloseTo(world.heightAt(x, z), 3);
    }
  });

  it('matches the neighbour along a shared border, heights and colours alike', () => {
    const seg = 16;
    const n = seg + 1;
    const a = buildChunkTerrain(world, 0, 0, seg);
    const east = buildChunkTerrain(world, 1, 0, seg);
    const south = buildChunkTerrain(world, 0, 1, seg);
    for (let iz = 0; iz < n; iz++) {
      const ia = (iz * n + seg) * 3; // east column of (0, 0)
      const ib = (iz * n + 0) * 3; // west column of (1, 0)
      expect(a.positions[ia]).toBe(east.positions[ib]);
      expect(a.positions[ia + 1]).toBeCloseTo(east.positions[ib + 1], 6);
      expect(a.positions[ia + 2]).toBe(east.positions[ib + 2]);
      for (let k = 0; k < 3; k++) expect(a.colors[ia + k]).toBeCloseTo(east.colors[ib + k], 6);
      const ja = (seg * n + iz) * 3; // south row of (0, 0)
      const jb = (0 * n + iz) * 3; // north row of (0, 1)
      expect(a.positions[ja + 1]).toBeCloseTo(south.positions[jb + 1], 6);
      for (let k = 0; k < 3; k++) expect(a.colors[ja + k]).toBeCloseTo(south.colors[jb + k], 6);
    }
  });

  it('keeps coarse and fine blocks on the same points along their border, with the skirt hiding the rest', () => {
    const fine = buildChunkTerrain(world, 0, 0, 16);
    const coarse = buildChunkTerrain(world, 1, 0, 8);
    const nf = 17;
    const nc = 9;
    // Coarse west column (x = 64) has every other point of the fine one.
    for (let k = 0; k < nc; k++) {
      const c = (k * nc + 0) * 3;
      const f = (2 * k * nf + 16) * 3; // fine east column of (0, 0), row 2k
      expect(coarse.positions[c]).toBeCloseTo(fine.positions[f], 6);
      expect(coarse.positions[c + 1]).toBeCloseTo(fine.positions[f + 1], 3);
      expect(coarse.positions[c + 2]).toBeCloseTo(fine.positions[f + 2], 6);
    }
    // Skirt vertices of the coarse block lie under the top edge.
    const skirtStart = nc * nc;
    expect(coarse.positions[skirtStart * 3 + 1]).toBeCloseTo(coarse.positions[0 * 3 + 1] - SKIRT_DEPTH, 6);
  });

  it('stays finite at the edge of the map', () => {
    const t = buildChunkTerrain(world, 7, 7, 8);
    expect(t.positions.every((v) => Number.isFinite(v))).toBe(true);
    expect(t.normals.every((v) => Number.isFinite(v))).toBe(true);
  });
});

describe('conteúdo dos blocos', () => {
  it('draws the same props for the same block, and none inside the v3 core', () => {
    for (const [cx, cz] of [
      [3, 4],
      [-5, 6],
      [-7, -7],
    ]) {
      const a = chunkProps(world, cx, cz);
      const b = chunkProps(world, cx, cz);
      expect(a).toEqual(b);
      for (const p of a) {
        expect(p.x).toBeGreaterThanOrEqual(cx * CHUNK_SIZE);
        expect(p.x).toBeLessThan((cx + 1) * CHUNK_SIZE);
        expect(p.z).toBeGreaterThanOrEqual(cz * CHUNK_SIZE);
        expect(p.z).toBeLessThan((cz + 1) * CHUNK_SIZE);
        expect(Math.max(Math.abs(p.x), Math.abs(p.z))).toBeGreaterThan(LEGACY_PROP_EDGE);
      }
    }
    expect(chunkProps(world, 0, 0)).toEqual([]);
  });

  it('removes props in the places that must stay clear', () => {
    const all = chunkProps(world, -5, -5);
    expect(all.length).toBeGreaterThan(0);
    expect(chunkProps(world, -5, -5, () => true)).toEqual([]);
  });

  it('keeps the v3 props inside the core, where they were', () => {
    const props = generateProps(world);
    expect(props.length).toBeGreaterThan(100);
    expect(props.every((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) <= LEGACY_PROP_EDGE)).toBe(true);
  });

  it('has bushes and veins with stable ids that name their block, outside the v3 reach', () => {
    const ids = new Set<string>();
    let bushes = 0;
    let veins = 0;
    for (let cz = -8; cz < 8; cz++) {
      for (let cx = -8; cx < 8; cx++) {
        for (const b of chunkBushes(world, cx, cz)) {
          bushes++;
          expect(b.id).toMatch(new RegExp(`^arbusto-${cx}_${cz}-[01]$`));
          expect(ids.has(b.id)).toBe(false);
          ids.add(b.id);
          expect(Math.hypot(b.x, b.z)).toBeGreaterThanOrEqual(230);
        }
        for (const v of chunkVeins(world, cx, cz)) {
          veins++;
          expect(v.id).toBe(`veio-${cx}_${cz}`);
          expect(ids.has(v.id)).toBe(false);
          ids.add(v.id);
          expect(Math.hypot(v.x, v.z)).toBeGreaterThanOrEqual(230);
        }
      }
    }
    expect(bushes).toBeGreaterThan(10);
    expect(veins).toBeGreaterThan(10);
  });

  it('is deterministic for the same block, and the chunk key is unambiguous', () => {
    expect(chunkVeins(world, -3, 9)).toEqual(chunkVeins(world, -3, 9));
    expect(chunkBushes(world, -3, 9)).toEqual(chunkBushes(world, -3, 9));
    expect(chunkKey(1, 12)).not.toBe(chunkKey(11, 2));
  });
});
