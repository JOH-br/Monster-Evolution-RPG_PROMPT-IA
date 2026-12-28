import { describe, expect, it } from 'vitest';
import { REGION, fieldAt, sculpt, triCount, tube, emptyMesh, hexLinear, type MeshData, type Prim } from '../src/render/sculpt/field';
import { recipe } from '../src/render/sculpt/recipes';
import { patternValue } from '../src/render/sculpt/textures';
import { genomeOf, hatch } from '../src/systems/monster';
import { BASE_IDS, type BaseId } from '../src/data/body';

const colors = [
  hexLinear(0xcc8844),
  hexLinear(0xffeecc),
  hexLinear(0x4488cc),
  hexLinear(0x221122),
  hexLinear(0xffff88),
  hexLinear(0xffffff),
  hexLinear(0x331111),
];

/** Every edge shared by exactly two triangles = closed, manifold surface. */
function edgeCheck(m: MeshData): { open: number; bad: number } {
  const count = new Map<string, number>();
  for (let t = 0; t < m.idx.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = m.idx[t + e];
      const b = m.idx[t + ((e + 1) % 3)];
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      count.set(k, (count.get(k) ?? 0) + 1);
    }
  let open = 0;
  let bad = 0;
  for (const c of count.values())
    if (c === 1) open++;
    else if (c > 2) bad++;
  return { open, bad };
}

/** Share of triangles whose face normal agrees with the vertex normals (outward winding). */
function outward(m: MeshData): number {
  let ok = 0;
  const n = m.idx.length / 3;
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]];
    const P = (i: number) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
    const [pa, pb, pc] = [P(a), P(b), P(c)];
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const nn = [
      m.nor[a * 3] + m.nor[b * 3] + m.nor[c * 3],
      m.nor[a * 3 + 1] + m.nor[b * 3 + 1] + m.nor[c * 3 + 1],
      m.nor[a * 3 + 2] + m.nor[b * 3 + 2] + m.nor[c * 3 + 2],
    ];
    if (f[0] * nn[0] + f[1] * nn[1] + f[2] * nn[2] > 0) ok++;
  }
  return ok / n;
}

const genome = (base: BaseId, stage: number, seed = 5) => {
  const m = hatch('rubro', seed, base, 0);
  m.merges = stage - 1;
  return genomeOf(m);
};

describe('sculpt mesher (phase 16)', () => {
  it('meshes a sphere: closed, outward, on the surface', () => {
    const prims: Prim[] = [{ a: [0, 0, 0], r: 0.5, k: 0, bone: 0, region: REGION.body }];
    const m = sculpt(prims, { res: 32, colors });
    expect(triCount(m)).toBeGreaterThan(500);
    expect(edgeCheck(m)).toEqual({ open: 0, bad: 0 });
    expect(outward(m)).toBeGreaterThan(0.99);
    for (let i = 0; i < m.pos.length; i += 3) expect(Math.abs(Math.hypot(m.pos[i], m.pos[i + 1], m.pos[i + 2]) - 0.5)).toBeLessThan(0.03);
  });

  it('blends two bones softly and keeps weights normalised', () => {
    const prims: Prim[] = [
      { a: [0, 0, 0], b: [0, 0.5, 0], r: 0.15, k: 0.05, bone: 0, region: REGION.body },
      { a: [0, 0.5, 0], b: [0, 1, 0], r: 0.15, k: 0.05, bone: 1, region: REGION.belly },
    ];
    const m = sculpt(prims, { res: 40, colors });
    let mixed = 0;
    for (let v = 0; v < m.pos.length / 3; v++) {
      const w = m.skinW.slice(v * 4, v * 4 + 4);
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
      if (w[1] > 0.2) mixed++;
    }
    expect(mixed).toBeGreaterThan(5);
  });

  it('carves sockets and builds closed tubes', () => {
    const prims: Prim[] = [
      { a: [0, 0, 0], r: 0.5, k: 0, bone: 0, region: REGION.body },
      { a: [0, 0, 0.5], r: 0.15, k: 0.02, bone: 0, region: REGION.body, carve: true },
    ];
    expect(fieldAt(prims, 0, 0, 0.45)).toBeGreaterThan(0);
    const t = emptyMesh();
    tube(
      {
        pts: [
          [0, 0, 0],
          [0, 1, 0],
          [0.2, 1.5, 0],
        ],
        radii: [0.1, 0.08, 0],
        color: [1, 1, 1],
        bone: 2,
        round: false,
      },
      t,
    );
    expect(edgeCheck(t).open).toBe(0);
    expect(t.skinI.filter((_, i) => i % 4 === 0).every((b) => b === 2)).toBe(true);
  });

  it('every base sculpts within the triangle budget per detail level', { timeout: 90000 }, () => {
    for (const base of BASE_IDS)
      for (const stage of [1, 5]) {
        const spec = recipe(genome(base, stage));
        const hi = sculpt(spec.prims, { res: 56, colors: spec.colors });
        const lo = sculpt(spec.prims, { res: 32, colors: spec.colors });
        expect(triCount(hi), `${base} ${stage}`).toBeLessThan(12500);
        expect(triCount(lo), `${base} ${stage} low`).toBeLessThan(4200);
        expect(triCount(hi)).toBeGreaterThan(triCount(lo) * 2);
        expect(outward(hi)).toBeGreaterThan(0.97);
        // Bones referenced by the mesh exist.
        expect(Math.max(...hi.skinI)).toBeLessThan(spec.bones.length);
        expect(spec.eyes.length).toBe(2);
      }
  });

  it('is deterministic and grows with the stage', () => {
    const a = recipe(genome('bipede', 3));
    const b = recipe(genome('bipede', 3));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const top = (g: ReturnType<typeof recipe>) => Math.max(...g.bones.map((x) => x.pos[1]));
    expect(top(recipe(genome('bipede', 5)))).toBeGreaterThan(top(recipe(genome('bipede', 1))));
  });

  it('patterns are tileable values in 0..1', () => {
    for (const id of ['listras', 'manchas', 'pintas', 'escamas', 'nenhum'] as const) {
      const v = patternValue(id);
      let lo = 1;
      let hi = 0;
      for (const x of v) {
        lo = Math.min(lo, x);
        hi = Math.max(hi, x);
      }
      expect(lo).toBeGreaterThanOrEqual(0);
      expect(hi).toBeLessThanOrEqual(1);
      if (id !== 'nenhum') expect(hi).toBeGreaterThan(0.5);
      // Left/right edges match closely (tiles without seams).
      let diff = 0;
      for (let y = 0; y < 256; y++) diff += Math.abs(v[y * 256] - v[y * 256 + 255]);
      expect(diff / 256).toBeLessThan(0.2);
    }
  });
});
