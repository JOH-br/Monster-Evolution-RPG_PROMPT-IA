/**
 * Sculpting core (phase 16): signed distance fields turned into meshes.
 * Pure code (no three) so it is tested in node. A creature is a list of soft
 * primitives blended with smooth unions; each one belongs to a bone (for
 * skinning) and to a colour region (body, belly, accent...).
 */

export type V3 = [number, number, number];

/** Colour regions, resolved against the palette when the mesh is painted. */
export const REGION = { body: 0, belly: 1, accent: 2, dark: 3, core: 4, light: 5, mouth: 6 } as const;
export type RegionId = (typeof REGION)[keyof typeof REGION];

export interface Prim {
  /** Tapered capsule from a (radius r) to b (radius r2); a sphere when b is missing. */
  a: V3;
  b?: V3;
  r: number;
  r2?: number;
  /** Ellipsoid scale applied around `a` (sphere only). */
  scale?: V3;
  /** Blend distance with what came before (bigger = softer join). */
  k: number;
  bone: number;
  region: RegionId;
  /** Carves instead of adding (mouth, eye sockets). */
  carve?: boolean;
  /** How much of the surface pattern (stripes, spots...) shows on it. */
  pattern?: number;
}

export interface MeshData {
  pos: number[];
  nor: number[];
  /** Linear RGB, ambient occlusion already baked in. */
  col: number[];
  /** Pattern strength per vertex. */
  mask: number[];
  /** Emissive amount per vertex (core-coloured spots). */
  glow: number[];
  skinI: number[];
  skinW: number[];
  idx: number[];
}

export const emptyMesh = (): MeshData => ({ pos: [], nor: [], col: [], mask: [], glow: [], skinI: [], skinW: [], idx: [] });

// ---------- distance functions ----------

const smin = (a: number, b: number, k: number): number => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

/** Distance from p to one primitive. */
export function primDist(p: Prim, x: number, y: number, z: number): number {
  const ax = p.a[0];
  const ay = p.a[1];
  const az = p.a[2];
  if (!p.b) {
    if (p.scale) {
      // Ellipsoid (iq's bound): good enough for meshing and stable in gradients.
      const sx = p.r * p.scale[0];
      const sy = p.r * p.scale[1];
      const sz = p.r * p.scale[2];
      const dx = x - ax;
      const dy = y - ay;
      const dz = z - az;
      const k0 = Math.hypot(dx / sx, dy / sy, dz / sz);
      const k1 = Math.hypot(dx / (sx * sx), dy / (sy * sy), dz / (sz * sz));
      return k1 < 1e-9 ? -Math.min(sx, sy, sz) : (k0 * (k0 - 1)) / k1;
    }
    return Math.hypot(x - ax, y - ay, z - az) - p.r;
  }
  const bx = p.b[0] - ax;
  const by = p.b[1] - ay;
  const bz = p.b[2] - az;
  const px = x - ax;
  const py = y - ay;
  const pz = z - az;
  const len2 = bx * bx + by * by + bz * bz || 1e-9;
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / len2));
  const r = p.r + ((p.r2 ?? p.r) - p.r) * t;
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - r;
}

/** Bounding sphere per primitive (centre xyz + radius), cached on the array. */
const SPHERES = new WeakMap<Prim[], Float64Array>();
function spheres(prims: Prim[]): Float64Array {
  let s = SPHERES.get(prims);
  if (s && s.length === prims.length * 4) return s;
  s = new Float64Array(prims.length * 4);
  prims.forEach((p, i) => {
    const b = p.b ?? p.a;
    const cx = (p.a[0] + b[0]) / 2;
    const cy = (p.a[1] + b[1]) / 2;
    const cz = (p.a[2] + b[2]) / 2;
    const half = Math.hypot(b[0] - p.a[0], b[1] - p.a[1], b[2] - p.a[2]) / 2;
    s![i * 4] = cx;
    s![i * 4 + 1] = cy;
    s![i * 4 + 2] = cz;
    s![i * 4 + 3] = half + Math.max(p.r, p.r2 ?? 0) * (p.scale ? Math.max(...p.scale) : 1);
  });
  SPHERES.set(prims, s);
  return s;
}

