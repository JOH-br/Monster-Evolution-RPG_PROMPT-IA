import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import { mulberry32 } from '../src/core/rng';
import { BASE_IDS, PART_SLOTS, partsOfSlot, renderPart, type BaseId, type Genome, type PartSlot } from '../src/data/body';
import { CORE_IDS } from '../src/data/cores';
import { MAX_MERGES, MERGE_LEVELS, applyArchetype, applyMerge, mergePlan, offersFor } from '../src/systems/merge';
import { genomeOf, hatch, type MonsterState } from '../src/systems/monster';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession } from '../src/systems/session';
import { baseKit, boneNames, EMPTY_OF, GLB_NOSES, glbPartsOf } from '../src/render/glb/glbKit';
import { glbPlan, GLB_FILE, noseName, pieceName, type GlbLod } from '../src/render/glb/glbPlan';
import { buildFromGlb, MORPHS, readGlb, type GlbSource } from '../src/render/glb/glbMesh';
import { carregarBase, desativarModelosGlb, esquecerModelos, registrarBase, ativarModelosGlb, estadoModelos, lodFor } from '../src/render/glb/glbLibrary';
import { recipe } from '../src/render/sculpt/recipes';
import { faceSignature } from '../src/render/sculpt/faceGenome';
import { SculptCreature } from '../src/render/sculpt/sculptCreature';
import { MemoriaFalsa } from './apoio/memoriaFalsa';
import { GEOMETRIAS_DE_RESERVA, geometriasEmCache } from '../src/render/sculpt/sculptService';

/**
 * Fases 25 e 26: as 5 bases em GLB, feitas pelo Blender em modo de fundo (tools/pipeline/build_modelos.py),
 * comprimidas com meshopt, com todas as peças do corpo, shape keys do rosto e o mesmo esqueleto do esculpido.
 */
const DIR = 'public/modelos/';
const ORCAMENTO: Record<GlbLod, number> = { alto: 12000, baixo: 4000 };
const LODS: GlbLod[] = ['alto', 'baixo'];

function fakeCanvas() {
  const noop = () => undefined;
  const grad = { addColorStop: noop };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : noop),
    set: (t, k, v) => ((t[k as string] = v), true),
  });
  return { width: 0, height: 0, getContext: () => ctx, style: {} };
}

const SRC = new Map<string, GlbSource>();
const JSONS = new Map<string, { json: Record<string, any>; bytes: number }>();

function glbJson(buf: Buffer) {
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
}

beforeAll(async () => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas(), createElementNS: () => fakeCanvas() });
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  for (const base of BASE_IDS)
    for (const lod of LODS) {
      const f = GLB_FILE(base, lod);
      const buf = readFileSync(DIR + f);
      JSONS.set(f, { json: glbJson(buf), bytes: buf.length });
      const gltf = await loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, '');
      SRC.set(f, readGlb(gltf.scene));
    }
}, 120000);

/** Fusão como no merge.test.ts (o jogador escolhe a oferta `pick`). */
function doMerge(m: MonsterState, pick = 0, slot?: PartSlot) {
  m.level = Math.max(m.level, MERGE_LEVELS[m.merges]);
  const plan = mergePlan(m)!;
  const probe = structuredClone(m);
  applyArchetype(probe, plan);
  const offers = offersFor(probe, slot);
  const evolution = applyArchetype(m, plan);
  return applyMerge(m, plan, offers[pick % offers.length], evolution);
}

function simulated(n: number, seed: number): Genome[] {
  const rng = mulberry32(seed);
  const out: Genome[] = [];
  for (let i = 0; i < n; i++) {
    const m = hatch(CORE_IDS[i % CORE_IDS.length], Math.floor(rng() * 1e9), BASE_IDS[Math.floor(rng() * BASE_IDS.length)]);
    const merges = Math.floor(rng() * (MAX_MERGES + 1));
    for (let k = 0; k < merges; k++) doMerge(m, Math.floor(rng() * 3), PART_SLOTS[Math.floor(rng() * PART_SLOTS.length)]);
    out.push(genomeOf(m));
  }
  return out;
}

