/**
 * O rosto animado (olhos, pálpebras, cílios, sobrancelhas, boca, dentes e a malha de detalhes), montado a partir do
 * genoma de rosto. Serve ao modelo esculpido (SculptCreature) e ao GLB (GlbCreature): só precisa do osso da cabeça,
 * do centro e do raio dela, dos olhos e de uma sonda que acha a pele.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Palette } from '../../data/body';
import { emptyMesh, tube, type V3 } from './field';
import type { FaceGenome } from './faceGenome';
import { faceDeco, type EyePlace, type FaceAnchors, type SkinProbe } from './faceLayout';
import type { EyeSpec } from './recipes';
import { sculptRamp, toGeometry } from './sculptModel';
import { eyeTexture, soltarOlho } from './textures';

export type Expression = 'neutro' | 'feliz' | 'bravo' | 'dor' | 'triste' | 'sono' | 'surpreso' | 'desmaio';
export const EXPRESSIONS: readonly Expression[] = ['neutro', 'feliz', 'bravo', 'dor', 'triste', 'sono', 'surpreso', 'desmaio'];

/** Face parameters blended between expressions. */
export interface Face {
  lid: number;
  tilt: number;
  lower: number;
  browY: number;
  brow: number;
  open: number;
  curve: number;
}
export const FACES: Record<Expression, Face> = {
  neutro: { lid: 0.14, tilt: 0, lower: 0.05, browY: 0, brow: 0, open: 0, curve: 0.5 },
  feliz: { lid: 0.08, tilt: 0, lower: 0.5, browY: 0.06, brow: -0.15, open: 0.5, curve: 1 },
  bravo: { lid: 0.38, tilt: 0.35, lower: 0.15, browY: -0.06, brow: 0.5, open: 0.3, curve: -0.7 },
  dor: { lid: 0.55, tilt: -0.2, lower: 0.35, browY: 0.02, brow: -0.45, open: 0.45, curve: -1 },
  triste: { lid: 0.42, tilt: -0.3, lower: 0.05, browY: 0.04, brow: -0.5, open: 0, curve: -0.8 },
  sono: { lid: 0.72, tilt: 0, lower: 0.2, browY: -0.03, brow: 0, open: 0.08, curve: 0 },
  surpreso: { lid: 0, tilt: 0, lower: 0, browY: 0.14, brow: -0.15, open: 0.85, curve: 0 },
  desmaio: { lid: 1, tilt: 0, lower: 0.3, browY: -0.02, brow: -0.25, open: 0.2, curve: -0.5 },
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

interface EyeRig {
  pivot: THREE.Object3D;
  ball: THREE.Mesh;
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  brow: THREE.Object3D | null;
  browBase: number;
  side: number;
}

export interface FaceRigOptions {
  /** Osso (ou objeto) da cabeça: tudo do rosto fica preso nele. */
  head: THREE.Object3D;
  /** Centro da cabeça no espaço em que os olhos e a sonda estão (o osso da cabeça fica nesse ponto). */
  center: V3;
  r: number;
  eyes: EyeSpec[];
  gene: FaceGenome;
  anchors: FaceAnchors;
  palette: Palette;
  stage: number;
  /** Boca: altura e profundidade em raios; bico não tem boca. */
  mouthY: number;
  mouthZ: number;
  beak: boolean;
  /** Pele à frente do centro da cabeça (em metros), por (x, y) relativos ao centro. */
  probe: SkinProbe;
  lowDetail?: boolean;
}

export class FaceRig {
  private readonly mats: THREE.Material[] = [];
  /** Textura do olho pega no cache contado; volta com soltarOlho() no dispose. */
  private olho: THREE.Texture | null = null;
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly objs: THREE.Object3D[] = [];
  private readonly eyes: EyeRig[] = [];
  private mouth: { group: THREE.Object3D; inner: THREE.Object3D; tongue: THREE.Object3D; teeth: THREE.Object3D | null; lines: THREE.Object3D[] } | null = null;
  readonly gene: FaceGenome;
  private readonly r: number;

  constructor(o: FaceRigOptions) {
    this.gene = o.gene;
    this.r = o.r;
    const fg = o.gene;
    const r = o.r;
    const hc = o.center;
    const ramp = sculptRamp();
    const lidColor = fg.lids.color ?? new THREE.Color(o.palette.body).multiplyScalar(0.92).getHex();
    const lidMat = new THREE.MeshToonMaterial({ color: lidColor, gradientMap: ramp });
    const browMat = new THREE.MeshToonMaterial({ color: fg.brows.color, gradientMap: ramp });
    this.olho = eyeTexture({ iris: fg.eyes.iris, irisSize: fg.eyes.irisSize, pupil: fg.eyes.pupil, sclera: fg.eyes.sclera });
    const eyeMat = new THREE.MeshToonMaterial({
      map: this.olho,
      gradientMap: ramp,
    });
    const lashMat = new THREE.MeshToonMaterial({ color: 0x1a1420, gradientMap: ramp });
    this.mats.push(lidMat, browMat, eyeMat, lashMat);
    const seg = o.lowDetail ? 12 : 20;
    for (const e of o.eyes) {
      const local = new THREE.Vector3(e.pos[0] - hc[0], e.pos[1] - hc[1], e.pos[2] - hc[2]);
      const pivot = new THREE.Object3D();
      pivot.position.copy(local);
      // O olho olha para onde a pele aponta (os de fora giram um pouco para o lado) e tem a própria inclinação.
      pivot.rotation.set(0, Math.atan2(local.x, Math.max(0.05, local.z)) * 0.55, (e.tilt ?? 0) * (e.side || 0));
      pivot.scale.set(e.sx ?? 1, e.sy ?? 1, 1);
      o.head.add(pivot);
      this.objs.push(pivot);
      const ballGeo = new THREE.SphereGeometry(e.r, seg, Math.round(seg * 0.7));
      const ball = new THREE.Mesh(ballGeo, eyeMat);
      pivot.add(ball);
      const upGeo = new THREE.SphereGeometry(e.r * 1.07, seg, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      const loGeo = new THREE.SphereGeometry(e.r * 1.05, seg, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      const upper = new THREE.Mesh(upGeo, lidMat);
      const lower = new THREE.Mesh(loGeo, lidMat);
      pivot.add(upper, lower);
      this.geos.push(ballGeo, upGeo, loGeo);
      if (fg.lids.lashes > 0 && e.r > r * 0.12) {
        const lg = this.lashes(e.r * 1.07, fg.lids.lashes, e.side);
        upper.add(new THREE.Mesh(lg, lashMat));
        this.geos.push(lg);
      }
      let browPivot: THREE.Object3D | null = null;
      let browBase = 0;
      if (e.brow !== false && fg.brows.style !== 'nenhuma') {
        const bx = local.x;
        const by = local.y + e.r * (e.sy ?? 1) * 1.32 + fg.brows.lift * r;
        const bz = o.probe(bx, by);
        browPivot = new THREE.Object3D();
        browPivot.position.set(bx, by, Math.max(bz + r * 0.045, local.z - e.r * 0.25));
        browPivot.rotation.y = Math.atan2(bx, Math.max(0.05, bz)) * 0.6;
        o.head.add(browPivot);
        this.objs.push(browPivot);
        const bg = this.browGeometry(Math.min(e.r, r * 0.34) * (e.side === 0 && o.eyes.length === 1 ? 1.5 : 1), e.side);
        if (bg) {
          browPivot.add(new THREE.Mesh(bg, browMat));
          this.geos.push(bg);
        }
        browBase = browPivot.position.y;
      }
      this.eyes.push({ pivot, ball, upper, lower, brow: browPivot, browBase, side: e.side });
    }

    // Malha de detalhes: nariz, narinas, bigodes, marcas. Uma chamada de desenho.
    const places: EyePlace[] = o.eyes.map((e) => ({
      x: (e.pos[0] - hc[0]) / r,
      y: (e.pos[1] - hc[1]) / r,
      z: (e.pos[2] - hc[2]) / r,
      r: e.r / r,
      side: e.side,
      sx: e.sx ?? 1,
      sy: e.sy ?? 1,
      tilt: e.tilt ?? 0,
      brow: e.brow !== false,
    }));
    const deco = faceDeco(fg, r, places, o.anchors, o.probe);
    if (deco.idx.length) {
      const dg = toGeometry(deco);
      const dm = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      const mesh = new THREE.Mesh(dg, dm);
      mesh.name = 'rosto-detalhes';
      o.head.add(mesh);
      this.objs.push(mesh);
      this.geos.push(dg);
      this.mats.push(dm);
    }
    if (!o.beak) this.buildMouth(o);
  }

  /** Cílios: fios curtos e curvos na borda da pálpebra de cima, mais para o canto de fora. */
  private lashes(R: number, n: number, side: number): THREE.BufferGeometry {
    const m = emptyMesh();
    // Ciclope e olho do meio: cílios dos dois lados.
    for (const out of side === 0 ? [1, -1] : [side])
      for (let i = 0; i < n; i++) {
        const phi = out * (0.55 + i * 0.32);
        const p0: V3 = [Math.sin(phi) * R, 0, Math.cos(phi) * R];
        const dir: V3 = [Math.sin(phi) * 0.8, 0.45, Math.cos(phi) * 0.9];
        const L = R * 0.42;
        tube(
          {
            pts: [
              p0,
              [p0[0] + dir[0] * L * 0.5, p0[1] + dir[1] * L * 0.4, p0[2] + dir[2] * L * 0.5],
              [p0[0] + dir[0] * L, p0[1] + dir[1] * L * 1.2, p0[2] + dir[2] * L * 0.8],
            ],
            radii: [R * 0.05, R * 0.035, R * 0.006],
            color: [1, 1, 1],
            bone: 0,
            sides: 4,
          },
          m,
        );
      }
    return toGeometry(m);
  }

  /** Sobrancelha no estilo do rosto, no espaço do pivô (x para fora do rosto no lado do olho). */
  private browGeometry(er: number, side: number): THREE.BufferGeometry | null {
    const b = this.gene.brows;
    const m = emptyMesh();
    const w = er * 0.66;
    const k = b.thick;
    const sx = side === 0 ? 1 : side;
    const T = (pts: V3[], radii: number[], round = false) => tube({ pts, radii, color: [1, 1, 1], bone: 0, sides: 6, round }, m);
    switch (b.style) {
      case 'fina':
        T(
          [-1, -0.5, 0, 0.5, 1].map((t) => [t * w, (1 - t * t) * er * 0.14, -Math.abs(t) * er * 0.15] as V3),
          [0.25, 0.75, 0.85, 0.7, 0.25].map((q) => q * er * 0.1 * k),
        );
        break;
      case 'grossa':
        T(
          [-1, -0.5, 0, 0.5, 1].map((t) => [t * w * 1.05, (1 - t * t) * er * 0.08, -Math.abs(t) * er * 0.15] as V3),
          [0.7, 1, 1.05, 1, 0.6].map((q) => q * er * 0.2 * k),
          true,
        );
        break;
      case 'tufo':
        for (const t of [-0.75, 0, 0.75]) {
          const base: V3 = [t * w, 0, -Math.abs(t) * er * 0.12];
          T(
            [base, [t * w * 1.2 + sx * er * 0.08, er * 0.18 * k, base[2] + er * 0.04], [t * w * 1.45 + sx * er * 0.22, er * 0.3 * k, base[2] + er * 0.02]],
            [er * 0.13 * k, er * 0.08 * k, er * 0.01],
          );
        }
        break;
      case 'angular':
        // Ponta de dentro baixa e grossa, subindo para fora: o rosto fica decidido.
        T(
          [
            [-sx * w * 1.05, -er * 0.08, -er * 0.02],
            [-sx * w * 0.2, er * 0.06, 0],
            [sx * w * 0.55, er * 0.16, -er * 0.08],
            [sx * w * 1.05, er * 0.1, -er * 0.18],
          ],
          [er * 0.16 * k, er * 0.15 * k, er * 0.1 * k, er * 0.01],
        );
        break;
      case 'pontos':
        T(
          [
            [-sx * w * 0.2, 0, -er * 0.05],
            [-sx * w * 0.2 + sx * er * 0.02, er * 0.02, er * 0.02],
          ],
          [er * 0.17 * k, er * 0.19 * k],
          true,
        );
        break;
      default:
        return null;
    }
    return toGeometry(m);
  }

  private buildMouth(o: FaceRigOptions): void {
    const fg = this.gene;
    const r = this.r;
    const W = fg.mouth.width;
    const P = clamp((o.stage - 1) / 3, 0, 1);
    const group = new THREE.Object3D();
    group.position.set(fg.mouth.offset * r, o.mouthY * r, o.mouthZ * r - 0.06 * r);
    group.rotation.z = fg.mouth.offset * 1.6;
    o.head.add(group);
    this.objs.push(group);
    const ramp = sculptRamp();
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x3a1622 });
    const tongueMat = new THREE.MeshToonMaterial({ color: 0xe0707e, gradientMap: ramp });
    const toothMat = new THREE.MeshToonMaterial({ color: 0xf7f2e6, gradientMap: ramp });
    this.mats.push(darkMat, tongueMat, toothMat);
    const innerGeo = new THREE.SphereGeometry(r * 0.2, 14, 10);
    const inner = new THREE.Mesh(innerGeo, darkMat);
    inner.scale.x = W;
    group.add(inner);
    const tongueGeo = new THREE.SphereGeometry(r * 0.12, 10, 8);
    const tongue = new THREE.Mesh(tongueGeo, tongueMat);
    group.add(tongue);
    this.geos.push(innerGeo, tongueGeo);
    // Dentes de dentro: só aparecem com a boca aberta.
    let teeth: THREE.Object3D | null = null;
    if (fg.teeth.style !== 'nenhum') {
      const teethGeo = new THREE.SphereGeometry(r * 0.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      teeth = new THREE.Mesh(teethGeo, toothMat);
      teeth.rotation.x = Math.PI;
      group.add(teeth);
      this.geos.push(teethGeo);
    }
    // Dentes à mostra (presas, dentuços, serrilha...): uma malha só.
    const shown = this.shownTeeth(r, W, P);
    if (shown) {
      const mesh = new THREE.Mesh(shown, toothMat);
      mesh.name = 'dentes';
      group.add(mesh);
      this.geos.push(shown);
    }
    // Linha do lábio: sorriso, reta e triste. A "boca de gato" sorri em ω.
    const lines: THREE.Object3D[] = [];
    for (const curve of [1, 0, -1]) {
      const m = emptyMesh();
      const half = r * 0.26 * W;
      if (curve === 1 && fg.mouth.shape === 'gato') {
        for (const s of [-1, 1]) {
          const pts: V3[] = [];
          for (let i = 0; i <= 5; i++) {
            const t = i / 5;
            const x = s * t * half;
            pts.push([x, -Math.sin(t * Math.PI) * r * 0.07 + t * t * r * 0.04, -t * t * r * 0.14]);
          }
          tube({ pts, radii: pts.map((_, i) => r * (i === 5 ? 0.016 : 0.028)), color: [1, 1, 1], bone: 0, sides: 5 }, m);
        }
      } else {
        const pts: V3[] = [];
        for (let i = 0; i <= 6; i++) {
          const t = i / 6 - 0.5;
          pts.push([t * half * 2, -(0.25 - t * t) * r * 0.22 * curve, -t * t * r * 0.28]);
        }
        tube({ pts, radii: pts.map((_, i) => r * (i === 0 || i === 6 ? 0.018 : 0.03)), color: [1, 1, 1], bone: 0, sides: 5 }, m);
      }
      const lg = toGeometry(m);
      this.geos.push(lg);
      const line = new THREE.Mesh(lg, darkMat);
      line.position.z = r * 0.075;
      group.add(line);
      lines.push(line);
    }
    this.mouth = { group, inner, tongue, teeth, lines };
  }

  private shownTeeth(r: number, W: number, P: number): THREE.BufferGeometry | null {
    const t = this.gene.teeth;
    const k = t.size;
    const parts: THREE.BufferGeometry[] = [];
    const cone = (x: number, y: number, z: number, rad: number, len: number, up: boolean, lean = 0) => {
      const g = new THREE.ConeGeometry(rad, len, 7);
      g.translate(0, len / 2, 0);
      if (!up) g.rotateX(Math.PI);
      g.rotateZ(lean);
      g.translate(x, y, z);
      parts.push(g);
    };
    const z = r * 0.06;
    switch (t.style) {
      case 'presas':
        for (const s of [1, -1]) cone(s * r * 0.15 * W, r * 0.01, z, r * 0.05 * k, r * (0.12 + 0.1 * P) * k, false);
        break;
      case 'caninos':
        for (const s of [1, -1]) cone(s * r * 0.12 * W, r * 0.0, z, r * 0.035 * k, r * 0.08 * k, false);
        for (const s of [1, -1]) cone(s * r * 0.17 * W, -r * 0.03, z * 0.9, r * 0.03 * k, r * 0.06 * k, true);
        break;
      case 'presasBaixo':
        for (const s of [1, -1]) cone(s * r * 0.2 * W, -r * 0.05, z * 0.9, r * 0.055 * k, r * (0.14 + 0.08 * P) * k, true, -s * 0.28);
        break;
      case 'serrilha':
        for (let i = 0; i < 6; i++) {
          const x = (i / 5 - 0.5) * r * 0.36 * W;
          cone(x, r * 0.012, z + -Math.abs(x) * 0.5, r * 0.03 * k, r * 0.065 * k, false);
        }
        break;
      case 'dentucos':
        for (const s of [1, -1]) {
          const g = new THREE.BoxGeometry(r * 0.065 * k, r * 0.085 * k, r * 0.03);
          g.translate(s * r * 0.037 * k, -r * 0.035 * k, z + r * 0.01);
          parts.push(g);
        }
        break;
      default:
        return null;
    }
    const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
    for (const g of parts) g.dispose();
    return merged;
  }

  /** Aplica a expressão (já misturada), a piscada e o olhar. */
  pose(f: Face, blink: number, gazeYaw: number, gazePitch: number, saccX: number, saccY: number): void {
    const fg = this.gene;
    const lid = clamp(Math.max(f.lid + fg.lids.upper * (1 - f.lid), blink), 0, 1);
    const lower = clamp(f.lower + fg.lids.lower, 0, 1);
    const browAngle = fg.brows.angle;
    for (const eye of this.eyes) {
      eye.ball.rotation.set(clamp(-gazePitch * 0.8, -0.3, 0.3) + saccY, clamp(gazeYaw * 0.8, -0.4, 0.4) + saccX, 0);
      eye.upper.rotation.set(-0.75 + lid * 2.2, 0, -eye.side * f.tilt * 0.6);
      eye.lower.rotation.set(0.85 - lower * 0.75 - (lid > 0.95 ? 0.2 : 0), 0, 0);
      if (eye.brow) {
        eye.brow.position.y = eye.browBase + f.browY * this.r;
        eye.brow.rotation.z = (eye.side || 1) * (f.brow + browAngle) * (eye.side === 0 ? 0.3 : 1);
      }
    }
    const m = this.mouth;
    if (m) {
      const open = clamp(f.open, 0, 1);
      const fr = this.r;
      m.inner.scale.set((1.5 + open * 0.3) * fg.mouth.width, 0.1 + open * 1.0, 0.6);
      m.inner.position.y = -open * fr * 0.08;
      m.tongue.visible = open > 0.2;
      m.tongue.position.set(0, -open * fr * 0.12, fr * 0.02);
      m.tongue.scale.set(1.1 * fg.mouth.width, 0.25 + open * 0.3, 1);
      if (m.teeth) {
        m.teeth.visible = open > 0.15;
        m.teeth.scale.set(1.1 * fg.mouth.width, 0.35, 0.6);
      }
      const curve = f.curve + fg.mouth.curve;
      const pick = curve > 0.33 ? 0 : curve < -0.33 ? 2 : 1;
      m.lines.forEach((l, i) => (l.visible = i === pick));
    }
  }

  /** Olhos montados (para os testes e a depuração). */
  get eyeCount(): number {
    return this.eyes.length;
  }

  /** Quanto cada pálpebra de cima está fechada agora (0 aberta, 1 fechada), pela rotação aplicada. */
  lidClosure(): number[] {
    return this.eyes.map((e) => clamp((e.upper.rotation.x + 0.75) / 2.2, 0, 1));
  }

  dispose(): void {
    for (const o of this.objs) o.removeFromParent();
    for (const m of this.mats) m.dispose();
    for (const g of this.geos) g.dispose();
    this.mats.length = 0;
    this.geos.length = 0;
    soltarOlho(this.olho);
    this.olho = null;
  }
}
