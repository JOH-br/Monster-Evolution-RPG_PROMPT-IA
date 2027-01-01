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

/** Deterministic 3D value noise in [-1, 1] (same position, same value: no cracks between faces). */
function noise3(x: number, y: number, z: number): number {
  const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return (h - Math.floor(h)) * 2 - 1;
}

/**
 * Phase 19 retouch: a part with lumpy faces, colour that varies a little from
 * face to face, darker at the bottom (fake occlusion) and an optional tint on
 * the faces that look up (moss, snow).
 */
function lumpy(
  geo: THREE.BufferGeometry,
  hex: number,
  o: { amp?: number; seed?: number; base?: number; top?: number; topHex?: number; transform?: (g: THREE.BufferGeometry) => void } = {},
): THREE.BufferGeometry {
  o.transform?.(geo);
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position');
  const amp = o.amp ?? 0;
  const seed = o.seed ?? 1;
  if (amp) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const q = (v: number) => Math.round(v * 1000) / 1000;
      pos.setXYZ(i, x + noise3(q(x) + seed, q(y), q(z)) * amp, y + noise3(q(y) + seed, q(z), q(x)) * amp * 0.6, z + noise3(q(z) + seed, q(x), q(y)) * amp);
    }
    pos.needsUpdate = true;
  }
  g.computeVertexNormals();
  const nor = g.getAttribute('normal');
  const color = new THREE.Color(hex);
  const top = new THREE.Color(o.topHex ?? hex);
  const data = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    // One colour per face: slight variation, darker low down, tinted when facing up.
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const ny = (nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2)) / 3;
    const v = 1 + noise3(i * 0.37 + seed, cy, seed * 1.7) * 0.08;
    const low = o.base !== undefined && o.top !== undefined ? 0.72 + 0.28 * THREE.MathUtils.clamp((cy - o.base) / (o.top - o.base), 0, 1) : 1;
    c.copy(color)
      .lerp(top, o.topHex !== undefined ? THREE.MathUtils.smoothstep(ny, 0.55, 0.85) : 0)
      .multiplyScalar(v * low);
    for (let k = 0; k < 3; k++) data.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(data, 3));
  g.deleteAttribute('uv');
  return g;
}