/** Field of the whole creature: smooth union of the solids, smooth carve of the rest. */
export function fieldAt(prims: Prim[], x: number, y: number, z: number): number {
  let d = 1e9;
  const sp = spheres(prims);
  for (let i = 0; i < prims.length; i++) {
    const p = prims[i];
    // Skip primitives too far to change the result (their blend would add nothing).
    const lb = Math.hypot(x - sp[i * 4], y - sp[i * 4 + 1], z - sp[i * 4 + 2]) - sp[i * 4 + 3];
    if (p.carve ? lb >= -d + p.k : d < 1e8 && lb >= d + p.k) continue;
    const pd = primDist(p, x, y, z);
    d = p.carve ? smax(d, -pd, p.k) : d > 1e8 ? pd : smin(d, pd, p.k);
  }
  return d;
}

export interface Bounds {
  min: V3;
  max: V3;
}

export function primBounds(prims: Prim[], pad = 0.06): Bounds {
  const min: V3 = [1e9, 1e9, 1e9];
  const max: V3 = [-1e9, -1e9, -1e9];
  for (const p of prims) {
    if (p.carve) continue;
    const ext = Math.max(p.r, p.r2 ?? 0) * (p.scale ? Math.max(...p.scale) : 1) + p.k + pad;
    for (const c of p.b ? [p.a, p.b] : [p.a]) {
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], c[i] - ext);
        max[i] = Math.max(max[i], c[i] + ext);
      }
    }
  }
  return { min, max };
}

// ---------- palette helpers ----------

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export const hexLinear = (hex: number): V3 => [toLinear(((hex >> 16) & 255) / 255), toLinear(((hex >> 8) & 255) / 255), toLinear((hex & 255) / 255)];

/** Linear colour per region, indexed by RegionId. */
export type RegionColors = V3[];

// ---------- mesher ----------

export interface SculptOptions {
  /** Cells along the longest side of the bounding box. */
  res: number;
  colors: RegionColors;
  /** Bone weights: how fast influence falls with distance (bigger = stiffer). */
  stiffness?: number;
  /** Baked occlusion strength (0 = none). */
  ao?: number;
  /** Rodadas de suavização + projeção na superfície (0 = surface nets cru). */
  relax?: number;
}

/**
 * Naive surface nets: one vertex per cell that crosses the surface (placed at the
 * mean of its edge crossings), one quad per crossing edge. Gives smooth, closed,
 * evenly spaced meshes, and the vertex count follows `res` (the LOD knob).
 */
