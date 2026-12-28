import * as THREE from 'three';
import type { Bush } from '../world/bushes';
import { VEIN_COLOR, type Vein } from '../world/veins';

const lambert = (color: number, emissive = 0): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, emissive, emissiveIntensity: emissive ? 1 : 0 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** Anvil, workbench and a small brazier: where the forge opens. */
export function buildForge(): THREE.Group {
  const g = new THREE.Group();
  const metal = lambert(0x5d6168);
  const wood = lambert(0x7a5332);
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.55, 8), wood, 0, 0.28, 0));
  g.add(mesh(new THREE.BoxGeometry(0.9, 0.26, 0.42), metal, 0, 0.68, 0));
  const horn = mesh(new THREE.ConeGeometry(0.16, 0.5, 6), metal, 0.65, 0.7, 0);
  horn.rotation.z = -Math.PI / 2;
  g.add(horn);
  g.add(mesh(new THREE.BoxGeometry(1.7, 0.12, 0.8), wood, -0.2, 0.95, -1.3));
  for (const [x, z] of [
    [-0.95, -1.0],
    [0.55, -1.0],
    [-0.95, -1.6],
    [0.55, -1.6],
  ])
    g.add(mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), wood, x, 0.45, z));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.12, 0.2), lambert(0x9aa0a8), -0.6, 1.07, -1.25));
  g.add(mesh(new THREE.OctahedronGeometry(0.12, 0), lambert(0xbfe6ff, 0x3a6f8f), 0.1, 1.1, -1.35));
  g.add(mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.45, 8), metal, -1.2, 0.23, 0.2));
  const coal = mesh(new THREE.IcosahedronGeometry(0.22, 0), lambert(0xff7a2a, 0xff4a0a), -1.2, 0.5, 0.2);
  g.add(coal);
  g.userData.coal = coal;
  g.name = 'forja';
  return g;
}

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

/** Ore veins: a grey boulder each, with glinting crystals of the biome's colour while ready. */
export class VeinField {
  readonly group = new THREE.Group();
  private readonly crystals: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v = new THREE.Vector3();
  private readonly sc = new THREE.Vector3();

  constructor(private readonly veins: readonly Vein[]) {
    const rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.85, 0), lambert(0x6f6a66), veins.length);
    veins.forEach((b, i) => {
      this.m.compose(this.v.set(b.x, b.y + 0.35, b.z), this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 2.1), this.sc.set(1.2, 0.75, 1.0));
      rock.setMatrixAt(i, this.m);
    });
    rock.castShadow = true;
    rock.receiveShadow = true;
    rock.computeBoundingSphere();
    this.crystals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x333333, flatShading: true }), veins.length * 3);
    this.crystals.frustumCulled = false;
    this.group.add(rock, this.crystals);
    this.group.name = 'veios';
  }

  setReady(isReady: (id: string) => boolean): void {
    let n = 0;
    const offsets: Array<[number, number, number, number]> = [
      [0.45, 0.85, 0.2, 0],
      [-0.35, 0.8, 0.35, 1],
      [0.05, 1.0, -0.3, 2],
    ];
    const color = new THREE.Color();
    for (const b of this.veins) {
      if (!isReady(b.id)) continue;
      color.setHex(VEIN_COLOR[b.biome]);
      for (const [ox, oy, oz, k] of offsets) {
        this.m.compose(this.v.set(b.x + ox, b.y + oy, b.z + oz), this.q.setFromAxisAngle(new THREE.Vector3(0.3, 1, 0.2).normalize(), k * 1.3), this.sc.set(0.8, 1.5, 0.8));
        this.crystals.setMatrixAt(n, this.m);
        this.crystals.setColorAt(n, color);
        n++;
      }
    }
    this.crystals.count = n;
    this.crystals.instanceMatrix.needsUpdate = true;
    if (this.crystals.instanceColor) this.crystals.instanceColor.needsUpdate = true;
  }
}
