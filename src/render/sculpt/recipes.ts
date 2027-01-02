/**
 * Sculpt recipes (phase 16): a genome becomes a skeleton, soft primitives and
 * tubes, following the art bible (docs/arte.md). Pure code: no three.
 * Axes: y up, +z forward (the face), x to the monster's left. Metres.
 */
import { EXCLUSIVE_PARTS, renderPart, type Genome, type PartGene, type PartSlot } from '../../data/body';
import { ELEMENTS } from '../../data/elements';
import { postureOf } from '../../systems/body';
import { faceGenomeOf, type FaceGenome } from './faceGenome';
import { HEAD_SCALE, eyePlaces, type FaceAnchors } from './faceLayout';
import { REGION, fieldAt, hexLinear, type Prim, type RegionColors, type RegionId, type TubeSpec, type V3 } from './field';

export type BoneRole =
  'root' | 'hips' | 'chest' | 'neck' | 'head' | 'jaw' | 'armU' | 'armL' | 'hand' | 'legU' | 'legL' | 'foot' | 'tail' | 'ear' | 'wing' | 'spine';

export interface BoneSpec {
  role: BoneRole;
  /** -1 right, 1 left, 0 centre. */
  side: number;
  parent: number;
  /** Bind position in model space. */
  pos: V3;
  /** Order along a chain (tail, spine), from the body outwards. */
  chain?: number;
}

export interface EyeSpec {
  bone: number;
  pos: V3;
  r: number;
  side: number;
  /** Proporção do globo (largura, altura), inclinação e se tem sobrancelha (rosto único). */
  sx?: number;
  sy?: number;
  tilt?: number;
  brow?: boolean;
}

export interface SculptSpec {
  bones: BoneSpec[];
  prims: Prim[];
  tubes: TubeSpec[];
  eyes: EyeSpec[];
  colors: RegionColors;
  /** Height the feet rest at (0) and how far it floats (cloud). */
  hover: number;
  pattern: PatternId;
  /** Where the face rig goes: head bone, its centre, head radius, jaw bone, beak or not. */
  face: { head: number; c: V3; r: number; jaw: number; beak: boolean; mouthY: number; mouthZ: number; anchors?: FaceAnchors; gene?: FaceGenome };
  /** Sizes for fitting equipment and the animation. */
  dims: { headR: number; torsoR: number; upright: boolean; armR: number; legR: number };
}

export type PatternId = 'nenhum' | 'listras' | 'manchas' | 'escamas' | 'pintas';

/** Pattern per base (art bible: each body family reads differently at a glance). */
export const PATTERN_OF: Record<Genome['base'], PatternId> = { bipede: 'pintas', quadrupede: 'listras', cauda: 'escamas', nuvem: 'nenhum', lesma: 'manchas' };

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const lerp3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

