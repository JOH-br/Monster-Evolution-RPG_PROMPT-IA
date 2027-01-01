/**
 * Villagers, sculpted (phase 19): the guide, the merchant, the smith, the three
 * chiefs and Pipo get the same soft bodies, skeleton and face rig as the
 * monsters, with their clothes and tools as extra shapes and tubes.
 * Pure code: no three.
 */
import type { NpcId } from '../../data/npcs';
import { REGION, hexLinear, type RegionColors, type V3 } from './field';
import { Builder, add, faceShapes, frontSkin, lerp3, type SculptSpec } from './recipes';
import { VILLAGER_FACES, type FaceGenome } from './faceGenome';
import { HEAD_SCALE } from './faceLayout';

export type VillagerId = NpcId | 'pipo';

export interface VillagerLook {
  spec: SculptSpec;
  palette: { body: number; belly: number; accent: number; core: number };
}

interface Body {
  /** Height of the hips. */
  hip: number;
  /** Trunk radius and length. */
  r: number;
  len: number;
  head: number;
  /** Head pushed forward (old or hunched folk). */
  lean?: number;
  arm: number;
  /** Legs hidden under a robe or dress (still rigged, for the walk). */
  robe?: boolean;
  ears?: 'coelho' | 'redonda' | 'nenhuma';
}

function colors(c: { body: number; belly: number; accent: number; dark: number; core: number; light: number }): RegionColors {
  const out: RegionColors = [];
  out[REGION.body] = hexLinear(c.body);
  out[REGION.belly] = hexLinear(c.belly);
  out[REGION.accent] = hexLinear(c.accent);
  out[REGION.dark] = hexLinear(c.dark);
  out[REGION.core] = hexLinear(c.core);
  out[REGION.light] = hexLinear(c.light);
  out[REGION.mouth] = hexLinear(0x3a1622);
  return out;
}

