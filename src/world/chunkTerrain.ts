import { smoothstep } from '../core/math';
import { hashCell } from '../core/rng';
import { BIOMES } from './biomes';
import { BIOMAS, LAMA_PANTANO, PEDRA_PLANALTO } from './regioes';
import { CHUNK_SIZE } from './chunks';
import { enchePoca, erosaoTermica, PASSOS_EROSAO } from './terreno';
import type { WorldField } from './worldField';

/** Cor sRGB (hexadecimal) para cor linear, como o `THREE.Color` faz ao ler um hexadecimal. */
function srgbToLinear(hex: number): [number, number, number] {
  const f = (c: number) => (c <= 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
  return [f(((hex >> 16) & 255) / 255), f(((hex >> 8) & 255) / 255), f((hex & 255) / 255)];
}

const PAL = {
  gelido: srgbToLinear(BIOMES.gelido.ground),
  gelidoAlt: srgbToLinear(BIOMES.gelido.groundAlt),
  verde: srgbToLinear(BIOMES.verdejante.ground),
  verdeAlt: srgbToLinear(BIOMES.verdejante.groundAlt),
  brasa: srgbToLinear(BIOMES.brasa.ground),
  brasaAlt: srgbToLinear(BIOMES.brasa.groundAlt),
  sand: srgbToLinear(0xd9c48f),
  rock: srgbToLinear(0x8a8378),
  snow: srgbToLinear(0xf4f8fb),
  lakeBed: srgbToLinear(0x6b6a4f),
  agua: srgbToLinear(0x2f6f9a),
  pantano: srgbToLinear(BIOMAS.pantano.ground),
  pantanoAlt: srgbToLinear(BIOMAS.pantano.groundAlt),
  lama: srgbToLinear(LAMA_PANTANO),
  planalto: srgbToLinear(BIOMAS.planalto.ground),
  planaltoAlt: srgbToLinear(BIOMAS.planalto.groundAlt),
  pedraPlanalto: srgbToLinear(PEDRA_PLANALTO),
};

/** How far the skirt hangs under the edge of a block, hiding the cracks where two levels of detail meet. */
export const SKIRT_DEPTH = 6;

/** Geometry of one block, as plain typed arrays so it can be sent from a Web Worker. */
export interface ChunkTerrainData {
  segments: number;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  /** Dinâmica (fase 31): 1 onde há água parada no bloco. Ausente quando a dinâmica está desligada. */
  agua?: Uint8Array;
  /** Superfície da poça do bloco (m), se houver água. */
  nivelAgua?: number;
}

/** Vertices of a block at a level of detail: the grid plus a skirt of 4 × (segments + 1) vertices. */
export function chunkVertexCount(segments: number): number {
  const n = segments + 1;
  return n * n + 4 * n;
}

/** Água parada de base de um bloco (m³), da semente: um em cada três blocos tem uma poça. */
export function volumeBaseDoBloco(seed: number, cx: number, cz: number): number {
  const h = hashCell(cx, cz, seed ^ 0x90ca);
  return h % 3 === 0 ? 150 + ((h >>> 8) % 600) : 0;
}

/**
 * Builds the terrain of one block from the world field: a grid of segments × segments quads, vertex
 * colour by biome, flat faces, and a skirt on the four edges. Vertices sit at world coordinates, so
 * two neighbouring blocks at the same level of detail share their border exactly.
 * Com `dinamica` (fase 31), a grade passa pela erosão térmica e ganha a poça de água do bloco; as bordas
 * continuam iguais às do campo, então a costura com o vizinho não muda.
 */
export function buildChunkTerrain(world: WorldField, cx: number, cz: number, segments: number, dinamica = false): ChunkTerrainData {
  if (!Number.isInteger(CHUNK_SIZE / segments)) throw new Error('segments precisa dividir o bloco de forma exata');
  const n = segments + 1;
  const step = CHUNK_SIZE / segments;
  const ox = cx * CHUNK_SIZE;
  const oz = cz * CHUNK_SIZE;
  const gridCount = n * n;
  const total = chunkVertexCount(segments);
  const positions = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const heights = new Float64Array(gridCount);

  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const i = iz * n + ix;
      const x = ox + ix * step;
      const z = oz + iz * step;
      heights[i] = world.heightAt(x, z);
      positions[i * 3] = x;
      positions[i * 3 + 1] = heights[i];
      positions[i * 3 + 2] = z;
    }
  }

  if (dinamica) {
    heights.set(erosaoTermica(heights, n, step, PASSOS_EROSAO));
    for (let i = 0; i < gridCount; i++) positions[i * 3 + 1] = heights[i];
  }

  const wl = world.waterLevel;
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const i = iz * n + ix;
      const x = ox + ix * step;
      const z = oz + iz * step;
      const y = heights[i];
      const w = world.biomeWeightsAt(x, z);
      const variation = (Math.sin(x * 0.37 + z * 0.11) * Math.cos(z * 0.29 - x * 0.07) + 1) * 0.5;
      // Forward differences. Beyond the block the neighbour comes from the field, so the slope is the same on both sides.
      const right = ix < segments ? heights[i + 1] : world.heightAt(x + step, z);
      const down = iz < segments ? heights[i + n] : world.heightAt(x, z + step);
      const slope = Math.hypot(right - y, down - y) / step;

      const c = [0, 0, 0];
      mix(c, PAL.gelido, PAL.gelidoAlt, variation, w.gelido);
      mix(c, PAL.verde, PAL.verdeAlt, variation, w.verdejante);
      mix(c, PAL.brasa, PAL.brasaAlt, variation, w.brasa);

      // Fase 31: biomas novos. A cor da região substitui a do bioma-pai na proporção do peso dela.
      const r = world.regiaoAt(x, z);
      if (r.pantano > 0) {
        const alvo = [0, 0, 0];
        mix(alvo, PAL.pantano, PAL.pantanoAlt, variation, 1);
        lerpInto(c, alvo, r.pantano);
      }
      if (r.planalto > 0) {
        const alvo = [0, 0, 0];
        mix(alvo, PAL.planalto, PAL.planaltoAlt, variation, 1);
        lerpInto(c, alvo, r.planalto);
      }

      // Beaches and lake beds. No pântano, a margem é lama, não areia.
      const shore = 1 - smoothstep(wl + 0.4, wl + 1.6, y);
      if (shore > 0) {
        lerpInto(c, PAL.sand, shore * (1 - w.gelido * 0.7) * (1 - r.pantano));
        if (r.pantano > 0) lerpInto(c, PAL.lama, shore * r.pantano * 0.7);
      }
      if (y < wl - 0.8) lerpInto(c, PAL.lakeBed, 0.6);
      // Steep faces show rock (ocre nos degraus do planalto), peaks get snow (nunca no planalto).
      const parede = smoothstep(0.6, 1.3, slope) * 0.85;
      lerpInto(c, PAL.rock, parede * (1 - r.planalto));
      if (r.planalto > 0) lerpInto(c, PAL.pedraPlanalto, smoothstep(0.35, 0.9, slope) * 0.9 * r.planalto);
      lerpInto(c, PAL.snow, smoothstep(18, 30, y) * (1 - smoothstep(1.2, 2, slope) * 0.6) * (1 - r.planalto));

      colors[i * 3] = c[0];
      colors[i * 3 + 1] = c[1];
      colors[i * 3 + 2] = c[2];
    }
  }

  let agua: Uint8Array | undefined;
  let nivelAgua: number | undefined;
  if (dinamica) {
    const poca = enchePoca(heights, n, volumeBaseDoBloco(world.config.seed, cx, cz), step * step);
    agua = poca.agua;
    nivelAgua = poca.nivel;
    for (let i = 0; i < gridCount; i++) {
      if (!agua[i]) continue;
      for (let k = 0; k < 3; k++) colors[i * 3 + k] += (PAL.agua[k] - colors[i * 3 + k]) * 0.8;
    }
  }

  // Skirt: one vertex under each edge vertex, same colour.
  const edges = {
    north: Array.from({ length: n }, (_, k) => k),
    south: Array.from({ length: n }, (_, k) => (n - 1) * n + k),
    west: Array.from({ length: n }, (_, k) => k * n),
    east: Array.from({ length: n }, (_, k) => k * n + (n - 1)),
  };
  const skirt: Record<keyof typeof edges, number[]> = { north: [], south: [], west: [], east: [] };
  let next = gridCount;
  for (const name of Object.keys(edges) as Array<keyof typeof edges>) {
    for (const top of edges[name]) {
      const s = next++;
      skirt[name].push(s);
      positions[s * 3] = positions[top * 3];
      positions[s * 3 + 1] = positions[top * 3 + 1] - SKIRT_DEPTH;
      positions[s * 3 + 2] = positions[top * 3 + 2];
      colors[s * 3] = colors[top * 3];
      colors[s * 3 + 1] = colors[top * 3 + 1];
      colors[s * 3 + 2] = colors[top * 3 + 2];
    }
  }

  const tris: number[] = [];
  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * n + ix;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      tris.push(a, c, b, b, c, d);
    }
  }
  const outward: Record<keyof typeof edges, [number, number, number]> = {
    north: [0, 0, -1],
    south: [0, 0, 1],
    west: [-1, 0, 0],
    east: [1, 0, 0],
  };
  for (const name of Object.keys(edges) as Array<keyof typeof edges>) {
    const top = edges[name];
    const sk = skirt[name];
    for (let k = 0; k < segments; k++) {
      // Quad between the top edge (k, k+1) and the skirt under it, split in two triangles.
      pushOriented(tris, positions, outward[name], top[k], sk[k], top[k + 1]);
      pushOriented(tris, positions, outward[name], top[k + 1], sk[k], sk[k + 1]);
    }
  }

  const indices = Uint32Array.from(tris);
  const normals = accumulateNormals(positions, indices, total);
  return { segments, positions, normals, colors, indices, agua, nivelAgua };
}