const piecesOf = (json: Record<string, any>) => {
  const tris = new Map<string, number>();
  for (const node of json.nodes ?? []) {
    if (node.mesh === undefined) continue;
    let t = 0;
    for (const p of json.meshes[node.mesh].primitives) t += json.accessors[p.indices].count / 3;
    tris.set(node.name, t);
  }
  return tris;
};

describe('GLB das 5 bases: orçamento, esqueleto, compressão e autoria', () => {
  it('cada base tem alto e baixo, comprimidos com meshopt, até 400 KB', () => {
    for (const [f, { json, bytes }] of JSONS) {
      expect(json.extensionsUsed, f).toContain('EXT_meshopt_compression');
      expect(bytes / 1024, f).toBeLessThanOrEqual(400);
    }
  });

  it('triângulos: corpo + a maior peça de cada encaixe cabe no orçamento (alto 12 mil, baixo 4 mil)', () => {
    for (const base of BASE_IDS)
      for (const lod of LODS) {
        const tris = piecesOf(JSONS.get(GLB_FILE(base, lod))!.json);
        const max = new Map<string, number>();
        let fixed = 0;
        for (const [name, t] of tris) {
          const m = name.match(/^(parte\.[^.]+|nariz)\./);
          if (m) max.set(m[1], Math.max(max.get(m[1]) ?? 0, t));
          else fixed += t;
        }
        const total = fixed + [...max.values()].reduce((a, b) => a + b, 0);
        expect(total, `${base} ${lod}`).toBeLessThanOrEqual(ORCAMENTO[lod]);
        expect(total, `${base} ${lod}`).toBeGreaterThan(ORCAMENTO[lod] * 0.4);
      }
  });

  it('até 64 ossos, com os mesmos nomes do esqueleto do esculpido', () => {
    for (const base of BASE_IDS) {
      const kit = baseKit(base);
      for (const lod of LODS) {
        const src = SRC.get(GLB_FILE(base, lod))!;
        expect(src.joints.length).toBeLessThanOrEqual(64);
        expect(src.joints.map((j) => j.name).sort()).toEqual(kit.bones.map((b) => THREE.PropertyBinding.sanitizeNodeName(b.name)).sort());
        // Pose de descanso do GLB = posição canônica da receita (o exportador desfaz a troca de eixos do Blender).
        for (const j of src.joints) {
          const kb = kit.bones.find((b) => THREE.PropertyBinding.sanitizeNodeName(b.name) === j.name)!;
          for (let e = 0; e < 3; e++) expect(Math.abs(j.pos[e] - kb.pos[e])).toBeLessThan(2e-3);
        }
      }
    }
  });

  it('toda peça de todo encaixe existe em todo GLB (menos as exclusivas de chefe, que usam a peça normal)', () => {
    for (const base of BASE_IDS) {
      const kit = baseKit(base);
      for (const lod of LODS) {
        const names = new Set(SRC.get(GLB_FILE(base, lod))!.pieces.keys());
        expect(names.has('corpo')).toBe(true);
        for (const slot of PART_SLOTS)
          for (const id of glbPartsOf(slot)) {
            const p = kit.parts[slot][id];
            if (!p.prims.length && !p.tubes.length) continue; // encaixe vazio (semChifre, semBraco, lisa, redonda)
            expect(names.has(THREE.PropertyBinding.sanitizeNodeName(pieceName(slot, id))), `${base} ${lod} ${slot}.${id}`).toBe(true);
          }
        for (const s of GLB_NOSES) expect(names.has(THREE.PropertyBinding.sanitizeNodeName(noseName(s))), `${base} ${s}`).toBe(true);
      }
    }
  });

  it('toda peça tem as faces para fora (volume com sinal positivo, pele e tubos)', () => {
    for (const base of BASE_IDS)
      for (const lod of LODS)
        for (const [name, d] of SRC.get(GLB_FILE(base, lod))!.pieces) {
          // Volume com sinal de cada parte (pele e tubos separados pelo atributo _TUBO): positivo = normais para fora.
          for (const tube of [0, 1]) {
            let vol = 0;
            let n = 0;
            for (let t = 0; t < d.idx.length; t += 3) {
              const [a, b, c] = [d.idx[t], d.idx[t + 1], d.idx[t + 2]];
              if (d.tube[a] !== tube) continue;
              const A = [d.pos[a * 3], d.pos[a * 3 + 1], d.pos[a * 3 + 2]];
              const B = [d.pos[b * 3], d.pos[b * 3 + 1], d.pos[b * 3 + 2]];
              const C = [d.pos[c * 3], d.pos[c * 3 + 1], d.pos[c * 3 + 2]];
              vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
              n++;
            }
            if (n) expect(vol, `${base} ${lod} ${name} ${tube ? 'tubos' : 'pele'}`).toBeGreaterThan(0);
          }
        }
  });

  it('as shape keys boca, sorriso, bravo e surpresa existem e mexem só a cabeça', () => {
    for (const base of BASE_IDS) {
      const src = SRC.get(GLB_FILE(base, 'alto'))!;
      const body = src.pieces.get('corpo')!;
      const kit = baseKit(base);
      for (const m of MORPHS) {
        const d = body.morph[m]!;
        expect(d, `${base} ${m}`).toBeTruthy();
        let moved = 0;
        let far = 0;
        for (let i = 0; i < d.length / 3; i++) {
          const len = Math.hypot(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]);
          if (len < 1e-4) continue;
          moved++;
          const dist = Math.hypot(body.pos[i * 3] - kit.head.c[0], body.pos[i * 3 + 1] - kit.head.c[1], body.pos[i * 3 + 2] - kit.head.c[2]);
          if (dist > kit.head.r * 1.8) far++;
        }
        expect(moved, `${base} ${m}`).toBeGreaterThan(10);
        expect(far / moved, `${base} ${m}`).toBeLessThan(0.02);
      }
    }
  });

  it('manifesto: todo GLB das bases está lá, com o SHA-256 certo e o autor = o projeto', () => {
    const man = JSON.parse(readFileSync(DIR + 'manifesto.json', 'utf8'));
    expect(man.gerador).toBe('tools/pipeline/build_modelos.py');
    const byFile = new Map<string, any>(man.modelos.map((m: any) => [m.arquivo, m]));
    for (const base of BASE_IDS)
      for (const lod of LODS) {
        const f = GLB_FILE(base, lod);
        const m = byFile.get(f);
        expect(m, f).toBeTruthy();
        expect(m.sha256).toBe(
          createHash('sha256')
            .update(readFileSync(DIR + f))
            .digest('hex'),
        );
        expect(m.autor).toMatch(/^Monster Evolution/);
        expect(JSONS.get(f)!.json.scenes[0].extras.autor).toMatch(/^Monster Evolution/);
      }
    // Nenhum GLB solto: só os do manifesto e o piloto da fase 25 (gerado por tools/pipeline/blender/build_biped.py).
    for (const f of readdirSync(DIR).filter((x) => x.endsWith('.glb'))) expect(byFile.has(f) || f === 'bipede_base.glb', f).toBe(true);
  });
});

