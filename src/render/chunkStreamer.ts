import * as THREE from 'three';
import { chunkBushes, type Bush } from '../world/bushes';
import { chunkDistance, chunkKey, lodOfDistance, LruCache, planStreaming, type ChunkCoord } from '../world/chunks';
import { buildChunkTerrain, type ChunkTerrainData } from '../world/chunkTerrain';
import { chunkProps, type PropGrid, type Prop } from '../world/props';
import { chunkVeins, type Vein } from '../world/veins';
import type { WorldField } from '../world/worldField';
import { PropField } from './scenery';
import { BushField, VeinField } from './villageModels';
import type { ChunkJob } from './chunkWorker';

/** Segments per side of a block at each level of detail: near 2 m, middle 4 m, far 8 m per quad. */
export const LOD_SEGMENTS = [32, 16, 8] as const;
/** Terrain blocks kept in memory (LRU). The contract allows 120 terrain geometries at the peak. */
export const TERRAIN_CACHE = 120;
/** Metres the player must move before the loaded set is planned again. */
const REPLAN_METERS = 4;
/** Without a worker, blocks are built on the main thread, this many per frame at most. */
const SYNC_BUILDS_PER_FRAME = 2;

export interface StreamerOptions {
  /** Blocks whose centre is within this many blocks of the player get loaded. */
  loadRadius: number;
  propDetail: number;
  view: number;
  /** Places that stay clear of props (villages, totems, arenas). */
  keepOut?: (x: number, z: number) => boolean;
  /** Build the terrain in a Web Worker (default true when the browser has one). */
  useWorker?: boolean;
}

interface Block {
  cx: number;
  cz: number;
  /** Level of detail of the mesh in the scene (0 = none yet). */
  segments: number;
  /** Level of detail the player's distance asks for now. */
  want: number;
  mesh?: THREE.Mesh;
  /** Content is generated once, when the block first gets a mesh. */
  ready: boolean;
  props: Prop[];
  bushes: Bush[];
  veins: Vein[];
}

/**
 * The map in blocks of 64 m (fase 31). Keeps the blocks around the player, builds their terrain in a
 * Web Worker, adds and removes their props from the collision grid, and draws the props, bushes and
 * veins of the loaded blocks as a few instanced meshes. The world itself comes from the seed.
 */
export class ChunkStreamer {
  readonly group = new THREE.Group();
  private readonly blocks = new Map<string, Block>();
  private readonly cache = new LruCache<ChunkTerrainData>(TERRAIN_CACHE);
  private readonly inflight = new Map<number, { key: string; cx: number; cz: number; seg: number }>();
  private readonly requested = new Set<string>();
  private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  private readonly props: PropField;
  private bushField: BushField | null = null;
  private veinField: VeinField | null = null;
  private bushReady: (id: string) => boolean = () => true;
  private veinReady: (id: string) => boolean = () => true;
  private worker: Worker | null = null;
  private jobId = 0;
  private lastX = Number.NaN;
  private lastZ = Number.NaN;
  private contentDirty = false;
  /** Some block is still waiting for its terrain on the main thread: plan again next frame. */
  private backlog = false;

  constructor(
    private readonly world: WorldField,
    private readonly grid: PropGrid,
    private readonly opts: StreamerOptions,
  ) {
    this.group.name = 'mundo-blocos';
    this.props = new PropField([], opts.propDetail, opts.view);
    this.group.add(this.props.group);
    if (opts.useWorker !== false && typeof Worker !== 'undefined') this.startWorker();
  }

  /** Terrain meshes in the scene (the contract's limit is 120 at the peak). */
  get meshCount(): number {
    let n = 0;
    for (const b of this.blocks.values()) if (b.mesh) n++;
    return n;
  }

  /** Bushes and veins of the loaded blocks, for the interaction search. */
  bushes(): Bush[] {
    return [...this.blocks.values()].flatMap((b) => (b.ready ? b.bushes : []));
  }