export function sculpt(prims: Prim[], opts: SculptOptions): MeshData {
  const out = emptyMesh();
  const solids = prims.filter((p) => !p.carve);
  if (!solids.length) return out;
  const { min, max } = primBounds(prims);
  const size = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  const h = size / Math.max(4, opts.res);
  const nx = Math.ceil((max[0] - min[0]) / h) + 1;
  const ny = Math.ceil((max[1] - min[1]) / h) + 1;
  const nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const field = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Narrow band: blocks of 4 cells far from the surface take their centre's value
  // (only the sign matters there), so the exact field is evaluated near the skin only.
  const BS = 4;
  const bx = Math.ceil(nx / BS);
  const by = Math.ceil(ny / BS);
  const bz = Math.ceil(nz / BS);
  const block = new Float64Array(bx * by * bz);
  const far = 4.6 * h;
  for (let k = 0; k < bz; k++)
    for (let j = 0; j < by; j++)
      for (let i = 0; i < bx; i++)
        block[i + bx * (j + by * k)] = fieldAt(prims, min[0] + (i * BS + 2) * h, min[1] + (j * BS + 2) * h, min[2] + (k * BS + 2) * h);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const bd = block[Math.min(bx - 1, (i / BS) | 0) + bx * (Math.min(by - 1, (j / BS) | 0) + by * Math.min(bz - 1, (k / BS) | 0))];
        field[at(i, j, k)] = Math.abs(bd) > far ? bd : fieldAt(prims, min[0] + i * h, min[1] + j * h, min[2] + k * h);
      }

  // One vertex per crossing cell.
  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cAt = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const corners: V3[] = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
  ];
  const edges: Array<[number, number]> = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  const v = new Float32Array(8);
  const verts: V3[] = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let inside = 0;
        for (let c = 0; c < 8; c++) {
          v[c] = field[at(i + corners[c][0], j + corners[c][1], k + corners[c][2])];
          if (v[c] < 0) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let n = 0;
        for (const [e0, e1] of edges) {
          const a = v[e0];
          const b = v[e1];
          if (a < 0 === b < 0) continue;
          const t = a / (a - b);
          sx += corners[e0][0] + (corners[e1][0] - corners[e0][0]) * t;
          sy += corners[e0][1] + (corners[e1][1] - corners[e0][1]) * t;
          sz += corners[e0][2] + (corners[e1][2] - corners[e0][2]) * t;
          n++;
        }
        cellVert[cAt(i, j, k)] = verts.length;
        verts.push([min[0] + (i + sx / n) * h, min[1] + (j + sy / n) * h, min[2] + (k + sz / n) * h]);
      }

  // Quads around every crossing grid edge, wound outwards.
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (!flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const a = field[at(i, j, k)];
        const b = field[at(i + 1, j, k)];
        if (a < 0 === b < 0) continue;
        quad(cellVert[cAt(i, j - 1, k - 1)], cellVert[cAt(i, j, k - 1)], cellVert[cAt(i, j, k)], cellVert[cAt(i, j - 1, k)], a < 0);
      }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = field[at(i, j, k)];
        const b = field[at(i, j + 1, k)];
        if (a < 0 === b < 0) continue;
        quad(cellVert[cAt(i - 1, j, k - 1)], cellVert[cAt(i - 1, j, k)], cellVert[cAt(i, j, k)], cellVert[cAt(i, j, k - 1)], a < 0);
      }
  for (let k = 0; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = field[at(i, j, k)];
        const b = field[at(i, j, k + 1)];
        if (a < 0 === b < 0) continue;
        quad(cellVert[cAt(i - 1, j - 1, k)], cellVert[cAt(i, j - 1, k)], cellVert[cAt(i, j, k)], cellVert[cAt(i - 1, j, k)], a < 0);
      }

  relaxVerts(prims, verts, idx, h, opts.relax ?? 2);
  paintVerts(prims, verts, idx, opts, h, out);
  return out;
}

/**
 * Tira o chanfro do surface nets: cada rodada suaviza a malha (Laplace, peso 0,5 com os
 * vizinhos) e depois puxa os vértices de volta para a superfície, com um passo de Newton
 * no campo (f / |∇f|²). A pele fica lisa e as juntas deixam de parecer facetadas.
 */
function relaxVerts(prims: Prim[], verts: V3[], idx: number[], h: number, rounds: number): void {
  if (rounds <= 0 || !verts.length) return;
  const n = verts.length;
  const nb: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
  for (let t = 0; t < idx.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = idx[t + e];
      const b = idx[t + ((e + 1) % 3)];
      nb[a].add(b);
      nb[b].add(a);
    }
  const eps = h * 0.5;
  const cap = h * 0.5;
  for (let r = 0; r < rounds; r++) {
    // Suavização: cada vértice anda meio caminho até a média dos vizinhos.
    const next: V3[] = verts.map((p, i) => {
      const s = nb[i];
      if (!s.size) return p;
      let ax = 0;
      let ay = 0;
      let az = 0;
      for (const j of s) {
        ax += verts[j][0];
        ay += verts[j][1];
        az += verts[j][2];
      }
      const k = 1 / s.size;
      return [p[0] + 0.5 * (ax * k - p[0]), p[1] + 0.5 * (ay * k - p[1]), p[2] + 0.5 * (az * k - p[2])];
    });
    for (let i = 0; i < n; i++) verts[i] = next[i];
    // Projeção: um passo de Newton no campo, com passo limitado a meio cell.
    for (let i = 0; i < n; i++) {
      const [x, y, z] = verts[i];
      const f = fieldAt(prims, x, y, z);
      const gx = fieldAt(prims, x + eps, y, z) - fieldAt(prims, x - eps, y, z);
      const gy = fieldAt(prims, x, y + eps, z) - fieldAt(prims, x, y - eps, z);
      const gz = fieldAt(prims, x, y, z + eps) - fieldAt(prims, x, y, z - eps);
      const g2 = gx * gx + gy * gy + gz * gz;
      if (g2 < 1e-12) continue;
      // Gradiente real = diferença / (2·eps); o passo de Newton é f·∇f/|∇f|².
      let s = (f * 2 * eps) / g2;
      const mag = Math.abs(s) * Math.sqrt(g2);
      if (mag > cap) s *= cap / mag;
      verts[i] = [x - gx * s, y - gy * s, z - gz * s];
    }
  }
}

