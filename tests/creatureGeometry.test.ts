import { describe, expect, it } from 'vitest';
import { appendMesh, emptyMesh, fieldAt, sculpt, triCount, tube, type MeshData, type Prim, type V3 } from '../src/render/sculpt/field';
import { recipe, type SculptSpec } from '../src/render/sculpt/recipes';
import { SCULPT_RES, SIDES } from '../src/render/sculpt/sculptService';
import { genomeOf, hatch } from '../src/systems/monster';
import { designGenome, NEUTRAL_LOOK } from '../src/systems/body';
import { BASE_IDS, EXCLUSIVE_PARTS, PART_IDS, PART_SLOTS, PARTS, type BaseId, type Genome, type PartId, type PartSlot } from '../src/data/body';

/**
 * Geometria das criaturas (fases 25-26, versão procedural): invariantes que valem
 * para qualquer genoma, sem olhar a imagem. O mesmo caminho do worker: campo,
 * malha e tubos, juntos.
 */

const DETAILS = ['alto', 'medio', 'baixo'] as const;
// Orçamento por nível (docs/arte.md §8): triângulos até 12 mil (alto), 7 mil (médio) e 4 mil (baixo).
// Vértices seguem a mesma ordem de grandeza: metade dos triângulos, com pouca folga.
const TRI_BUDGET = { alto: 12000, medio: 7200, baixo: 4000 } as const;
const VERT_BUDGET = { alto: 6000, medio: 3700, baixo: 2000 } as const;

const genome = (base: BaseId, stage: number, seed = 5): Genome => {
  const m = hatch('rubro', seed, base, 0);
  m.merges = stage - 1;
  return genomeOf(m);
};

/** Malha completa de um genoma no nível pedido (igual ao worker de sculptService). */
function meshOf(spec: SculptSpec, d: (typeof DETAILS)[number]): MeshData {
  const data = sculpt(spec.prims, { res: SCULPT_RES[d], colors: spec.colors });
  const t = emptyMesh();
  for (const s of spec.tubes) tube({ ...s, sides: SIDES[d] || s.sides }, t);
  appendMesh(data, t);
  return data;
}

/** Cada aresta é compartilhada por exatamente duas faces (malha fechada, sem frestas). */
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
  for (const c of count.values()) {
    if (c === 1) open++;
    else if (c > 2) bad++;
  }
  return { open, bad };
}

/** Fração das faces cuja normal geométrica aponta para o mesmo lado das normais dos vértices. */
function outwardShare(m: MeshData): number {
  let ok = 0;
  const P = (i: number) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]];
    const [pa, pb, pc] = [P(a), P(b), P(c)];
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
    const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const nn = [0, 1, 2].map((k) => m.nor[a * 3 + k] + m.nor[b * 3 + k] + m.nor[c * 3 + k]);
    if (f[0] * nn[0] + f[1] * nn[1] + f[2] * nn[2] > 0) ok++;
  }
  return ok / (m.idx.length / 3);
}

function boundsOf(m: MeshData) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.pos.length; i += 3)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], m.pos[i + k]);
      max[k] = Math.max(max[k], m.pos[i + k]);
    }
  return { min, max };
}

const allFinite = (arr: ArrayLike<number>) => {
  for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) return false;
  return true;
};

