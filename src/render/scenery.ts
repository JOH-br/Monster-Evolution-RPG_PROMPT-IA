import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DECOR_CELL, DECOR_KINDS, decorAt, PROP_KINDS, type DecorKind, type Prop, type PropKind } from '../world/props';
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

/** One instanced mesh per prop kind; every prop of the map in a handful of draw calls. */
export function buildPropMeshes(props: readonly Prop[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'props';
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tint = new THREE.Color();
  for (const kind of PROP_KINDS) {
    const list = props.filter((pr) => pr.kind === kind);
    if (list.length === 0) continue;
    const mesh = new THREE.InstancedMesh(propGeometry(kind), material(), list.length);
    list.forEach((pr, i) => {
      q.setFromAxisAngle(up, pr.rotation);
      s.setScalar(pr.scale);
      p.set(pr.x, pr.y - 0.15 * pr.scale, pr.z);
      mesh.setMatrixAt(i, m.compose(p, q, s));
      const v = 0.88 + ((i * 7919) % 100) / 400;
      mesh.setColorAt(i, tint.setRGB(v, v, v));
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.name = `props-${kind}`;
    group.add(mesh);
  }
  return group;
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
