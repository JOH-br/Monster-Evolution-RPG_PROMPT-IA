import * as THREE from 'three';
import { clamp, damp } from '../core/math';
import type { EarStyle, HornStyle, MonsterLook } from '../data/species';

/** Look used on the title screen, before anything hatches. */
export const NEUTRAL_LOOK: MonsterLook = {
  body: 0xd9c7a0,
  belly: 0xfff1d6,
  accent: 0x6fc7bb,
  core: 0xffb347,
  horns: 'chifres',
  ears: 'orelha',
  earScale: 1,
  tailScale: 1,
  bodyScale: [1, 1, 1],
};

export interface MonsterPose {
  /** Horizontal speed divided by walk speed (0 idle, 1 walking, about 1.7 sprinting). */
  speedNorm: number;
  grounded: boolean;
  swimming: boolean;
  landed: boolean;
  /** Leaning back before a bite (wild monsters). */
  windup?: boolean;
}

const mat = (color: number, emissive = 0): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, emissive, emissiveIntensity: emissive ? 1.2 : 0 });

/** Base pose of the ears per style: rotation around z, tilt around x and flap amplitude. */
const EAR_POSE: Record<EarStyle, { rotZ: number; rotX: number; y: number; flatten: number; flap: number }> = {
  orelha: { rotZ: 1.15, rotX: 0, y: 0.9, flatten: 0.35, flap: 0.08 },
  barbatana: { rotZ: 1.45, rotX: 0.5, y: 0.62, flatten: 0.25, flap: 0.12 },
  asa: { rotZ: 0.75, rotX: -0.5, y: 0.82, flatten: 0.18, flap: 0.3 },
};

/**
 * Original low-poly hatchling built from primitives. Faces +z; feet at y = 0.
 * Each species changes colours and a few parts (horns, ears, tail, proportions).
 */