describe('Genoma → GLB', () => {
  it('1000 genomas simulados: pelo menos 99% de montagens diferentes', () => {
    const sigs = simulated(1000, 2027).map((g) => glbPlan(g).signature);
    expect(new Set(sigs).size / sigs.length).toBeGreaterThanOrEqual(0.99);
  });

  it('as peças do plano são as partes do genoma (exclusivas viram a peça normal)', () => {
    for (const g of simulated(200, 7)) {
      const plan = glbPlan(g);
      for (const slot of PART_SLOTS) {
        const id = renderPart(g.parts[slot].id);
        const has = plan.pieces.some((p) => p.name === pieceName(slot, id));
        if (id === EMPTY_OF[slot] && slot !== 'orelhas' && slot !== 'cauda') expect(has).toBe(false);
        else expect(has, `${slot}.${id}`).toBe(true);
      }
    }
  });

  it('monta do GLB a mesma criatura: mesmo esqueleto, pesos válidos, dentro do orçamento', { timeout: 60000 }, () => {
    const gs = simulated(60, 99);
    let built = 0;
    for (const g of gs) {
      const spec = recipe(g);
      for (const lod of LODS) {
        const got = buildFromGlb(SRC.get(GLB_FILE(g.base, lod))!, g, spec);
        if (!got) continue;
        built++;
        expect(got.tris).toBeLessThanOrEqual(ORCAMENTO[lod]);
        const si = got.geo.attributes.skinIndex;
        const sw = got.geo.attributes.skinWeight;
        for (let i = 0; i < si.count; i += 7) {
          let s = 0;
          for (let c = 0; c < 4; c++) {
            expect(si.getComponent(i, c)).toBeLessThan(spec.bones.length);
            s += sw.getComponent(i, c);
          }
          expect(Math.abs(s - 1)).toBeLessThan(1e-3);
        }
        expect(got.geo.morphAttributes.position).toHaveLength(MORPHS.length);
      }
    }
    // Todo genoma simulado monta pelo GLB (o esculpido fica só para GLB ausente ou peça sem osso).
    expect(built).toBe(gs.length * 2);
  });

  it('um save da v3 carrega com a mesma base e as mesmas partes (e as mesmas peças do GLB)', () => {
    for (const [i, base] of BASE_IDS.entries()) {
      const m = hatch(CORE_IDS[i % CORE_IDS.length], 500 + i, base);
      for (let k = 0; k < 3; k++) doMerge(m, k, PART_SLOTS[(i + k) % PART_SLOTS.length]);
      const before = genomeOf(m);
      const s = createSession(m);
      const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 1, z: 2, facing: 0 }, 5)));
      delete raw.session.market; // campos que a v3 não tinha
      delete raw.session.world?.estilos;
      const after = genomeOf(parseSave(JSON.stringify(raw))!.session.monster);
      expect(after.base).toBe(before.base);
      expect(after.parts).toEqual(before.parts);
      expect(glbPlan(after).pieces).toEqual(glbPlan(before).pieces);
    }
  });

  it('cada base se reconhece pela silhueta (proporção, altura do centro e largura diferentes)', () => {
    const prof = BASE_IDS.map((base) => {
      const g = genomeOf(hatch('rubro', 11, base));
      const got = buildFromGlb(SRC.get(GLB_FILE(base, 'alto'))!, g)!;
      const p = got.geo.attributes.position;
      const box = new THREE.Box3().setFromBufferAttribute(p as THREE.BufferAttribute);
      let cy = 0;
      for (let i = 0; i < p.count; i++) cy += p.getY(i);
      const size = box.getSize(new THREE.Vector3());
      return { base, hl: size.y / size.z, cy: cy / p.count / size.y, wl: size.x / size.z };
    });
    for (let a = 0; a < prof.length; a++)
      for (let b = a + 1; b < prof.length; b++) {
        const A = prof[a];
        const B = prof[b];
        const diff = Math.max(Math.abs(A.hl - B.hl) / Math.max(A.hl, B.hl), Math.abs(A.cy - B.cy), Math.abs(A.wl - B.wl) / Math.max(A.wl, B.wl));
        expect(diff, `${A.base} × ${B.base}`).toBeGreaterThan(0.08);
      }
  });
});

