/**
 * Monta a geometria de um monstro a partir do GLB da base (fase 26).
 *
 * O GLB vem do Blender no pose canônico (estágio 3, proporções 1). Para cada genoma:
 * 1. escolhe as peças do plano (corpo, uma peça por encaixe, nariz);
 * 2. leva cada vértice para o esqueleto do genoma: Σ peso·(osso do genoma + escala·(vértice − osso canônico)),
 *    com a escala do papel do osso (cabeça, tronco, membros, cauda) e o nível da peça em volta da base dela;
 * 3. pinta como o esculpido (região, estampa, brilho e oclusão a partir das primitivas do próprio genoma), então a
 *    paleta, o elemento das partes e o padrão da base continuam vindo do genoma;
 * 4. troca os índices de osso do GLB pelos do esqueleto do esculpido (mesmos nomes).
 *
 * A geometria sai no mesmo formato da do esculpido (cor, aMask, aGlow, skinIndex, skinWeight) mais as shape keys do
 * rosto (boca, sorriso, bravo, surpresa), e serve ao mesmo SkinnedMesh, esqueleto, animador e FaceRig.
 */
import * as THREE from 'three';
import type { Genome } from '../../data/body';
import { fieldAt, hexLinear, primBounds, primDist, REGION, type Prim, type V3 } from '../sculpt/field';
import { recipe, type SculptSpec } from '../sculpt/recipes';
import { boneNames } from './glbKit';
import { glbPlan, scaleGroup, type GlbPlan } from './glbPlan';

export const MORPHS = ['boca', 'sorriso', 'bravo', 'surpresa'] as const;
export type MorphName = (typeof MORPHS)[number];

const sanitize = (n: string) => THREE.PropertyBinding.sanitizeNodeName(n);

/** Uma peça lida do GLB, já em espaço do modelo no pose de descanso. */
export interface GlbPieceData {
  pos: Float32Array;
  /** Junta do GLB (índice em `joints`) e peso, 4 por vértice. */
  ji: Uint16Array;
  jw: Float32Array;
  tube: Uint8Array;
  idx: Uint32Array;
  morph: Partial<Record<MorphName, Float32Array>>;
  /** Ilha de cada vértice (cada chifre, garra, orelha ou asa é uma) e o vértice-base de cada ilha (o mais perto do
   *  quadril no pose canônico): o nível da peça cresce cada ilha em volta da própria base. */
  island: Uint32Array;
  anchor: Uint32Array;
}

