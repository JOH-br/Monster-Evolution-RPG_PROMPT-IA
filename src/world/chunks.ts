/**
 * Blocos (chunks) do mapa (fase 31). Funções puras, sem Three.js: coordenadas, quais blocos carregar
 * e descarregar quando o jogador anda, e um cache LRU. O mundo inteiro sai da semente; aqui só há
 * a geometria de quais blocos estão perto.
 */

/** Side of a chunk, in metres. */
export const CHUNK_SIZE = 64;

export interface ChunkCoord {
  cx: number;
  cz: number;
}

/** Block that holds the point (x, z). Negative coordinates floor toward -infinity. */
export function chunkOf(x: number, z: number): ChunkCoord {
  return { cx: Math.floor(x / CHUNK_SIZE), cz: Math.floor(z / CHUNK_SIZE) };
}

export const chunkKey = (cx: number, cz: number): string => `${cx},${cz}`;

/** Blocks that exist in a square world of the given side (the map is centred on 0, 0). */
export function chunkInWorld(cx: number, cz: number, size: number): boolean {
  const lo = -size / 2 / CHUNK_SIZE;
  const hi = size / 2 / CHUNK_SIZE;
  return cx >= lo && cx < hi && cz >= lo && cz < hi;
}

/** Every block of the world, row by row from the north-west corner. */
export function chunksOfWorld(size: number): ChunkCoord[] {
  const out: ChunkCoord[] = [];
  const lo = -size / 2 / CHUNK_SIZE;
  const hi = size / 2 / CHUNK_SIZE;
  for (let cz = lo; cz < hi; cz++) for (let cx = lo; cx < hi; cx++) out.push({ cx, cz });
  return out;
}

/** Distance from the player to the centre of a block, in block units (1 = one chunk). */
export function chunkDistance(px: number, pz: number, c: ChunkCoord): number {
  return Math.hypot(c.cx + 0.5 - px / CHUNK_SIZE, c.cz + 0.5 - pz / CHUNK_SIZE);
}

/** Blocks loaded around the player for a view distance: enough to reach the fog. */
export const loadRadiusFor = (viewDistance: number): number => Math.ceil(viewDistance / CHUNK_SIZE);

/** Level of detail of a block: 0 = near, 1 = middle, 2 = far. */
export function lodOfDistance(d: number): number {
  if (d <= 1.5) return 0;
  if (d <= 3.5) return 1;
  return 2;
}

export interface StreamOptions {
  /** Side of the world, in metres. */
  size: number;
  /** Blocks whose centre is within this many blocks of the player get loaded. */
  loadRadius: number;
  /** Blocks beyond this distance are unloaded. Must be bigger than loadRadius (hysteresis). */
  unloadRadius: number;
  /** Unit-ish direction the player walks: blocks in front load first. */
  heading?: { x: number; z: number };
}

export interface StreamPlan {
  /** Not loaded yet, sorted so the ones the player is heading to come first. */
  load: ChunkCoord[];
  /** Loaded now and too far (or no longer in the world). */
  unload: ChunkCoord[];
}

/**
 * The load and unload sets when the player is at (px, pz). Pure: the caller applies the plan.
 * A block is loaded when it enters loadRadius, and kept until it passes unloadRadius, so a player
 * standing on a border does not flip blocks on and off.
 */
export function planStreaming(px: number, pz: number, loaded: Iterable<ChunkCoord>, o: StreamOptions): StreamPlan {
  const have = new Set<string>();
  const unload: ChunkCoord[] = [];
  for (const c of loaded) {
    have.add(chunkKey(c.cx, c.cz));
    if (!chunkInWorld(c.cx, c.cz, o.size) || chunkDistance(px, pz, c) > o.unloadRadius) unload.push(c);
  }
  const load: Array<{ c: ChunkCoord; score: number }> = [];
  const r = Math.ceil(o.loadRadius) + 1;
  const mx = Math.floor(px / CHUNK_SIZE);
  const mz = Math.floor(pz / CHUNK_SIZE);
  const h = o.heading;
  const hl = h ? Math.hypot(h.x, h.z) : 0;
  for (let cz = mz - r; cz <= mz + r; cz++) {
    for (let cx = mx - r; cx <= mx + r; cx++) {
      const key = chunkKey(cx, cz);
      if (have.has(key)) continue;
      if (!chunkInWorld(cx, cz, o.size)) continue;
      const c = { cx, cz };
      const d = chunkDistance(px, pz, c);
      if (d > o.loadRadius) continue;
      // Blocks ahead count as a little closer, so they are the first to arrive.
      let ahead = 0;
      if (h && hl > 0) {
        const dx = cx + 0.5 - px / CHUNK_SIZE;
        const dz = cz + 0.5 - pz / CHUNK_SIZE;
        ahead = ((dx * h.x + dz * h.z) / hl) * 0.5;
      }
      load.push({ c, score: d - ahead });
    }
  }
  load.sort((a, b) => a.score - b.score || a.c.cz - b.c.cz || a.c.cx - b.c.cx);
  return { load: load.map((l) => l.c), unload };
}

/** Cache with a fixed number of entries; the least recently used one goes when full. */
export class LruCache<V> {
  private readonly map = new Map<string, V>();

  constructor(readonly capacity: number) {
    if (capacity < 1) throw new Error('LruCache: capacidade precisa ser pelo menos 1');
  }

  get size(): number {
    return this.map.size;
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  /** Reads an entry and marks it as the most recently used. */
  get(key: string): V | undefined {
    const v = this.map.get(key);
    if (v !== undefined) {
      this.map.delete(key);
      this.map.set(key, v);
    }
    return v;
  }

  /** Stores an entry. Returns the evicted value, if any. */
  set(key: string, value: V): V | undefined {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size <= this.capacity) return undefined;
    const oldest = this.map.keys().next().value as string;
    const evicted = this.map.get(oldest);
    this.map.delete(oldest);
    return evicted;
  }

  keys(): string[] {
    return [...this.map.keys()];
  }
}