/** The shared villager: legs, trunk, arms with hands, neck and head with a muzzle. */
function villager(B: Builder, o: Body, fg: FaceGenome) {
  const root = B.bone('root', -1, [0, 0, 0]);
  const hips = B.bone('hips', root, [0, o.hip, 0]);
  const top = o.hip + o.len;
  const chest = B.bone('chest', hips, [0, o.hip + o.len * 0.65, 0]);
  B.ball(hips, [0, o.hip + o.r * 0.25, 0], o.r, REGION.body, 0.08, [1.02, 0.95, 0.95]);
  B.limb(chest, [0, o.hip + o.r * 0.3, 0], [0, top, 0.02], o.r * 0.98, o.r * 0.78, REGION.body, 0.1);
  B.ball(chest, [0, o.hip + o.len * 0.45, o.r * 0.42], o.r * 0.72, REGION.belly, 0.06, [0.85, 1.1, 0.55], 0);
  // Legs (short and sturdy).
  const lr = o.r * 0.32;
  for (const side of [1, -1]) {
    const hip: V3 = [side * o.r * 0.5, o.hip, 0];
    const knee: V3 = [side * o.r * 0.52, o.hip * 0.5, 0.04];
    const ankle: V3 = [side * o.r * 0.54, lr * 0.9, 0];
    const u = B.bone('legU', hips, hip, side);
    const l = B.bone('legL', u, knee, side);
    const f = B.bone('foot', l, ankle, side);
    if (!o.robe) {
      B.limb(u, hip, knee, lr * 1.25, lr, REGION.body, 0.06);
      B.limb(l, knee, ankle, lr, lr * 0.85, REGION.body, 0.05);
    }
    B.limb(f, add(ankle, [0, -lr * 0.35, -lr * 0.3]), add(ankle, [0, -lr * 0.5, lr * 1.3]), lr * 0.8, lr * 0.75, REGION.body, 0.05);
  }
  // Arms with round hands and three fingers.
  const ar = o.r * 0.25;
  const hands: Record<number, { bone: number; at: V3 }> = {};
  for (const side of [1, -1]) {
    const sh: V3 = [side * o.r * 0.92, top - o.r * 0.25, 0.02];
    const el = add(sh, [side * o.arm * 0.25, -o.arm * 0.48, 0]);
    const wr = add(el, [side * o.arm * 0.05, -o.arm * 0.42, o.arm * 0.18]);
    const u = B.bone('armU', chest, sh, side);
    const l = B.bone('armL', u, el, side);
    const h = B.bone('hand', l, wr, side);
    B.ball(u, sh, ar * 1.3, REGION.body, 0.1);
    B.limb(u, sh, el, ar * 1.1, ar * 0.9, REGION.body, 0.06);
    B.limb(l, el, wr, ar * 0.9, ar * 0.8, REGION.body, 0.05);
    const palm = add(wr, [0, -ar * 0.6, ar * 0.15]);
    B.ball(h, palm, ar * 0.95, REGION.body, 0.04);
    for (const f of [-0.6, 0, 0.6])
      B.limb(
        h,
        add(palm, [side * f * ar * 0.5, -ar * 0.5, ar * 0.3]),
        add(palm, [side * f * ar * 0.55, -ar * 1.15, ar * 0.55]),
        ar * 0.3,
        ar * 0.26,
        REGION.body,
        0.02,
      );
    hands[side] = { bone: h, at: add(palm, [0, -ar * 0.4, ar * 0.4]) };
  }
  // Neck and head.
  const neckBase: V3 = [0, top + o.r * 0.1, 0.02 + (o.lean ?? 0) * 0.5];
  const headC: V3 = [0, top + o.head * 0.95, 0.06 + (o.lean ?? 0)];
  const neck = B.bone('neck', chest, neckBase);
  const head = B.bone('head', neck, headC);
  B.limb(neck, neckBase, lerp3(neckBase, headC, 0.6), o.r * 0.42, o.head * 0.5, REGION.body, 0.06);
  const r = o.head;
  const at = (x: number, y: number, z: number): V3 => [headC[0] + x * r, headC[1] + y * r, headC[2] + z * r];
  B.ball(head, headC, r, REGION.body, 0.045, HEAD_SCALE);
  B.ball(head, at(0, -0.42, 0.55), r * 0.5, REGION.belly, 0.12, [1.1, 0.6, 0.75], 0);
  // Rosto feito à mão: olhos, bochechas, nariz e marcas de cada morador (faceGenome.ts, VILLAGER_FACES).
  const anchors = faceShapes(B, head, at, r, fg, 0.27, -0.42);
  const jaw = B.bone('jaw', head, at(0, -0.35, 0.2));
  if (o.ears === 'coelho')
    for (const s of [1, -1]) {
      const base = at(s * 0.3, 0.8, -0.05);
      const ear = B.bone('ear', head, base, s);
      B.limb(ear, base, at(s * 0.5, 2.1, -0.15), r * 0.2, r * 0.14, REGION.body, 0.05);
      B.limb(ear, at(s * 0.32, 0.95, 0.06), at(s * 0.48, 1.95, -0.05), r * 0.11, r * 0.07, REGION.belly, 0.02, 0);
    }
  else if (o.ears === 'redonda')
    for (const s of [1, -1]) {
      const base = at(s * 0.68, 0.62, -0.05);
      const ear = B.bone('ear', head, base, s);
      B.ball(ear, at(s * 0.82, 0.8, -0.05), r * 0.26, REGION.body, 0.06, [1, 1, 0.45]);
    }
  return { root, hips, chest, neck, head, jaw, headC, r, at, hands, top, anchors, fg };
}

function finish(B: Builder, v: ReturnType<typeof villager>, o: Body, palette: VillagerLook['palette']): VillagerLook {
  return {
    spec: {
      bones: B.bones,
      prims: B.prims,
      tubes: B.tubes,
      eyes: B.eyes,
      colors: B.colors,
      hover: 0,
      pattern: 'nenhum',
      face: {
        head: v.head,
        c: v.headC,
        r: v.r,
        jaw: v.jaw,
        beak: false,
        mouthY: v.anchors.mouthY,
        mouthZ: frontSkin(B.prims, v.headC[0], v.headC[1] + v.anchors.mouthY * v.r, v.headC[2], v.r) / v.r + 0.03,
        anchors: v.anchors,
        gene: v.fg,
      },
      dims: { headR: v.r, torsoR: o.r, upright: true, armR: o.r * 0.25, legR: 0 },
    },
    palette,
  };
}

