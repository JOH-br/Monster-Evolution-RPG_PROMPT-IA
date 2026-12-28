import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DECOR_CELL, DECOR_KINDS, decorAt, PROP_KINDS, splitProps, type DecorKind, type Prop, type PropKind } from '../world/props';
import type { WorldField } from '../world/worldField';

/** Gives a geometry a flat vertex colour and makes it non-indexed so parts can be merged. */
function part(geo: THREE.BufferGeometry, hex: number, transform?: (g: THREE.BufferGeometry) => void): THREE.BufferGeometry {
  transform?.(geo);
  const g = geo.index ? geo.toNonIndexed() : geo;
  const color = new THREE.Color(hex);
  const count = g.getAttribute('position').count;
  const data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    data[i * 3] = color.r;
    data[i * 3 + 1] = color.g;
    data[i * 3 + 2] = color.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(data, 3));
  g.deleteAttribute('uv');
  return g;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('Falha ao montar geometria do cenário');
  merged.computeVertexNormals();
  return merged;
}

function propGeometry(kind: PropKind): THREE.BufferGeometry {
  switch (kind) {
    case 'arvore':
      return merge([
        part(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 6), 0x7a5332, (g) => g.translate(0, 0.7, 0)),
        part(new THREE.IcosahedronGeometry(1.15, 0), 0x4f8f3a, (g) => g.translate(0, 2.2, 0)),
        part(new THREE.IcosahedronGeometry(0.8, 0), 0x63a548, (g) => g.translate(0.35, 2.9, 0.15)),
      ]);
    case 'pinheiro':
      return merge([
        part(new THREE.CylinderGeometry(0.14, 0.2, 1.0, 6), 0x6b4a30, (g) => g.translate(0, 0.5, 0)),
        part(new THREE.ConeGeometry(1.0, 1.8, 7), 0x2f5e46, (g) => g.translate(0, 1.6, 0)),
        part(new THREE.ConeGeometry(0.75, 1.5, 7), 0x3a6d52, (g) => g.translate(0, 2.5, 0)),
        part(new THREE.ConeGeometry(0.45, 0.9, 7), 0xe9f2f7, (g) => g.translate(0, 3.25, 0)),
      ]);
    case 'cacto':
      return merge([
        part(new THREE.CylinderGeometry(0.3, 0.34, 2.2, 7), 0x5f9a4a, (g) => g.translate(0, 1.1, 0)),
        part(new THREE.SphereGeometry(0.3, 7, 5), 0x5f9a4a, (g) => g.translate(0, 2.2, 0)),
        part(new THREE.CylinderGeometry(0.17, 0.19, 0.8, 6), 0x6aa853, (g) => {
          g.rotateZ(Math.PI / 2);
          g.translate(0.55, 1.1, 0);
        }),
        part(new THREE.CylinderGeometry(0.16, 0.17, 0.75, 6), 0x6aa853, (g) => g.translate(0.88, 1.45, 0)),
      ]);
    case 'rocha':
      return merge([part(new THREE.DodecahedronGeometry(1, 0), 0x8d8479, (g) => g.scale(1.2, 0.7, 1))]);
    case 'rochaNeve':
      return merge([
        part(new THREE.DodecahedronGeometry(1, 0), 0x7f8a94, (g) => g.scale(1.2, 0.7, 1)),
        part(new THREE.DodecahedronGeometry(0.75, 0), 0xf1f6fa, (g) => {
          g.scale(1.25, 0.35, 1.05);
          g.translate(0, 0.45, 0);
        }),
      ]);
  }
}

const material = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

/** The shape a prop takes far away (phase 15): one or two pieces instead of three or four. */
function farGeometry(kind: PropKind): THREE.BufferGeometry {
  switch (kind) {
    case 'arvore':
      return merge([
        part(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 4), 0x7a5332, (g) => g.translate(0, 0.7, 0)),
        part(new THREE.IcosahedronGeometry(1.35, 0), 0x55963f, (g) => g.translate(0, 2.4, 0)),
      ]);
    case 'pinheiro':
      return merge([part(new THREE.ConeGeometry(1.0, 3.6, 5), 0x33664b, (g) => g.translate(0, 1.8, 0))]);
    case 'cacto':
      return merge([part(new THREE.CylinderGeometry(0.3, 0.34, 2.3, 5), 0x5f9a4a, (g) => g.translate(0, 1.15, 0))]);
    default:
      return propGeometry(kind);
  }
}

/**
 * Every prop of the map with a level of detail (phase 15): near ones in full and casting shadows,
 * farther ones as a simple shape without shadows, beyond the view not at all.
 * Two instanced meshes per kind, so the draw calls stay fixed; refilled when the player moves.
 */
export class PropField {
  readonly group = new THREE.Group();
  readonly counts = { near: 0, far: 0 };
  private readonly kinds: { list: Prop[]; near: THREE.InstancedMesh; far: THREE.InstancedMesh; matrices: THREE.Matrix4[]; tints: THREE.Color[] }[] = [];
  private lastX = Number.NaN;
  private lastZ = Number.NaN;

