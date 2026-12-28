import * as THREE from 'three';
import type { NpcId } from '../data/npcs';
import type { Bush } from '../world/bushes';

const lambert = (color: number, emissive = 0): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, emissive, emissiveIntensity: emissive ? 1 : 0 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function eyes(group: THREE.Group, y: number, z: number, spread: number, size = 0.09): void {
  const white = lambert(0xffffff);
  const dark = lambert(0x1b1b24);
  for (const s of [-1, 1]) {
    group.add(mesh(new THREE.SphereGeometry(size, 8, 6), white, spread * s, y, z));
    group.add(mesh(new THREE.SphereGeometry(size * 0.5, 6, 5), dark, spread * s, y, z + size * 0.7));
  }
}

/** Old turtle-like sage with a moss shell, a long beard and a staff. */
function buildGuide(): THREE.Group {
  const g = new THREE.Group();
  const skin = lambert(0x8fb07a);
  const shell = lambert(0x5d6b3a);
  const moss = lambert(0x7fa04f);
  const beard = lambert(0xeeeae0);
  const wood = lambert(0x7a5332);
  const shellMesh = mesh(new THREE.SphereGeometry(0.85, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2), shell, 0, 0.55, -0.1);
  shellMesh.scale.set(1, 1.05, 1.1);
  g.add(shellMesh);
  g.add(mesh(new THREE.SphereGeometry(0.4, 8, 5), moss, 0.2, 1.35, -0.1));
  g.add(mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.25, 10), skin, 0, 0.5, -0.1));
  const head = new THREE.Group();
  head.add(mesh(new THREE.SphereGeometry(0.36, 10, 8), skin, 0, 0, 0));
  eyes(head, 0.08, 0.28, 0.14);
  const b = mesh(new THREE.ConeGeometry(0.2, 0.55, 6), beard, 0, -0.33, 0.2);
  b.rotation.x = Math.PI;
  head.add(b);
  head.position.set(0, 1.0, 0.75);
  g.add(head);
  for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.2, 8, 6), skin, 0.55 * s, 0.18, 0.4));
  const staff = mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.1, 6), wood, 0.85, 1.05, 0.55);
  staff.rotation.z = -0.08;
  g.add(staff);
  g.add(mesh(new THREE.IcosahedronGeometry(0.14, 0), lambert(0x9fe8ff, 0x5fc8ff), 0.92, 2.15, 0.55));
  g.userData.head = head;
  return g;
}

/** Round merchant with a hat and an overstuffed backpack. */
function buildMerchant(): THREE.Group {
  const g = new THREE.Group();
  const fur = lambert(0xc98a5a);
  const belly = lambert(0xf3dcc0);
  const hatMat = lambert(0x3f5f8f);
  const bag = lambert(0x8a5a35);
  const body = mesh(new THREE.SphereGeometry(0.7, 12, 9), fur, 0, 0.8, 0);
  body.scale.set(1, 1.05, 0.95);
  g.add(body);
  g.add(mesh(new THREE.SphereGeometry(0.5, 10, 7), belly, 0, 0.72, 0.32));
  const head = new THREE.Group();
  eyes(head, 0, 0, 0.22, 0.12);
  head.add(mesh(new THREE.SphereGeometry(0.08, 6, 5), lambert(0x5a2e1f), 0, -0.12, 0.08));
  head.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 12), hatMat, 0, 0.42, -0.45));
  head.add(mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.4, 10), hatMat, 0, 0.62, -0.45));
  head.add(mesh(new THREE.TorusGeometry(0.36, 0.04, 5, 12).rotateX(Math.PI / 2), lambert(0xffc94d), 0, 0.47, -0.45));
  head.position.set(0, 1.12, 0.58);
  g.add(head);
  const pack = mesh(new THREE.BoxGeometry(0.95, 1.1, 0.6), bag, 0, 1.0, -0.75);
  pack.rotation.x = 0.1;
  g.add(pack);
  g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.2, 8).rotateZ(Math.PI / 2), lambert(0xd9c7a0), 0, 1.65, -0.8));
  g.add(mesh(new THREE.BoxGeometry(0.35, 0.3, 0.3), lambert(0x4f8f3a), 0.35, 1.7, -0.95));
  for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.2, 8, 6), fur, 0.32 * s, 0.15, 0.25));
  g.userData.head = head;
  return g;
}