/** Normals from the field gradient, occlusion, region colours and bone weights. */
function paintVerts(prims: Prim[], verts: V3[], idx: number[], opts: SculptOptions, h: number, out: MeshData): void {
  const e = h * 0.5;
  const stiff = opts.stiffness ?? 9;
  const aoK = opts.ao ?? 0.7;
  const solids = prims.filter((p) => !p.carve);
  const dist = new Float64Array(solids.length);
  const boneW = new Map<number, number>();
  for (const [x, y, z] of verts) {
    let nx = fieldAt(prims, x + e, y, z) - fieldAt(prims, x - e, y, z);
    let ny = fieldAt(prims, x, y + e, z) - fieldAt(prims, x, y - e, z);
    let nz = fieldAt(prims, x, y, z + e) - fieldAt(prims, x, y, z - e);
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    out.pos.push(x, y, z);
    out.nor.push(nx, ny, nz);

    // Occlusion: how much of the body sits just outside this point (creases, armpits).
    let occ = 0;
    if (aoK > 0) {
      const step = h * 1.6;
      for (let s = 1; s <= 4; s++) {
        const d = fieldAt(prims, x + nx * step * s, y + ny * step * s, z + nz * step * s);
        occ += (step * s - Math.max(0, d)) / (step * s) / (1 << s);
      }
    }
    const shade = 1 - Math.min(0.6, Math.max(0, occ) * aoK * 1.6);

    // Region colour and pattern from the nearest primitives (soft), bones likewise.
    let best = 1e9;
    for (let i = 0; i < solids.length; i++) {
      dist[i] = Math.max(0, primDist(solids[i], x, y, z));
      if (dist[i] < best) best = dist[i];
    }
    let cr = 0;
    let cg = 0;
    let cb = 0;
    let wsum = 0;
    let mask = 0;
    let glow = 0;
    boneW.clear();
    let bsum = 0;
    for (let i = 0; i < solids.length; i++) {
      const p = solids[i];
      const rw = Math.exp(-(dist[i] - best) / (h * 0.9));
      const c = opts.colors[p.region] ?? opts.colors[0];
      cr += c[0] * rw;
      cg += c[1] * rw;
      cb += c[2] * rw;
      mask += (p.region === REGION.belly ? -1 : (p.pattern ?? (p.region === REGION.body ? 1 : 0))) * rw;
      glow += (p.region === REGION.core ? 1 : 0) * rw;
      wsum += rw;
      const bw = Math.exp(-dist[i] * stiff - (dist[i] - best) * stiff * 2);
      boneW.set(p.bone, (boneW.get(p.bone) ?? 0) + bw);
      bsum += bw;
    }
    out.col.push((cr / wsum) * shade, (cg / wsum) * shade, (cb / wsum) * shade);
    out.mask.push(mask / wsum);
    out.glow.push(glow / wsum);
    pushWeights(out, [...boneW.entries()], bsum);
  }
  for (const i of idx) out.idx.push(i);
}

/** Keeps the four strongest bones, normalised to sum 1. */
function pushWeights(out: MeshData, list: Array<[number, number]>, sum: number): void {
  list.sort((a, b) => b[1] - a[1]);
  const top = list.slice(0, 4);
  const s = top.reduce((acc, [, w]) => acc + w, 0) || sum || 1;
  for (let i = 0; i < 4; i++) {
    out.skinI.push(top[i]?.[0] ?? 0);
    out.skinW.push(top[i] ? top[i][1] / s : 0);
  }
}