  constructor(
    props: readonly Prop[],
    private detail: number,
    private view: number,
  ) {
    this.group.name = 'props';
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (const kind of PROP_KINDS) {
      const list = props.filter((pr) => pr.kind === kind);
      if (list.length === 0) continue;
      const near = new THREE.InstancedMesh(propGeometry(kind), material(), list.length);
      const far = new THREE.InstancedMesh(farGeometry(kind), material(), list.length);
      near.castShadow = true;
      near.receiveShadow = true;
      far.receiveShadow = true;
      for (const m of [near, far]) {
        m.frustumCulled = false;
        m.count = 0;
      }
      near.name = `props-${kind}`;
      far.name = `props-${kind}-longe`;
      const matrices = list.map((pr) => {
        q.setFromAxisAngle(up, pr.rotation);
        s.setScalar(pr.scale);
        p.set(pr.x, pr.y - 0.15 * pr.scale, pr.z);
        return new THREE.Matrix4().compose(p, q, s);
      });
      const tints = list.map((_, i) => {
        const v = 0.88 + ((i * 7919) % 100) / 400;
        return new THREE.Color(v, v, v);
      });
      this.kinds.push({ list, near, far, matrices, tints });
      this.group.add(near, far);
    }
  }

  setRange(detail: number, view: number): void {
    this.detail = detail;
    this.view = view;
    this.lastX = Number.NaN;
  }

  update(px: number, pz: number): void {
    if (Math.hypot(px - this.lastX, pz - this.lastZ) < 6) return;
    this.lastX = px;
    this.lastZ = pz;
    this.counts.near = 0;
    this.counts.far = 0;
    for (const k of this.kinds) {
      const split = splitProps(k.list, px, pz, this.detail, this.view + 20);
      for (const [mesh, ids] of [
        [k.near, split.near],
        [k.far, split.far],
      ] as const) {
        ids.forEach((id, slot) => {
          mesh.setMatrixAt(slot, k.matrices[id]);
          mesh.setColorAt(slot, k.tints[id]);
        });
        mesh.count = ids.length;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
      this.counts.near += split.near.length;
      this.counts.far += split.far.length;
    }
  }
}

function decorGeometry(kind: DecorKind): THREE.BufferGeometry {
  switch (kind) {
    case 'grama': {
      const blades: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 4; i++) {
        blades.push(
          part(new THREE.ConeGeometry(0.07, 0.55, 3), i % 2 ? 0x5e9b3b : 0x78b84a, (g) => {
            g.rotateZ(((i - 1.5) / 1.5) * 0.35);
            g.translate((i - 1.5) * 0.09, 0.26, (i % 2) * 0.08 - 0.04);
          }),
        );
      }
      return merge(blades);
    }
    case 'flor':
      return merge([
        part(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 4), 0x4f8a35, (g) => g.translate(0, 0.25, 0)),
        part(new THREE.IcosahedronGeometry(0.11, 0), 0xf3d34a, (g) => g.translate(0, 0.52, 0)),
        part(new THREE.IcosahedronGeometry(0.17, 0), 0xe9e4f4, (g) => {
          g.scale(1, 0.35, 1);
          g.translate(0, 0.5, 0);
        }),
      ]);
    case 'cristal':
      return merge([
        part(new THREE.OctahedronGeometry(0.22, 0), 0xa8dcf5, (g) => {
          g.scale(0.6, 1.6, 0.6);
          g.translate(0, 0.3, 0);
        }),
        part(new THREE.OctahedronGeometry(0.15, 0), 0xd2efff, (g) => {
          g.scale(0.6, 1.4, 0.6);
          g.rotateZ(0.5);
          g.translate(0.15, 0.2, 0.05);
        }),
      ]);
    case 'seixo':
      return merge([
        part(new THREE.DodecahedronGeometry(0.16, 0), 0x9a8f80, (g) => g.scale(1.3, 0.6, 1)),
        part(new THREE.DodecahedronGeometry(0.1, 0), 0x8a7f72, (g) => {
          g.scale(1.2, 0.6, 1);
          g.translate(0.22, 0, 0.1);
        }),
      ]);
  }
}

/**
 * Small decoration streamed in a square of cells around the player. Cells are deterministic,
 * so walking away and back shows the same grass. Rebuilt only when the player changes cell.
 */
export class DecorField {
  readonly group = new THREE.Group();
  private meshes = new Map<DecorKind, THREE.InstancedMesh>();
  private radius = 0;
  private lastCx = Number.NaN;
  private lastCz = Number.NaN;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(private readonly world: WorldField, radiusCells: number) {
    this.group.name = 'decor';
    this.setRadius(radiusCells);
  }

  setRadius(radiusCells: number): void {
    if (radiusCells === this.radius) return;
    this.radius = radiusCells;
    for (const mesh of this.meshes.values()) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    this.meshes.clear();
    const capacity = (radiusCells * 2 + 1) ** 2;
    for (const kind of DECOR_KINDS) {
      const mesh = new THREE.InstancedMesh(decorGeometry(kind), material(), capacity);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.name = `decor-${kind}`;
      this.meshes.set(kind, mesh);
      this.group.add(mesh);
    }
    this.lastCx = Number.NaN;
  }

  update(px: number, pz: number): void {
    const cx = Math.round(px / DECOR_CELL);
    const cz = Math.round(pz / DECOR_CELL);
    if (cx === this.lastCx && cz === this.lastCz) return;
    this.lastCx = cx;
    this.lastCz = cz;

    const counts = new Map<DecorKind, number>(DECOR_KINDS.map((k) => [k, 0]));
    const r = this.radius;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > r * r) continue;
        const d = decorAt(this.world, cx + dx, cz + dz);
        if (!d) continue;
        const mesh = this.meshes.get(d.kind);
        if (!mesh) continue;
        const i = counts.get(d.kind) ?? 0;
        this.q.setFromAxisAngle(this.up, d.rotation);
        this.s.setScalar(d.scale);
        this.p.set(d.x, d.y - 0.05, d.z);
        mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
        counts.set(d.kind, i + 1);
      }
    }
    for (const [kind, mesh] of this.meshes) {
      mesh.count = counts.get(kind) ?? 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
