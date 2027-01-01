import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp } from '../core/math';
import { gaitTarget, solveLeg } from '../core/ik';
import { EXCLUSIVE_PARTS, renderPart, type Genome, type PartGene, type PartId } from '../data/body';
import type { GearLook, GearSlot } from '../data/gear';
import { ELEMENTS } from '../data/elements';
import { postureOf } from '../systems/body';

export interface CreaturePose {
  /** Horizontal speed divided by walk speed (0 idle, 1 walking, about 1.7+ sprinting). */
  speedNorm: number;
  grounded: boolean;
  swimming: boolean;
  landed: boolean;
  /** Leaning back before a bite (wild monsters). */
  windup?: boolean;
  /** Far from the camera: skip IK and limb motion (level of detail). */
  far?: boolean;
  /** World point to look at (head and eyes), if any. */
  look?: { x: number; y: number; z: number } | null;
  /** Facial expression from the situation (sculpted models, phase 18). */
  mood?: string;
  /** Lying down (fainted or downed): falls over, then gets back up. */
  fainted?: boolean;
  /** Voo (fase 30): asas batendo (subindo) ou abertas (planando). Sem valor, a pose de pulo de sempre. */
  voo?: 'bater' | 'planar' | null;
}

/** Points where equipment attaches (phase 10). */
export type AnchorId = 'cabeca' | 'maoD' | 'maoE' | 'tronco' | 'pernas' | 'pes';

type G = THREE.BufferGeometry;
type V3 = [number, number, number];

// ---------- Shared resources ----------

let gradient: THREE.DataTexture | null = null;
/** Three-band toon ramp, shared by every creature. */
function toonRamp(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array([110, 185, 255]);
  gradient = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0x14111c, side: THREE.BackSide });

const tmpColor = new THREE.Color();

/** Non-indexed, no UVs, one vertex colour: every piece of a creature merges with every other. */
function paint(g: G, hex: number): G {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.deleteAttribute('uv');
  tmpColor.setHex(hex);
  const count = n.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = tmpColor.r;
    arr[i * 3 + 1] = tmpColor.g;
    arr[i * 3 + 2] = tmpColor.b;
  }
  n.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return n;
}

const mtx = new THREE.Matrix4();
const quat = new THREE.Quaternion();
const eul = new THREE.Euler();
const vpos = new THREE.Vector3();
const vscl = new THREE.Vector3();

function xf(g: G, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: number | V3 = 1): G {
  const sv = typeof s === 'number' ? [s, s, s] : s;
  mtx.compose(vpos.set(p[0], p[1], p[2]), quat.setFromEuler(eul.set(r[0], r[1], r[2])), vscl.set(sv[0], sv[1], sv[2]));
  g.applyMatrix4(mtx);
  return g;
}

const sphere = (r: number, color: number, w = 14, h = 10) => paint(new THREE.SphereGeometry(r, w, h), color);
const capsule = (r: number, len: number, color: number, seg = 10) => paint(new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, seg), color);
const cone = (r: number, h: number, color: number, seg = 8) => paint(new THREE.ConeGeometry(r, h, seg), color);
const box = (w: number, h: number, d: number, color: number) => paint(new THREE.BoxGeometry(w, h, d), color);

function merge(list: G[]): G {
  const out = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  if (!out) throw new Error('merge failed');
  return out;
}

export const glowGeo = (g: G): G => {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.deleteAttribute('uv');
  return n;
};

/** Accent of a part: its own element tints it when it has one. */
function tint(base: number, gene: PartGene): number {
  if (!gene.element) return base;
  const c = new THREE.Color(base).lerp(new THREE.Color(ELEMENTS[gene.element].color), 0.55);
  return c.getHex();
}

/** Bigger with each tier; boss mutations are a size above. */
const tierScale = (gene: PartGene) => (1 + (clamp(gene.tier, 1, 4) - 1) * 0.14) * (EXCLUSIVE_PARTS.includes(gene.id) ? 1.3 : 1);

// ---------- Rig pieces ----------

interface Leg {
  hip: THREE.Group;
  knee: THREE.Group;
  foot: THREE.Group;
  upper: number;
  lower: number;
  hipY: number;
  hipZ: number;
  offset: number;
  kneeForward: boolean;
}

interface Arm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  side: number;
  rest: number;
}

/** One worn piece, as the model draws it. */
export interface GearVisual {
  slot: GearSlot;
  look: GearLook;
  color: number;
  /** Rarity colour of the gem on rare+ pieces. */
  gem?: number;
}

const GEM_MATS = new Map<number, THREE.MeshBasicMaterial>();
export const gemMat = (hex: number) => {
  let m = GEM_MATS.get(hex);
  if (!m) GEM_MATS.set(hex, (m = new THREE.MeshBasicMaterial({ color: hex })));
  return m;
};
const darker = (hex: number, k = 0.7) => new THREE.Color(hex).multiplyScalar(k).getHex();
const lighter = (hex: number, k = 0.35) => new THREE.Color(hex).lerp(new THREE.Color(0xffffff), k).getHex();

/**
 * Procedural creature: a body built from parts on one of five bases, with IK legs and procedural motion.
 * Faces +z with the feet at y = 0. Pure geometry from code: no external models.
 */
export class CreatureModel {
  readonly root = new THREE.Group();
  readonly anchors: Record<AnchorId, THREE.Group>;
  private readonly body = new THREE.Group();
  private readonly mat: THREE.MeshToonMaterial;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private readonly outline: boolean;
  private genome: Genome | null = null;
  private key = '';
  private legs: Leg[] = [];
  private arms: Arm[] = [];
  private tailChain: THREE.Group[] = [];
  private serpent: THREE.Group[] = [];
  private cloud: THREE.Object3D[] = [];
  private slug: THREE.Object3D[] = [];
  private wings: THREE.Group[] = [];
  private head = new THREE.Group();
  private trunk = new THREE.Group();
  private hover = 0;
  private limbScale = 1;
  private tailScale = 1;
  private phase = 0;
  private time = 0;
  private squash = 0;
  private lean = 0;
  private pulse = 0;
  private lunge = 0;
  private flash = 0;
  private rear = 0;
  private swing = 0;
  /** Sizes of the current body, for fitting equipment. */
  private dims = { headR: 0.35, torsoR: 0.36, torsoLen: 0.3, upright: true, armR: 0.08, legR: 0.08 };
  private gearSpec: GearVisual[] = [];
  private gearKey = '';
  private gearMeshes: THREE.Object3D[] = [];