describe('No jogo: rosto, expressões e caminho de erro', () => {
  const ALL: Array<[BaseId, GlbLod]> = BASE_IDS.flatMap((b) => LODS.map((l) => [b, l] as [BaseId, GlbLod]));

  it('com o GLB ligado, o monstro usa o GLB e tem o mesmo rosto único do esculpido', { timeout: 60000 }, async () => {
    await ativarModelosGlb({ carregar: false });
    for (const [b, l] of ALL) registrarBase(b, l, SRC.get(GLB_FILE(b, l))!);
    try {
      for (const base of BASE_IDS) {
        const g = genomeOf(hatch(CORE_IDS[2], 31, base));
        const glb = new SculptCreature(g, { detail: 'alto' });
        const sc = new SculptCreature(g, { detail: 'alto', malha: 'esculpido' });
        expect(glb.source, base).toBe('glb');
        expect(sc.source).toBe('esculpido');
        expect(glb.debugInfo().face).toBe(sc.debugInfo().face);
        expect(glb.debugInfo().eyes).toBe(sc.debugInfo().eyes);
        expect(glb.debugInfo().face).toBe(faceSignature(glbPlan(g).face));
        expect(glb.debugInfo().bones).toBe(sc.debugInfo().bones);
        // A expressão mexe as shape keys da pele.
        let mesh: THREE.SkinnedMesh | null = null;
        glb.root.traverse((o) => {
          if ((o as THREE.SkinnedMesh).isSkinnedMesh && (o as THREE.SkinnedMesh).morphTargetInfluences && !mesh) mesh = o as THREE.SkinnedMesh;
        });
        expect(mesh).toBeTruthy();
        const pose = { speedNorm: 0, grounded: true, swimming: false, landed: false, look: { x: 0, y: 1, z: 5 } };
        for (let i = 0; i < 40; i++) glb.animate(0.05, { ...pose, mood: 'feliz' });
        const m = mesh! as THREE.SkinnedMesh;
        expect(m.morphTargetInfluences![m.morphTargetDictionary!.sorriso]).toBeGreaterThan(0.3);
        for (let i = 0; i < 40; i++) glb.animate(0.05, { ...pose, mood: 'bravo' });
        expect(m.morphTargetInfluences![m.morphTargetDictionary!.bravo]).toBeGreaterThan(0.3);
        glb.dispose();
        sc.dispose();
      }
    } finally {
      desativarModelosGlb();
    }
  });

  it('fase 27: com o GLB, os clipes tocam pelo AnimationMixer; longe da câmera fica o esculpido (orçamento de 1,8 mil)', { timeout: 60000 }, async () => {
    await ativarModelosGlb({ carregar: false });
    for (const [b, l] of ALL) registrarBase(b, l, SRC.get(GLB_FILE(b, l))!);
    try {
      for (const base of BASE_IDS) {
        const g = genomeOf(hatch(CORE_IDS[1 % CORE_IDS.length], 17, base));
        const glb = new SculptCreature(g, { detail: 'alto' });
        expect(glb.source, base).toBe('glb');
        expect(glb.debugInfo().motor, base).toBe('mixer');
        const vistos: string[] = [];
        glb.ouvirClipes((c, e) => vistos.push(`${c}:${e.nome}`));
        const pose = { speedNorm: 0, grounded: true, swimming: false, landed: false };
        glb.golpeCombo('PP');
        for (let i = 0; i < 80; i++) glb.animate(1 / 60, pose);
        expect(vistos, base).toContain('combo.PP:impacto');
        glb.dispose();
        const longe = new SculptCreature(g, { detail: 'longe' });
        expect(longe.source, base).toBe('esculpido');
        expect(longe.debugInfo().motor).toBe('puro');
        expect(longe.debugInfo().tris).toBeLessThan(1800);
        longe.dispose();
      }
      expect(lodFor('longe')).toBeNull();
      expect(lodFor('medio')).toBe('baixo');
    } finally {
      desativarModelosGlb();
    }
  });

  it(
    'caminho GLB: trocar o modelo N vezes (e o detalhe perto/longe) devolve geometrias e texturas (renderer.info.memory igual)',
    { timeout: 60000 },
    async () => {
      await ativarModelosGlb({ carregar: false });
      for (const [b, l] of ALL) registrarBase(b, l, SRC.get(GLB_FILE(b, l))!);
      try {
        const mem = new MemoriaFalsa();
        const cena = new THREE.Scene();
        const pose = { speedNorm: 0.5, grounded: true, swimming: false, landed: false, look: { x: 0, y: 1, z: 5 } };
        const genomas = BASE_IDS.map((b, i) => genomeOf(hatch(CORE_IDS[i % CORE_IDS.length], 31 + i, b)));
        // O detalhe muda quando muda a predefinição gráfica (refreshDetail); aqui ele é trocado direto.
        const detalhe = async (c: SculptCreature, d: 'alto' | 'longe') => {
          (c as unknown as { forced: string }).forced = d;
          c.refreshDetail();
          for (let i = 0; i < 100 && c.debugInfo().shown !== d; i++) await new Promise((r) => setTimeout(r, 10));
        };
        const ciclo = async () => {
          for (const g of genomas) {
            const c = new SculptCreature(g, { detail: 'alto' });
            cena.add(c.root);
            expect(c.source).toBe('glb');
            c.golpeCombo('PP');
            for (let i = 0; i < 12; i++) {
              c.animate(1 / 60, pose);
              mem.desenhar(cena);
            }
            // Vai para longe (esculpido) e volta (GLB): o rosto é refeito nas duas trocas.
            await detalhe(c, 'longe');
            expect(c.source).toBe('esculpido');
            for (let i = 0; i < 4; i++) {
              c.animate(1 / 60, pose);
              mem.desenhar(cena);
            }
            await detalhe(c, 'alto');
            expect(c.source).toBe('glb');
            for (let i = 0; i < 4; i++) {
              c.animate(1 / 60, pose);
              mem.desenhar(cena);
            }
            cena.remove(c.root);
            c.dispose();
          }
        };
        await ciclo();
        const depoisDoPrimeiro = mem.conta;
        for (let n = 0; n < 4; n++) await ciclo();
        expect(mem.conta).toEqual(depoisDoPrimeiro);
        // Monstros sempre novos (outro genoma a cada vez): o cache do GLB não cresce sem fim.
        for (let i = 0; i < 30; i++) {
          const c = new SculptCreature(genomeOf(hatch(CORE_IDS[i % CORE_IDS.length], 500 + i, BASE_IDS[i % BASE_IDS.length])), { detail: 'alto' });
          cena.add(c.root);
          c.animate(1 / 60, pose);
          mem.desenhar(cena);
          cena.remove(c.root);
          c.dispose();
        }
        expect(geometriasEmCache().emUso).toBe(0);
        expect(geometriasEmCache().total).toBeLessThanOrEqual(GEOMETRIAS_DE_RESERVA);
        expect(mem.conta.geometrias).toBeLessThanOrEqual(GEOMETRIAS_DE_RESERVA);
      } finally {
        desativarModelosGlb();
      }
    },
  );

  it('GLB que não carrega: a base fica marcada como falha e o monstro usa a malha esculpida', async () => {
    esquecerModelos();
    const got = await carregarBase('lesma', 'alto'); // no Node não há servidor: o carregamento falha
    expect(got).toBeNull();
    expect(estadoModelos()['lesma.glb']).toBe('falhou');
    await ativarModelosGlb({ carregar: false });
    try {
      registrarBase('nuvem', 'alto', null);
      const c = new SculptCreature(genomeOf(hatch('rubro', 3, 'nuvem')), { detail: 'alto' });
      expect(c.source).toBe('esculpido');
      expect(c.debugInfo().tris).toBeGreaterThan(1000);
      c.dispose();
    } finally {
      desativarModelosGlb();
    }
  });

  it('nomes de osso estáveis: a receita de cada base gera os mesmos nomes do GLB', () => {
    for (const base of BASE_IDS) {
      const names = new Set(SRC.get(GLB_FILE(base, 'alto'))!.joints.map((j) => j.name));
      const spec = recipe(genomeOf(hatch('rubro', 5, base)));
      for (const n of boneNames(spec.bones)) expect(names.has(THREE.PropertyBinding.sanitizeNodeName(n)), `${base} ${n}`).toBe(true);
    }
  });

  it('partsOfSlot cobre os mesmos encaixes do GLB', () => {
    for (const slot of PART_SLOTS)
      expect(glbPartsOf(slot).length).toBe(partsOfSlot(slot).filter((p) => !p.id.match(/Ancestral|mantoGelo|caudaVulcao|asasVazio/)).length);
  });
});