function propGeometry(kind: PropKind): THREE.BufferGeometry {
  switch (kind) {
    case 'arvore': {
      const parts = [
        lumpy(new THREE.CylinderGeometry(0.14, 0.26, 1.6, 7, 3), 0x7a5332, { amp: 0.03, base: 0, top: 1.6, transform: (g) => g.translate(0, 0.8, 0) }),
        ...[0, 1, 2].map((i) =>
          lumpy(new THREE.ConeGeometry(0.16, 0.55, 4), 0x6b4a30, {
            transform: (g) => {
              g.rotateZ(1.1);
              g.rotateY((i / 3) * Math.PI * 2 + 0.4);
              g.translate(Math.cos((i / 3) * Math.PI * 2 + 0.4) * 0.22, 0.12, -Math.sin((i / 3) * Math.PI * 2 + 0.4) * 0.22);
            },
          }),
        ),
        lumpy(new THREE.CylinderGeometry(0.06, 0.09, 0.8, 5), 0x6b4a30, {
          transform: (g) => {
            g.rotateZ(-0.8);
            g.translate(0.35, 1.55, 0);
          },
        }),
      ];
      const blobs: Array<[number, number, number, number, number]> = [
        [0, 2.25, 0, 1.15, 0x4f8f3a],
        [0.55, 2.75, 0.2, 0.8, 0x5c9e43],
        [-0.5, 2.6, -0.25, 0.78, 0x4a8636],
        [0.1, 3.2, -0.1, 0.7, 0x6aae4c],
      ];
      blobs.forEach(([x, y, z, r, hex], i) =>
        parts.push(
          lumpy(new THREE.IcosahedronGeometry(r, 1), hex, { amp: r * 0.12, seed: i + 3, base: 1.5, top: 3.8, transform: (g) => g.translate(x, y, z) }),
        ),
      );
      return merge(parts);
    }
    case 'pinheiro':
      return merge([
        lumpy(new THREE.CylinderGeometry(0.12, 0.22, 1.2, 6), 0x6b4a30, { base: 0, top: 1.2, transform: (g) => g.translate(0, 0.6, 0) }),
        lumpy(new THREE.ConeGeometry(1.1, 1.6, 9, 1), 0x2f5e46, { amp: 0.06, seed: 2, base: 0.8, top: 4, transform: (g) => g.translate(0, 1.5, 0) }),
        lumpy(new THREE.ConeGeometry(0.88, 1.4, 9, 1), 0x356850, { amp: 0.05, seed: 3, base: 0.8, top: 4, transform: (g) => g.translate(0, 2.2, 0) }),
        lumpy(new THREE.ConeGeometry(0.64, 1.2, 8, 1), 0x3a6d52, { amp: 0.04, seed: 4, base: 0.8, top: 4, transform: (g) => g.translate(0, 2.85, 0) }),
        lumpy(new THREE.ConeGeometry(0.4, 0.85, 8, 1), 0xe9f2f7, { amp: 0.02, seed: 5, transform: (g) => g.translate(0, 3.45, 0) }),
      ]);
    case 'cacto':
      return merge([
        lumpy(new THREE.CylinderGeometry(0.3, 0.34, 2.2, 10, 4), 0x5f9a4a, { base: 0, top: 2.3, transform: (g) => g.translate(0, 1.1, 0) }),
        lumpy(new THREE.SphereGeometry(0.3, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0x5f9a4a, { transform: (g) => g.translate(0, 2.2, 0) }),
        lumpy(new THREE.CylinderGeometry(0.17, 0.19, 0.8, 8), 0x6aa853, {
          transform: (g) => {
            g.rotateZ(Math.PI / 2);
            g.translate(0.55, 1.1, 0);
          },
        }),
        lumpy(new THREE.CylinderGeometry(0.16, 0.17, 0.75, 8), 0x6aa853, { transform: (g) => g.translate(0.88, 1.45, 0) }),
        lumpy(new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0x6aa853, { transform: (g) => g.translate(0.88, 1.82, 0) }),
        lumpy(new THREE.IcosahedronGeometry(0.12, 0), 0xff7fa8, { transform: (g) => g.translate(0, 2.5, 0) }),
      ]);
    case 'rocha':
      return merge([
        lumpy(new THREE.DodecahedronGeometry(1, 1), 0x8d8479, {
          amp: 0.12,
          seed: 7,
          base: -0.7,
          top: 0.7,
          topHex: 0x6f8f4a,
          transform: (g) => g.scale(1.2, 0.7, 1),
        }),
        lumpy(new THREE.DodecahedronGeometry(0.45, 0), 0x7f776c, { amp: 0.05, seed: 8, transform: (g) => g.translate(0.95, -0.2, 0.35) }),
      ]);
    case 'rochaNeve':
      return merge([
        lumpy(new THREE.DodecahedronGeometry(1, 1), 0x7f8a94, {
          amp: 0.12,
          seed: 9,
          base: -0.7,
          top: 0.7,
          topHex: 0xf1f6fa,
          transform: (g) => g.scale(1.2, 0.7, 1),
        }),
        lumpy(new THREE.DodecahedronGeometry(0.45, 0), 0x737e88, { amp: 0.05, seed: 10, transform: (g) => g.translate(-0.9, -0.25, 0.3) }),
      ]);
    case 'arvoreMorta': {
      // Fase 31, pântano: tronco torto sem folhas, galhos secos e musgo pendurado.
      const parts = [
        lumpy(new THREE.CylinderGeometry(0.12, 0.3, 2.6, 6, 4), 0x4a3c2e, {
          amp: 0.05,
          seed: 11,
          base: 0,
          top: 2.6,
          transform: (g) => {
            g.translate(0, 1.3, 0);
            g.rotateZ(0.12);
          },
        }),
      ];
      const galhos: Array<[number, number, number, number]> = [
        [0.9, 1.8, 0.6, 0.9],
        [-1.0, 2.2, 2.4, 0.75],
        [0.7, 2.6, 4.2, 0.6],
      ];
      galhos.forEach(([rz, y, ry, len], i) =>
        parts.push(
          lumpy(new THREE.CylinderGeometry(0.035, 0.08, len, 5), 0x55463a, {
            seed: 12 + i,
            transform: (g) => {
              g.translate(0, len / 2, 0);
              g.rotateZ(rz);
              g.rotateY(ry);
              g.translate(0.15, y, 0);
            },
          }),
        ),
      );
      [
        [0.45, 1.75, 0.2],
        [-0.55, 2.05, -0.3],
      ].forEach(([x, y, z], i) =>
        parts.push(
          lumpy(new THREE.ConeGeometry(0.16, 0.7, 5), 0x6f7f4a, {
            amp: 0.03,
            seed: 20 + i,
            transform: (g) => {
              g.rotateX(Math.PI);
              g.translate(x, y - 0.3, z);
            },
          }),
        ),
      );
      return merge(parts);
    }
    case 'cogumelo':
      // Fase 31, pântano: cogumelo gigante com chapéu largo e pintas claras.
      return merge([
        lumpy(new THREE.CylinderGeometry(0.2, 0.3, 1.5, 8, 2), 0xe6dcc0, { amp: 0.03, seed: 30, base: 0, top: 1.5, transform: (g) => g.translate(0, 0.75, 0) }),
        lumpy(new THREE.SphereGeometry(0.95, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x8e4d7a, {
          amp: 0.05,
          seed: 31,
          transform: (g) => {
            g.scale(1, 0.55, 1);
            g.translate(0, 1.45, 0);
          },
        }),
        ...[0, 1, 2, 3].map((i) =>
          lumpy(new THREE.IcosahedronGeometry(0.11, 0), 0xf2e6c8, {
            transform: (g) => {
              const a = (i / 4) * Math.PI * 2 + 0.5;
              g.scale(1, 0.4, 1);
              g.translate(Math.cos(a) * 0.55, 1.78, Math.sin(a) * 0.55);
            },
          }),
        ),
        lumpy(new THREE.CylinderGeometry(0.1, 0.14, 0.6, 6), 0xe6dcc0, { transform: (g) => g.translate(0.55, 0.3, 0.25) }),
        lumpy(new THREE.SphereGeometry(0.32, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0x9a5a86, {
          transform: (g) => {
            g.scale(1, 0.6, 1);
            g.translate(0.55, 0.58, 0.25);
          },
        }),
      ]);
    case 'pilarVento':
      // Fase 31, planalto: pilar de pedra esculpido pelo vento, mais fino no meio, com capim no topo.
      return merge([
        lumpy(new THREE.CylinderGeometry(0.75, 0.95, 1.2, 8, 2), 0xb08a5a, { amp: 0.08, seed: 40, base: 0, top: 4, transform: (g) => g.translate(0, 0.6, 0) }),
        lumpy(new THREE.CylinderGeometry(0.85, 0.45, 1.6, 8, 2), 0xc29a66, {
          amp: 0.1,
          seed: 41,
          base: 0,
          top: 4,
          transform: (g) => g.translate(0.08, 2.0, 0),
        }),
        lumpy(new THREE.CylinderGeometry(1.15, 0.9, 0.9, 8, 1), 0xb58e5e, {
          amp: 0.1,
          seed: 42,
          base: 0,
          top: 4,
          topHex: 0xc8b46a,
          transform: (g) => g.translate(0.18, 3.2, 0.05),
        }),
      ]);
  }
}

const material = (): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

/** Prop geometry is built once per kind and shared by every field that draws it (the chunks rebuild often). */
const propGeoCache = new Map<string, THREE.BufferGeometry>();
function cachedPropGeometry(kind: PropKind, far: boolean): THREE.BufferGeometry {
  const key = `${far ? 'longe' : 'perto'}-${kind}`;
  let g = propGeoCache.get(key);
  if (!g) {
    g = far ? farGeometry(kind) : propGeometry(kind);
    propGeoCache.set(key, g);
  }
  return g;
}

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
    case 'arvoreMorta':
      return merge([
        part(new THREE.CylinderGeometry(0.12, 0.28, 2.6, 4), 0x4a3c2e, (g) => g.translate(0, 1.3, 0)),
        part(new THREE.CylinderGeometry(0.04, 0.08, 1.0, 3), 0x55463a, (g) => {
          g.rotateZ(0.9);
          g.translate(0.4, 2.0, 0);
        }),
      ]);
    case 'cogumelo':
      return merge([
        part(new THREE.CylinderGeometry(0.2, 0.3, 1.5, 5), 0xe6dcc0, (g) => g.translate(0, 0.75, 0)),
        part(new THREE.ConeGeometry(0.95, 0.6, 7), 0x8e4d7a, (g) => g.translate(0, 1.7, 0)),
      ]);
    case 'pilarVento':
      return merge([part(new THREE.CylinderGeometry(1.0, 0.9, 3.6, 6), 0xb58e5e, (g) => g.translate(0, 1.8, 0))]);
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
  private kinds: { list: Prop[]; near: THREE.InstancedMesh; far: THREE.InstancedMesh; matrices: THREE.Matrix4[]; tints: THREE.Color[] }[] = [];
  private lastX = Number.NaN;
  private lastZ = Number.NaN;

  constructor(
    props: readonly Prop[],
    private detail: number,
    private view: number,
  ) {
    this.group.name = 'props';
    this.build(props);
  }

  /** Replaces every prop (the chunks of the map, fase 31). Geometry is reused; the instances are rebuilt. */
  setProps(props: readonly Prop[]): void {
    this.clear();
    this.build(props);
    this.lastX = Number.NaN;
  }

  /** Frees the instances and their materials. The shared geometry stays in the cache. */
  dispose(): void {
    this.clear();
  }

  private clear(): void {
    for (const k of this.kinds) {
      for (const m of [k.near, k.far]) {
        this.group.remove(m);
        (m.material as THREE.Material).dispose();
        m.dispose();
      }
    }
    this.kinds = [];
    this.counts.near = 0;
    this.counts.far = 0;
  }

  private build(props: readonly Prop[]): void {
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (const kind of PROP_KINDS) {
      const list = props.filter((pr) => pr.kind === kind);
      if (list.length === 0) continue;
      const near = new THREE.InstancedMesh(cachedPropGeometry(kind, false), material(), list.length);
      const far = new THREE.InstancedMesh(cachedPropGeometry(kind, true), material(), list.length);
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
    case 'junco': {
      // Fase 31, pântano: juncos altos com a ponta marrom.
      const hastes: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const lean = ((i % 3) - 1) * 0.12;
        hastes.push(
          part(new THREE.CylinderGeometry(0.012, 0.025, 1.1 + (i % 2) * 0.3, 3), i % 2 ? 0x5f7a3a : 0x6f8a45, (g) => {
            g.translate(0, 0.55, 0);
            g.rotateZ(lean);
            g.translate(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1);
          }),
        );
      }
      hastes.push(
        part(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 5), 0x6b4a2e, (g) => g.translate(0.1, 1.25, 0)),
        part(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 5), 0x6b4a2e, (g) => g.translate(-0.08, 1.05, 0.07)),
      );
      return merge(hastes);
    }
    case 'capim': {
      // Fase 31, planalto: tufo de capim dourado inclinado pelo vento.
      const folhas: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 5; i++) {
        folhas.push(
          part(new THREE.ConeGeometry(0.05, 0.8, 3), i % 2 ? 0xd8c27a : 0xbfa860, (g) => {
            g.translate(0, 0.38, 0);
            g.rotateZ(0.35 + (i % 3) * 0.08);
            g.translate((i - 2) * 0.06, 0, ((i * 37) % 5) * 0.03 - 0.06);
          }),
        );
      }
      return merge(folhas);
    }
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

  constructor(
    private readonly world: WorldField,
    radiusCells: number,
  ) {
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