export class MonsterModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly torso: THREE.Mesh;
  private readonly footL: THREE.Mesh;
  private readonly footR: THREE.Mesh;
  private readonly tail = new THREE.Group();
  private readonly earL: THREE.Mesh;
  private readonly earR: THREE.Mesh;
  private readonly head = new THREE.Group();
  private readonly hornSlot = new THREE.Group();
  private readonly materials = {
    body: mat(0xffffff),
    belly: mat(0xffffff),
    accent: mat(0xffffff),
    core: mat(0xffffff, 0xffffff),
  };
  private earPose = EAR_POSE.orelha;
  private phase = 0;
  private squash = 0;
  private time = 0;
  private lean = 0;
  private pulse = 0;
  private lunge = 0;
  private flash = 0;
  private rear = 0;

  constructor(look: MonsterLook = NEUTRAL_LOOK) {
    const white = mat(0xffffff);
    const dark = mat(0x1b1b24);

    this.torso = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), this.materials.body);
    this.torso.position.y = 0.68;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8), this.materials.belly);
    belly.scale.set(1, 1, 0.55);
    belly.position.set(0, 0.6, 0.38);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), white);
      eye.position.set(0.24 * side, 0.86, 0.5);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), dark);
      pupil.position.set(0.25 * side, 0.87, 0.62);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 4), white);
      shine.position.set(0.22 * side, 0.92, 0.68);
      this.head.add(eye, pupil, shine);
    }
    this.head.add(this.hornSlot);

    const ear = () => new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), this.materials.accent);
    this.earL = ear();
    this.earR = ear();

    const foot = (side: number) => {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), this.materials.body);
      f.scale.set(1, 0.6, 1.35);
      f.position.set(0.28 * side, 0.1, 0.12);
      return f;
    };
    this.footL = foot(-1);
    this.footR = foot(1);

    const tailBase = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.75, 7), this.materials.body);
    // Cone tip (+y) rotated to point backwards (-z) and slightly up.
    tailBase.rotation.x = -Math.PI / 2 + 0.45;
    tailBase.position.set(0, 0.12, -0.32);
    const tip = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), this.materials.core);
    tip.position.set(0, 0.32, -0.68);
    this.tail.add(tailBase, tip);
    this.tail.position.set(0, 0.42, -0.5);

    this.body.add(this.torso, belly, this.head, this.earL, this.earR, this.tail);
    this.root.add(this.body, this.footL, this.footR);
    this.root.name = 'player-monster';
    this.setLook(look);
  }

  setLook(look: MonsterLook): void {
    this.materials.body.color.setHex(look.body);
    this.materials.belly.color.setHex(look.belly);
    this.materials.accent.color.setHex(look.accent);
    this.materials.core.color.setHex(look.core);
    this.materials.core.emissive.setHex(look.core);

    const [sx, sy, sz] = look.bodyScale;
    this.torso.scale.set(sx, 0.92 * sy, 1.05 * sz);
    this.tail.scale.setScalar(look.tailScale);

    this.earPose = EAR_POSE[look.ears];
    for (const [ear, side] of [
      [this.earL, -1],
      [this.earR, 1],
    ] as const) {
      ear.scale.set(look.earScale, look.earScale, this.earPose.flatten * look.earScale);
      ear.position.set(0.58 * side * sx, this.earPose.y, -0.05);
      ear.rotation.set(this.earPose.rotX, 0, -this.earPose.rotZ * side);
    }

    this.buildHorns(look.horns);
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
  }

  /** Quick forward lunge (melee attack or cast). */
  attack(): void {
    this.lunge = 1;
  }

  /** Red flash when taking damage. */
  hurt(): void {
    this.flash = 1;
  }

  /** Short glow and bounce, e.g. on level up or right after hatching. */
  celebrate(): void {
    this.pulse = 1;
  }

  private buildHorns(style: HornStyle): void {
    for (const child of [...this.hornSlot.children]) {
      this.hornSlot.remove(child);
      (child as THREE.Mesh).geometry?.dispose();
    }
    const accent = this.materials.accent;
    const core = this.materials.core;
    switch (style) {
      case 'chifres':
        for (const side of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 6), accent);
          horn.position.set(0.2 * side, 1.27, 0.02);
          horn.rotation.z = -0.35 * side;
          this.hornSlot.add(horn);
        }
        break;
      case 'antenas':
        for (const side of [-1, 1]) {
          const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.45, 5), accent);
          stalk.position.set(0.16 * side, 1.4, 0.05);
          stalk.rotation.z = -0.3 * side;
          const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), core);
          bulb.position.set(0.23 * side, 1.62, 0.05);
          this.hornSlot.add(stalk, bulb);
        }
        break;
      case 'crista':
        for (let i = 0; i < 3; i++) {
          const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1 - i * 0.015, 0.34 - i * 0.06, 4), accent);
          fin.scale.z = 0.35;
          fin.position.set(0, 1.3 - i * 0.12, 0.12 - i * 0.24);
          fin.rotation.x = -0.35 - i * 0.25;
          this.hornSlot.add(fin);
        }
        break;
      case 'coroa':
        // Ring of small glowing points: the Nobre forms.
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26 + (i % 2) * 0.08, 5), i % 2 ? core : accent);
          tip.position.set(Math.sin(a) * 0.24, 1.32, Math.cos(a) * 0.2 - 0.02);
          tip.rotation.set(Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25);
          this.hornSlot.add(tip);
        }
        break;
      case 'galhada':
        // Branching antlers: the Bravio forms.
        for (const side of [-1, 1]) {
          const main = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.55, 5), accent);
          main.position.set(0.24 * side, 1.42, 0);
          main.rotation.z = -0.55 * side;
          this.hornSlot.add(main);
          for (const [h, len] of [
            [0.12, 0.22],
            [0.26, 0.18],
          ] as const) {
            const prong = new THREE.Mesh(new THREE.ConeGeometry(0.03, len, 5), accent);
            prong.position.set((0.24 + h * 0.75) * side, 1.42 + h * 0.6, 0.02);
            prong.rotation.z = 0.25 * side;
            this.hornSlot.add(prong);
          }
        }
        break;
      case 'nenhum':
        break;
    }
  }

  animate(dt: number, pose: MonsterPose): void {
    this.time += dt;
    const move = clamp(pose.speedNorm, 0, 1.8);
    const walking = move > 0.08 && (pose.grounded || pose.swimming);
    this.phase += dt * (walking ? 7 + move * 5 : 0);

    if (pose.landed) this.squash = 1;
    this.squash += (0 - this.squash) * damp(10, dt);
    this.pulse = Math.max(0, this.pulse - dt * 0.8);

    let bob: number;
    if (pose.swimming) bob = Math.sin(this.time * 3) * 0.05 - 0.05;
    else if (walking) bob = Math.abs(Math.sin(this.phase)) * 0.12 * Math.min(1, move);
    else bob = Math.sin(this.time * 2) * 0.015;
    // Celebration: three little hops that fade out.
    bob += Math.abs(Math.sin(this.pulse * Math.PI * 3)) * 0.25 * this.pulse;
    this.body.position.y = bob;
    this.lunge = Math.max(0, this.lunge - dt * 4);
    this.body.position.z = Math.sin(this.lunge * Math.PI) * 0.4;
    this.flash = Math.max(0, this.flash - dt * 4);
    this.materials.body.emissive.setRGB(this.flash * 0.9, this.flash * 0.15, this.flash * 0.1);
    this.materials.body.emissiveIntensity = this.flash > 0 ? 1 : 0;

    const air = !pose.grounded && !pose.swimming;
    const sx = 1 + this.squash * 0.16 - (air ? 0.05 : 0);
    const sy = 1 - this.squash * 0.2 + (air ? 0.08 : 0) + (walking ? 0 : Math.sin(this.time * 2) * 0.012);
    this.body.scale.set(sx, sy, sx);
    this.materials.core.emissiveIntensity = 1.2 + this.pulse * 2.5;

    this.lean += (move * 0.12 - this.lean) * damp(8, dt);
    this.rear += ((pose.windup ? 1 : 0) - this.rear) * damp(14, dt);
    this.body.rotation.x = this.lean - this.rear * 0.45 + Math.sin(this.lunge * Math.PI) * 0.3;

    const stride = walking && !pose.swimming ? Math.sin(this.phase) * 0.2 * Math.min(1, move) : 0;
    this.footL.position.z = 0.12 + stride;
    this.footR.position.z = 0.12 - stride;
    this.footL.position.y = 0.1 + Math.max(0, stride) * 0.4;
    this.footR.position.y = 0.1 + Math.max(0, -stride) * 0.4;
    this.footL.visible = this.footR.visible = !pose.swimming;

    this.tail.rotation.y = Math.sin(this.time * 3 + this.phase * 0.5) * (0.25 + move * 0.1);
    const flap =
      Math.sin(this.time * (this.earPose === EAR_POSE.asa ? 6 : 2.5)) * this.earPose.flap + (air ? 0.35 : 0);
    this.earL.rotation.z = this.earPose.rotZ + flap;
    this.earR.rotation.z = -this.earPose.rotZ - flap;
  }
}