export const hexMix = (a: number, b: number, t: number): number => {
  const ch = (s: number) => Math.round(mix((a >> s) & 255, (b >> s) & 255, t));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const elementHex = (g: PartGene, base: number) => (g.element ? hexMix(base, parseInt(ELEMENTS[g.element].color.slice(1), 16), 0.55) : base);
/** Cor de uma parte: a tinta do editor de aparência (fase 36), se houver; senão o detalhe com o elemento da parte. */
const partHex = (g: Genome, slot: PartSlot, gene: PartGene) => g.tint?.[slot] ?? elementHex(gene, g.palette.accent);
export const tierScale = (g: PartGene) => (1 + (Math.min(4, Math.max(1, g.tier)) - 1) * 0.14) * (EXCLUSIVE_PARTS.includes(g.id) ? 1.3 : 1);

export class Builder {
  bones: BoneSpec[] = [];
  prims: Prim[] = [];
  tubes: TubeSpec[] = [];
  eyes: EyeSpec[] = [];
  constructor(readonly colors: RegionColors) {}
  bone(role: BoneRole, parent: number, pos: V3, side = 0, chain?: number): number {
    this.bones.push({ role, side, parent, pos, chain });
    return this.bones.length - 1;
  }
  ball(bone: number, a: V3, r: number, region: RegionId = REGION.body, k = 0.08, scale?: V3, pattern?: number): void {
    this.prims.push({ a, r, k, bone, region, scale, pattern });
  }
  limb(bone: number, a: V3, b: V3, r: number, r2: number, region: RegionId = REGION.body, k = 0.07, pattern?: number): void {
    this.prims.push({ a, b, r, r2, k, bone, region, pattern });
  }
  carve(bone: number, a: V3, r: number, k = 0.03, b?: V3): void {
    this.prims.push({ a, b, r, k, bone, region: REGION.body, carve: true });
  }
  tube(bone: number, pts: V3[], radii: number[], color: V3, opts: { sides?: number; glow?: number; round?: boolean } = {}): void {
    this.tubes.push({ pts, radii, color, bone, ...opts });
  }
}

/** Builds the full spec for a genome. */
/** `faceGene` troca o rosto do genoma (o pipeline de arte usa um rosto neutro para modelar o corpo). */
export function recipe(g: Genome, faceGene?: FaceGenome): SculptSpec {
  const P = postureOf(g.stage);
  const pal = g.palette;
  const shape = g.shape ?? { head: 1, limbs: 1, tail: 1 };
  const colors: RegionColors = [];
  colors[REGION.body] = hexLinear(pal.body);
  colors[REGION.belly] = hexLinear(pal.belly);
  colors[REGION.accent] = hexLinear(pal.accent);
  colors[REGION.dark] = hexLinear(hexMix(pal.accent, 0x1a1420, 0.62));
  colors[REGION.core] = hexLinear(pal.core);
  colors[REGION.light] = hexLinear(0xf7f2e6);
  colors[REGION.mouth] = hexLinear(0x3a1622);
  const B = new Builder(colors);
  const torsoR = 0.36 * g.bulk + 0.04 * P;
  const headR = (0.4 - 0.1 * P) * shape.head;
  const root = B.bone('root', -1, [0, 0, 0]);
  let hover = 0;

  // Skeleton + body per base. Each case leaves: chest bone, shoulder points, head base point.
  let chest: number;
  let hips: number;
  let shoulderY: number;
  let shoulderZ = 0.02;
  let shoulderX = torsoR * 0.92;
  let neckBase: V3;
  let headPos: V3;
  let tailBase: V3;
  let tailDir: V3 = [0, -0.35, -1];
  let armsOn = true;
  const upright = g.base !== 'quadrupede';

  switch (g.base) {
    case 'bipede': {
      const legLen = (0.32 + 0.5 * P) * shape.limbs;
      const hipY = legLen * 0.92 + 0.06;
      const torsoLen = 0.1 + 0.42 * P;
      hips = B.bone('hips', root, [0, hipY, 0]);
      chest = B.bone('chest', hips, [0, hipY + torsoLen * 0.7 + torsoR * 0.3, 0.01]);
      // Pear-shaped trunk in two halves (one per bone) so the waist can bend.
      const y0 = hipY + torsoR * 0.3;
      const y1 = hipY + torsoLen + torsoR * 0.5;
      const ym = mix(y0, y1, 0.45);
      B.ball(hips, [0, y0, -0.01], torsoR * 1.02, REGION.body, 0.06, [1.04, 0.92, 0.94]);
      B.limb(hips, [0, y0, -0.01], [0, ym, 0], torsoR * 1.0, torsoR * 0.94, REGION.body, 0.12);
      B.limb(chest, [0, ym, 0], [0, y1, 0.02], torsoR * 0.94, torsoR * 0.8, REGION.body, 0.12);
      B.ball(chest, [0, hipY + torsoLen * 0.55 + torsoR * 0.42, torsoR * 0.36], torsoR * 0.74, REGION.belly, 0.06, [0.86, 1.08 + P * 0.25, 0.62]);
      shoulderY = hipY + torsoLen + torsoR * 0.78;
      neckBase = [0, hipY + torsoLen + torsoR * 1.25, 0.02];
      headPos = [0, neckBase[1] + headR * 0.72 + 0.04 * P, 0.06];
      tailBase = [0, hipY + torsoR * 0.1, -torsoR * 0.75];
      legs(B, hips, [[1], [-1]], hipY, legLen, torsoR * 0.68, 0, true, P, g);
      break;
    }
    case 'quadrupede': {
      const legLen = (0.34 + 0.36 * P) * shape.limbs;
      const half = 0.28 + 0.3 * P;
      const y = legLen * 0.92 + 0.08;
      hips = B.bone('hips', root, [0, y, -half]);
      chest = B.bone('chest', hips, [0, y + 0.02, half]);
      B.ball(hips, [0, y + 0.02, -half * 0.75], torsoR * 0.95, REGION.body, 0.12, [1.0, 0.92, 1.05]);
      B.ball(chest, [0, y + 0.06, half * 0.7], torsoR * 1.02, REGION.body, 0.2, [1.04, 1.0, 1.0]);
      B.limb(chest, [0, y + 0.02, -half * 0.5], [0, y + 0.05, half * 0.5], torsoR * 0.86, torsoR * 0.92, REGION.body, 0.14);
      B.limb(chest, [0, y - torsoR * 0.42, -half * 0.55], [0, y - torsoR * 0.36, half * 0.75], torsoR * 0.58, torsoR * 0.62, REGION.belly, 0.05, 0);
      shoulderY = y;
      shoulderX = torsoR * 0.6;
      armsOn = false;
      neckBase = [0, y + torsoR * 0.55, half + torsoR * 0.55];
      headPos = [0, neckBase[1] + headR * 0.55 + 0.1 * P + 0.06, neckBase[2] + headR * 0.55];
      tailBase = [0, y + torsoR * 0.3, -half - torsoR * 0.75];
      tailDir = [0, 0.1, -1];
      legs(
        B,
        chest,
        [
          [1, half * 0.85],
          [-1, half * 0.85],
        ],
        y,
        legLen,
        torsoR * 0.62,
        0,
        false,
        P,
        g,
        true,
      );
      legs(
        B,
        hips,
        [
          [1, -half * 0.85],
          [-1, -half * 0.85],
        ],
        y,
        legLen,
        torsoR * 0.62,
        0,
        false,
        P,
        g,
        false,
      );
      break;
    }
    case 'cauda': {
      // Serpent: an S-curve on the ground that rises into the torso.
      const y = 0.3 + 0.42 * P;
      hips = B.bone('hips', root, [0, torsoR * 0.55, -0.1]);
      const segs = 6;
      let prev = hips;
      let last: V3 = [0, torsoR * 0.55, -0.1];
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const p: V3 = [Math.sin(t * Math.PI * 1.6) * 0.32 * (1 - t * 0.3), torsoR * 0.5 * (1 - t * 0.55), -0.1 - t * (0.9 + 0.5 * P) * shape.tail];
        const b = B.bone('tail', prev, p, 0, i);
        B.limb(b, last, p, torsoR * mix(0.8, 0.22, t - 1 / segs), torsoR * mix(0.8, 0.22, t), REGION.body, 0.1);
        B.limb(
          b,
          add(last, [0, -torsoR * 0.32, 0.02]),
          add(p, [0, -torsoR * 0.3, 0.02]),
          torsoR * mix(0.5, 0.12, t - 1 / segs),
          torsoR * mix(0.5, 0.12, t),
          REGION.belly,
          0.03,
          0,
        );
        prev = b;
        last = p;
      }
      tailBase = last;
      chest = B.bone('chest', hips, [0, y + torsoR * 0.4, 0.06]);
      B.limb(hips, [0, torsoR * 0.55, -0.1], [0, y, 0.04], torsoR * 0.85, torsoR * 0.8, REGION.body, 0.12);
      B.ball(chest, [0, y + torsoR * 0.45, 0.06], torsoR * 0.85, REGION.body, 0.14, [1, 1.05, 0.9]);
      B.limb(chest, [0, torsoR * 0.4, torsoR * 0.42], [0, y + torsoR * 0.5, torsoR * 0.5], torsoR * 0.48, torsoR * 0.5, REGION.belly, 0.04, 0);
      shoulderY = y + torsoR * 0.8;
      neckBase = [0, y + torsoR * 1.15, 0.06];
      headPos = [0, neckBase[1] + headR * 0.75, 0.12];
      break;
    }
    case 'nuvem': {
      // Cloud: puffs around a core, floating.
      const y = 0.5 + 0.35 * P;
      hover = 0.22;
      hips = B.bone('hips', root, [0, y, 0]);
      chest = B.bone('chest', hips, [0, y + torsoR * 0.5, 0]);
      B.ball(hips, [0, y, 0], torsoR * 0.95, REGION.body, 0.18, [1.05, 0.9, 1]);
      const puffs = 9;
      for (let i = 0; i < puffs; i++) {
        const a = (i / puffs) * Math.PI * 2;
        const ring = i % 2 ? 0.85 : 1.05;
        B.ball(
          i < 5 ? hips : chest,
          [Math.cos(a) * torsoR * ring, y + Math.sin(i * 2.3) * torsoR * 0.35, Math.sin(a) * torsoR * ring * 0.9],
          torsoR * (0.48 + (i % 3) * 0.07),
          REGION.body,
          0.1,
        );
      }
      B.ball(hips, [0, y - torsoR * 0.55, 0.05], torsoR * 0.55, REGION.belly, 0.2, [1.3, 0.6, 1.2], 0);
      B.ball(chest, [0, y + torsoR * 0.1, torsoR * 0.72], torsoR * 0.24, REGION.core, 0.1);
      shoulderY = y + torsoR * 0.35;
      neckBase = [0, y + torsoR * 0.75, 0];
      headPos = [0, neckBase[1] + headR * 0.7, 0.04];
      tailBase = [0, y - torsoR * 0.1, -torsoR * 0.8];
      tailDir = [0, -0.6, -1];
      break;
    }
    case 'lesma':
    default: {
      // Slug: a long soft foot with the torso rising at the front.
      const y = 0.24 + 0.4 * P;
      hips = B.bone('hips', root, [0, torsoR * 0.35, -0.12]);
      chest = B.bone('chest', hips, [0, y + torsoR * 0.3, 0.12]);
      B.limb(hips, [0, torsoR * 0.32, -0.75 - 0.3 * P], [0, torsoR * 0.38, 0.2], torsoR * 0.35, torsoR * 0.62, REGION.body, 0.12);
      B.limb(hips, [0, torsoR * 0.12, -0.7 - 0.3 * P], [0, torsoR * 0.14, 0.25], torsoR * 0.36, torsoR * 0.55, REGION.belly, 0.04, 0);
      B.limb(chest, [0, torsoR * 0.5, 0.12], [0, y + torsoR * 0.35, 0.12], torsoR * 0.8, torsoR * 0.78, REGION.body, 0.14);
      B.ball(chest, [0, y + torsoR * 0.4, 0.3], torsoR * 0.55, REGION.belly, 0.05, [1, 1.3, 0.55], 0);
      for (const s of [1, -1]) B.ball(hips, [s * torsoR * 0.42, torsoR * 0.5, -0.35], torsoR * 0.22, REGION.accent, 0.08, [1, 0.6, 1.6]);
      shoulderY = y + torsoR * 0.75;
      neckBase = [0, y + torsoR * 1.05, 0.14];
      headPos = [0, neckBase[1] + headR * 0.72, 0.2];
      tailBase = [0, torsoR * 0.35, -0.85 - 0.3 * P];
      tailDir = [0, 0, -1];
      break;
    }
  }

  // Neck and head.
  const neck = B.bone('neck', chest, neckBase);
  const head = B.bone('head', neck, headPos);
  B.limb(neck, neckBase, lerp3(neckBase, headPos, 0.7), torsoR * (upright ? 0.5 : 0.56), headR * 0.56, REGION.body, 0.14);
  B.ball(neck, neckBase, torsoR * (upright ? 0.56 : 0.6), REGION.body, 0.18);
  const fg = faceGene ?? faceGenomeOf(g);
  const anchors = buildHead(B, g, head, headPos, headR, P, fg);

  // Arms (upright bodies), tail, back.
  if (armsOn) buildArms(B, g, chest, shoulderX, shoulderY, shoulderZ, torsoR, P);
  if (g.base !== 'cauda') buildTail(B, g, hips, tailBase, tailDir, torsoR, shape.tail, P);
  else tailTip(B, g, B.bones.length - 1, tailBase, [0, 0, -1], torsoR * 0.22, P);
  buildBack(B, g, chest, hips, torsoR, upright, neckBase, tailBase);

  const jaw = B.bones.findIndex((b) => b.role === 'jaw');
  const snout = renderPart(g.parts.cabeca.id);
  // A boca fica logo à frente da pele de verdade (a união suave pode empurrar o rosto para fora).
  const mouthY = anchors.mouthY;
  const skinZ = frontSkin(B.prims, headPos[0], headPos[1] + mouthY * headR, headPos[2], headR);
  const face = { head, c: headPos, r: headR, jaw, beak: snout === 'bico', mouthY, mouthZ: skinZ / headR + 0.03, anchors, gene: fg };
  const legR = g.base === 'bipede' || g.base === 'quadrupede' ? (0.1 + 0.035 * P) * Math.max(0.85, g.bulk) : 0;
  const dims = { headR, torsoR, upright, armR: torsoR * 0.26, legR };
  return { bones: B.bones, prims: B.prims, tubes: B.tubes, eyes: B.eyes, colors, hover, pattern: PATTERN_OF[g.base], face, dims };
}