/** Builds the look of one villager. */
export function villagerLook(id: VillagerId): VillagerLook {
  switch (id) {
    case 'guia': {
      // Old Tomo: a turtle sage with a mossy shell, white beard and a staff.
      const c = { body: 0x8fb07a, belly: 0xd8deb0, accent: 0x5d6b3a, dark: 0x3e4a25, core: 0x9fe8ff, light: 0xeeeae0 };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.42, r: 0.5, len: 0.55, head: 0.34, lean: 0.18, arm: 0.6 };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.ball(v.chest, [0, 0.85, -0.42], 0.68, REGION.accent, 0.08, [1.05, 1.05, 0.7], 0);
      for (let i = 0; i < 5; i++)
        B.ball(v.chest, [Math.sin(i * 1.3) * 0.32, 0.65 + (i % 3) * 0.22, -0.78 - (i % 2) * 0.04], 0.15, REGION.dark, 0.05, [1, 1, 0.4], 0);
      B.ball(v.chest, [0.15, 1.28, -0.5], 0.2, REGION.belly, 0.1, [1.3, 0.6, 1.1], 0);
      for (let i = 0; i < 4; i++) B.ball(v.head, v.at(-0.25 + i * 0.17, -0.75 - (i % 2) * 0.12, 0.55), v.r * 0.22, REGION.light, 0.06);
      B.ball(v.head, v.at(0, -1.05, 0.5), v.r * 0.18, REGION.light, 0.06);
      const h = v.hands[1];
      const wood = hexLinear(0x7a5332);
      B.tube(h.bone, [add(h.at, [0, -0.6, 0.02]), add(h.at, [0.02, 0.5, 0.02]), add(h.at, [0.06, 1.05, 0])], [0.045, 0.05, 0.04], wood, {
        sides: 6,
        round: true,
      });
      B.ball(h.bone, add(h.at, [0.06, 1.15, 0]), 0.11, REGION.core, 0.02);
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'mercador': {
      // Dona Fivela: a round furry merchant with a blue hat and an overstuffed backpack.
      const c = { body: 0xc98a5a, belly: 0xf3dcc0, accent: 0x3f5f8f, dark: 0x5a2e1f, core: 0xffc94d, light: 0xd9c7a0 };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.36, r: 0.62, len: 0.5, head: 0.4, arm: 0.55, ears: 'redonda' };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.ball(v.head, v.at(0, 0.62, -0.05), v.r * 1.35, REGION.accent, 0.03, [1, 0.12, 1], 0);
      B.limb(v.head, v.at(0, 0.6, -0.05), v.at(0, 1.15, -0.1), v.r * 0.62, v.r * 0.56, REGION.accent, 0.04, 0);
      B.tube(
        v.head,
        Array.from({ length: 13 }, (_, i) => v.at(Math.sin((i / 12) * Math.PI * 2) * 0.66, 0.74, -0.05 + Math.cos((i / 12) * Math.PI * 2) * 0.66)),
        new Array(13).fill(v.r * 0.07),
        hexLinear(c.core),
        { sides: 5 },
      );
      const bag = hexLinear(0x8a5a35);
      B.tube(
        v.chest,
        [
          [0, 0.75, -0.62],
          [0, 1.25, -0.68],
          [0, 1.55, -0.62],
        ],
        [0.42, 0.46, 0.38],
        bag,
        { sides: 8, round: true },
      );
      B.tube(
        v.chest,
        [
          [-0.55, 1.75, -0.66],
          [0.55, 1.75, -0.66],
        ],
        [0.13, 0.13],
        hexLinear(c.light),
        { sides: 8, round: true },
      );
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'ferreiro': {
      // Seu Malho: a stocky mole smith with an apron, goggles and a hammer.
      const c = { body: 0x5e4a3e, belly: 0xe8a7a0, accent: 0x7a4a2a, dark: 0x2a2224, core: 0x9fe8ff, light: 0xf3e3d0 };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.4, r: 0.66, len: 0.55, head: 0.42, arm: 0.62 };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.ball(v.chest, [0, 0.82, 0.38], 0.55, REGION.accent, 0.04, [1.05, 1.25, 0.42], 0);
      B.limb(v.head, v.at(0, -0.15, 0.7), v.at(0, -0.2, 1.25), v.r * 0.3, v.r * 0.2, REGION.belly, 0.08, 0);
      B.ball(v.head, v.at(0, -0.2, 1.3), v.r * 0.14, REGION.belly, 0.04);
      const band = hexLinear(0x3a3a40);
      B.tube(
        v.head,
        Array.from({ length: 13 }, (_, i) => v.at(Math.sin((i / 12) * Math.PI * 2) * 0.98, 0.42, Math.cos((i / 12) * Math.PI * 2) * 0.98)),
        new Array(13).fill(v.r * 0.07),
        band,
        { sides: 5 },
      );
      for (const s of [1, -1]) B.ball(v.head, v.at(s * 0.38, 0.42, 0.95), v.r * 0.2, REGION.core, 0.02, [1, 1, 0.45]);
      const h = v.hands[1];
      B.tube(h.bone, [add(h.at, [0, -0.15, 0]), add(h.at, [0, 0.55, 0.12])], [0.04, 0.045], hexLinear(0x6b4a30), { sides: 6 });
      B.tube(h.bone, [add(h.at, [-0.17, 0.6, 0.13]), add(h.at, [0.17, 0.6, 0.13])], [0.1, 0.1], hexLinear(0x8d9198), { sides: 6 });
      for (const s of [1, -1]) {
        const hh = v.hands[s];
        for (const f of [-1, 0, 1])
          B.tube(hh.bone, [add(hh.at, [s * f * 0.05, -0.08, 0.04]), add(hh.at, [s * f * 0.06, -0.18, 0.1])], [0.025, 0.002], hexLinear(0xf3e3d0), { sides: 5 });
      }
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'trigal': {
      // Trigal's chief: a rabbit farmer in a green dress and a straw hat, with a hoe.
      const c = { body: 0xd9c3a0, belly: 0xf3e6cc, accent: 0x6f9a4a, dark: 0x5a3e22, core: 0xffe27a, light: 0xe8c86a };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.5, r: 0.42, len: 0.55, head: 0.36, arm: 0.55, robe: true, ears: 'coelho' };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.limb(v.hips, [0, 0.1, 0], [0, 0.95, 0], 0.62, 0.42, REGION.accent, 0.08, 0);
      B.ball(v.head, v.at(0, 0.55, 0), v.r * 1.75, REGION.light, 0.03, [1, 0.08, 1], 0);
      B.ball(v.head, v.at(0, 0.8, -0.02), v.r * 0.75, REGION.light, 0.05, [1, 0.6, 1], 0);
      const h = v.hands[1];
      B.tube(h.bone, [add(h.at, [0, -0.8, 0]), add(h.at, [0, 0.9, 0])], [0.035, 0.035], hexLinear(0x7a5332), { sides: 5 });
      B.tube(h.bone, [add(h.at, [0, 0.9, 0]), add(h.at, [0, 0.95, 0.22])], [0.07, 0.02], hexLinear(0xc9a25a), { sides: 4 });
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'nevasco': {
      // Nevasco's elder: a big round snow-furred yeti with a blue scarf and little horns.
      const c = { body: 0xeef4fb, belly: 0xc8d8e8, accent: 0x3f6fb0, dark: 0x7f93a8, core: 0x9fe8ff, light: 0xffffff };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.42, r: 0.8, len: 0.7, head: 0.42, arm: 0.75, ears: 'redonda' };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.tube(
        v.chest,
        Array.from({ length: 15 }, (_, i) => [Math.sin((i / 14) * Math.PI * 2) * 0.56, v.top - 0.02, 0.02 + Math.cos((i / 14) * Math.PI * 2) * 0.52] as V3),
        new Array(15).fill(0.13),
        hexLinear(c.accent),
        { sides: 7 },
      );
      B.tube(
        v.chest,
        [
          [0.3, v.top - 0.05, 0.5],
          [0.38, v.top - 0.5, 0.62],
        ],
        [0.12, 0.1],
        hexLinear(c.accent),
        { sides: 6, round: true },
      );
      for (const s of [1, -1])
        B.tube(
          v.head,
          [v.at(s * 0.6, 0.6, -0.1), v.at(s * 0.85, 1.0, -0.15), v.at(s * 0.8, 1.25, -0.3)],
          [v.r * 0.14, v.r * 0.09, 0.003],
          hexLinear(0xc9d6e2),
          { sides: 7 },
        );
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'zaira': {
      // Zaira, keeper of the oasis: a slender lizard in an orange robe and a turban with a gem.
      const c = { body: 0x6fb08a, belly: 0xd8e8b0, accent: 0xd9643a, dark: 0x2f5a40, core: 0xffb347, light: 0xf3e3c0 };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.55, r: 0.36, len: 0.6, head: 0.33, arm: 0.58, robe: true };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.limb(v.hips, [0, 0.08, 0], [0, 1.0, 0], 0.5, 0.36, REGION.accent, 0.08, 0);
      B.limb(v.head, v.at(-0.8, 0.45, 0), v.at(0.8, 0.45, 0), v.r * 0.42, v.r * 0.42, REGION.light, 0.12, 0);
      B.ball(v.head, v.at(0, 0.62, -0.1), v.r * 0.75, REGION.light, 0.1, [1, 0.6, 1], 0);
      B.ball(v.head, v.at(0, 0.55, 0.78), v.r * 0.14, REGION.core, 0.02);
      let prev = v.hips;
      let last: V3 = [0, 0.45, -0.3];
      for (let i = 1; i <= 4; i++) {
        const p: V3 = [0, 0.45 - i * 0.08, -0.3 - i * 0.24];
        const b = B.bone('tail', prev, last, 0, i);
        B.limb(b, last, p, 0.16 * (1 - (i - 1) * 0.2), 0.16 * (1 - i * 0.2), REGION.body, 0.05);
        prev = b;
        last = p;
      }
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'moleiro': {
      // Grão, the miller: a stout mole in a flour-white apron and a flat cap, a sack on his back.
      const c = { body: 0x6b5a52, belly: 0xf2ece0, accent: 0x8a6a3a, dark: 0x3a2a22, core: 0xffd27a, light: 0xe8dcc0 };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.4, r: 0.6, len: 0.5, head: 0.36, arm: 0.55, ears: 'redonda' };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.ball(v.chest, [0, 0.72, 0.3], 0.55, REGION.belly, 0.06, [1, 1.1, 0.5], 0);
      B.ball(v.head, v.at(0, 0.62, 0.05), v.r * 1.1, REGION.accent, 0.04, [1, 0.32, 1.12], 0);
      B.ball(v.head, v.at(0, 0.55, 0.75), v.r * 0.5, REGION.accent, 0.03, [1.1, 0.12, 0.6], 0);
      B.ball(v.head, v.at(0, -0.1, 1.02), v.r * 0.18, REGION.core, 0.04, [1.3, 0.9, 1]);
      B.ball(v.chest, [0, 1.05, -0.62], 0.42, REGION.light, 0.12, [1, 1.15, 0.75], 0);
      B.ball(v.chest, [0, 1.48, -0.6], 0.16, REGION.light, 0.1, [1.2, 0.6, 1], 0);
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'colmeia': {
      // Tita Colmeia: a round beekeeper with a striped body, a veiled wide hat, antennae and little wings.
      const c = { body: 0xf2c14a, belly: 0xfff0b8, accent: 0xf4f1e6, dark: 0x3a2a14, core: 0xffb347, light: 0xdff2ff };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.42, r: 0.5, len: 0.55, head: 0.36, arm: 0.5 };
      const v = villager(B, o, VILLAGER_FACES[id]);
      for (let i = 0; i < 3; i++)
        B.tube(
          v.chest,
          Array.from({ length: 13 }, (_, k) => [Math.sin((k / 12) * Math.PI * 2) * 0.5, 0.62 + i * 0.2, Math.cos((k / 12) * Math.PI * 2) * 0.49] as V3),
          new Array(13).fill(0.05),
          hexLinear(c.dark),
          { sides: 5 },
        );
      for (const sd of [1, -1]) {
        B.ball(v.chest, [sd * 0.35, 1.05, -0.5], 0.3, REGION.light, 0.05, [0.35, 1, 0.75], 0);
        B.tube(v.head, [v.at(sd * 0.25, 0.8, 0.2), v.at(sd * 0.45, 1.45, 0.35)], [0.03, 0.025], hexLinear(c.dark), { sides: 4 });
        B.ball(v.head, v.at(sd * 0.46, 1.5, 0.36), v.r * 0.13, REGION.dark, 0.02);
      }
      B.ball(v.head, v.at(0, 0.6, 0), v.r * 1.7, REGION.accent, 0.03, [1, 0.08, 1], 0);
      B.ball(v.head, v.at(0, 0.82, 0), v.r * 0.7, REGION.accent, 0.05, [1, 0.6, 1], 0);
      const h = v.hands[1];
      B.ball(h.bone, add(h.at, [0, -0.05, 0.1]), 0.16, REGION.core, 0.06, [1, 1.2, 1]);
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'bruma': {
      // Bruma, the ice fisher: a grey-blue seal in a red knit cap with a pompom, holding a rod.
      const c = { body: 0x8aa0b4, belly: 0xdfe8ee, accent: 0xc0443a, dark: 0x3c4c5c, core: 0x9fe8ff, light: 0xffffff };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.38, r: 0.58, len: 0.6, head: 0.38, arm: 0.5 };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.ball(v.head, v.at(0, 0.55, -0.05), v.r * 1.05, REGION.accent, 0.05, [1, 0.62, 1], 0);
      B.tube(
        v.head,
        Array.from({ length: 13 }, (_, k) => v.at(Math.sin((k / 12) * Math.PI * 2) * 0.98, 0.3, -0.05 + Math.cos((k / 12) * Math.PI * 2) * 0.98)),
        new Array(13).fill(v.r * 0.12),
        hexLinear(c.light),
        { sides: 5 },
      );
      B.ball(v.head, v.at(0, 1.25, -0.1), v.r * 0.32, REGION.light, 0.12);
      for (const sd of [1, -1]) B.tube(v.head, [v.at(sd * 0.3, -0.35, 0.95), v.at(sd * 0.85, -0.45, 1.05)], [0.012, 0.006], hexLinear(c.light), { sides: 3 });
      const h = v.hands[1];
      B.tube(h.bone, [add(h.at, [0, -0.2, 0]), add(h.at, [0, 0.6, 0.4]), add(h.at, [0, 1.1, 1.0])], [0.03, 0.025, 0.015], hexLinear(0x7a5332), { sides: 5 });
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'tecela': {
      // Vovó Lã, the weaver: an old sheep with fluffy wool, a shawl and a ball of yarn.
      const c = { body: 0x5a4a44, belly: 0xc9b8a8, accent: 0x8a4ab0, dark: 0x2e2420, core: 0xff8fb0, light: 0xf6f1ea };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.4, r: 0.5, len: 0.5, head: 0.32, lean: 0.12, arm: 0.5, robe: true, ears: 'redonda' };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.limb(v.hips, [0, 0.1, 0], [0, 0.85, 0], 0.6, 0.45, REGION.accent, 0.08, 0);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        B.ball(v.chest, [Math.sin(a) * 0.5, 0.74 + (i % 3) * 0.1, Math.cos(a) * 0.44 - 0.04], 0.26, REGION.light, 0.14, [1, 0.9, 1], 0);
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        B.ball(v.head, v.at(Math.sin(a) * 0.58, 0.72 + (i % 2) * 0.12, Math.cos(a) * 0.36 - 0.26), v.r * 0.42, REGION.light, 0.14, [1, 0.9, 1], 0);
      }
      for (const sd of [1, -1])
        B.tube(
          v.head,
          [v.at(sd * 0.7, 0.3, -0.1), v.at(sd * 1.0, -0.05, 0.2), v.at(sd * 0.85, -0.4, 0.3)],
          [v.r * 0.16, v.r * 0.14, v.r * 0.08],
          hexLinear(0xc9a25a),
          {
            sides: 6,
          },
        );
      const h = v.hands[1];
      B.ball(h.bone, add(h.at, [0, 0, 0.1]), 0.17, REGION.core, 0.1);
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'duna': {
      // Duna, the caravan guide: a slim fennec with huge ears, a scarf and goggles on the forehead.
      const c = { body: 0xe8c08a, belly: 0xfff0d8, accent: 0x2f8a8a, dark: 0x6a4a2a, core: 0x9fe8ff, light: 0xf3e3c0 };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.55, r: 0.36, len: 0.55, head: 0.32, arm: 0.6 };
      const v = villager(B, o, VILLAGER_FACES[id]);
      for (const sd of [1, -1]) {
        B.limb(v.head, v.at(sd * 0.45, 0.6, -0.05), v.at(sd * 1.15, 1.75, -0.1), v.r * 0.45, v.r * 0.1, REGION.body, 0.05);
        B.limb(v.head, v.at(sd * 0.5, 0.75, 0.04), v.at(sd * 1.05, 1.55, 0.0), v.r * 0.28, v.r * 0.05, REGION.belly, 0.03, 0);
        B.ball(v.head, v.at(sd * 0.36, 0.62, 0.72), v.r * 0.22, REGION.core, 0.03, [1, 1, 0.5]);
      }
      B.tube(v.head, [v.at(-0.62, 0.62, 0.45), v.at(0, 0.7, 0.8), v.at(0.62, 0.62, 0.45)], [0.025, 0.025, 0.025], hexLinear(c.dark), { sides: 4 });
      B.tube(
        v.chest,
        Array.from({ length: 13 }, (_, k) => [Math.sin((k / 12) * Math.PI * 2) * 0.32, v.top - 0.04, 0.02 + Math.cos((k / 12) * Math.PI * 2) * 0.3] as V3),
        new Array(13).fill(0.1),
        hexLinear(c.accent),
        { sides: 6 },
      );
      B.tube(
        v.chest,
        [
          [0.18, v.top - 0.05, 0.3],
          [0.32, v.top - 0.55, 0.12],
          [0.36, v.top - 0.8, -0.05],
        ],
        [0.1, 0.08, 0.05],
        hexLinear(c.accent),
        { sides: 6 },
      );
      let prev = v.hips;
      let last: V3 = [0, 0.55, -0.25];
      for (let i = 1; i <= 3; i++) {
        const p: V3 = [0, 0.55 - i * 0.12, -0.25 - i * 0.22];
        const b = B.bone('tail', prev, last, 0, i);
        B.limb(b, last, p, 0.14 + i * 0.03, 0.16 + i * 0.03, i === 3 ? REGION.belly : REGION.body, 0.06);
        prev = b;
        last = p;
      }
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'ferrolho': {
      // Ferrolho, the tinkerer: an armadillo with banded plates on the back, a tool belt and a big wrench.
      const c = { body: 0xb08a6a, belly: 0xe8d4b8, accent: 0x7a6a5a, dark: 0x4a3a2a, core: 0xffc94d, light: 0xc8ccd2 };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.4, r: 0.55, len: 0.55, head: 0.33, arm: 0.55, ears: 'redonda' };
      const v = villager(B, o, VILLAGER_FACES[id]);
      for (let i = 0; i < 5; i++) B.ball(v.chest, [0, 0.55 + i * 0.17, -0.3], 0.56 - Math.abs(i - 2) * 0.04, REGION.accent, 0.03, [1.05, 0.28, 0.85], 0);
      B.tube(
        v.hips,
        Array.from({ length: 13 }, (_, k) => [Math.sin((k / 12) * Math.PI * 2) * 0.57, 0.5, Math.cos((k / 12) * Math.PI * 2) * 0.56] as V3),
        new Array(13).fill(0.07),
        hexLinear(c.dark),
        { sides: 5 },
      );
      B.ball(v.hips, [0.42, 0.42, 0.35], 0.1, REGION.light, 0.04, [1, 1.3, 0.6]);
      B.ball(v.hips, [-0.4, 0.42, 0.38], 0.09, REGION.core, 0.04, [1, 1.3, 0.6]);
      const h = v.hands[1];
      B.tube(h.bone, [add(h.at, [0, -0.1, 0.02]), add(h.at, [0, 0.55, 0.05])], [0.04, 0.04], hexLinear(c.light), { sides: 5 });
      B.ball(h.bone, add(h.at, [0, 0.62, 0.05]), 0.1, REGION.light, 0.03, [1.4, 0.6, 0.6]);
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
    case 'pipo':
    default: {
      // Pipo: the small lost peddler with a pointy purple hat and a backpack.
      const c = { body: 0xb07a4a, belly: 0xf0d8b8, accent: 0x6a4ab0, dark: 0x4a2a18, core: 0xffe27a, light: 0xd9c7a0 };
      const B = new Builder(colors(c));
      const o: Body = { hip: 0.24, r: 0.32, len: 0.28, head: 0.3, arm: 0.3, ears: 'redonda' };
      const v = villager(B, o, VILLAGER_FACES[id]);
      B.ball(v.head, v.at(0, 0.6, -0.05), v.r * 1.25, REGION.accent, 0.03, [1, 0.12, 1], 0);
      B.limb(v.head, v.at(0, 0.62, -0.05), v.at(0.15, 1.7, -0.4), v.r * 0.7, v.r * 0.08, REGION.accent, 0.05, 0);
      B.ball(v.head, v.at(0.17, 1.75, -0.43), v.r * 0.12, REGION.core, 0.02);
      B.tube(
        v.chest,
        [
          [0, 0.3, -0.36],
          [0, 0.6, -0.4],
          [0, 0.78, -0.36],
        ],
        [0.24, 0.26, 0.2],
        hexLinear(0x8a5a35),
        { sides: 8, round: true },
      );
      return finish(B, v, o, { body: c.body, belly: c.belly, accent: c.accent, core: c.core });
    }
  }
}
