import { hashCell, mulberry32 } from '../core/rng';
import { CHUNK_SIZE } from './chunks';
import type { BiomaId } from './regioes';
import { reservadoFase31 } from './reservas';
import { BORDER_START, LEGACY_HALF, type WorldField } from './worldField';

/** Large scenery with collision. */
export type PropKind = 'arvore' | 'pinheiro' | 'cacto' | 'rocha' | 'rochaNeve' | 'arvoreMorta' | 'cogumelo' | 'pilarVento';
export const PROP_KINDS: readonly PropKind[] = ['arvore', 'pinheiro', 'cacto', 'rocha', 'rochaNeve', 'arvoreMorta', 'cogumelo', 'pilarVento'];

export interface Prop {
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
  /** Collision radius in metres (already scaled). */
  radius: number;
}

const BASE_RADIUS: Record<PropKind, number> = {
  arvore: 0.45,
  pinheiro: 0.4,
  cacto: 0.4,
  rocha: 1.0,
  rochaNeve: 1.0,
  arvoreMorta: 0.35,
  cogumelo: 0.5,
  pilarVento: 0.9,
};
const SCALE_RANGE: Record<PropKind, [number, number]> = {
  arvore: [0.9, 1.6],
  pinheiro: [1.0, 1.8],
  cacto: [0.8, 1.4],
  rocha: [0.6, 1.5],
  rochaNeve: [0.6, 1.4],
  arvoreMorta: [0.9, 1.5],
  cogumelo: [0.7, 1.5],
  pilarVento: [0.8, 1.6],
};

/** Props que ficam em parede íngreme (pedras): os outros só nascem em chão com inclinação até 1,1. */
const EM_PAREDE: ReadonlySet<PropKind> = new Set(['rocha', 'rochaNeve', 'pilarVento']);

/** Clear radius around the spawn point (phase 9: wider, room for the training grounds). */
export const SPAWN_CLEAR_RADIUS = 20;
const PROP_CELL = 9;
/** Border mountains start at this fraction of the half-size: keep their walls clean. */
const EDGE_START = 0.8;

/** Props of the v3 map (generateProps) stay inside this edge; chunk props (fase 31) start beyond it. */
export const LEGACY_PROP_EDGE = LEGACY_HALF * EDGE_START;
/** Cell size of the chunk props. 64 m blocks hold 8 × 8 cells exactly. */
export const CHUNK_PROP_CELL = 8;

function propFor(biome: BiomaId, roll: number, roll2: number): PropKind | null {
  switch (biome) {
    case 'pantano':
      if (roll > 0.3) return null;
      return roll2 < 0.55 ? 'arvoreMorta' : 'cogumelo';
    case 'planalto':
      if (roll > 0.12) return null;
      return roll2 < 0.7 ? 'pilarVento' : 'rocha';
    case 'verdejante':
      if (roll > 0.36) return null;
      return roll2 < 0.8 ? 'arvore' : 'rocha';
    case 'gelido':
      if (roll > 0.3) return null;
      return roll2 < 0.7 ? 'pinheiro' : 'rochaNeve';
    case 'brasa':
      if (roll > 0.14) return null;
      return roll2 < 0.6 ? 'cacto' : 'rocha';
  }
}

/**
 * Level of detail for the props (phase 15): near ones keep full detail and cast shadows,
 * farther ones within view use a simple shape, the rest are not drawn at all.
 */
export function splitProps(props: readonly Prop[], px: number, pz: number, detail: number, view: number): { near: number[]; far: number[] } {
  const near: number[] = [];
  const far: number[] = [];
  const d2 = detail * detail;
  const v2 = view * view;
  props.forEach((p, i) => {
    const dx = p.x - px;
    const dz = p.z - pz;
    const d = dx * dx + dz * dz;
    if (d <= d2) near.push(i);
    else if (d <= v2) far.push(i);
  });
  return { near, far };
}

/**
 * Deterministic scenery of the v3 map (one jittered sample per 9 m cell). Pinned to the 480 m core,
 * so the props there do not move when the world grows.
 */