/** Checagens comuns a qualquer malha de criatura. */
function expectSaneMesh(m: MeshData, bones: number, label: string) {
  expect(allFinite(m.pos), `${label} posições`).toBe(true);
  expect(allFinite(m.nor), `${label} normais`).toBe(true);
  expect(allFinite(m.col), `${label} cores`).toBe(true);
  expect(allFinite(m.skinW), `${label} pesos`).toBe(true);
  expect(m.pos.length % 3).toBe(0);
  expect(m.idx.length % 3).toBe(0);
  const nv = m.pos.length / 3;
  expect(m.idx.every((i) => i >= 0 && i < nv), `${label} índices fora do intervalo`).toBe(true);
  // Normais unitárias (o gradiente do campo e os tubos normalizam).
  for (let i = 0; i < m.nor.length; i += 3) {
    const l = Math.hypot(m.nor[i], m.nor[i + 1], m.nor[i + 2]);
    expect(Math.abs(l - 1), `${label} normal ${i / 3}`).toBeLessThan(1e-3);
  }
  // Cada vértice pesa até 4 ossos, somando 1, e aponta para um osso que existe.
  for (let v = 0; v < nv; v++) {
    const w = m.skinW.slice(v * 4, v * 4 + 4);
    const s = w.reduce((a, b) => a + b, 0);
    expect(Math.abs(s - 1), `${label} soma de pesos do vértice ${v}`).toBeLessThan(1e-4);
  }
  for (let i = 0; i < m.skinI.length; i++) expect(m.skinI[i] < bones, `${label} osso ${m.skinI[i]} não existe`).toBe(true);
  // Cores lineares entre 0 e 1 (a pele multiplica por elas no shader).
  for (let i = 0; i < m.col.length; i++) expect(m.col[i] >= 0 && m.col[i] <= 1.5, `${label} cor fora da faixa`).toBe(true);
}

/** Silhueta binária numa grade: dentro do campo (negativo) = 1. */
function silhouette(prims: Prim[], view: 'front' | 'side', n = 28): Uint8Array {
  const solids = prims.filter((p) => !p.carve);
  const { min, max } = (() => {
    const mn = [1e9, 1e9, 1e9];
    const mx = [-1e9, -1e9, -1e9];
    for (const p of solids)
      for (const c of p.b ? [p.a, p.b] : [p.a])
        for (let k = 0; k < 3; k++) {
          mn[k] = Math.min(mn[k], c[k] - p.r);
          mx[k] = Math.max(mx[k], c[k] + p.r);
        }
    return { min: mn, max: mx };
  })();
  const out = new Uint8Array(n * n);
  // Plano: front usa (x, y); side usa (z, y). Profundidade fixa no meio da caixa.
  const depth = view === 'front' ? (min[2] + max[2]) / 2 : (min[0] + max[0]) / 2;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = min[view === 'front' ? 0 : 2] + ((i + 0.5) / n) * (max[view === 'front' ? 0 : 2] - min[view === 'front' ? 0 : 2]);
      const v = min[1] + ((j + 0.5) / n) * (max[1] - min[1]);
      out[j * n + i] = view === 'front' ? (fieldAt(prims, u, v, depth) < 0 ? 1 : 0) : fieldAt(prims, depth, v, u) < 0 ? 1 : 0;
    }
  return out;
}

const iou = (a: Uint8Array, b: Uint8Array) => {
  let inter = 0;
  let uni = 0;
  for (let i = 0; i < a.length; i++) {
    inter += a[i] & b[i];
    uni += a[i] | b[i];
  }
  return uni ? inter / uni : 1;
};