/** Pushes a triangle whose normal points to `out`, so the skirt and the top face always face outside. */
function pushOriented(tris: number[], p: Float32Array, out: [number, number, number], a: number, b: number, c: number): void {
  const nrm = faceNormal(p, a, b, c);
  if (nrm[0] * out[0] + nrm[1] * out[1] + nrm[2] * out[2] < 0) tris.push(a, c, b);
  else tris.push(a, b, c);
}

function faceNormal(p: Float32Array, a: number, b: number, c: number): [number, number, number] {
  const ux = p[b * 3] - p[a * 3];
  const uy = p[b * 3 + 1] - p[a * 3 + 1];
  const uz = p[b * 3 + 2] - p[a * 3 + 2];
  const vx = p[c * 3] - p[a * 3];
  const vy = p[c * 3 + 1] - p[a * 3 + 1];
  const vz = p[c * 3 + 2] - p[a * 3 + 2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}

function accumulateNormals(p: Float32Array, idx: Uint32Array, count: number): Float32Array {
  const out = new Float32Array(count * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t];
    const b = idx[t + 1];
    const c = idx[t + 2];
    const nrm = faceNormal(p, a, b, c);
    for (const v of [a, b, c]) {
      out[v * 3] += nrm[0];
      out[v * 3 + 1] += nrm[1];
      out[v * 3 + 2] += nrm[2];
    }
  }
  for (let i = 0; i < count; i++) {
    const x = out[i * 3];
    const y = out[i * 3 + 1];
    const z = out[i * 3 + 2];
    const len = Math.hypot(x, y, z) || 1;
    out[i * 3] = x / len;
    out[i * 3 + 1] = y / len;
    out[i * 3 + 2] = z / len;
  }
  return out;
}

function lerpInto(c: number[], to: readonly number[], t: number): void {
  c[0] += (to[0] - c[0]) * t;
  c[1] += (to[1] - c[1]) * t;
  c[2] += (to[2] - c[2]) * t;
}

/** c = lerp(a, b, v) * w, added to c. */
function mix(c: number[], a: readonly number[], b: readonly number[], v: number, w: number): void {
  for (let k = 0; k < 3; k++) c[k] += (a[k] + (b[k] - a[k]) * v) * w;
}