/** Ilhas ligadas por aresta ou por posição igual (o exportador pode duplicar vértices na costura). */
function islands(pos: Float32Array, idx: Uint32Array, ref: V3): { island: Uint32Array; anchor: Uint32Array } {
  const n = pos.length / 3;
  const up = Uint32Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    while (up[x] !== x) x = up[x] = up[up[x]];
    return x;
  };
  const join = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) up[ra] = rb;
  };
  for (let t = 0; t < idx.length; t += 3) {
    join(idx[t], idx[t + 1]);
    join(idx[t], idx[t + 2]);
  }
  const same = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`;
    const j = same.get(k);
    if (j === undefined) same.set(k, i);
    else join(i, j);
  }
  const id = new Map<number, number>();
  const island = new Uint32Array(n);
  const best: number[] = [];
  const anchor: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = find(i);
    let k = id.get(r);
    if (k === undefined) {
      id.set(r, (k = anchor.length));
      anchor.push(i);
      best.push(Infinity);
    }
    island[i] = k;
    const d = Math.hypot(pos[i * 3] - ref[0], pos[i * 3 + 1] - ref[1], pos[i * 3 + 2] - ref[2]);
    if (d < best[k]) {
      best[k] = d;
      anchor[k] = i;
    }
  }
  return { island, anchor: Uint32Array.from(anchor) };
}

export interface GlbSource {
  /** Nome (já limpo pelo GLTFLoader) e posição de descanso de cada junta. */
  joints: Array<{ name: string; pos: V3 }>;
  pieces: Map<string, GlbPieceData>;
  tris: number;
}

/** Lê o resultado do GLTFLoader: peças por nome, juntas, pose de descanso (também com o GLB quantizado pelo meshopt). */
export function readGlb(scene: THREE.Object3D): GlbSource {
  scene.updateMatrixWorld(true);
  const joints: GlbSource['joints'] = [];
  const jointOf = new Map<THREE.Bone, number>();
  const pieces = new Map<string, GlbPieceData>();
  let tris = 0;
  const v = new THREE.Vector3();
  const d = new THREE.Vector3();
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const geo = m.geometry;
    const P = geo.attributes.position;
    const SI = geo.attributes.skinIndex;
    const SW = geo.attributes.skinWeight;
    const T = geo.attributes._tubo;
    const n = P.count;
    const local = m.skeleton.bones.map((b) => {
      let j = jointOf.get(b);
      if (j === undefined) {
        const p = b.getWorldPosition(new THREE.Vector3());
        j = joints.length;
        joints.push({ name: b.name, pos: [p.x, p.y, p.z] });
        jointOf.set(b, j);
      }
      return j;
    });
    m.skeleton.update();
    const pos = new Float32Array(n * 3);
    const ji = new Uint16Array(n * 4);
    const jw = new Float32Array(n * 4);
    const tube = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      // Pose de descanso completa (matriz de bind, inversa do osso e osso): funciona com ou sem quantização.
      v.fromBufferAttribute(P, i);
      m.applyBoneTransform(i, v);
      pos.set([v.x, v.y, v.z], i * 3);
      for (let c = 0; c < 4; c++) {
        ji[i * 4 + c] = local[SI.getComponent(i, c)] ?? 0;
        jw[i * 4 + c] = SW.getComponent(i, c);
      }
      tube[i] = T && T.getX(i) > 0.5 ? 1 : 0;
    }
    const morph: GlbPieceData['morph'] = {};
    const dict = m.morphTargetDictionary ?? {};
    const targets = geo.morphAttributes.position ?? [];
    for (const name of MORPHS) {
      const t = dict[name];
      if (t === undefined || !targets[t]) continue;
      const out = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        // Delta em espaço do modelo: posição com o delta − posição sem.
        v.fromBufferAttribute(P, i);
        d.fromBufferAttribute(targets[t], i);
        if (!geo.morphTargetsRelative) d.sub(v);
        if (d.lengthSq() === 0) continue;
        d.add(v);
        m.applyBoneTransform(i, d);
        out.set([d.x - pos[i * 3], d.y - pos[i * 3 + 1], d.z - pos[i * 3 + 2]], i * 3);
      }
      morph[name] = out;
    }
    const idx = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
    tris += idx.length / 3;
    pieces.set(m.name, { pos, ji, jw, tube, idx, morph, island: new Uint32Array(0), anchor: new Uint32Array(0) });
  });
  const hips = joints.find((j) => j.name === 'hips') ?? joints[0];
  for (const p of pieces.values()) Object.assign(p, islands(p.pos, p.idx, hips?.pos ?? [0, 0, 0]));
  return { joints, pieces, tris };
}

export interface GlbBuilt {
  geo: THREE.BufferGeometry;
  tris: number;
  plan: GlbPlan;
  /** Peças usadas (nome no GLB). */
  pieces: string[];
}

const dist2Seg = (p: V3, a: V3, b: V3): [number, number] => {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const l2 = bx * bx + by * by + bz * bz || 1e-9;
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * bx + (p[1] - a[1]) * by + (p[2] - a[2]) * bz) / l2));
  return [Math.hypot(p[0] - a[0] - bx * t, p[1] - a[1] - by * t, p[2] - a[2] - bz * t), t];
};

/**
 * Geometria do genoma a partir do GLB. Devolve null se uma junta de uma peça não existir no esqueleto do genoma
 * (o chamador usa o esculpido).
 */
export function buildFromGlb(src: GlbSource, g: Genome, spec: SculptSpec = recipe(g)): GlbBuilt | null {
  const plan = glbPlan(g, spec);
  const names = boneNames(spec.bones);
  const byName = new Map(names.map((n, i) => [sanitize(n), i]));
  // Junta do GLB → osso do genoma (por nome), com escala do papel do osso.
  const jBone = src.joints.map((j) => byName.get(j.name) ?? -1);
  const jScale = jBone.map((b) => (b >= 0 ? plan.boneScale[scaleGroup(spec.bones[b].role)] : 1));

  const chosen: Array<{ name: string; data: GlbPieceData; scale: number; slot: string; from: number }> = [];
  for (const p of plan.pieces) {
    const data = src.pieces.get(sanitize(p.name));
    // Peça que a base não desenha (braços no Quadrúpede, cauda extra na Cauda): o build grava toda peça com
    // geometria, então ausência quer dizer "nada a mostrar" (o teste glbModelos confere que nenhuma falta).
    if (!data) continue;
    for (let i = 0; i < data.ji.length; i++) if (data.jw[i] > 0 && jBone[data.ji[i]] < 0) return null;
    chosen.push({ name: p.name, data, scale: p.scale, slot: p.slot, from: 0 });
  }

  let nv = 0;
  let ni = 0;
  for (const c of chosen) {
    nv += c.data.pos.length / 3;
    ni += c.data.idx.length;
  }
  const pos = new Float32Array(nv * 3);
  const skinI = new Uint16Array(nv * 4);
  const skinW = new Float32Array(nv * 4);
  const isTube = new Uint8Array(nv);
  const idx = new Uint32Array(ni);
  const morph: Record<string, Float32Array> = {};
  for (const m of MORPHS) morph[m] = new Float32Array(nv * 3);

  let vo = 0;
  let io = 0;
  const wmap = new Map<number, number>();
  for (const c of chosen) {
    const d = c.data;
    const n = d.pos.length / 3;
    c.from = vo;
    for (let i = 0; i < n; i++) {
      let x = 0;
      let y = 0;
      let z = 0;
      let ks = 0;
      wmap.clear();
      for (let s = 0; s < 4; s++) {
        const w = d.jw[i * 4 + s];
        if (w <= 0) continue;
        const j = d.ji[i * 4 + s];
        const b = jBone[j];
        const C = src.joints[j].pos;
        const Pb = spec.bones[b].pos;
        const k = jScale[j];
        x += w * (Pb[0] + k * (d.pos[i * 3] - C[0]));
        y += w * (Pb[1] + k * (d.pos[i * 3 + 1] - C[1]));
        z += w * (Pb[2] + k * (d.pos[i * 3 + 2] - C[2]));
        ks += w * k;
        wmap.set(b, (wmap.get(b) ?? 0) + w);
      }
      const o = vo + i;
      pos[o * 3] = x;
      pos[o * 3 + 1] = y;
      pos[o * 3 + 2] = z;
      const top = [...wmap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = top.reduce((a, [, w]) => a + w, 0) || 1;
      top.forEach(([b, w], s) => {
        skinI[o * 4 + s] = b;
        skinW[o * 4 + s] = w / sum;
      });
      isTube[o] = d.tube[i];
      for (const m of MORPHS) {
        const src3 = d.morph[m];
        if (!src3) continue;
        morph[m][o * 3] = src3[i * 3] * ks;
        morph[m][o * 3 + 1] = src3[i * 3 + 1] * ks;
        morph[m][o * 3 + 2] = src3[i * 3 + 2] * ks;
      }
    }
    // Nível da peça: cada ilha (chifre, garra, orelha, asa) cresce em volta da própria base, já no pose do genoma.
    if (c.scale !== 1) {
      const base = Array.from(d.anchor, (v) => [pos[(vo + v) * 3], pos[(vo + v) * 3 + 1], pos[(vo + v) * 3 + 2]]);
      for (let i = 0; i < n; i++) {
        const a = base[d.island[i]];
        const o = (vo + i) * 3;
        for (let e = 0; e < 3; e++) pos[o + e] = a[e] + (pos[o + e] - a[e]) * c.scale;
      }
    }
    for (let t = 0; t < d.idx.length; t++) idx[io + t] = d.idx[t] + vo;
    vo += n;
    io += d.idx.length;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const nor = geo.attributes.normal.array as Float32Array;
  const { col, mask, glow } = paint(spec, pos, nor, isTube);
  // Fase 36: a tinta do editor de aparência numa parte (chifres, orelhas, braços, costas, cauda, cabeça). Os tubos já
  // vêm com a cor da parte da receita; a pele da peça troca de cor mantendo o claro e o escuro da pintura.
  if (g.tint) {
    const ref = spec.colors[REGION.accent] ?? spec.colors[0];
    const refLum = Math.max(0.03, 0.2126 * ref[0] + 0.7152 * ref[1] + 0.0722 * ref[2]);
    for (const c of chosen) {
      const hex = g.tint[c.slot as keyof typeof g.tint];
      if (hex === undefined) continue;
      const tc = hexLinear(hex);
      const end = c.from + c.data.pos.length / 3;
      for (let i = c.from; i < end; i++) {
        if (isTube[i]) continue;
        const lum = 0.2126 * col[i * 3] + 0.7152 * col[i * 3 + 1] + 0.0722 * col[i * 3 + 2];
        const k = Math.min(1.25, Math.max(0.45, lum / refLum));
        col[i * 3] = tc[0] * k;
        col[i * 3 + 1] = tc[1] * k;
        col[i * 3 + 2] = tc[2] * k;
      }
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aMask', new THREE.BufferAttribute(mask, 1));
  geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinI, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinW, 4));
  geo.morphAttributes.position = MORPHS.map((m) => {
    const a = new THREE.BufferAttribute(morph[m], 3);
    a.name = m;
    return a;
  });
  geo.morphTargetsRelative = true;
  geo.computeBoundingSphere();
  geo.userData.glb = true;
  return { geo, tris: ni / 3, plan, pieces: chosen.map((c) => c.name) };
}

/** Cor por região, estampa, brilho e oclusão, como o `paintVerts` do esculpido, nas primitivas do genoma. */
function paint(spec: SculptSpec, pos: Float32Array, nor: Float32Array, isTube: Uint8Array) {
  const n = pos.length / 3;
  const col = new Float32Array(n * 3);
  const mask = new Float32Array(n);
  const glow = new Float32Array(n);
  const prims: Prim[] = spec.prims;
  const solids = prims.filter((p) => !p.carve);
  const { min, max } = primBounds(prims);
  const h = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 44;
  const dist = new Float64Array(solids.length);
  const step = h * 1.6;
  // Esfera envolvente de cada primitiva: as longe demais (peso < 0,1%) nem entram na conta.
  const sph = solids.map((q) => {
    const b = q.b ?? q.a;
    const half = Math.hypot(b[0] - q.a[0], b[1] - q.a[1], b[2] - q.a[2]) / 2;
    const R = half + Math.max(q.r, q.r2 ?? 0) * (q.scale ? Math.max(...q.scale) : 1);
    return [(q.a[0] + b[0]) / 2, (q.a[1] + b[1]) / 2, (q.a[2] + b[2]) / 2, R, half];
  });
  const cut = h * 6.5;
  for (let i = 0; i < n; i++) {
    const p: V3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    if (isTube[i]) {
      // Tubo: a cor do tubo do genoma mais perto (chifre, garra, espinho), com o elemento da parte.
      let best = 1e9;
      let tc: V3 = spec.colors[REGION.dark];
      let tg = 0;
      for (const t of spec.tubes)
        for (let s = 0; s < t.pts.length - 1; s++) {
          const [dd, u] = dist2Seg(p, t.pts[s], t.pts[s + 1]);
          const r = t.radii[s] + (t.radii[s + 1] - t.radii[s]) * u;
          const e = dd - r;
          if (e < best) {
            best = e;
            tc = t.color;
            tg = t.glow ?? 0;
          }
        }
      col.set(tc, i * 3);
      glow[i] = tg;
      continue;
    }
    const [nx, ny, nz] = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]];
    let occ = 0;
    for (let s = 1; s <= 4; s++) {
      const dd = fieldAt(prims, p[0] + nx * step * s, p[1] + ny * step * s, p[2] + nz * step * s);
      occ += (step * s - Math.max(0, dd)) / (step * s) / (1 << s);
    }
    const shade = 1 - Math.min(0.6, Math.max(0, occ) * 0.7 * 1.6);
    // Limite de cima da menor distância: o centro de cada primitiva (ou o meio do eixo da cápsula) está dentro dela.
    let ub = 1e9;
    for (let s = 0; s < solids.length; s++) {
      const c = sph[s];
      const d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
      dist[s] = d - c[3];
      if (d < ub) ub = d;
    }
    let best = 1e9;
    for (let s = 0; s < solids.length; s++) {
      if (dist[s] > ub + cut) {
        dist[s] = Infinity;
        continue;
      }
      dist[s] = Math.max(0, primDist(solids[s], p[0], p[1], p[2]));
      if (dist[s] < best) best = dist[s];
    }
    let cr = 0;
    let cg = 0;
    let cb = 0;
    let ws = 0;
    let mk = 0;
    let gl = 0;
    for (let s = 0; s < solids.length; s++) {
      if (dist[s] === Infinity) continue;
      const q = solids[s];
      const rw = Math.exp(-(dist[s] - best) / (h * 0.9));
      const c = spec.colors[q.region] ?? spec.colors[0];
      cr += c[0] * rw;
      cg += c[1] * rw;
      cb += c[2] * rw;
      mk += (q.region === REGION.belly ? -1 : (q.pattern ?? (q.region === REGION.body ? 1 : 0))) * rw;
      gl += (q.region === REGION.core ? 1 : 0) * rw;
      ws += rw;
    }
    col[i * 3] = (cr / ws) * shade;
    col[i * 3 + 1] = (cg / ws) * shade;
    col[i * 3 + 2] = (cb / ws) * shade;
    mask[i] = mk / ws;
    glow[i] = gl / ws;
  }
  return { col, mask, glow };
}