  veins(): Vein[] {
    return [...this.blocks.values()].flatMap((b) => (b.ready ? b.veins : []));
  }

  setBushReady(isReady: (id: string) => boolean): void {
    this.bushReady = isReady;
    this.bushField?.setReady(isReady);
  }

  setVeinReady(isReady: (id: string) => boolean): void {
    this.veinReady = isReady;
    this.veinField?.setReady(isReady);
  }

  setRange(propDetail: number, view: number): void {
    this.props.setRange(propDetail, view);
  }

  /** New view distance: blocks beyond the new radius go, and the blocks inside it come. */
  setLoadRadius(radius: number): void {
    this.opts.loadRadius = radius;
    this.lastX = Number.NaN;
  }

  /** Plans the loaded set for the player at (px, pz). Call every frame; it only works when the player has moved. */
  update(px: number, pz: number): void {
    if (this.contentDirty) this.flushContent();
    // Os props dos blocos só aparecem depois da divisão perto/longe (o PropField não se atualiza sozinho).
    this.props.update(px, pz);
    if (!this.backlog && !Number.isNaN(this.lastX) && Math.hypot(px - this.lastX, pz - this.lastZ) < REPLAN_METERS) return;
    // The direction walked since the last plan: blocks ahead load first.
    const heading = Number.isNaN(this.lastX) ? undefined : { x: px - this.lastX, z: pz - this.lastZ };
    this.lastX = px;
    this.lastZ = pz;

    const coords: ChunkCoord[] = [...this.blocks.values()].map((b) => ({ cx: b.cx, cz: b.cz }));
    const plan = planStreaming(px, pz, coords, {
      size: this.world.config.size,
      loadRadius: this.opts.loadRadius,
      unloadRadius: this.opts.loadRadius + 1,
      heading,
    });
    for (const c of plan.unload) this.unload(c.cx, c.cz);
    for (const c of plan.load) this.blocks.set(chunkKey(c.cx, c.cz), { cx: c.cx, cz: c.cz, segments: 0, want: 0, ready: false, props: [], bushes: [], veins: [] });

    let sync = 0;
    this.backlog = false;
    for (const b of this.blocks.values()) {
      b.want = LOD_SEGMENTS[lodOfDistance(chunkDistance(px, pz, b))];
      if (b.mesh && b.segments === b.want) continue;
      const key = terrainKey(b.cx, b.cz, b.want);
      const cached = this.cache.get(key);
      if (cached) {
        this.apply(b, cached);
      } else if (this.worker) {
        this.request(b.cx, b.cz, b.want);
      } else if (sync < SYNC_BUILDS_PER_FRAME) {
        sync++;
        const data = buildChunkTerrain(this.world, b.cx, b.cz, b.want, true);
        this.cache.set(key, data);
        this.apply(b, data);
      } else {
        this.backlog = true;
      }
    }
    this.flushContent();
    this.props.update(px, pz);
  }

  /** Frees everything the streamer made (GPU buffers, materials, collisions). */
  dispose(): void {
    for (const b of [...this.blocks.values()]) this.unload(b.cx, b.cz);
    this.worker?.terminate();
    this.worker = null;
    this.material.dispose();
    this.props.dispose();
    if (this.bushField) disposeGroup(this.bushField.group);
    if (this.veinField) disposeGroup(this.veinField.group);
  }

