import * as THREE from 'three';
import { clamp, damp } from '../core/math';

export interface MonsterPalette {
  body: number;
  belly: number;
  accent: number;
  /** The glowing core at the tip of the tail (will follow the elemental affinity). */
  core: number;
}

export const NEUTRAL_PALETTE: MonsterPalette = { body: 0xd9c7a0, belly: 0xfff1d6, accent: 0x6fc7bb, core: 0xffb347 };

export interface MonsterPose {
  /** Horizontal speed divided by walk speed (0 idle, 1 walking, about 1.7 sprinting). */
  speedNorm: number;
  grounded: boolean;
  swimming: boolean;
  landed: boolean;
}

const mat = (color: number, emissive = 0): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, emissive, emissiveIntensity: emissive ? 1.2 : 0 });

/**
 * Original low-poly hatchling built from primitives. Faces +z; feet at y = 0.
 * Phase 2 recolours it per lineage; phase 5 swaps the whole model on evolution.
 */
export class MonsterModel {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly footL: THREE.Mesh;
  private readonly footR: THREE.Mesh;
  private readonly tail = new THREE.Group();
  private readonly earL: THREE.Mesh;
  private readonly earR: THREE.Mesh;
  private readonly materials: Record<keyof MonsterPalette, THREE.MeshLambertMaterial>;
  private phase = 0;
  private squash = 0;
  private time = 0;
  private lean = 0;

  constructor(palette: MonsterPalette = NEUTRAL_PALETTE) {
    this.materials = {
      body: mat(palette.body),
      belly: mat(palette.belly),
      accent: mat(palette.accent),
      core: mat(palette.core, palette.core),
    };
    const white = mat(0xffffff);
    const dark = mat(0x1b1b24);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), this.materials.body);
    torso.scale.set(1, 0.92, 1.05);
    torso.position.y = 0.68;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8), this.materials.belly);
    belly.scale.set(1, 1, 0.55);
    belly.position.set(0, 0.6, 0.38);

    const eyes = new THREE.Group();
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), white);
      eye.position.set(0.24 * side, 0.86, 0.5);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), dark);
      pupil.position.set(0.25 * side, 0.87, 0.62);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 4), white);
      shine.position.set(0.22 * side, 0.92, 0.68);
      eyes.add(eye, pupil, shine);
    }

    const horns = new THREE.Group();
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 6), this.materials.accent);
      horn.position.set(0.2 * side, 1.27, 0.02);
      horn.rotation.z = -0.35 * side;
      horns.add(horn);
    }

    const ear = (side: number) => {
      const e = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), this.materials.accent);
      e.scale.set(1, 1, 0.35);
      e.position.set(0.58 * side, 0.9, -0.05);
      e.rotation.z = -1.15 * side;
      return e;
    };
    this.earL = ear(-1);
    this.earR = ear(1);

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

    this.body.add(torso, belly, eyes, horns, this.earL, this.earR, this.tail);
    this.root.add(this.body, this.footL, this.footR);
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.root.name = 'player-monster';
  }

  setPalette(palette: MonsterPalette): void {
    this.materials.body.color.setHex(palette.body);
    this.materials.belly.color.setHex(palette.belly);
    this.materials.accent.color.setHex(palette.accent);
    this.materials.core.color.setHex(palette.core);
    this.materials.core.emissive.setHex(palette.core);
  }

  animate(dt: number, pose: MonsterPose): void {
    this.time += dt;
    const move = clamp(pose.speedNorm, 0, 1.8);
    const walking = move > 0.08 && (pose.grounded || pose.swimming);
    this.phase += dt * (walking ? 7 + move * 5 : 0);

    if (pose.landed) this.squash = 1;
    this.squash += (0 - this.squash) * damp(10, dt);

    let bob: number;
    if (pose.swimming) bob = Math.sin(this.time * 3) * 0.05 - 0.05;
    else if (walking) bob = Math.abs(Math.sin(this.phase)) * 0.12 * Math.min(1, move);
    else bob = Math.sin(this.time * 2) * 0.015;
    this.body.position.y = bob;

    const air = !pose.grounded && !pose.swimming;
    const sx = 1 + this.squash * 0.16 - (air ? 0.05 : 0);
    const sy = 1 - this.squash * 0.2 + (air ? 0.08 : 0) + (walking ? 0 : Math.sin(this.time * 2) * 0.012);
    this.body.scale.set(sx, sy, sx);

    this.lean += (move * 0.12 - this.lean) * damp(8, dt);
    this.body.rotation.x = this.lean;

    const stride = walking && !pose.swimming ? Math.sin(this.phase) * 0.2 * Math.min(1, move) : 0;
    this.footL.position.z = 0.12 + stride;
    this.footR.position.z = 0.12 - stride;
    this.footL.position.y = 0.1 + Math.max(0, stride) * 0.4;
    this.footR.position.y = 0.1 + Math.max(0, -stride) * 0.4;
    this.footL.visible = this.footR.visible = !pose.swimming;

    this.tail.rotation.y = Math.sin(this.time * 3 + this.phase * 0.5) * (0.25 + move * 0.1);
    const flap = Math.sin(this.time * 2.5) * 0.08 + (air ? 0.35 : 0);
    this.earL.rotation.z = 1.15 + flap;
    this.earR.rotation.z = -1.15 - flap;
  }
}