/** Distância da pele à frente do centro (em metros), numa altura dada: bisseção no campo. */
export function frontSkin(prims: Prim[], x: number, y: number, z0: number, r: number): number {
  let lo = 0;
  let hi = 2 * r;
  if (fieldAt(prims, x, y, z0 + hi) <= 0) return hi;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (fieldAt(prims, x, y, z0 + mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ---------- legs ----------

/** Legs with thigh, shin, foot and toes. `spec` = [side, z]. */
function legs(
  B: Builder,
  parent: number,
  spec: number[][],
  hipY: number,
  len: number,
  spread: number,
  _z: number,
  kneeForward: boolean,
  P: number,
  g: Genome,
  front = true,
): void {
  const r = (0.1 + 0.035 * P) * Math.max(0.85, g.bulk);
  const clawy = ['garras', 'laminas'].includes(renderPart(g.parts.bracos.id));
  for (const [side, z = 0] of spec) {
    const hip: V3 = [side * spread, hipY, z];
    const knee: V3 = [side * spread * 1.05, hipY - len * 0.5, z + (kneeForward ? 0.07 : front ? -0.05 : 0.06)];
    const ankle: V3 = [side * spread * 1.08, r * 0.95, z - (kneeForward ? 0.03 : 0)];
    const u = B.bone('legU', parent, hip, side);
    const l = B.bone('legL', u, knee, side);
    const f = B.bone('foot', l, ankle, side);
    B.limb(u, add(hip, [0, 0.04, 0]), knee, r * 1.32, r * 0.98, REGION.body, 0.1);
    // Joelho com volume e panturrilha: a perna dobra em dois pontos, não vira um cano.
    B.ball(u, knee, r * 1.02, REGION.body, 0.16);
    B.limb(l, knee, ankle, r * 0.98, r * 0.78, REGION.body, 0.1);
    B.ball(l, lerp3(knee, ankle, 0.38), r * 1.12, REGION.body, 0.14, [1, 1, 0.92]);
    const toe: V3 = add(ankle, [0, -r * 0.45, r * 1.25]);
    B.limb(f, add(ankle, [0, -r * 0.3, -r * 0.4]), toe, r * 0.72, r * 0.62, REGION.body, 0.06);
    // Sola do pé: um elipsoide achatado, mais largo que o tornozelo.
    B.ball(f, add(ankle, [0, -r * 0.5, r * 0.42]), r * 0.82, REGION.body, 0.06, [0.9, 0.5, 1.25]);
    // Toes with claws.
    for (const t of [-1, 0, 1]) {
      const base: V3 = add(toe, [t * r * 0.48, -r * 0.18, r * 0.25]);
      const tip: V3 = add(base, [t * r * 0.15, -r * 0.2, r * (clawy ? 0.75 : 0.42)]);
      B.limb(f, add(base, [0, 0.01, -r * 0.3]), base, r * 0.3, r * 0.26, REGION.body, 0.04);
      B.tube(f, [base, lerp3(base, tip, 0.5), tip], [r * 0.2, r * 0.14, clawy ? 0.002 : r * 0.07], B.colors[REGION.dark], { sides: 10, round: !clawy });
    }
  }
}

// ---------- head ----------

function buildHead(B: Builder, g: Genome, bone: number, c: V3, r: number, P: number, fg: FaceGenome): FaceAnchors {
  const headGene = g.parts.cabeca;
  const ts = tierScale(headGene);
  const at = (x: number, y: number, z: number): V3 => [c[0] + x * r, c[1] + y * r, c[2] + z * r];
  B.ball(bone, c, r, REGION.body, 0.12, HEAD_SCALE);
  B.ball(bone, at(0, -0.42, 0.55), r * 0.5, REGION.belly, 0.12, [1.1, 0.6, 0.75], 0);
  const jaw = B.bone('jaw', bone, at(0, -0.35, 0.2));
  const snout = renderPart(headGene.id);
  // Olhos grandes no filhote, mais estreitos no adulto; forma, número e lugar vêm do rosto.
  const anchors = faceShapes(B, bone, at, r, fg, 0.35 - 0.08 * P, snout === 'focinho' ? -0.66 : -0.42, snout === 'focinho');
  switch (snout) {
    case 'focinho': {
      const len = 0.9 + 0.22 * fg.nose.size + 0.15 * (ts - 1);
      B.limb(bone, at(0, -0.18, 0.55), at(0, -0.25, len), r * 0.42, r * 0.34, REGION.belly, 0.12, 0);
      anchors.noseTip = [0, -0.12];
      anchors.muzzle = [0.2, -0.3];
      break;
    }
    case 'bico': {
      const accent = hexLinear(partHex(g, 'cabeca', headGene));
      const L = 0.8 + 0.3 * fg.nose.size;
      const hook = (fg.eyes.tilt + 0.3) * 0.3;
      B.tube(
        bone,
        [at(0, -0.16, 0.72), at(0, -0.24 + hook * 0.2, 0.72 + 0.33 * L), at(0, -0.36 - hook, 0.72 + 0.46 * L + 0.3 * (ts - 1))],
        [r * 0.32, r * 0.2, 0.004],
        accent,
        {
          sides: 10,
        },
      );
      B.tube(jaw, [at(0, -0.34, 0.74), at(0, -0.4, 0.74 + 0.24 * L)], [r * 0.24, 0.004], accent, { sides: 10 });
      anchors.noseTip = null;
      break;
    }
    case 'mandibula': {
      B.limb(jaw, at(-0.48, -0.6, 0.35), at(0.48, -0.6, 0.35), r * 0.24 * ts, r * 0.24 * ts, REGION.body, 0.14);
      break;
    }
    case 'elmo': {
      const accent = hexLinear(partHex(g, 'cabeca', headGene));
      B.tube(bone, [at(-0.85 * ts, 0.42, 0.2), at(0, 0.7, 0.55), at(0.85 * ts, 0.42, 0.2)], [r * 0.16, r * 0.24, r * 0.16], accent, { sides: 10, round: true });
      B.ball(bone, at(0, 0.62, 0.1), r * 0.74, REGION.accent, 0.08, [1.12, 0.5, 1.05], 0);
      break;
    }
    default:
      break;
  }
  horns(B, g, bone, at, r, P);
  ears(B, g, bone, at, r);
  return anchors;
}

/**
 * Formas do rosto que mudam o contorno (bochechas, órbitas, nariz chato, tromba, focinho curto) e os olhos.
 * Compartilhado por monstros e moradores. Devolve onde ficam a boca, a ponta do nariz e o focinho (para a malha de detalhes).
 */
export function faceShapes(
  B: Builder,
  bone: number,
  at: (x: number, y: number, z: number) => V3,
  r: number,
  fg: FaceGenome,
  eyeBase: number,
  mouthY: number,
  ownSnout = false,
): FaceAnchors {
  for (const s of [1, -1]) B.ball(bone, at(s * 0.5, -0.3, 0.38), r * 0.42 * fg.cheeks, REGION.body, 0.28);
  for (const e of eyePlaces(fg, eyeBase)) {
    const pos = at(e.x, e.y, e.z);
    const er = e.r * r;
    // Órbita: um corte raso, para o olho sentar no rosto sem virar uma cratera.
    B.carve(bone, add(pos, [0, 0, er * 0.3]), er * Math.max(e.sx, e.sy) * 1.0, 0.04);
    B.eyes.push({ bone, pos, r: er, side: e.side, sx: e.sx, sy: e.sy, tilt: e.tilt, brow: e.brow });
  }
  const n = fg.nose;
  const anchors: FaceAnchors = { mouthY, noseTip: [0, mouthY + 0.3], muzzle: [0.3, mouthY + 0.12] };
  switch (n.style) {
    case 'focinho':
      if (ownSnout) break;
      B.limb(bone, at(0, -0.2, 0.55), at(0, -0.24, 0.9 + 0.12 * n.size), r * 0.36, r * 0.28, REGION.belly, 0.12, 0);
      anchors.noseTip = [0, -0.14];
      anchors.muzzle = [0.2, -0.3];
      anchors.mouthY = Math.min(mouthY, -0.5);
      break;
    case 'tromba':
      B.limb(bone, at(0, -0.05, 0.78), at(0, -0.2, 1.02 + 0.1 * n.size), r * 0.21 * n.size, r * 0.17 * n.size, REGION.body, 0.1);
      B.limb(bone, at(0, -0.2, 1.02 + 0.1 * n.size), at(0, -0.36, 1.14 + 0.12 * n.size), r * 0.17 * n.size, r * 0.14 * n.size, REGION.body, 0.05);
      anchors.noseTip = [0, -0.4];
      anchors.muzzle = [0.28, -0.32];
      anchors.mouthY = Math.min(mouthY, -0.6);
      break;
    case 'chato':
      // A pele em volta do nariz chato sobe um pouco; o disco do nariz é da malha de detalhes.
      B.ball(bone, at(0, -0.14, 0.82), r * 0.24 * n.size, REGION.belly, 0.1, [1.3, 0.95, 0.7], 0);
      anchors.noseTip = [0, -0.14];
      anchors.mouthY = Math.min(mouthY, -0.5);
      break;
    case 'nenhum':
      anchors.noseTip = null;
      break;
    default:
      break;
  }
  return anchors;
}

function horns(B: Builder, g: Genome, bone: number, at: (x: number, y: number, z: number) => V3, r: number, P: number): void {
  const gene = g.parts.chifres;
  const s = tierScale(gene);
  const col = hexLinear(partHex(g, 'chifres', gene));
  const tip = B.colors[REGION.dark];
  switch (renderPart(gene.id)) {
    case 'chifres':
      for (const k of [1, -1]) {
        const p0 = at(k * 0.45, 0.72, 0.05);
        const pts: V3[] = [p0, at(k * 0.62, 1.05 * s, -0.05), at(k * 0.72, 1.3 * s, -0.3), at(k * 0.66, 1.42 * s, -0.55 * s)];
        B.tube(bone, pts, [r * 0.17, r * 0.13, r * 0.08, 0.003], col, { sides: 10 });
        B.tube(bone, [pts[2], pts[3]], [r * 0.085, 0.002], tip, { sides: 10 });
      }
      break;
    case 'antenas':
      for (const k of [1, -1]) {
        const top = at(k * 0.6, 1.55 * s, 0.25);
        B.tube(bone, [at(k * 0.3, 0.82, 0.1), at(k * 0.45, 1.25 * s, 0.05), top], [r * 0.05, r * 0.035, r * 0.03], col, { sides: 10 });
        B.ball(bone, top, r * 0.16 * s, REGION.core, 0.02);
      }
      break;
    case 'crista':
      for (let i = 0; i < 4; i++) B.ball(bone, at(0, 0.9 - i * 0.12, 0.35 - i * 0.38), r * (0.34 - i * 0.04) * s, REGION.accent, 0.08, [0.22, 1, 0.8], 0);
      break;
    case 'coroa':
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 5;
        const b = at(Math.sin(a) * 0.55, 0.78, Math.cos(a) * 0.45);
        B.tube(bone, [b, add(b, [0, r * 0.5 * s, 0])], [r * 0.1, 0.003], B.colors[REGION.core], { sides: 10, glow: 1 });
      }
      B.limb(bone, at(0, 0.8, 0), at(0, 0.84, 0), r * 0.6, r * 0.58, REGION.accent, 0.06, 0);
      break;
    case 'galhada':
      for (const k of [1, -1]) {
        const a = at(k * 0.45, 0.75, -0.05);
        const m = at(k * 0.95, 1.35 * s, -0.15);
        const t = at(k * 1.25, 1.9 * s, -0.25);
        B.tube(bone, [a, lerp3(a, m, 0.5), m, t], [r * 0.1, r * 0.085, r * 0.07, r * 0.02], col, { sides: 10, round: true });
        for (const [f, dx, dy] of [
          [0.55, 0.25, 0.4],
          [0.8, -0.2, 0.5],
        ]) {
          const b = lerp3(m, t, f - 0.5);
          B.tube(bone, [b, add(b, [k * dx * r, dy * r * s, 0.05])], [r * 0.055, r * 0.015], col, { sides: 10, round: true });
        }
      }
      break;
    default:
      break;
  }
  void P;
}

function ears(B: Builder, g: Genome, headBone: number, at: (x: number, y: number, z: number) => V3, r: number): void {
  const gene = g.parts.orelhas;
  const s = tierScale(gene);
  for (const k of [1, -1]) {
    const base = gene.id === 'barbatana' ? at(k * 0.9, 0.05, -0.1) : gene.id === 'asinha' ? at(k * 0.85, 0.4, -0.15) : at(k * 0.6, 0.72, -0.05);
    const ear = B.bone('ear', headBone, base, k);
    if (gene.id === 'barbatana') {
      B.ball(ear, at(k * 1.25 * s, 0.1, -0.2), r * 0.42 * s, REGION.accent, 0.1, [0.9, 0.7, 0.18], 0);
    } else if (gene.id === 'asinha') {
      B.ball(ear, at(k * 1.2 * s, 0.75, -0.3), r * 0.45 * s, REGION.accent, 0.1, [0.95, 0.55, 0.15], 0);
    } else {
      const tip = at(k * 0.95 * s, 1.35 * s, -0.12);
      B.limb(ear, base, tip, r * 0.26, r * 0.05, REGION.body, 0.08);
      B.limb(ear, add(lerp3(base, tip, 0.12), [0, 0, r * 0.12]), add(lerp3(base, tip, 0.8), [0, 0, r * 0.06]), r * 0.15, r * 0.03, REGION.belly, 0.02, 0);
    }
  }
}

// ---------- arms ----------

function buildArms(B: Builder, g: Genome, chest: number, sx: number, sy: number, sz: number, torsoR: number, P: number): void {
  const style = renderPart(g.parts.bracos.id);
  const shape = g.shape ?? { head: 1, limbs: 1, tail: 1 };
  const len = (0.24 + 0.3 * P) * shape.limbs;
  const r = torsoR * 0.3 * (style === 'punhos' ? 1.25 : 1);
  const accent = hexLinear(partHex(g, 'bracos', g.parts.bracos));
  for (const side of [1, -1]) {
    const sh: V3 = [side * sx, sy, sz];
    const el: V3 = add(sh, [side * len * 0.28, -len * 0.48, -0.02]);
    const wr: V3 = add(el, [side * len * 0.06, -len * 0.42, len * 0.2]);
    const u = B.bone('armU', chest, sh, side);
    if (style === 'semBraco') {
      // No arms yet: small round nubs that wiggle.
      B.limb(u, sh, add(sh, [side * r * 1.4, -r * 1.6, r * 0.5]), r * 1.05, r * 0.85, REGION.body, 0.06);
      continue;
    }
    const l = B.bone('armL', u, el, side);
    const h = B.bone('hand', l, wr, side);
    if (style === 'tentaculos') {
      const pts: V3[] = [sh, el, wr, add(wr, [side * 0.05, -len * 0.3, len * 0.1])];
      B.limb(u, sh, el, r * 1.05, r * 0.85, REGION.body, 0.08);
      B.limb(l, el, wr, r * 0.85, r * 0.6, REGION.body, 0.05);
      B.limb(h, wr, pts[3], r * 0.6, r * 0.25, REGION.body, 0.04);
      for (let i = 0; i < 4; i++) B.ball(i < 2 ? l : h, add(lerp3(el, pts[3], 0.2 + i * 0.25), [0, 0, r * 0.55]), r * 0.18, REGION.belly, 0.02, undefined, 0);
      continue;
    }
    B.ball(u, sh, r * 1.35, REGION.body, 0.2);
    B.limb(u, sh, el, r * 1.15, r * 0.9, REGION.body, 0.12);
    B.ball(u, el, r * 0.98, REGION.body, 0.16);
    B.limb(l, el, wr, r * 0.95, r * 0.78, REGION.body, 0.1);
    if (style === 'laminas')
      B.tube(
        l,
        [add(el, [side * r * 0.7, 0, -r * 0.3]), add(wr, [side * r * 0.9, -len * 0.1, len * 0.15]), add(wr, [side * r * 0.6, -len * 0.45, len * 0.35])],
        [r * 0.32, r * 0.22, 0.003],
        accent,
        { sides: 4 },
      );
    // Hand: palm + three fingers + thumb (claws or rounded tips).
    const palm: V3 = add(wr, [side * r * 0.1, -r * 0.55, r * 0.15]);
    B.ball(h, palm, r * 0.85, REGION.body, 0.05, [0.95, 0.85, 0.8]);
    const fr = r * (style === 'punhos' ? 0.36 : 0.26);
    const fl = r * (style === 'patinhas' ? 0.55 : style === 'garras' ? 0.9 : 0.75);
    const clawed = style === 'garras';
    const fingers = style === 'patinhas' ? [-0.5, 0.5] : [-0.6, 0, 0.6];
    for (const f of fingers) {
      const b: V3 = add(palm, [side * f * r * 0.45 - side * r * 0.05, -r * 0.55, r * (0.25 + f * 0.05)]);
      const m: V3 = add(b, [side * f * r * 0.12, -fl * 0.55, fl * 0.25]);
      const t: V3 = add(m, [side * f * r * 0.06, -fl * 0.4, fl * 0.32]);
      B.limb(h, b, m, fr, fr * 0.9, REGION.body, 0.03);
      B.limb(h, m, t, fr * 0.9, fr * 0.8, REGION.body, 0.02);
      if (clawed)
        B.tube(h, [t, add(t, [0, -fl * 0.25, fl * 0.3]), add(t, [0, -fl * 0.6, fl * 0.35])], [fr * 0.75, fr * 0.45, 0.002], B.colors[REGION.dark], {
          sides: 10,
        });
      else
        B.tube(h, [add(t, [0, fr * 0.2, -fr * 0.15]), add(t, [0, -fr * 0.25, fr * 0.2])], [fr * 0.55, fr * 0.5], B.colors[REGION.dark], {
          sides: 10,
          round: true,
        });
    }
    const th: V3 = add(palm, [-side * r * 0.65, -r * 0.1, r * 0.55]);
    B.limb(h, add(palm, [-side * r * 0.3, 0, r * 0.2]), th, fr * 0.95, fr * 0.8, REGION.body, 0.03);
    if (style === 'punhos') B.ball(h, palm, r * 0.95, REGION.accent, 0.05, [1.1, 0.7, 1.05], 0);
  }
}

// ---------- tail ----------

function buildTail(B: Builder, g: Genome, hips: number, base: V3, dir: V3, torsoR: number, tailScale: number, P: number): void {
  const style = renderPart(g.parts.cauda.id);
  const len = (style === 'curta' ? 0.35 : 0.75 + 0.35 * P) * tailScale;
  const segs = 4;
  let prev = hips;
  let last = base;
  const r0 = torsoR * (style === 'curta' ? 0.45 : 0.42);
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const p: V3 = add(base, add(scl(dir, len * t), [0, -Math.sin(t * Math.PI) * 0.05 + t * t * 0.12, 0]));
    const b = B.bone('tail', prev, last, 0, i);
    B.limb(b, last, p, r0 * mix(1, 0.3, t - 1 / segs), r0 * mix(1, 0.3, t), REGION.body, 0.07);
    prev = b;
    last = p;
  }
  const tipBone = B.bone('tail', prev, last, 0, segs + 1);
  tailTip(B, g, tipBone, last, dir, r0 * 0.3, P);
}

function tailTip(B: Builder, g: Genome, bone: number, p: V3, dir: V3, r: number, P: number): void {
  const style = renderPart(g.parts.cauda.id);
  const s = tierScale(g.parts.cauda);
  const col = hexLinear(partHex(g, 'cauda', g.parts.cauda));
  switch (style) {
    case 'clava': {
      B.ball(bone, p, r * 2.6 * s, REGION.accent, 0.06, undefined, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const n: V3 = [Math.cos(a), Math.sin(a), 0.2];
        B.tube(bone, [add(p, scl(n, r * 2.2 * s)), add(p, scl(n, r * 3.6 * s))], [r * 0.6, 0.003], B.colors[REGION.dark], { sides: 10 });
      }
      break;
    }
    case 'leque':
      B.ball(bone, add(p, scl(dir, r * 2)), r * 3.2 * s, REGION.accent, 0.08, [1.1, 0.16, 0.85], 0);
      break;
    case 'ferrao':
      B.tube(
        bone,
        [p, add(p, add(scl(dir, r * 3 * s), [0, r * 1.5, 0])), add(p, add(scl(dir, r * 4.5 * s), [0, r * 3.2 * s, 0]))],
        [r * 1.2, r * 0.7, 0.002],
        col,
        { sides: 10 },
      );
      break;
    case 'tocha':
      B.ball(bone, add(p, [0, r * 1.2, 0]), r * 2 * s, REGION.core, 0.05);
      break;
    default:
      break;
  }
  void P;
}

// ---------- back ----------

function buildBack(B: Builder, g: Genome, chest: number, hips: number, torsoR: number, upright: boolean, neckBase: V3, tailBase: V3): void {
  const gene = g.parts.costas;
  const style = renderPart(gene.id);
  const s = tierScale(gene);
  const col = hexLinear(partHex(g, 'costas', gene));
  // Spine line on the back, from the neck to the tail root.
  const back = (t: number): V3 => {
    const p = lerp3(neckBase, tailBase, t);
    return upright ? add(p, [0, 0, -torsoR * 0.82]) : add(p, [0, torsoR * 0.8, 0]);
  };
  const out: V3 = upright ? [0, 0.25, -1] : [0, 1, -0.15];
  switch (style) {
    case 'espinhos':
      for (let i = 0; i < 5; i++) {
        const t = 0.12 + i * 0.17;
        const b = back(t);
        const len = torsoR * (0.5 + 0.25 * Math.sin(t * Math.PI)) * s;
        B.tube(
          t < 0.5 ? chest : hips,
          [add(b, scl(out, -0.03)), add(b, scl(out, len * 0.55)), add(b, add(scl(out, len), [0, len * 0.15, -len * 0.15]))],
          [torsoR * 0.14, torsoR * 0.08, 0.002],
          col,
          { sides: 10 },
        );
      }
      break;
    case 'carapaca':
      B.ball(chest, back(0.45), torsoR * 0.95 * s, REGION.accent, 0.04, upright ? [1.05, 1.2, 0.55] : [1.05, 0.55, 1.3], 0);
      for (let i = 0; i < 3; i++)
        B.ball(chest, add(back(0.25 + i * 0.22), scl(out, torsoR * 0.38)), torsoR * 0.32, REGION.dark, 0.06, upright ? [1.3, 0.35, 0.35] : [1.3, 0.35, 0.5], 0);
      break;
    case 'nadadeira':
      // Barbatana-vela: discos finos (achatados no eixo x) em fileira pelas costas. A altura sobe no meio e desce nas pontas.
      for (let i = 0; i < 5; i++) {
        const t = 0.1 + i * 0.18;
        const r = torsoR * (0.3 + 0.2 * Math.sin(Math.PI * (0.1 + t * 0.8))) * s;
        B.ball(t < 0.5 ? chest : hips, add(back(t), scl(out, r * 0.7)), r, REGION.accent, 0.05, [0.26, 1, 0.95], 0);
      }
      break;
    case 'chamas':
      for (let i = 0; i < 3; i++) {
        const b = back(0.2 + i * 0.25);
        B.tube(
          chest,
          [b, add(b, scl(out, torsoR * 0.5 * s)), add(b, add(scl(out, torsoR * 0.95 * s), [0, torsoR * 0.3, 0]))],
          [torsoR * 0.22, torsoR * 0.13, 0.004],
          B.colors[REGION.core],
          { sides: 10, glow: 1 },
        );
      }
      break;
    case 'asas':
      for (const k of [1, -1]) {
        // Asa de morcego: um osso de ombro, quatro dedos em leque e membrana entre eles (placas finas).
        const root = add(back(0.15), [k * torsoR * 0.3, 0, 0]);
        const w = B.bone('wing', chest, root, k);
        const fingers: V3[] = [
          add(root, [k * torsoR * 2.5 * s, torsoR * 1.35 * s, -torsoR * 0.35]),
          add(root, [k * torsoR * 2.2 * s, torsoR * 0.3 * s, -torsoR * 0.7]),
          add(root, [k * torsoR * 1.6 * s, -torsoR * 0.55 * s, -torsoR * 0.8]),
          add(root, [k * torsoR * 0.9 * s, -torsoR * 1.1 * s, -torsoR * 0.55]),
        ];
        for (const f of fingers) {
          const mid = lerp3(root, f, 0.5);
          B.tube(w, [root, mid, f], [torsoR * 0.09, torsoR * 0.06, torsoR * 0.022], B.colors[REGION.dark], { sides: 10 });
        }
        for (let i = 0; i + 1 < fingers.length; i++) {
          const a = fingers[i];
          const b = fingers[i + 1];
          const chord = lerp3(a, b, 0.5);
          const span = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 0.5;
          // Uma placa por vão: a membrana tem duas faces, então cada placa custa triângulos.
          B.ball(w, lerp3(root, chord, 0.6), span * 1.05, REGION.accent, 0.1, [1, 1, 0.14]);
        }
      }
      break;
    default:
      break;
  }
}