export function generateProps(world: WorldField, seed = world.config.seed): Prop[] {
  const rng = mulberry32((seed ^ 0x51ed27) >>> 0);
  const props: Prop[] = [];
  for (let gz = -LEGACY_HALF; gz < LEGACY_HALF; gz += PROP_CELL) {
    for (let gx = -LEGACY_HALF; gx < LEGACY_HALF; gx += PROP_CELL) {
      // Always draw the same number of values per cell so the layout never shifts.
      const x = gx + rng() * PROP_CELL;
      const z = gz + rng() * PROP_CELL;
      const roll = rng();
      const roll2 = rng();
      const s = rng();
      const rotation = rng() * Math.PI * 2;

      if (Math.max(Math.abs(x), Math.abs(z)) > LEGACY_PROP_EDGE) continue;
      if (Math.hypot(x, z) < SPAWN_CLEAR_RADIUS) continue;
      const y = world.heightAt(x, z);
      if (y < world.waterLevel + 0.6) continue;
      const kind = propFor(world.biomeAt(x, z), roll, roll2);
      if (!kind) continue;
      if (kind !== 'rocha' && kind !== 'rochaNeve' && world.slopeAt(x, z) > 1.1) continue;

      const [lo, hi] = SCALE_RANGE[kind];
      const scale = lo + s * (hi - lo);
      props.push({ kind, x, y, z, scale, rotation, radius: BASE_RADIUS[kind] * scale });
    }
  }
  return props;
}

/**
 * Props of one block (fase 31), a pure function of the seed and the cell. Only cells beyond the v3
 * edge are drawn, so they never overlap the props of the core. `keepOut` removes the places that must
 * stay clear (villages, totems, arenas). Calling it twice gives the same props.
 */
export function chunkProps(world: WorldField, cx: number, cz: number, keepOut?: (x: number, z: number) => boolean): Prop[] {
  const out: Prop[] = [];
  const per = CHUNK_SIZE / CHUNK_PROP_CELL;
  for (let j = 0; j < per; j++) {
    for (let i = 0; i < per; i++) {
      const gx = cx * per + i;
      const gz = cz * per + j;
      const rng = mulberry32(hashCell(gx, gz, world.config.seed ^ 0x6c0ffee));
      const x = gx * CHUNK_PROP_CELL + rng() * CHUNK_PROP_CELL;
      const z = gz * CHUNK_PROP_CELL + rng() * CHUNK_PROP_CELL;
      const roll = rng();
      const roll2 = rng();
      const s = rng();
      const rotation = rng() * Math.PI * 2;

      if (Math.max(Math.abs(x), Math.abs(z)) <= LEGACY_PROP_EDGE) continue;
      if (keepOut?.(x, z)) continue;
      if (reservadoFase31(x, z)) continue;
      const y = world.heightAt(x, z);
      if (y < world.waterLevel + 0.6) continue;
      const kind = propFor(world.biomaAt(x, z), roll, roll2);
      if (!kind) continue;
      if (!EM_PAREDE.has(kind) && world.slopeAt(x, z) > 1.1) continue;

      const [lo, hi] = SCALE_RANGE[kind];
      const scale = lo + s * (hi - lo);
      out.push({ kind, x, y, z, scale, rotation, radius: BASE_RADIUS[kind] * scale });
    }
  }
  return out;
}

/** Spatial hash for circle-vs-prop collision. */
export class PropGrid {
  private readonly cells = new Map<number, Prop[]>();

  constructor(
    props: readonly Prop[],
    private readonly cellSize = 8,
  ) {
    for (const p of props) {
      const key = this.key(Math.floor(p.x / cellSize), Math.floor(p.z / cellSize));
      const list = this.cells.get(key);
      if (list) list.push(p);
      else this.cells.set(key, [p]);
    }
  }

  private key(ix: number, iz: number): number {
    return (ix + 4096) * 8192 + (iz + 4096);
  }

  /** Phase 22: things built later (village upgrades) join the grid. */
  add(p: Prop): void {
    const key = this.key(Math.floor(p.x / this.cellSize), Math.floor(p.z / this.cellSize));
    const list = this.cells.get(key);
    if (list) list.push(p);
    else this.cells.set(key, [p]);
  }