  constructor(genome?: Genome, opts: { outline?: boolean } = {}) {
    this.outline = !!opts.outline;
    this.mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() });
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.root.add(this.body);
    this.anchors = {
      cabeca: new THREE.Group(),
      maoD: new THREE.Group(),
      maoE: new THREE.Group(),
      tronco: new THREE.Group(),
      pernas: new THREE.Group(),
      pes: new THREE.Group(),
    };
    if (genome) this.setGenome(genome);
  }

  get currentGenome(): Genome | null {
    return this.genome;
  }

  /** Rebuilds the body when anything that changes its shape changed. */
  setGenome(g: Genome): void {
    const key = JSON.stringify(g);
    if (key === this.key) return;
    this.key = key;
    this.genome = g;
    this.glowMat.color.setHex(g.palette.core);
    this.clear();
    this.build(g);
    this.buildGear();
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  attack(): void {
    this.lunge = 1;
  }

  hurt(): void {
    this.flash = 1;
  }

  celebrate(): void {
    this.pulse = 1;
  }

  dispose(): void {
    this.clear();
    this.mat.dispose();
    this.glowMat.dispose();
  }

  private clear(): void {
    const disposeAll = (o: THREE.Object3D) =>
      o.traverse((c) => {
        const m = c as THREE.Mesh;
        if (m.isMesh && m.material !== OUTLINE_MAT) m.geometry.dispose();
      });
    disposeAll(this.body);
    this.body.clear();
    for (const a of Object.values(this.anchors)) a.clear();
    this.gearMeshes = [];
    this.legs = [];
    this.arms = [];
    this.tailChain = [];
    this.serpent = [];
    this.cloud = [];
    this.slug = [];
    this.wings = [];
    this.head = new THREE.Group();
    this.trunk = new THREE.Group();
  }

  private mesh(geo: G, parent: THREE.Object3D, glow = false): THREE.Mesh {
    const m = new THREE.Mesh(geo, glow ? this.glowMat : this.mat);
    parent.add(m);
    if (this.outline && !glow) {
      const o = new THREE.Mesh(geo, OUTLINE_MAT);
      o.scale.setScalar(1.045);
      o.castShadow = false;
      m.add(o);
    }
    return m;
  }

  // ---------- Equipment ----------

  /** Draws the worn pieces (phase 10). Rebuilt after every body change, so it follows merges. */
  setGear(list: GearVisual[]): void {
    const key = JSON.stringify(list);
    if (key === this.gearKey) return;
    this.gearKey = key;
    this.gearSpec = list;
    this.buildGear();
  }

  get gearCount(): number {
    return this.gearMeshes.length;
  }

  private buildGear(): void {
    for (const m of this.gearMeshes) {
      m.removeFromParent();
      m.traverse((c) => {
        const mm = c as THREE.Mesh;
        if (mm.isMesh && mm.material !== OUTLINE_MAT) mm.geometry.dispose();
      });
    }
    this.gearMeshes = [];
    if (!this.genome) return;
    for (const v of this.gearSpec) {
      for (const [parent, geo, gemAt] of this.gearParts(v)) {
        const m = this.mesh(geo, parent);
        m.castShadow = true;
        this.gearMeshes.push(m);
        if (v.gem !== undefined && gemAt) {
          const gem = new THREE.Mesh(glowGeo(new THREE.OctahedronGeometry(Math.max(0.025, this.dims.torsoR * 0.09))), gemMat(v.gem));
          gem.position.set(gemAt[0], gemAt[1], gemAt[2]);
          parent.add(gem);
          this.gearMeshes.push(gem);
        }
      }
    }
  }

  private gearParts(v: GearVisual): Array<[THREE.Object3D, G, V3 | null]> {
    return gearPieces(v, { dims: this.dims, anchors: this.anchors, legs: this.legs });
  }

  // ---------- Build ----------

  private build(g: Genome): void {
    const P = postureOf(g.stage);
    const pal = g.palette;
    const bulk = g.bulk;
    const shape = g.shape ?? { head: 1, limbs: 1, tail: 1 };
    const torsoR = 0.36 * bulk + 0.04 * P;
    const headR = (0.4 - 0.1 * P) * shape.head;
    this.limbScale = shape.limbs;
    this.tailScale = shape.tail;
    this.hover = 0;

    let trunkY: number;
    let trunkZ = 0;
    let upright = true;

    switch (g.base) {
      case 'bipede': {
        const legLen = (0.32 + 0.5 * P) * this.limbScale;
        trunkY = legLen * 0.92 + 0.06;
        this.buildLegs(
          [
            [-1, 0, 0],
            [1, 0, Math.PI],
          ],
          torsoR * 0.55,
          legLen,
          0.095 + 0.03 * P,
          true,
          pal,
          g.parts.bracos,
          trunkY,
        );
        break;
      }
      case 'quadrupede': {
        upright = false;
        const legLen = (0.34 + 0.36 * P) * this.limbScale;
        const half = 0.28 + 0.3 * P;
        trunkY = legLen * 0.92 + 0.08;
        this.buildLegs(
          [
            [-1, half, 0],
            [1, half, Math.PI],
            [-1, -half, Math.PI],
            [1, -half, 0],
          ],
          torsoR * 0.62,
          legLen,
          0.1 + 0.03 * P,
          false,
          pal,
          g.parts.bracos,
          trunkY,
        );
        break;
      }
      case 'cauda': {
        trunkY = 0.3 + 0.42 * P;
        this.buildSerpent(pal, torsoR, trunkY, g.parts.cauda);
        break;
      }
      case 'nuvem': {
        trunkY = 0.5 + 0.35 * P;
        this.hover = 0.22;
        this.buildCloud(pal, torsoR);
        break;
      }
      case 'lesma':
      default: {
        trunkY = 0.24 + 0.4 * P;
        trunkZ = 0.12;
        this.buildSlug(pal, torsoR);
        break;
      }
    }

    // Trunk: torso + belly + neck/head + arms + back + tail.
    this.trunk.position.set(0, trunkY, trunkZ);
    this.body.add(this.trunk);
    const torsoLen = upright ? 0.1 + 0.42 * P : 0.45 + 0.55 * P;
    this.dims = { ...this.dims, headR, torsoR, torsoLen, upright, armR: torsoR * 0.28, legR: 0 };
    const torsoRot: V3 = upright ? [-(1 - P) * 0.15, 0, 0] : [Math.PI / 2, 0, 0];
    const torsoGeo = merge([
      xf(capsule(torsoR, torsoLen, pal.body, 14), [0, upright ? torsoLen / 2 + torsoR * 0.55 : 0, 0], torsoRot),
      xf(
        sphere(torsoR * 0.78, pal.belly),
        upright ? [0, torsoLen / 2 + torsoR * 0.4, torsoR * 0.42] : [0, -torsoR * 0.35, 0],
        [0, 0, 0],
        upright ? [1, 1.1, 0.55] : [0.9, 0.45, (torsoLen / torsoR) * 0.45 + 0.6],
      ),
    ]);
    this.mesh(torsoGeo, this.trunk);
    this.trunk.add(this.anchors.tronco);
    this.anchors.tronco.position.set(0, upright ? torsoLen / 2 + torsoR * 0.55 : 0, upright ? torsoR * 0.9 : 0);

    const topY = upright ? torsoLen + torsoR * 1.1 : torsoR * 0.55;
    const frontZ = upright ? 0.02 : torsoLen / 2 + torsoR * 0.6;
    this.head.position.set(0, topY + headR * (upright ? 0.78 : 0.7) + (upright ? 0.04 * P : 0.12 + 0.1 * P), frontZ + (upright ? 0.04 : headR * 0.45));
    this.trunk.add(this.head);
    this.buildHead(g, headR);
    this.head.add(this.anchors.cabeca);
    this.anchors.cabeca.position.set(0, headR * 0.95, 0);

    if (upright) this.buildArms(g, torsoR, torsoLen, P);
    else this.anchorHandsQuadruped(torsoR, torsoLen);
    this.buildBack(g, torsoR, torsoLen, upright);
    if (g.base !== 'cauda') this.buildTail(g, torsoR, torsoLen, upright);

    this.body.add(this.anchors.pernas);
    this.anchors.pernas.position.set(0, trunkY * 0.6, 0);
  }

  /** Legs: [side, z, phase offset] each. Feet get the arm part's style on quadrupeds. */
  private buildLegs(spec: V3[], spread: number, len: number, r: number, kneeForward: boolean, pal: Genome['palette'], arms: PartGene, hipY: number): void {
    const upper = len * 0.5;
    const lower = len * 0.5;
    this.dims.legR = r;
    spec.forEach(([side, z, offset], i) => {
      const hip = new THREE.Group();
      hip.position.set(side * spread, hipY, z);
      this.body.add(hip);
      this.mesh(xf(capsule(r * 1.15, upper - r * 1.2, pal.body), [0, -upper / 2, 0]), hip);
      const knee = new THREE.Group();
      knee.position.set(0, -upper, 0);
      hip.add(knee);
      this.mesh(xf(capsule(r, lower - r, pal.body), [0, -lower / 2, 0]), knee);
      const foot = new THREE.Group();
      foot.position.set(0, -lower, 0);
      knee.add(foot);
      const front = z > 0;
      const style = front && spec.length === 4 ? arms.id : 'patinhas';
      this.mesh(this.footGeo(style, r, pal, arms), foot);
      if (i === 0) {
        foot.add(this.anchors.pes);
        this.anchors.pes.position.set(0, 0.02, 0.06);
      }
      const isFrontQuad = spec.length === 4 && front;
      this.legs.push({ hip, knee, foot, upper, lower, hipY, hipZ: z, offset, kneeForward: spec.length === 4 ? !isFrontQuad : kneeForward });
    });
  }

  private footGeo(style: PartId, r: number, pal: Genome['palette'], arms: PartGene): G {
    const base = xf(sphere(r * 1.5, pal.body, 10, 8), [0, r * 0.35, r * 0.6], [0, 0, 0], [1, 0.55, 1.45]);
    const accent = tint(pal.accent, arms);
    switch (style) {
      case 'garras':
      case 'laminas':
        return merge([base, ...[-1, 0, 1].map((k) => xf(cone(r * 0.32, r * 1.3, 0xf1ead8, 5), [k * r * 0.55, r * 0.3, r * 2], [Math.PI / 2.3, 0, 0]))]);
      case 'punhos':
        return merge([xf(sphere(r * 1.9, accent, 10, 8), [0, r * 0.5, r * 0.5], [0, 0, 0], [1, 0.6, 1.2])]);
      case 'tentaculos':
        return merge([base, xf(sphere(r * 0.6, accent, 8, 6), [0, r * 0.4, r * 1.9])]);
      default:
        return base;
    }
  }

  /** Serpent body: segments from the trunk down to the ground and back, ending in the tail part. */
  private buildSerpent(pal: Genome['palette'], torsoR: number, trunkY: number, tail: PartGene): void {
    const n = 8;
    let parent: THREE.Object3D = this.body;
    let prevY = trunkY;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const seg = new THREE.Group();
      const y = i === 0 ? trunkY * 0.55 : Math.max(0, prevY * 0.45);
      seg.position.set(0, i === 0 ? y : y - prevY, i === 0 ? -0.05 : -torsoR * 0.95);
      prevY = i === 0 ? y : y;
      parent.add(seg);
      const r = torsoR * (1 - t * 0.7);
      this.mesh(xf(sphere(r, i % 2 ? pal.body : pal.belly, 12, 8), [0, r * 0.7, 0], [0, 0, 0], [1, 0.85, 1.25]), seg);
      this.serpent.push(seg);
      parent = seg;
    }
    const tip = new THREE.Group();
    tip.position.set(0, 0.1, -torsoR * 0.5);
    parent.add(tip);
    this.buildTailTip(tail, tip, torsoR * 0.35, pal);
  }

  private buildCloud(pal: Genome['palette'], torsoR: number): void {
    const puffs: Array<[number, number, number, number]> = [
      [0, 0.3, 0, 1.25],
      [0.32, 0.22, 0.1, 0.85],
      [-0.32, 0.22, 0.1, 0.85],
      [0.18, 0.18, -0.3, 0.8],
      [-0.2, 0.2, -0.28, 0.82],
      [0, 0.14, 0.3, 0.7],
    ];
    const light = new THREE.Color(pal.belly).lerp(new THREE.Color(0xffffff), 0.5).getHex();
    for (const [x, y, z, s] of puffs) {
      const m = this.mesh(sphere(torsoR * s, light, 12, 8), this.body);
      m.position.set(x, y, z);
      m.userData.base = { x, y, z, s };
      this.cloud.push(m);
    }
    this.anchors.pes.position.set(0, 0.1, 0);
    this.body.add(this.anchors.pes);
  }

  private buildSlug(pal: Genome['palette'], torsoR: number): void {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const m = this.mesh(xf(sphere(torsoR * (1.05 - t * 0.45), i === 0 ? pal.belly : pal.body, 12, 8), [0, 0, 0], [0, 0, 0], [1.05, 0.42, 1.5]), this.body);
      m.position.set(0, torsoR * 0.35, 0.1 - i * torsoR * 1.05);
      m.userData.z = m.position.z;
      this.slug.push(m);
    }
    this.anchors.pes.position.set(0, 0.05, -torsoR);
    this.body.add(this.anchors.pes);
  }

  private buildHead(g: Genome, r: number): void {
    const pal = g.palette;
    const head = g.parts.cabeca;
    const accent = tint(pal.accent, head);
    const ts = tierScale(head);
    const geos: G[] = [xf(sphere(r, pal.body, 16, 12), [0, 0, 0], [0, 0, 0], [1, 0.95, 0.95])];
    switch (head.id) {
      case 'focinho':
        geos.push(xf(capsule(r * 0.4, r * 0.35 * ts, pal.belly), [0, -r * 0.22, r * 0.85], [Math.PI / 2, 0, 0]));
        geos.push(xf(sphere(r * 0.13, 0x2a1d1d, 8, 6), [0, -r * 0.12, r * 1.25 + r * 0.17 * (ts - 1)]));
        break;
      case 'bico':
        geos.push(xf(cone(r * 0.3, r * 0.75 * ts, accent, 6), [0, -r * 0.2, r * 1.15], [Math.PI / 2, 0, 0]));
        break;
      case 'mandibula':
        geos.push(xf(box(r * 1.25, r * 0.32, r * 0.9 * ts, pal.body), [0, -r * 0.62, r * 0.35]));
        for (const k of [-1, 1]) geos.push(xf(cone(r * 0.09, r * 0.28, 0xf6f1e6, 5), [k * r * 0.35, -r * 0.42, r * 0.75], [Math.PI, 0, 0]));
        break;
      case 'elmo':
        geos.push(xf(box(r * 1.6, r * 0.32, r * 1.1, accent), [0, r * 0.55, r * 0.15], [-0.25, 0, 0], [ts, 1, 1]));
        break;
      default:
        break;
    }
    // Eyes: big and friendly while small, narrower as they grow up.
    const eyeR = r * (0.3 - 0.06 * postureOf(g.stage));
    for (const k of [-1, 1]) {
      geos.push(xf(sphere(eyeR, 0xffffff, 10, 8), [k * r * 0.42, r * 0.12, r * 0.78]));
      geos.push(xf(sphere(eyeR * 0.55, 0x1b1b24, 8, 6), [k * r * 0.44, r * 0.13, r * 0.78 + eyeR * 0.65]));
    }
    this.buildHorns(g.parts.chifres, r, accent, geos);
    this.buildEars(g.parts.orelhas, r, tint(pal.accent, g.parts.orelhas), geos);
    this.mesh(merge(geos), this.head);
    // Glints and glowing horn tips.
    const glow: G[] = [-1, 1].map((k) => glowGeo(xf(new THREE.SphereGeometry(eyeR * 0.22, 6, 4), [k * r * 0.38, r * 0.22, r * 0.78 + eyeR * 0.9])));
    const horn = g.parts.chifres;
    if (horn.id === 'antenas')
      for (const k of [-1, 1])
        glow.push(glowGeo(xf(new THREE.IcosahedronGeometry(r * 0.17 * tierScale(horn), 0), [k * r * 0.55, r * 1.52 * tierScale(horn), 0.02])));
    if (horn.id === 'coroa')
      for (let i = 0; i < 7; i += 2)
        glow.push(
          glowGeo(
            xf(new THREE.ConeGeometry(r * 0.1, r * 0.55 * tierScale(horn), 5), [
              Math.sin((i / 7) * Math.PI * 2) * r * 0.6,
              r * 1.05,
              Math.cos((i / 7) * Math.PI * 2) * r * 0.5,
            ]),
          ),
        );
    this.mesh(merge(glow), this.head, true);
  }

  private buildHorns(gene: PartGene, r: number, accent: number, out: G[]): void {
    const s = tierScale(gene);
    switch (renderPart(gene.id)) {
      case 'chifres':
        for (const k of [-1, 1]) out.push(xf(cone(r * 0.2, r * 0.85 * s, accent, 7), [k * r * 0.48, r * 0.95, 0], [0, 0, -0.38 * k]));
        break;
      case 'antenas':
        for (const k of [-1, 1])
          out.push(xf(paint(new THREE.CylinderGeometry(r * 0.04, r * 0.06, r * 1.0 * s, 5), accent), [k * r * 0.42, r * 1.05 * s, 0.02], [0, 0, -0.32 * k]));
        break;
      case 'crista':
        for (let i = 0; i < 3; i++)
          out.push(
            xf(
              cone(r * (0.24 - i * 0.04), r * (0.8 - i * 0.14) * s, accent, 4),
              [0, r * (0.95 - i * 0.28), r * (0.25 - i * 0.55)],
              [-0.35 - i * 0.25, 0, 0],
              [1, 1, 0.35],
            ),
          );
        break;
      case 'coroa':
        for (let i = 1; i < 7; i += 2) {
          const a = (i / 7) * Math.PI * 2;
          out.push(xf(cone(r * 0.12, r * 0.55 * s, accent, 5), [Math.sin(a) * r * 0.6, r * 1.05, Math.cos(a) * r * 0.5]));
        }
        break;
      case 'galhada':
        for (const k of [-1, 1]) {
          out.push(xf(capsule(r * 0.07, r * 1.1 * s, accent, 6), [k * r * 0.62, r * 1.15 * s, 0], [0, 0, -0.6 * k]));
          out.push(xf(cone(r * 0.07, r * 0.45 * s, accent, 5), [k * r * 0.95, r * 1.35 * s, 0.05], [0, 0, 0.3 * k]));
          out.push(xf(cone(r * 0.07, r * 0.4 * s, accent, 5), [k * r * 1.15, r * 1.6 * s, 0.02], [0, 0, 0.2 * k]));
        }
        break;
      default:
        break;
    }
  }

  private buildEars(gene: PartGene, r: number, accent: number, out: G[]): void {
    const s = tierScale(gene);
    for (const k of [-1, 1]) {
      if (gene.id === 'barbatana') out.push(xf(cone(r * 0.3, r * 0.9 * s, accent, 4), [k * r * 1.0, r * 0.15, -r * 0.1], [0.5, 0, -1.45 * k], [1, 1, 0.25]));
      else if (gene.id === 'asinha')
        out.push(xf(cone(r * 0.32, r * 1.0 * s, accent, 4), [k * r * 0.95, r * 0.5, -r * 0.15], [-0.5, 0, -0.85 * k], [1, 1, 0.2]));
      else out.push(xf(cone(r * 0.32, r * 0.9 * s, accent, 4), [k * r * 0.72, r * 0.85, -r * 0.05], [0, 0, -0.55 * k], [1, 1, 0.38]));
    }
  }

  private buildArms(g: Genome, torsoR: number, torsoLen: number, P: number): void {
    const gene = g.parts.bracos;
    const pal = g.palette;
    if (gene.id === 'semBraco') {
      // Tiny nubs so a hatchling still reads as a creature, and hands for equipment.
      for (const k of [-1, 1]) {
        const nub = this.mesh(sphere(torsoR * 0.28, pal.body, 8, 6), this.trunk);
        nub.position.set(k * torsoR * 1.02, torsoLen / 2 + torsoR * 0.5, torsoR * 0.15);
        const hand = k > 0 ? this.anchors.maoD : this.anchors.maoE;
        nub.add(hand);
      }
      return;
    }
    const len = (0.28 + 0.38 * P) * tierScale(gene) * this.limbScale;
    const r = 0.07 + 0.035 * P;
    this.dims.armR = r;
    const accent = tint(pal.accent, gene);
    for (const k of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(k * (torsoR + r * 0.6), torsoLen + torsoR * 0.75, 0.02);
      this.trunk.add(shoulder);
      const upper = len * 0.5;
      this.mesh(xf(capsule(r, upper - r, pal.body), [0, -upper / 2, 0]), shoulder);
      const elbow = new THREE.Group();
      elbow.position.set(0, -upper, 0);
      shoulder.add(elbow);
      const fore = len * 0.5;
      const handGeo: G[] = [];
      if (gene.id === 'tentaculos') {
        handGeo.push(xf(capsule(r * 0.85, fore * 1.3, accent), [0, -fore * 0.7, 0]));
        handGeo.push(xf(sphere(r * 0.7, pal.belly, 8, 6), [0, -fore * 1.45, 0]));
      } else {
        handGeo.push(xf(capsule(r * 0.9, fore - r, pal.body), [0, -fore / 2, 0]));
        if (gene.id === 'patinhas') handGeo.push(xf(sphere(r * 1.25, pal.belly, 8, 6), [0, -fore, 0]));
        if (gene.id === 'garras') {
          handGeo.push(xf(sphere(r * 1.3, pal.body, 8, 6), [0, -fore, 0]));
          for (const c of [-1, 0, 1]) handGeo.push(xf(cone(r * 0.32, r * 2.0, 0xf3ecdc, 5), [c * r * 0.6, -fore - r * 1.4, r * 0.4], [Math.PI - 0.3, 0, 0]));
        }
        if (gene.id === 'laminas') handGeo.push(xf(cone(r * 0.9, fore * 1.5, accent, 4), [0, -fore - fore * 0.6, r * 0.3], [Math.PI, 0, 0], [0.35, 1, 1]));
        if (gene.id === 'punhos') handGeo.push(xf(sphere(r * 2.2, accent, 10, 8), [0, -fore - r, 0]));
      }
      this.mesh(merge(handGeo), elbow);
      const hand = k > 0 ? this.anchors.maoD : this.anchors.maoE;
      hand.position.set(0, -fore - r, r * 0.6);
      elbow.add(hand);
      this.arms.push({ shoulder, elbow, side: k, rest: 0.12 + 0.1 * P });
    }
  }

  /** Quadrupeds hold weapons in the mouth and on the back. */
  private anchorHandsQuadruped(torsoR: number, torsoLen: number): void {
    this.head.add(this.anchors.maoD);
    this.anchors.maoD.position.set(0.15, -0.15, 0.35);
    this.trunk.add(this.anchors.maoE);
    this.anchors.maoE.position.set(0, torsoR * 1.05, -torsoLen * 0.1);
  }

  private buildBack(g: Genome, torsoR: number, torsoLen: number, upright: boolean): void {
    const gene = g.parts.costas;
    if (gene.id === 'lisa') return;
    const pal = g.palette;
    const s = tierScale(gene);
    const accent = tint(pal.accent, gene);
    const back = new THREE.Group();
    if (upright) back.position.set(0, torsoLen * 0.55 + torsoR * 0.6, -torsoR * 0.75);
    else {
      back.position.set(0, torsoR * 0.8, 0);
      back.rotation.x = -Math.PI / 2;
    }
    this.trunk.add(back);
    switch (renderPart(gene.id)) {
      case 'asas':
        for (const k of [-1, 1]) {
          const w = new THREE.Group();
          w.position.set(k * torsoR * 0.35, torsoR * 0.2, 0);
          back.add(w);
          const span = (0.45 + 0.35 * postureOf(g.stage)) * s;
          const wing = merge([
            xf(cone(span * 0.32, span, accent, 3), [k * span * 0.5, span * 0.18, -0.02], [0, 0, (-Math.PI / 2) * k * 0.92], [1, 1, 0.12]),
            xf(cone(span * 0.22, span * 0.72, pal.belly, 3), [k * span * 0.4, -span * 0.05, -0.04], [0, 0, (-Math.PI / 2) * k * 1.15], [1, 1, 0.1]),
          ]);
          this.mesh(wing, w);
          w.userData.side = k;
          this.wings.push(w);
        }
        break;
      case 'espinhos': {
        const spikes: G[] = [];
        for (let i = 0; i < 4; i++)
          spikes.push(xf(cone(torsoR * 0.16, torsoR * 0.55 * s, accent, 5), [0, torsoLen * 0.4 - i * torsoR * 0.42, -torsoR * 0.1], [-1.2, 0, 0]));
        this.mesh(merge(spikes), back);
        break;
      }
      case 'carapaca':
        this.mesh(xf(sphere(torsoR * 1.05 * s, accent, 14, 10), [0, 0, -torsoR * 0.05], [0, 0, 0], [1, 1.15, 0.55]), back);
        break;
      case 'nadadeira':
        this.mesh(xf(cone(torsoR * 0.55, torsoR * 1.4 * s, accent, 3), [0, torsoR * 0.3, -torsoR * 0.35], [-0.9, 0, 0], [0.18, 1, 1]), back);
        break;
      case 'chamas': {
        const fl: G[] = [];
        for (let i = 0; i < 3; i++)
          fl.push(
            glowGeo(
              xf(
                new THREE.ConeGeometry(torsoR * 0.22, torsoR * (0.8 - i * 0.15) * s, 6),
                [(i - 1) * torsoR * 0.35, torsoR * 0.35, -torsoR * 0.2],
                [-0.5, 0, (i - 1) * 0.3],
              ),
            ),
          );
        const m = this.mesh(merge(fl), back, true);
        m.userData.flicker = true;
        this.wings.push(back);
        break;
      }
      default:
        break;
    }
  }

  private buildTail(g: Genome, torsoR: number, torsoLen: number, upright: boolean): void {
    const gene = g.parts.cauda;
    const pal = g.palette;
    const root = new THREE.Group();
    if (upright) root.position.set(0, torsoR * 0.35, -torsoR * 0.8);
    else root.position.set(0, torsoR * 0.1, -torsoLen / 2 - torsoR * 0.55);
    if (g.base === 'nuvem' || g.base === 'lesma') root.position.set(0, -this.trunk.position.y + torsoR * 0.55, -torsoR * (g.base === 'lesma' ? 3.4 : 1.1));
    this.trunk.add(root);
    const s = tierScale(gene);
    const segs = gene.id === 'curta' ? 2 : 3;
    let parent: THREE.Object3D = root;
    const segLen = torsoR * 0.55 * s * this.tailScale;
    for (let i = 0; i < segs; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0 : segLen * 0.3, i === 0 ? 0 : -segLen);
      seg.rotation.x = i === 0 ? -0.5 : 0.25;
      parent.add(seg);
      const r = torsoR * (0.32 - i * 0.07);
      this.mesh(xf(capsule(r, segLen * 0.7, pal.body, 8), [0, 0, -segLen / 2], [Math.PI / 2, 0, 0]), seg);
      this.tailChain.push(seg);
      parent = seg;
    }
    const tip = new THREE.Group();
    tip.position.set(0, 0, -segLen);
    parent.add(tip);
    this.buildTailTip(gene, tip, torsoR * 0.3, pal);
  }

  private buildTailTip(gene: PartGene, tip: THREE.Group, r: number, pal: Genome['palette']): void {
    const s = tierScale(gene);
    const accent = tint(pal.accent, gene);
    switch (renderPart(gene.id)) {
      case 'clava': {
        const geos: G[] = [sphere(r * 1.5 * s, accent, 10, 8)];
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          geos.push(xf(cone(r * 0.35, r * 1.0, 0xf1ead8, 5), [Math.cos(a) * r * 1.4 * s, Math.sin(a) * r * 1.4 * s, 0], [0, 0, a - Math.PI / 2]));
        }
        this.mesh(merge(geos), tip);
        break;
      }
      case 'leque': {
        const geos: G[] = [];
        for (let i = -2; i <= 2; i++)
          geos.push(xf(cone(r * 0.6, r * 3 * s, i % 2 ? accent : pal.belly, 4), [i * r * 0.55, r * 0.8, -r * 0.8], [-1.2, i * 0.35, 0], [1, 1, 0.2]));
        this.mesh(merge(geos), tip);
        break;
      }
      case 'ferrao':
        this.mesh(xf(cone(r * 0.7, r * 2.6 * s, accent, 6), [0, 0, -r * 1.2], [-Math.PI / 2, 0, 0]), tip);
        break;
      case 'tocha':
        this.mesh(glowGeo(xf(new THREE.IcosahedronGeometry(r * 1.2 * s, 1), [0, r * 0.4, 0])), tip, true).userData.flicker = true;
        break;
      default:
        this.mesh(sphere(r * 0.9, pal.body, 8, 6), tip);
        break;
    }
  }

  // ---------- Animation ----------

  animate(dt: number, pose: CreaturePose): void {
    const g = this.genome;
    if (!g) return;
    this.time += dt;
    const move = clamp(pose.speedNorm, 0, 2.2);
    const walking = move > 0.08 && (pose.grounded || pose.swimming);
    this.phase += dt * (walking ? 6 + move * 4.5 : 0);
    if (pose.landed) this.squash = 1;
    this.squash += (0 - this.squash) * damp(10, dt);
    this.pulse = Math.max(0, this.pulse - dt * 0.8);
    this.lunge = Math.max(0, this.lunge - dt * 4);
    this.flash = Math.max(0, this.flash - dt * 4);
    this.swing += ((walking ? 1 : 0) - this.swing) * damp(8, dt);

    let bob: number;
    if (pose.swimming) bob = Math.sin(this.time * 3) * 0.05 - 0.12;
    else if (walking && (g.base === 'bipede' || g.base === 'quadrupede')) bob = Math.abs(Math.sin(this.phase)) * 0.05 * Math.min(1, move);
    else bob = Math.sin(this.time * 2) * 0.015;
    if (this.hover) bob += this.hover + Math.sin(this.time * 1.8) * 0.06;
    bob += Math.abs(Math.sin(this.pulse * Math.PI * 3)) * 0.25 * this.pulse;
    this.body.position.y = bob;
    this.body.position.z = Math.sin(this.lunge * Math.PI) * 0.3;
    const air = !pose.grounded && !pose.swimming;
    const sx = 1 + this.squash * 0.12;
    const sy = 1 - this.squash * 0.15 + (air ? 0.05 : 0);
    this.body.scale.set(sx, sy, sx);

    this.mat.emissive.setRGB(this.flash * 0.9, this.flash * 0.15, this.flash * 0.1);
    this.glowMat.color.setHex(g.palette.core).multiplyScalar(1 + this.pulse * 0.8 + Math.sin(this.time * 6) * 0.06);

    this.lean += (move * 0.08 - this.lean) * damp(8, dt);
    this.rear += ((pose.windup ? 1 : 0) - this.rear) * damp(14, dt);
    this.trunk.rotation.x = this.lean - this.rear * 0.4 + Math.sin(this.lunge * Math.PI) * 0.25;
    this.head.rotation.x = -this.lean * 0.6 + Math.sin(this.time * 1.3) * 0.03;
    this.head.rotation.y = Math.sin(this.time * 0.7) * 0.08 * (1 - this.swing);

    if (pose.far) return;

    // Legs (IK).
    const strideMul = pose.swimming ? 0.5 : Math.min(1.25, move);
    for (const leg of this.legs) {
      const len = leg.upper + leg.lower;
      const t = gaitTarget(this.phase + leg.offset, len * 0.32 * strideMul * this.swing, len * 0.22 * this.swing * (pose.swimming ? 0.4 : 1));
      const groundY = -this.body.position.y + (air ? len * 0.25 : 0);
      const sol = solveLeg(leg.hipY, leg.hipZ, groundY + t.y + 0.05, leg.hipZ + t.z, leg.upper, leg.lower, leg.kneeForward);
      leg.hip.rotation.x = -sol.hip;
      leg.knee.rotation.x = -(sol.knee - sol.hip);
      leg.foot.rotation.x = sol.knee;
    }

    // Arms swing against the legs; attack punches forward.
    for (const arm of this.arms) {
      const s = Math.sin(this.phase + (arm.side > 0 ? 0 : Math.PI)) * 0.5 * this.swing * Math.min(1, move);
      const punch = arm.side > 0 ? Math.sin(this.lunge * Math.PI) * 1.4 : 0;
      arm.shoulder.rotation.x = -s - punch - this.rear * 0.6;
      arm.shoulder.rotation.z = arm.side * (arm.rest + (air ? 0.5 : 0));
      arm.elbow.rotation.x = -0.25 - Math.max(0, s) * 0.4 - punch * 0.3;
    }

    // Tail part sways; serpent body waves; cloud puffs drift; slug foot ripples.
    this.tailChain.forEach((seg, i) => {
      seg.rotation.y = Math.sin(this.time * 3 + this.phase * 0.5 - i * 0.7) * (0.22 + move * 0.08);
    });
    this.serpent.forEach((seg, i) => {
      if (i === 0) return;
      seg.rotation.y = Math.sin(this.phase * 0.8 + this.time * 1.5 - i * 0.9) * (0.12 + 0.18 * this.swing);
    });
    for (const c of this.cloud) {
      const b = c.userData.base as { x: number; y: number; z: number; s: number };
      const k = Math.sin(this.time * 2.2 + b.x * 6 + b.z * 4);
      c.position.set(b.x * (1 + k * 0.05), b.y + k * 0.03, b.z - this.swing * Math.abs(b.z) * 0.15);
      c.scale.setScalar(1 + k * 0.06);
    }
    this.slug.forEach((m, i) => {
      const w = Math.sin(this.phase * 1.2 - i * 1.2);
      m.scale.set(1 + w * 0.05 * this.swing, 1 - w * 0.08 * this.swing, 1 + w * 0.12 * this.swing);
      m.position.z = (m.userData.z as number) + w * 0.03 * this.swing;
    });
    for (const w of this.wings) {
      const side = (w.userData.side as number | undefined) ?? 0;
      if (side) w.rotation.y = side * (Math.sin(this.time * (air ? 14 : 2.5)) * (air ? 0.7 : 0.18) + 0.2);
      else w.scale.y = 1 + Math.sin(this.time * 9) * 0.12;
    }
  }
}