// ---------- tubes (claws, horns, fingers, spikes, teeth) ----------

export interface TubeSpec {
  /** Centre line, at least two points. */
  pts: V3[];
  /** Radius at each point (the last one may be 0 for a sharp tip). */
  radii: number[];
  color: V3;
  bone: number;
  sides?: number;
  glow?: number;
  /** Rounds the far end with a small dome instead of a flat/sharp end. */
  round?: boolean;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A tube with a varying radius along a polyline, closed at both ends; rigid on one bone. */
export function tube(spec: TubeSpec, out: MeshData): void {
  const sides = spec.sides ?? 10;
  const pts = spec.pts.slice();
  const radii = spec.radii.slice();
  if (spec.round) {
    // Dome: two extra rings shrinking towards the tip along the last direction.
    const n = pts.length;
    const dir = norm(sub(pts[n - 1], pts[n - 2]));
    const r = radii[n - 1];
    for (const [f, s] of [
      [0.55, 0.82],
      [0.9, 0.42],
      [1, 0],
    ] as const)
      (pts.push([pts[n - 1][0] + dir[0] * r * f, pts[n - 1][1] + dir[1] * r * f, pts[n - 1][2] + dir[2] * r * f]), radii.push(r * s));
  }
  const base = out.pos.length / 3;
  let ref: V3 = [0, 1, 0];
  const rings = pts.length;
  for (let i = 0; i < rings; i++) {
    const t = norm(sub(pts[Math.min(rings - 1, i + 1)], pts[Math.max(0, i - 1)]));
    if (Math.abs(t[0] * ref[0] + t[1] * ref[1] + t[2] * ref[2]) > 0.95) ref = Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
    const u = norm(cross(t, ref));
    const w = cross(u, t);
    ref = w; // parallel transport keeps the ring from twisting
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const nx = u[0] * Math.cos(a) + w[0] * Math.sin(a);
      const ny = u[1] * Math.cos(a) + w[1] * Math.sin(a);
      const nz = u[2] * Math.cos(a) + w[2] * Math.sin(a);
      const r = radii[i];
      out.pos.push(pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r);
      out.nor.push(nx, ny, nz);
      out.col.push(...spec.color);
      out.mask.push(0);
      out.glow.push(spec.glow ?? 0);
      out.skinI.push(spec.bone, 0, 0, 0);
      out.skinW.push(1, 0, 0, 0);
    }
  }
  for (let i = 0; i < rings - 1; i++)
    for (let s = 0; s < sides; s++) {
      const a = base + i * sides + s;
      const b = base + i * sides + ((s + 1) % sides);
      const c = base + (i + 1) * sides + ((s + 1) % sides);
      const d = base + (i + 1) * sides + s;
      out.idx.push(a, d, c, a, c, b);
    }
  // Caps: a fan at each end (the tip fan collapses when its radius is 0).
  const cap = (ring: number, end: V3, flip: boolean) => {
    const c = out.pos.length / 3;
    const dir = norm(flip ? sub(pts[rings - 1], pts[rings - 2]) : sub(pts[0], pts[1]));
    out.pos.push(...end);
    out.nor.push(...dir);
    out.col.push(...spec.color);
    out.mask.push(0);
    out.glow.push(spec.glow ?? 0);
    out.skinI.push(spec.bone, 0, 0, 0);
    out.skinW.push(1, 0, 0, 0);
    for (let s = 0; s < sides; s++) {
      const a = base + ring * sides + s;
      const b = base + ring * sides + ((s + 1) % sides);
      if (flip) out.idx.push(c, a, b);
      else out.idx.push(c, b, a);
    }
  };
  cap(0, pts[0], false);
  cap(rings - 1, pts[rings - 1], true);
}

/** Appends one mesh to another (indices shifted). */
export function appendMesh(into: MeshData, add: MeshData): void {
  const base = into.pos.length / 3;
  const keys = ['pos', 'nor', 'col', 'mask', 'glow', 'skinI', 'skinW'] as const;
  for (const k of keys) for (const v of add[k]) into[k].push(v);
  for (const i of add.idx) into.idx.push(i + base);
}

export const triCount = (m: MeshData) => m.idx.length / 3;