describe('geometria das criaturas: invariantes (fases 25-26)', () => {
  it('toda base, em todos os estágios e níveis, sai sã: sem NaN, normais unitárias, pesos somando 1', { timeout: 120000 }, () => {
    for (const base of BASE_IDS)
      for (const stage of [1, 3, 5]) {
        const spec = recipe(genome(base, stage));
        for (const d of DETAILS) expectSaneMesh(meshOf(spec, d), spec.bones.length, `${base} ${stage} ${d}`);
      }
  });

  it('cabe no orçamento de triângulos e de vértices de cada nível', { timeout: 120000 }, () => {
    for (const base of BASE_IDS)
      for (const stage of [1, 3, 5]) {
        const spec = recipe(genome(base, stage));
        for (const d of DETAILS) {
          const m = meshOf(spec, d);
          const tag = `${base} ${stage} ${d}`;
          expect(triCount(m), `${tag} triângulos`).toBeLessThan(TRI_BUDGET[d]);
          expect(m.pos.length / 3, `${tag} vértices`).toBeLessThan(VERT_BUDGET[d]);
        }
      }
  });

  it('a malha da forma (sem os tubos) é fechada e orientada para fora', { timeout: 120000 }, () => {
    for (const base of BASE_IDS)
      for (const stage of [1, 5]) {
        const spec = recipe(genome(base, stage));
        const body = sculpt(spec.prims, { res: SCULPT_RES.medio, colors: spec.colors });
        // Surface nets fecha a malha (sem bordas abertas). Algumas arestas são compartilhadas por três faces
        // onde duas placas se encostam; a linha de base tem até 4 por malha, então o teto fica em 6.
        const e = edgeCheck(body);
        expect(e.open, `${base} ${stage} bordas abertas`).toBe(0);
        expect(e.bad, `${base} ${stage} arestas não-variedade`).toBeLessThanOrEqual(6);
        expect(outwardShare(body), `${base} ${stage}`).toBeGreaterThan(0.97);
      }
  });

  it('os limites são sãos: altura de 0,3 a 3 m, nada longe do corpo, simétrico em x', { timeout: 120000 }, () => {
    for (const base of BASE_IDS)
      for (const stage of [1, 5]) {
        const m = meshOf(recipe(genome(base, stage)), 'medio');
        const { min, max } = boundsOf(m);
        const tag = `${base} ${stage}`;
        expect(max[1] - min[1], `${tag} altura`).toBeGreaterThan(0.3);
        expect(max[1] - min[1], `${tag} altura`).toBeLessThan(3);
        for (let k = 0; k < 3; k++) expect(Math.max(Math.abs(min[k]), Math.abs(max[k])), `${tag} eixo ${k}`).toBeLessThan(3);
        // Duas laterais iguais (o monstro é espelhado, só o recorte da cabeça e da cauda muda).
        expect(Math.abs(min[0] + max[0]), `${tag} simetria em x`).toBeLessThan(0.25 * (max[0] - min[0]));
      }
  });

  it('é determinístico: o mesmo genoma dá a mesma malha, bit a bit', { timeout: 60000 }, () => {
    const g = genome('bipede', 3, 77);
    const a = meshOf(recipe(g), 'baixo');
    const b = meshOf(recipe(structuredClone(g)), 'baixo');
    expect(a.pos).toEqual(b.pos);
    expect(a.nor).toEqual(b.nor);
    expect(a.idx).toEqual(b.idx);
    expect(a.skinW).toEqual(b.skinW);
  });

  it('cada peça de corpo (todas as opções, em cada fenda) gera uma malha sã e dentro do orçamento', { timeout: 180000 }, () => {
    for (const slot of PART_SLOTS as readonly PartSlot[])
      for (const id of PART_IDS.filter((p) => PARTS[p].slot === slot) as PartId[]) {
        const g = designGenome(NEUTRAL_LOOK, 'bipede', 3, { [slot]: id });
        const spec = recipe(g);
        // Chefes (peças exclusivas) são um tamanho acima e saem no nível alto, como no jogo.
        const d = EXCLUSIVE_PARTS.includes(id) ? 'alto' : 'medio';
        const m = meshOf(spec, d);
        expectSaneMesh(m, spec.bones.length, `${id}`);
        expect(triCount(m), `${id} triângulos`).toBeLessThan(TRI_BUDGET[d]);
      }
  });

  it('asas têm dois ossos de asa, um de cada lado, e os dedos da asa pesam só neles', () => {
    for (const base of ['bipede', 'quadrupede'] as BaseId[]) {
      const spec = recipe(designGenome(NEUTRAL_LOOK, base, 4, { costas: 'asas' }));
      const wings = spec.bones.filter((b) => b.role === 'wing');
      expect(wings.map((b) => b.side).sort()).toEqual([-1, 1]);
      // Os ossos da asa saem de dentro do tronco, não do chão.
      for (const w of wings) expect(w.pos[1]).toBeGreaterThan(0.2);
    }
  });

  it('cada base se reconhece pela silhueta: de frente e de lado, nenhum par é quase igual', { timeout: 120000 }, () => {
    const sil = new Map<string, Uint8Array>();
    for (const base of BASE_IDS) {
      const spec = recipe(genome(base, 3));
      sil.set(`${base}-front`, silhouette(spec.prims, 'front'));
      sil.set(`${base}-side`, silhouette(spec.prims, 'side'));
    }
    const keys = [...sil.keys()];
    for (let i = 0; i < keys.length; i++)
      for (let j = i + 1; j < keys.length; j++) {
        const [a, b] = [keys[i], keys[j]];
        // Dois perfis da mesma base (frente e lado) são diferentes por natureza; o teste compara bases.
        if (a.split('-')[0] === b.split('-')[0]) continue;
        if (a.split('-')[1] !== b.split('-')[1]) continue;
        expect(iou(sil.get(a)!, sil.get(b)!), `${a} x ${b}`).toBeLessThan(0.9);
      }
  });

  it('a mesma base com peças diferentes muda a silhueta (o genoma importa além da base)', { timeout: 60000 }, () => {
    const plain = silhouette(recipe(designGenome(NEUTRAL_LOOK, 'quadrupede', 4, {})).prims, 'side');
    const spiky = silhouette(recipe(designGenome(NEUTRAL_LOOK, 'quadrupede', 4, { costas: 'asas', cauda: 'leque' })).prims, 'side');
    expect(iou(plain, spiky)).toBeLessThan(0.98);
  });
});