  remove(p: Prop): void {
    const list = this.cells.get(this.key(Math.floor(p.x / this.cellSize), Math.floor(p.z / this.cellSize)));
    const i = list?.indexOf(p) ?? -1;
    if (list && i >= 0) list.splice(i, 1);
  }

  /** Props com o centro a até `r` metros de (x, z) (fase 30: pilares para as correntes de ar). */
  perto(x: number, z: number, r: number, out: Prop[] = []): Prop[] {
    out.length = 0;
    const c = this.cellSize;
    const r2 = r * r;
    for (let iz = Math.floor((z - r) / c); iz <= Math.floor((z + r) / c); iz++) {
      for (let ix = Math.floor((x - r) / c); ix <= Math.floor((x + r) / c); ix++) {
        const list = this.cells.get(this.key(ix, iz));
        if (!list) continue;
        for (const p of list) if ((p.x - x) ** 2 + (p.z - z) ** 2 <= r2) out.push(p);
      }
    }
    return out;
  }

  /** Pushes a circle of radius r at (x, z) out of every overlapping prop. */
  resolve(x: number, z: number, r: number): { x: number; z: number } {
    let px = x;
    let pz = z;
    const ix = Math.floor(px / this.cellSize);
    const iz = Math.floor(pz / this.cellSize);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = this.cells.get(this.key(ix + dx, iz + dz));
        if (!list) continue;
        for (const p of list) {
          const ox = px - p.x;
          const oz = pz - p.z;
          const min = r + p.radius;
          const d2 = ox * ox + oz * oz;
          if (d2 >= min * min) continue;
          if (d2 < 1e-9) {
            px = p.x + min;
            continue;
          }
          const d = Math.sqrt(d2);
          const push = (min - d) / d;
          px += ox * push;
          pz += oz * push;
        }
      }
    }
    return { x: px, z: pz };
  }
}

/** Small ground decoration without collision, streamed around the player. */
export type DecorKind = 'grama' | 'flor' | 'cristal' | 'seixo' | 'junco' | 'capim';
export const DECOR_KINDS: readonly DecorKind[] = ['grama', 'flor', 'cristal', 'seixo', 'junco', 'capim'];
export const DECOR_CELL = 3;

export interface Decor {
  kind: DecorKind;
  x: number;
  y: number;
  z: number;
  scale: number;
  rotation: number;
}

/** Deterministic decoration for one cell, or null for an empty cell. */
export function decorAt(world: WorldField, cx: number, cz: number): Decor | null {
  const rng = mulberry32(hashCell(cx, cz, world.config.seed));
  const x = (cx + rng()) * DECOR_CELL;
  const z = (cz + rng()) * DECOR_CELL;
  const roll = rng();
  const roll2 = rng();
  const scale = 0.7 + rng() * 0.7;
  const rotation = rng() * Math.PI * 2;
  const s = world.sample(x, z);
  if (Math.max(Math.abs(x), Math.abs(z)) > world.half * BORDER_START) return null;

  let kind: DecorKind | null = null;
  // Fase 31: juncos na beira d'água do pântano (até dentro da água rasa) e capim alto no planalto.
  if (s.regiao.pantano > 0.5) {
    if (s.height < world.waterLevel - 0.6) return null;
    if (roll < 0.55) kind = s.height < world.waterLevel + 0.9 || roll2 < 0.5 ? 'junco' : 'grama';
    return kind ? { kind, x, y: s.height, z, scale, rotation } : null;
  }
  if (s.height < world.waterLevel + 0.3) return null;
  if (s.regiao.planalto > 0.5) {
    if (roll < 0.6) kind = roll2 < 0.8 ? 'capim' : 'seixo';
  } else if (s.weights.verdejante >= 0.5) {
    if (roll < 0.82) kind = roll2 < 0.14 ? 'flor' : 'grama';
  } else if (s.weights.gelido > 0.5) {
    if (roll < 0.3) kind = roll2 < 0.55 ? 'cristal' : 'seixo';
  } else if (roll < 0.28) {
    kind = roll2 < 0.25 ? 'grama' : 'seixo';
  }
  return kind ? { kind, x, y: s.height, z, scale, rotation } : null;
}