  private startWorker(): void {
    try {
      this.worker = new Worker(new URL('./chunkWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<ChunkTerrainData & { id: number }>) => this.onData(e.data);
      this.worker.onerror = () => this.fallback();
    } catch {
      this.worker = null;
    }
  }

  /** The worker failed: the jobs in hand are done on the main thread. */
  private fallback(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const [id, job] of this.inflight) {
      this.inflight.delete(id);
      this.requested.delete(job.key);
      const data = buildChunkTerrain(this.world, job.cx, job.cz, job.seg, true);
      this.cache.set(job.key, data);
      const b = this.blocks.get(chunkKey(job.cx, job.cz));
      if (b && b.want === job.seg) this.apply(b, data);
    }
  }

  private request(cx: number, cz: number, seg: number): void {
    const key = terrainKey(cx, cz, seg);
    if (this.requested.has(key) || !this.worker) return;
    const id = ++this.jobId;
    this.requested.add(key);
    this.inflight.set(id, { key, cx, cz, seg });
    const job: ChunkJob = { id, config: this.world.config, cx, cz, segments: seg };
    this.worker.postMessage(job);
  }

  private onData(data: ChunkTerrainData & { id: number }): void {
    const job = this.inflight.get(data.id);
    if (!job) return;
    this.inflight.delete(data.id);
    this.requested.delete(job.key);
    const terrain: ChunkTerrainData = {
      segments: data.segments,
      positions: data.positions,
      normals: data.normals,
      colors: data.colors,
      indices: data.indices,
      agua: data.agua,
      nivelAgua: data.nivelAgua,
    };
    this.cache.set(job.key, terrain);
    const b = this.blocks.get(chunkKey(job.cx, job.cz));
    // The block may have left, or changed its level of detail, while the worker was busy.
    if (b && b.want === job.seg) this.apply(b, terrain);
  }

  /** Puts a block's terrain in the scene at the given level of detail, and its content on first build. */
  private apply(b: Block, data: ChunkTerrainData): void {
    if (b.mesh) {
      this.group.remove(b.mesh);
      b.mesh.geometry.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.receiveShadow = true;
    mesh.name = `terreno-${b.cx},${b.cz}`;
    this.group.add(mesh);
    b.mesh = mesh;
    b.segments = data.segments;
    if (!b.ready) this.fill(b);
  }

  /** Content of a block: props (with collision), bushes and veins. Same seed, same block, same content. */
  private fill(b: Block): void {
    b.ready = true;
    b.props = chunkProps(this.world, b.cx, b.cz, this.opts.keepOut);
    b.bushes = chunkBushes(this.world, b.cx, b.cz);
    b.veins = chunkVeins(this.world, b.cx, b.cz);
    for (const p of b.props) this.grid.add(p);
    this.contentDirty = true;
  }

  private unload(cx: number, cz: number): void {
    const key = chunkKey(cx, cz);
    const b = this.blocks.get(key);
    if (!b) return;
    if (b.mesh) {
      this.group.remove(b.mesh);
      b.mesh.geometry.dispose();
    }
    if (b.ready) {
      for (const p of b.props) this.grid.remove(p);
      this.contentDirty = true;
    }
    this.blocks.delete(key);
  }

  /** Rebuilds the instanced content from the ready blocks. Runs once after the loaded set changes. */
  private flushContent(): void {
    if (!this.contentDirty) return;
    this.contentDirty = false;
    const ready = [...this.blocks.values()].filter((b) => b.ready);
    this.props.setProps(ready.flatMap((b) => b.props));

    if (this.bushField) {
      this.group.remove(this.bushField.group);
      disposeGroup(this.bushField.group);
    }
    this.bushField = new BushField(ready.flatMap((b) => b.bushes));
    this.bushField.setReady(this.bushReady);
    this.group.add(this.bushField.group);

    if (this.veinField) {
      this.group.remove(this.veinField.group);
      disposeGroup(this.veinField.group);
    }
    this.veinField = new VeinField(ready.flatMap((b) => b.veins));
    this.veinField.setReady(this.veinReady);
    this.group.add(this.veinField.group);
  }
}

const terrainKey = (cx: number, cz: number, seg: number): string => `${cx},${cz},${seg}`;

/** Disposes the meshes of a group made by the instanced fields (their geometry and materials are their own). */
function disposeGroup(g: THREE.Group): void {
  for (const c of [...g.children]) {
    g.remove(c);
    if (c instanceof THREE.InstancedMesh || c instanceof THREE.Mesh) {
      c.geometry.dispose();
      (c.material as THREE.Material).dispose();
      c.dispose();
    }
  }
}
