import { beforeAll, describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { BASE_IDS, PART_SLOTS, partsOfSlot, type Genome } from '../src/data/body';
import { BOSS_CREATURES, BOSS_IDS } from '../src/data/bosses';
import { CORE_IDS } from '../src/data/cores';
import { ELEMENT_IDS } from '../src/data/elements';
import { MAX_MERGES, MERGE_LEVELS, applyArchetype, applyMerge, mergePlan, offersFor } from '../src/systems/merge';
import type { MonsterState } from '../src/systems/monster';
import type { PartSlot } from '../src/data/body';
import { designGenome } from '../src/systems/body';
import { genomeOf, hatch } from '../src/systems/monster';
import { BOSS_FACES, PUPILS, VILLAGER_FACES, bossOfGenome, faceGenomeOf, faceSignature, type FaceGenome } from '../src/render/sculpt/faceGenome';
import { eyePlaces, faceDeco } from '../src/render/sculpt/faceLayout';
import { recipe } from '../src/render/sculpt/recipes';
import { villagerLook } from '../src/render/sculpt/npcRecipes';

/** Um canvas de mentira: o Node não desenha, mas a textura do olho precisa de um contexto 2D para existir. */
function fakeCanvas() {
  const noop = () => undefined;
  const grad = { addColorStop: noop };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : noop),
    set: (t, k, v) => ((t[k as string] = v), true),
  });
  return { width: 0, height: 0, getContext: () => ctx, style: {} };
}

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => fakeCanvas(), createElementNS: () => fakeCanvas() });
});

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

/** O mesmo gerador do teste de unicidade da v2 (merge.test.ts): vida própria, fusões e partes sorteadas. */
function simulated(N: number, seed = 2026): Genome[] {
  const rng = mulberry32(seed);
  const out: Genome[] = [];
  for (let i = 0; i < N; i++) {
    const m = hatch(CORE_IDS[i % 3], (i * 7919 + 13) >>> 0, BASE_IDS[Math.floor(rng() * 5)], Math.floor(rng() * 3));
    m.affinity[ELEMENT_IDS[Math.floor(rng() * ELEMENT_IDS.length)]] += Math.floor(rng() * 50);
    for (let k = 0; k < MAX_MERGES; k++) {
      const slot = rng() < 0.35 ? PART_SLOTS[Math.floor(rng() * PART_SLOTS.length)] : undefined;
      doMerge(m, Math.floor(rng() * 3), slot);
    }
    out.push(genomeOf(m));
  }
  return out;
}

/** Genomas "de galeria": partes sorteadas à vontade, sem fusão. */
function randomGenomes(N: number, seed = 99): Genome[] {
  const rng = mulberry32(seed);
  const out: Genome[] = [];
  for (let i = 0; i < N; i++) {
    const m = hatch(CORE_IDS[Math.floor(rng() * CORE_IDS.length)], Math.floor(rng() * 1e9), BASE_IDS[Math.floor(rng() * 5)], Math.floor(rng() * 3));
    m.merges = Math.floor(rng() * 5);
    const g = genomeOf(m);
    for (const slot of PART_SLOTS) {
      const opts = partsOfSlot(slot);
      if (rng() < 0.5)
        g.parts[slot] = { id: opts[Math.floor(rng() * opts.length)].id, tier: 1 + Math.floor(rng() * 4), element: ELEMENT_IDS[Math.floor(rng() * 6)] };
    }
    out.push(g);
  }
  return out;
}