describe('acabamento da pele e do rosto (fase V3)', () => {
  it('a projeção põe os vértices na superfície sem mudar a topologia', { timeout: 120000 }, () => {
    for (const base of BASE_IDS) {
      const spec = recipe(genome(base, 3));
      const raw = sculpt(spec.prims, { res: SCULPT_RES.medio, colors: spec.colors, relax: 0 });
      const smooth = sculpt(spec.prims, { res: SCULPT_RES.medio, colors: spec.colors });
      // Mesma malha (mesmos triângulos), só os vértices se mexem.
      expect(smooth.idx, `${base} topologia`).toEqual(raw.idx);
      expect(smooth.pos.length, `${base} vértices`).toBe(raw.pos.length);
      const gap = (m: MeshData) => {
        let worst = 0;
        let sum = 0;
        for (let i = 0; i < m.pos.length; i += 3) {
          const d = Math.abs(fieldAt(spec.prims, m.pos[i], m.pos[i + 1], m.pos[i + 2]));
          worst = Math.max(worst, d);
          sum += d;
        }
        return { worst, mean: sum / (m.pos.length / 3) };
      };
      const g0 = gap(raw);
      const g1 = gap(smooth);
      // A média cai para uma fração de milímetro (a célula tem ~2 cm); o pior caso fica nas quinas.
      expect(g1.mean, `${base} distância média à pele`).toBeLessThan(0.2 * g0.mean);
      expect(g1.worst, `${base} pior distância à pele`).toBeLessThan(g0.worst);
      expectSaneMesh(smooth, spec.bones.length, `${base} suavizada`);
    }
  });

  it('a boca encosta na pele em cada base (não fica presa dentro do rosto)', () => {
    for (const base of BASE_IDS) {
      const { face } = recipe(genome(base, 3));
      if (face.beak) continue;
      const p: V3 = [face.c[0], face.c[1] + face.mouthY * face.r, face.c[2] + face.mouthZ * face.r - 0.06 * face.r];
      const d = fieldAt(recipe(genome(base, 3)).prims, p[0], p[1], p[2]);
      // Um pouco dentro da pele (o interior escuro aparece para fora), mas não enterrada.
      expect(d, `${base} boca`).toBeLessThan(0.01);
      expect(d, `${base} boca`).toBeGreaterThan(-0.12 * face.r);
    }
  });
});