/** What a body offers to hang equipment on. */
export interface GearContext {
  dims: { headR: number; torsoR: number; upright: boolean; armR: number; legR: number };
  anchors: Record<AnchorId, THREE.Object3D>;
  legs: Array<{ knee: THREE.Object3D; foot: THREE.Object3D; lower: number }>;
}

/** Geometry of a piece on each place it goes (boots on every foot), with where its gem sits. */
export function gearPieces(v: GearVisual, ctx: GearContext): Array<[THREE.Object3D, G, V3 | null]> {
  const { headR, torsoR, upright, armR, legR } = ctx.dims;
  const c = v.color;
  const dark = darker(c);
  const light = lighter(c);
  switch (v.slot) {
    case 'cabeca': {
      const a = ctx.anchors.cabeca;
      const down = -headR * 0.95;
      if (v.look === 'tiara') {
        const ring = xf(paint(new THREE.TorusGeometry(headR * 0.78, headR * 0.06, 6, 18), c), [0, down + headR * 0.62, 0], [Math.PI / 2, 0, 0]);
        const tips = [-1, 0, 1].map((k) =>
          xf(cone(headR * 0.1, headR * (k === 0 ? 0.42 : 0.28), light, 5), [
            k * headR * 0.42,
            down + headR * 0.8 + (k === 0 ? 0.04 : 0),
            headR * 0.55 - Math.abs(k) * headR * 0.12,
          ]),
        );
        return [[a, merge([ring, ...tips]), [0, down + headR * 0.95, headR * 0.58]]];
      }
      if (v.look === 'chifreira') {
        const band = xf(paint(new THREE.TorusGeometry(headR * 0.86, headR * 0.1, 6, 18), dark), [0, down + headR * 0.45, 0], [Math.PI / 2, 0, 0]);
        const horns = [-1, 1].map((k) => xf(cone(headR * 0.16, headR * 0.7, c, 6), [k * headR * 0.55, down + headR * 0.95, headR * 0.2], [0.2, 0, -0.5 * k]));
        const nose = xf(cone(headR * 0.13, headR * 0.45, light, 6), [0, down + headR * 0.55, headR * 0.92], [Math.PI / 2 - 0.3, 0, 0]);
        return [[a, merge([band, ...horns, nose]), [0, down + headR * 0.45, headR * 0.88]]];
      }
      const cap = xf(paint(new THREE.SphereGeometry(headR * 1.07, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), c), [0, down + headR * 0.08, -headR * 0.02]);
      const rim = xf(paint(new THREE.TorusGeometry(headR * 0.86, headR * 0.06, 5, 18), dark), [0, down + headR * 0.5, 0], [Math.PI / 2, 0, 0]);
      const crest = xf(box(headR * 0.12, headR * 0.3, headR * 0.9, dark), [0, down + headR * 1.12, -headR * 0.05]);
      return [[a, merge([cap, rim, crest]), [0, down + headR * 0.72, headR * 0.86]]];
    }
    case 'arma1':
    case 'arma2': {
      const a = v.slot === 'arma1' ? ctx.anchors.maoD : ctx.anchors.maoE;
      const r = Math.max(armR, 0.06);
      const L = 0.18 + r * 4;
      switch (v.look) {
        case 'garra': {
          const knuckle = sphere(r * 1.5, dark, 8, 6);
          const claws = [-1, 0, 1].map((k) => xf(cone(r * 0.38, r * 3.4, c, 5), [k * r * 0.75, -r * 1.6, r * 0.7], [Math.PI - 0.45, 0, 0]));
          return [[a, merge([knuckle, ...claws]), [0, 0, r * 1.4]]];
        }
        case 'cajado': {
          const pole = xf(paint(new THREE.CylinderGeometry(r * 0.32, r * 0.38, L * 2, 6), dark), [0, L * 0.35, r * 0.4]);
          const orb = xf(sphere(r * 1.1, light, 10, 8), [0, L * 1.35 + r, r * 0.4]);
          const claw = [-1, 1].map((k) => xf(cone(r * 0.22, r * 1.4, c, 4), [k * r * 0.7, L * 1.35, r * 0.4], [0, 0, -0.5 * k]));
          return [[a, merge([pole, orb, ...claw]), [0, L * 1.35 + r, r * 0.4 + r * 1.05]]];
        }
        case 'escudo': {
          const disc = xf(paint(new THREE.CylinderGeometry(r * 3.2, r * 3.2, r * 0.5, 12), c), [0, -r * 0.2, r * 1.6], [Math.PI / 2, 0, 0]);
          const boss = xf(sphere(r * 0.9, dark, 8, 6), [0, -r * 0.2, r * 1.95]);
          return [[a, merge([disc, boss]), [0, r * 0.9, r * 1.95]]];
        }
        case 'lamina':
        default: {
          const grip = xf(paint(new THREE.CylinderGeometry(r * 0.35, r * 0.35, r * 2, 6), dark), [0, 0, r * 0.5], [Math.PI / 2, 0, 0]);
          const guard = xf(box(r * 2.6, r * 0.5, r * 0.5, dark), [0, 0, r * 1.5]);
          const blade = xf(box(r * 0.9, r * 0.25, L * 1.6, c), [0, 0, r * 1.7 + L * 0.8]);
          const tip = xf(cone(r * 0.64, r * 1.4, c, 4), [0, 0, r * 1.7 + L * 1.6 + r * 0.6], [Math.PI / 2, Math.PI / 4, 0], [1, 1, 0.3]);
          return [[a, merge([grip, guard, blade, tip]), [0, r * 0.3, r * 1.5]]];
        }
      }
    }
    case 'tronco': {
      const a = ctx.anchors.tronco;
      if (!upright) {
        // Quadrupeds and others: a saddle-plate on the back.
        const plate = xf(
          paint(new THREE.SphereGeometry(torsoR * 1.06, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), c),
          [0, torsoR * 0.02, 0],
          [0, 0, 0],
          [1, 1, 1.5],
        );
        const strap = xf(paint(new THREE.TorusGeometry(torsoR * 1.0, torsoR * 0.07, 5, 16), dark), [0, 0, 0], [0, 0, 0]);
        return [[a, merge([plate, strap]), [0, torsoR * 1.06, 0]]];
      }
      const back = -torsoR * 0.9;
      const shell = xf(sphere(torsoR * 1.07, c, 14, 10), [0, 0, back], [0, 0, 0], [1, v.look === 'colete' ? 0.78 : 0.92, 1]);
      const parts: G[] = [shell];
      if (v.look === 'couraca')
        for (const k of [-1, 1]) parts.push(xf(sphere(torsoR * 0.42, dark, 10, 8), [k * torsoR * 0.98, torsoR * 0.55, back], [0, 0, 0], [1, 0.7, 1]));
      if (v.look === 'manto') {
        parts.push(xf(paint(new THREE.TorusGeometry(torsoR * 0.62, torsoR * 0.14, 6, 16), light), [0, torsoR * 0.9, back], [Math.PI / 2, 0, 0]));
        parts.push(xf(cone(torsoR * 1.15, torsoR * 2.2, c, 12), [0, -torsoR * 0.4, back - torsoR * 0.35], [0.12, 0, 0], [1, 1, 0.45]));
      }
      if (v.look === 'colete') parts.push(xf(box(torsoR * 0.12, torsoR * 1.3, torsoR * 0.12, dark), [0, 0, torsoR * 0.12]));
      return [[a, merge(parts), [0, torsoR * 0.2, torsoR * 0.17]]];
    }
    case 'pernas': {
      if (ctx.legs.length && legR) {
        return ctx.legs.map((leg, i) => {
          const lower = leg.lower;
          const geo =
            v.look === 'faixa'
              ? merge(
                  [0.25, 0.5, 0.75].map((t) =>
                    xf(paint(new THREE.TorusGeometry(legR * 1.15, legR * 0.25, 5, 10), t === 0.5 ? light : c), [0, -lower * t, 0], [Math.PI / 2, 0, 0]),
                  ),
                )
              : merge([
                  xf(paint(new THREE.CylinderGeometry(legR * 1.35, legR * 1.2, lower * 0.62, 8), c), [0, -lower * 0.45, legR * 0.12]),
                  xf(sphere(legR * 1.4, dark, 8, 6), [0, -legR * 0.1, legR * 0.25], [0, 0, 0], [1, 0.8, 1]),
                ]);
          return [leg.knee, geo, i === 0 ? ([0, -lower * 0.3, legR * 1.4] as V3) : null] as [THREE.Object3D, G, V3 | null];
        });
      }
      const belt = xf(paint(new THREE.TorusGeometry(torsoR * 0.95, torsoR * 0.12, 6, 18), c), [0, 0, 0], [Math.PI / 2, 0, 0]);
      return [[ctx.anchors.pernas, belt, [0, 0, torsoR * 1.05]]];
    }
    case 'pes': {
      if (ctx.legs.length && legR) {
        return ctx.legs.map((leg, i) => {
          const geo =
            v.look === 'sandalia'
              ? merge([
                  xf(box(legR * 3, legR * 0.35, legR * 4.2, dark), [0, -legR * 0.05, legR * 0.6]),
                  xf(paint(new THREE.TorusGeometry(legR * 1.2, legR * 0.2, 5, 10), c), [0, legR * 0.45, legR * 0.4], [Math.PI / 2, 0, 0]),
                ])
              : merge([
                  xf(sphere(legR * 1.65, c, 10, 8), [0, legR * 0.4, legR * 0.62], [0, 0, 0], [1.05, 0.7, 1.5]),
                  xf(paint(new THREE.CylinderGeometry(legR * 1.3, legR * 1.4, legR * 1.6, 8), dark), [0, legR * 1.1, 0]),
                ]);
          return [leg.foot, geo, i === 0 ? ([0, legR * 1.2, legR * 1.4] as V3) : null] as [THREE.Object3D, G, V3 | null];
        });
      }
      const ring = xf(paint(new THREE.TorusGeometry(torsoR * 0.7, torsoR * 0.1, 6, 16), c), [0, 0, 0], [Math.PI / 2, 0, 0]);
      return [[ctx.anchors.pes, ring, null]];
    }
  }
}