describe('genoma de rosto (cada criatura com o próprio rosto)', () => {
  it('1000 monstros simulados: pelo menos 95% das assinaturas de rosto são diferentes', () => {
    for (const list of [simulated(1000), randomGenomes(1000)]) {
      const sigs = new Set(list.map((g) => faceSignature(faceGenomeOf(g))));
      expect(sigs.size / list.length).toBeGreaterThanOrEqual(0.95);
    }
  });

  it('o mesmo genoma dá sempre o mesmo rosto', () => {
    for (const g of randomGenomes(50, 5)) expect(faceSignature(faceGenomeOf(structuredClone(g)))).toBe(faceSignature(faceGenomeOf(g)));
  });

  it('quem evolui mantém olhos, íris, pálpebras, sobrancelhas e marcas', () => {
    for (let s = 0; s < 40; s++) {
      const m = hatch('rubro', 1000 + s * 31, BASE_IDS[s % 5], s % 3);
      const before = faceGenomeOf(genomeOf(m));
      for (let k = 0; k < MAX_MERGES; k++) doMerge(m, k % 3);
      const after = faceGenomeOf(genomeOf(m));
      // A espécie (e a paleta) podem mudar na evolução; as formas do rosto ficam.
      const { iris: _i1, sclera: _s1, ...eyesA } = before.eyes;
      const { iris: _i2, sclera: _s2, ...eyesB } = after.eyes;
      expect(eyesB).toEqual(eyesA);
      expect(after.lids.upper).toBe(before.lids.upper);
      expect(after.lids.lashes).toBe(before.lids.lashes);
      // O elmo cobre a testa: ali a sobrancelha vira grossa. Fora isso, o estilo fica.
      if (after.brows.style !== 'grossa' && before.brows.style !== 'grossa') expect(after.brows.style).toBe(before.brows.style);
      expect(after.brows.angle).toBe(before.brows.angle);
      expect(after.marks.style).toBe(before.marks.style);
      expect(after.whiskers.count).toBe(before.whiskers.count);
      expect(after.cheeks).toBe(before.cheeks);
    }
  });

  it('há rostos de 1 a 4 olhos e os quatro tipos de pupila', () => {
    const faces = randomGenomes(1000, 7).map(faceGenomeOf);
    for (const n of [1, 2, 3, 4]) expect(faces.some((f) => f.eyes.count === n)).toBe(true);
    for (const p of PUPILS) expect(faces.some((f) => f.eyes.pupil === p)).toBe(true);
    // Dois olhos continuam sendo a regra.
    expect(faces.filter((f) => f.eyes.count === 2).length).toBeGreaterThan(800);
  });

  it('dois da mesma espécie com faceSeed diferentes têm rostos diferentes', () => {
    const def = BOSS_CREATURES.guardiaoVale;
    const a = designGenome(def.look, 'bipede', 3, {}, 1);
    const sig = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => faceSignature(faceGenomeOf({ ...a, faceSeed: seed }))));
    expect(sig.size).toBe(8);
  });

  it('cabeça de bico dá bico; mandíbula mostra os dentes', () => {
    for (const g of randomGenomes(300, 3)) {
      const f = faceGenomeOf(g);
      if (g.parts.cabeca.id === 'bico') {
        expect(f.nose.style).toBe('bico');
        expect(f.teeth.style).toBe('nenhum');
      }
      if (g.parts.cabeca.id === 'mandibula') expect(['presas', 'serrilha', 'presasBaixo', 'caninos']).toContain(f.teeth.style);
    }
  });
});