export function buildNpc(id: NpcId): THREE.Group {
  const g = id === 'guia' ? buildGuide() : buildMerchant();
  g.name = `npc-${id}`;
  return g;
}

/** Idle animation: breathing and a slow head turn towards the player. */
export function animateNpc(g: THREE.Group, t: number, lookYaw: number | null): void {
  const head = g.userData.head as THREE.Object3D | undefined;
  g.scale.y = 1 + Math.sin(t * 1.8) * 0.015;
  if (head) {
    const target = lookYaw === null ? Math.sin(t * 0.4) * 0.3 : THREE.MathUtils.clamp(lookYaw, -0.9, 0.9);
    head.rotation.y += (target - head.rotation.y) * 0.08;
  }
}

/** Campfire with flickering flames and a warm light. */
export class Campfire {
  readonly group = new THREE.Group();
  private readonly flames: THREE.Mesh[] = [];
  private readonly light: THREE.PointLight;

  constructor() {
    const wood = lambert(0x6b4a30);
    for (let i = 0; i < 4; i++) {
      const log = mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.1, 6), wood);
      log.rotation.z = Math.PI / 2 - 0.25;
      log.rotation.y = (i / 4) * Math.PI;
      log.position.y = 0.15;
      this.group.add(log);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.group.add(mesh(new THREE.DodecahedronGeometry(0.18, 0), lambert(0x8d8479), Math.cos(a) * 0.65, 0.08, Math.sin(a) * 0.65));
    }
    const colors = [0xff6a2a, 0xffa53d, 0xffe08a];
    colors.forEach((c, i) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.32 - i * 0.08, 0.9 - i * 0.2, 6), new THREE.MeshBasicMaterial({ color: c }));
      f.position.y = 0.5 - i * 0.04;
      this.flames.push(f);
      this.group.add(f);
    });
    this.light = new THREE.PointLight(0xff9a4a, 8, 12, 1.6);
    this.light.position.y = 1.1;
    this.group.add(this.light);
    this.group.name = 'campfire';
  }

  animate(t: number): void {
    this.flames.forEach((f, i) => {
      const k = 1 + Math.sin(t * (9 + i * 3) + i) * 0.12;
      f.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
      f.rotation.y = t * (1 + i * 0.5);
    });
    this.light.intensity = 7 + Math.sin(t * 11) * 0.8 + Math.sin(t * 17) * 0.5;
  }
}

/** All fruit bushes in one instanced mesh, plus berries only on the ones ready to pick. */
export class BushField {
  readonly group = new THREE.Group();
  private readonly berries: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();

  constructor(private readonly bushes: readonly Bush[]) {
    const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.75, 0), lambert(0x3f7f35), bushes.length);
    bushes.forEach((b, i) => {
      this.m.compose(
        new THREE.Vector3(b.x, b.y + 0.45, b.z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7),
        new THREE.Vector3(1.15, 0.8, 1.15),
      );
      leaves.setMatrixAt(i, this.m);
    });
    leaves.castShadow = true;
    leaves.receiveShadow = true;
    leaves.computeBoundingSphere();
    const berry = new THREE.IcosahedronGeometry(0.11, 0);
    this.berries = new THREE.InstancedMesh(berry, lambert(0xe23b3b, 0x5a0a0a), bushes.length * 5);
    this.berries.frustumCulled = false;
    this.group.add(leaves, this.berries);
    this.group.name = 'bushes';
  }

  setReady(isReady: (id: string) => boolean): void {
    let n = 0;
    const offsets = [
      [0.55, 0.6, 0.2],
      [-0.4, 0.75, 0.45],
      [0.1, 0.95, -0.5],
      [-0.55, 0.5, -0.25],
      [0.35, 0.4, 0.62],
    ];
    for (const b of this.bushes) {
      if (!isReady(b.id)) continue;
      for (const [ox, oy, oz] of offsets) {
        this.m.makeTranslation(b.x + ox, b.y + oy, b.z + oz);
        this.berries.setMatrixAt(n++, this.m);
      }
    }
    this.berries.count = n;
    this.berries.instanceMatrix.needsUpdate = true;
  }
}