describe('rostos feitos à mão', () => {
  const villagers = Object.entries(VILLAGER_FACES) as Array<[string, FaceGenome]>;
  const bosses = Object.entries(BOSS_FACES) as Array<[string, FaceGenome]>;

  it('cada morador e cada chefe tem assinatura única, e nenhuma se repete entre eles', () => {
    expect(villagers.length).toBe(13);
    expect(bosses.length).toBe(4);
    const all = [...villagers, ...bosses].map(([, f]) => faceSignature(f));
    expect(new Set(all).size).toBe(all.length);
  });

  it('os chefes usam o rosto deles pelo corpo, sem mudar o jogo', () => {
    for (const id of BOSS_IDS) {
      const def = BOSS_CREATURES[id];
      const g = designGenome(def.look, def.body.base, def.body.stage, def.body.parts, 0);
      expect(bossOfGenome(g)).toBe(id);
      expect(faceSignature(faceGenomeOf(g))).toBe(faceSignature(BOSS_FACES[id]));
    }
  });

  it('os moradores montam o rosto deles (olhos e rosto do genoma)', () => {
    for (const [id, f] of villagers) {
      const look = villagerLook(id as never);
      expect(look.spec.face.gene).toBe(f);
      expect(look.spec.eyes.length).toBe(f.eyes.count);
    }
  });

  it('diferenças que se veem: olhos, nariz e dentes variam entre os moradores', () => {
    const fs = villagers.map(([, f]) => f);
    expect(new Set(fs.map((f) => f.eyes.shape)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(fs.map((f) => f.nose.style)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(fs.map((f) => f.brows.style)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(fs.map((f) => f.marks.style)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(fs.map((f) => f.eyes.iris)).size).toBe(fs.length);
  });
});

describe('montagem do rosto', () => {
  it('os olhos não se encostam e ficam na frente da cabeça', () => {
    for (const g of randomGenomes(400, 11)) {
      const f = faceGenomeOf(g);
      const eyes = eyePlaces(f, 0.35);
      expect(eyes.length).toBe(f.eyes.count);
      // Cada olho é uma elipse inclinada: nenhum ponto da borda de um entra mais de 10% no outro.
      const inside = (e: (typeof eyes)[number], x: number, y: number) => {
        const c = Math.cos(-e.tilt);
        const s = Math.sin(-e.tilt);
        const dx = x - e.x;
        const dy = y - e.y;
        const u = (dx * c - dy * s) / (e.r * e.sx);
        const v = (dx * s + dy * c) / (e.r * e.sy);
        return Math.hypot(u, v) < 0.9;
      };
      for (let i = 0; i < eyes.length; i++) {
        expect(eyes[i].z).toBeGreaterThan(0.3);
        for (let j = 0; j < eyes.length; j++) {
          if (i === j) continue;
          const a = eyes[i];
          for (let k = 0; k < 24; k++) {
            const t = (k / 24) * Math.PI * 2;
            const lx = Math.cos(t) * a.r * a.sx;
            const ly = Math.sin(t) * a.r * a.sy;
            const x = a.x + lx * Math.cos(a.tilt) - ly * Math.sin(a.tilt);
            const y = a.y + lx * Math.sin(a.tilt) + ly * Math.cos(a.tilt);
            expect(inside(eyes[j], x, y)).toBe(false);
          }
        }
      }
    }
  });

  it('a receita põe os olhos do rosto e o rosto no spec', () => {
    for (const g of randomGenomes(60, 13)) {
      const s = recipe(g);
      const f = faceGenomeOf(g);
      expect(s.eyes.length).toBe(f.eyes.count);
      expect(s.face.gene && faceSignature(s.face.gene)).toBe(faceSignature(f));
    }
  });

  it('a malha de detalhes acompanha a pele (nem afunda, nem voa)', () => {
    const f = VILLAGER_FACES.duna;
    const r = 0.3;
    const sphere = (x: number, y: number) => Math.sqrt(Math.max(0, r * r - x * x - y * y));
    const m = faceDeco(f, r, eyePlaces(f, 0.3), { mouthY: -0.42, noseTip: [0, -0.12], muzzle: [0.3, -0.3] }, sphere);
    expect(m.idx.length).toBeGreaterThan(0);
    // As marcas (a máscara) ficam a menos de 2 cm da esfera.
    let worst = 0;
    for (let i = 0; i < m.pos.length; i += 3) {
      const d = Math.hypot(m.pos[i], m.pos[i + 1], m.pos[i + 2]) - r;
      if (Math.abs(m.pos[i]) < r * 0.9) worst = Math.max(worst, Math.abs(Math.min(d, 0.02)));
    }
    expect(worst).toBeLessThan(0.025);
  });
});

describe('expressões em todos os rostos', () => {
  it('piscar, emotes, ataque, dor e alegria rodam com 1, 2, 3 e 4 olhos, e a piscada fecha todos', async () => {
    const { SculptCreature, EMOTES, EXPRESSIONS } = await import('../src/render/sculpt/sculptCreature');
    const { FACES } = await import('../src/render/sculpt/faceRig');
    const byCount = new Map<number, Genome>();
    for (const g of randomGenomes(1500, 21)) {
      const n = faceGenomeOf(g).eyes.count;
      if (!byCount.has(n)) byCount.set(n, g);
    }
    expect([...byCount.keys()].sort()).toEqual([1, 2, 3, 4]);
    for (const [n, g] of byCount) {
      const c = new SculptCreature(g, { role: 'player', detail: 'longe' });
      expect(c.debugInfo().eyes).toBe(n);
      const pose = { speedNorm: 0, grounded: true, swimming: false, landed: false };
      for (const mood of EXPRESSIONS) for (let i = 0; i < 10; i++) c.animate(0.05, { ...pose, mood });
      for (const id of Object.keys(EMOTES)) {
        c.playEmote(id as never);
        for (let i = 0; i < 10; i++) c.animate(0.05, pose);
      }
      c.attack();
      c.hurt();
      c.celebrate();
      for (let i = 0; i < 20; i++) c.animate(0.05, { ...pose, mood: 'feliz' });
      const rig = c.face!;
      rig.pose(FACES.neutro, 1, 0, 0, 0, 0);
      expect(rig.lidClosure().every((v) => v > 0.99)).toBe(true);
      rig.pose(FACES.surpreso, 0, 0, 0, 0, 0);
      expect(rig.lidClosure().every((v) => v < 0.5)).toBe(true);
      c.dispose();
    }
  }, 60000);

  it('todos os moradores e chefes montam o rosto e mudam de expressão', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    const sigs: string[] = [];
    for (const id of Object.keys(VILLAGER_FACES)) {
      const c = new SculptCreature(undefined, { role: 'wild', detail: 'longe' });
      c.setVillager(id as never);
      c.animate(0.05, { speedNorm: 0, grounded: true, swimming: false, landed: false, mood: 'feliz' });
      sigs.push(c.debugInfo().face);
      c.dispose();
    }
    for (const id of BOSS_IDS) {
      const def = BOSS_CREATURES[id];
      const c = new SculptCreature(designGenome(def.look, def.body.base, def.body.stage, def.body.parts, 0), { role: 'boss', detail: 'longe' });
      c.animate(0.05, { speedNorm: 0, grounded: true, swimming: false, landed: false, mood: 'bravo' });
      sigs.push(c.debugInfo().face);
      c.dispose();
    }
    expect(new Set(sigs).size).toBe(17);
  }, 60000);
});

describe('custo do rosto (sem perda de FPS)', () => {
  it('em média, no máximo 1 chamada de desenho a mais por criatura do que o rosto antigo (12 malhas visíveis)', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    let total = 0;
    const list = randomGenomes(50, 31);
    for (const g of list) {
      const c = new SculptCreature(g, { role: 'player', detail: 'longe' });
      c.animate(0.05, { speedNorm: 0, grounded: true, swimming: false, landed: false });
      let n = 0;
      // Malhas do rosto: tudo o que não tem esqueleto e está preso num osso (sem equipamento, é só o rosto).
      c.root.traverseVisible((o) => {
        const m = o as import('three').Mesh;
        if (!m.isMesh || (m as import('three').SkinnedMesh).isSkinnedMesh) return;
        let p: import('three').Object3D | null = m.parent;
        while (p && p.type !== 'Bone') p = p.parent;
        if (p) n++;
      });
      total += n;
      c.dispose();
    }
    console.info(`malhas de rosto visíveis por criatura: ${(total / list.length).toFixed(2)} (antes: 12)`);
    expect(total / list.length).toBeLessThanOrEqual(13);
  }, 60000);
});
