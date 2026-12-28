import * as THREE from 'three';
import type { VillageDef } from '../data/places';
import type { WeatherId } from '../systems/worldtime';

const lambert = (color: number, emissive = 0): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, emissive, emissiveIntensity: emissive ? 1 : 0 });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// ---------- Villages, totems, board ----------

/** Huts around the village centre, a fence ring and lanterns. Returns the hut colliders too. */
export function buildVillage(
  v: VillageDef,
  heightAt: (x: number, z: number) => number,
): { group: THREE.Group; huts: Array<{ x: number; z: number; r: number }> } {
  const g = new THREE.Group();
  g.name = `aldeia-${v.id}`;
  const wall = lambert(v.biome === 'gelido' ? 0xdfe8f0 : v.biome === 'brasa' ? 0xe0b98a : 0xb98a5a);
  const roof = lambert(v.roof);
  const huts: Array<{ x: number; z: number; r: number }> = [];
  const angles = [0.4, 1.9, 3.3, 4.6];
  for (const [i, a] of angles.entries()) {
    const r = 9 + (i % 2) * 1.5;
    const x = v.x + Math.cos(a) * r;
    const z = v.z + Math.sin(a) * r;
    const y = heightAt(x, z);
    const hut = new THREE.Group();
    hut.add(mesh(new THREE.CylinderGeometry(1.6, 1.8, 1.8, 9), wall, 0, 0.9, 0));
    hut.add(mesh(new THREE.ConeGeometry(2.3, 1.7, 9), roof, 0, 2.6, 0));
    const door = mesh(new THREE.BoxGeometry(0.7, 1.1, 0.1), lambert(0x5a3a22), 0, 0.55, 1.72);
    hut.add(door);
    hut.position.set(x, y, z);
    hut.rotation.y = Math.atan2(v.x - x, v.z - z);
    g.add(hut);
    huts.push({ x, z, r: 1.9 });
  }
  const post = lambert(0x7a5332);
  const glow = lambert(0xffd27a, 0xffb347);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const x = v.x + Math.cos(a) * (v.radius - 1);
    const z = v.z + Math.sin(a) * (v.radius - 1);
    const y = heightAt(x, z);
    g.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.6, 5), post, x, y + 0.8, z));
    g.add(mesh(new THREE.IcosahedronGeometry(0.16, 0), glow, x, y + 1.7, z));
  }
  return { group: g, huts };
}

/** Stone totem with a fire bowl. Lit once found. */
export class Totem {
  readonly group = new THREE.Group();
  private readonly flame: THREE.Mesh;
  private readonly bowl: THREE.Mesh;
  private lit = false;

  constructor(x: number, y: number, z: number) {
    const stone = lambert(0x7d7a74);
    const carve = lambert(0x5b5852);
    this.group.add(mesh(new THREE.CylinderGeometry(0.45, 0.6, 2.4, 6), stone, 0, 1.2, 0));
    for (const h of [0.7, 1.5]) this.group.add(mesh(new THREE.TorusGeometry(0.5, 0.07, 4, 6).rotateX(Math.PI / 2), carve, 0, h, 0));
    this.bowl = mesh(new THREE.CylinderGeometry(0.7, 0.4, 0.35, 8), carve, 0, 2.55, 0);
    this.group.add(this.bowl);
    this.flame = mesh(new THREE.ConeGeometry(0.42, 0.95, 7), new THREE.MeshBasicMaterial({ color: 0x7fd1ff }), 0, 3.15, 0);
    this.flame.visible = false;
    this.group.add(this.flame);
    this.group.position.set(x, y, z);
    this.group.name = 'totem';
  }

  get isLit(): boolean {
    return this.lit;
  }

  setLit(on: boolean): void {
    this.lit = on;
    this.flame.visible = on;
  }

  animate(t: number): void {
    if (!this.lit) return;
    this.flame.scale.set(1 + Math.sin(t * 7) * 0.08, 1 + Math.sin(t * 9 + 1) * 0.15, 1 + Math.cos(t * 7) * 0.08);
    this.flame.rotation.y = t * 1.5;
  }
}

// ---------- Village upgrades (phase 22) ----------

export interface VillageUpgrade {
  group: THREE.Group;
  colliders: Array<{ x: number; z: number; r: number }>;
  /** Moving bits (windmill blades, lantern sway, oven glow). */
  animate?: (t: number) => void;
}

/** One building of a village quest line, placed at its spot (dx, dz from the centre). */
export function buildVillageUpgrade(id: string, v: VillageDef, spot: { dx: number; dz: number }, heightAt: (x: number, z: number) => number): VillageUpgrade {
  const g = new THREE.Group();
  g.name = `obra-${v.id}-${id}`;
  const x0 = v.x + spot.dx;
  const z0 = v.z + spot.dz;
  const face = Math.atan2(-spot.dx, -spot.dz);
  const colliders: VillageUpgrade['colliders'] = [];
  const wood = lambert(0x7a5332);
  const stone = lambert(v.biome === 'gelido' ? 0xb8c4cc : 0x9a948a);
  const place = (o: THREE.Object3D, x: number, z: number, rot = face) => {
    o.position.set(x, heightAt(x, z), z);
    o.rotation.y = rot;
    g.add(o);
  };
  let animate: VillageUpgrade['animate'];
  if (id === 'celeiro') {
    const b = new THREE.Group();
    b.add(mesh(new THREE.BoxGeometry(3, 2.2, 2.6), lambert(0xb8483a), 0, 1.1, 0));
    const roof = new THREE.CylinderGeometry(1.75, 1.75, 3.2, 3, 1, false).rotateZ(Math.PI / 2).rotateX(Math.PI / 6);
    b.add(mesh(roof, lambert(0x6b3a2a), 0, 2.75, 0));
    b.add(mesh(new THREE.BoxGeometry(1.2, 1.5, 0.08), lambert(0xf3ecdc), 0, 0.75, 1.31));
    for (const s of [1, -1]) b.add(mesh(new THREE.BoxGeometry(0.1, 1.7, 0.06).rotateZ(s * 0.68), lambert(0xb8483a), 0, 0.75, 1.36));
    for (let i = 0; i < 3; i++)
      b.add(
        mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.7, 8).rotateZ(Math.PI / 2), lambert(0xe8c86a), 1.9, 0.35 + (i === 2 ? 0.6 : 0), -0.8 + (i % 2) * 0.9),
      );
    place(b, x0, z0);
    colliders.push({ x: x0, z: z0, r: 1.9 });
  } else if (id === 'moinho') {
    const m = new THREE.Group();
    m.add(mesh(new THREE.CylinderGeometry(0.9, 1.4, 4.2, 8), stone, 0, 2.1, 0));
    m.add(mesh(new THREE.ConeGeometry(1.25, 1.3, 8), lambert(0x8a4a2a), 0, 4.85, 0));
    m.add(mesh(new THREE.BoxGeometry(0.6, 1, 0.08), lambert(0x5a3a22), 0, 0.5, 1.28));
    const blades = new THREE.Group();
    blades.position.set(0, 3.9, 1.05);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i / 4) * Math.PI * 2;
      arm.add(mesh(new THREE.BoxGeometry(0.1, 2.3, 0.08), wood, 0, 1.15, 0));
      arm.add(mesh(new THREE.BoxGeometry(0.55, 1.7, 0.03), lambert(0xf3ecdc), 0.3, 1.35, 0.02));
      blades.add(arm);
    }
    m.add(blades);
    place(m, x0, z0);
    colliders.push({ x: x0, z: z0, r: 1.5 });
    animate = (t) => (blades.rotation.z = t * 0.8);
  } else if (id === 'forno') {
    const f = new THREE.Group();
    f.add(mesh(new THREE.SphereGeometry(1.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), stone, 0, 0, 0));
    f.add(mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.4, 6), stone, 0.5, 1.6, -0.4));
    const mouthMat = lambert(0xff8a3a, 0xff6a1a);
    const mouth = mesh(new THREE.CircleGeometry(0.5, 10, 0, Math.PI), mouthMat, 0, 0.02, 1.47);
    f.add(mouth);
    for (let i = 0; i < 4; i++) f.add(mesh(new THREE.BoxGeometry(0.9, 0.18, 0.18), wood, 1.9, 0.09 + i * 0.18, -0.3 + (i % 2) * 0.25));
    place(f, x0, z0);
    colliders.push({ x: x0, z: z0, r: 1.6 });
    animate = (t) => (mouthMat.emissiveIntensity = 0.75 + Math.sin(t * 5) * 0.2 + Math.sin(t * 13) * 0.08);
  } else if (id === 'casas') {
    const wall = lambert(v.biome === 'gelido' ? 0xdfe8f0 : 0xb98a5a);
    for (const off of [-1.9, 1.9]) {
      const h = new THREE.Group();
      h.add(mesh(new THREE.CylinderGeometry(1.25, 1.4, 1.5, 8), wall, 0, 0.75, 0));
      h.add(mesh(new THREE.ConeGeometry(1.8, 1.4, 8), lambert(v.roof), 0, 2.15, 0));
      h.add(mesh(new THREE.ConeGeometry(1.5, 0.5, 8), lambert(0xffffff), 0, 2.55, 0));
      h.add(mesh(new THREE.BoxGeometry(0.6, 0.95, 0.1), lambert(0x5a3a22), 0, 0.48, 1.33));
      h.add(mesh(new THREE.BoxGeometry(0.35, 0.3, 0.06), lambert(0xffd27a, 0xffb347), 0.75, 1.0, 1.15));
      const hx = x0 + Math.cos(face) * off;
      const hz = z0 - Math.sin(face) * off;
      place(h, hx, hz);
      colliders.push({ x: hx, z: hz, r: 1.45 });
    }
  } else if (id === 'cisterna') {
    const c = new THREE.Group();
    c.add(mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.9, 12, 1, true), stone, 0, 0.45, 0));
    c.add(mesh(new THREE.TorusGeometry(1.32, 0.12, 5, 14).rotateX(Math.PI / 2), stone, 0, 0.9, 0));
    c.add(mesh(new THREE.CircleGeometry(1.25, 14).rotateX(-Math.PI / 2), lambert(0x3aa6c8, 0x0f4a60), 0, 0.72, 0));
    for (const s of [1, -1]) c.add(mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), wood, s * 1.15, 1.1, 0));
    c.add(mesh(new THREE.BoxGeometry(2.6, 0.12, 0.14), wood, 0, 2.2, 0));
    c.add(mesh(new THREE.ConeGeometry(1.6, 0.7, 4).rotateY(Math.PI / 4), lambert(v.roof), 0, 2.55, 0));
    c.add(mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.3, 8), wood, 0.2, 1.6, 0));
    place(c, x0, z0);
    colliders.push({ x: x0, z: z0, r: 1.45 });
  } else if (id === 'toldos') {
    const cloth = [0xd9643a, 0x2f8a8a, 0xf2c14a];
    cloth.forEach((col, i) => {
      const st = new THREE.Group();
      for (const [sx, sz] of [
        [-0.8, -0.6],
        [0.8, -0.6],
        [-0.8, 0.6],
        [0.8, 0.6],
      ])
        st.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2, 5), wood, sx, 1, sz));
      st.add(mesh(new THREE.BoxGeometry(1.9, 0.08, 1.5).rotateX(0.18), lambert(col), 0, 2.05, 0));
      st.add(mesh(new THREE.BoxGeometry(1.5, 0.7, 0.6), wood, 0, 0.35, 0.2));
      st.add(mesh(new THREE.SphereGeometry(0.16, 6, 4), lambert(cloth[(i + 1) % 3]), -0.35, 0.82, 0.2));
      st.add(mesh(new THREE.SphereGeometry(0.16, 6, 4), lambert(0x6fae4c), 0.3, 0.82, 0.25));
      const off = (i - 1) * 2.2;
      const sx = x0 + Math.cos(face) * off;
      const sz = z0 - Math.sin(face) * off;
      place(st, sx, sz);
      colliders.push({ x: sx, z: sz, r: 0.9 });
    });
  } else if (id === 'festa') {
    // Bunting between the fence lanterns and paper lanterns over the square.
    const colors = [0xff6b8a, 0xffd34d, 0x5ac8a8, 0x7c6cff, 0xff8a4c];
    const ring = Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      const x = v.x + Math.cos(a) * (v.radius - 1);
      const z = v.z + Math.sin(a) * (v.radius - 1);
      return new THREE.Vector3(x, heightAt(x, z) + 1.75, z);
    });
    const centre = new THREE.Vector3(v.x, heightAt(v.x, v.z) + 4.2, v.z);
    g.add(mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.3, 6), wood, v.x, heightAt(v.x, v.z) + 2.15, v.z));
    // One instanced mesh for every flag (phase 23: 66 meshes were 66 draw calls).
    const flagGeo = new THREE.ConeGeometry(0.16, 0.36, 3).rotateX(Math.PI);
    const spots: THREE.Vector3[] = [];
    for (const p of ring)
      for (let i = 1; i < 12; i++) {
        const t = i / 12;
        const q = new THREE.Vector3().lerpVectors(centre, p, t);
        q.y -= Math.sin(t * Math.PI) * 0.6 + 0.2;
        spots.push(q);
      }
    const flags = new THREE.InstancedMesh(flagGeo, new THREE.MeshLambertMaterial({ flatShading: true }), spots.length);
    const m4 = new THREE.Matrix4();
    const rot = new THREE.Quaternion();
    const axis = new THREE.Vector3(0, 0, 1);
    const one = new THREE.Vector3(1, 1, 1);
    const color = new THREE.Color();
    spots.forEach((q, i) => {
      flags.setMatrixAt(i, m4.compose(q, rot.identity(), one));
      flags.setColorAt(i, color.setHex(colors[i % colors.length]));
    });
    g.add(flags);
    const lantern = lambert(0xffb347, 0xff8a3a);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const lx = v.x + Math.cos(a) * 4;
      const lz = v.z + Math.sin(a) * 4;
      g.add(mesh(new THREE.SphereGeometry(0.22, 8, 6).scale(1, 1.3, 1), lantern, lx, heightAt(lx, lz) + 3.0, lz));
    }
    animate = (t) => {
      spots.forEach((q, i) => flags.setMatrixAt(i, m4.compose(q, rot.setFromAxisAngle(axis, Math.sin(t * 3 + i * 0.7) * 0.25), one)));
      flags.instanceMatrix.needsUpdate = true;
    };
  }
  return { group: g, colliders, animate };
}

/** The request board of a village (phase 22): a smaller board with a coloured sign. */
export function buildVillageBoard(roof: number): THREE.Group {
  const g = buildBoard();
  g.scale.setScalar(0.85);
  g.add(mesh(new THREE.BoxGeometry(1.2, 0.3, 0.12), lambert(roof), 0, 1.98, 0.06));
  g.name = 'quadro-aldeia';
  return g;
}

/** The daily quest board. */
export function buildBoard(): THREE.Group {
  const g = new THREE.Group();
  const wood = lambert(0x7a5332);
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.14, 1.9, 0.14), wood, s * 0.85, 0.95, 0));
  g.add(mesh(new THREE.BoxGeometry(1.95, 1.1, 0.1), lambert(0x9a6a40), 0, 1.35, 0));
  g.add(mesh(new THREE.ConeGeometry(1.4, 0.45, 4).rotateY(Math.PI / 4), lambert(0x6b4a30), 0, 2.15, 0));
  const paper = lambert(0xf3ecdc);
  for (const [x, y] of [
    [-0.5, 1.45],
    [0.15, 1.3],
    [0.6, 1.5],
  ])
    g.add(mesh(new THREE.BoxGeometry(0.42, 0.5, 0.02), paper, x, y, 0.07));
  g.name = 'quadro';
  return g;
}

// ---------- Weather particles ----------

const COUNT = 900;
const BOX = 36;

/** A small sprite for the particles: a thin streak (rain) or a soft dot (snow, sand). */
function particleSprite(streak: boolean): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  if (!g) return null;
  if (streak) {
    const grad = g.createLinearGradient(0, 0, 0, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.9)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(15, 0, 2, 32);
  } else {
    const grad = g.createRadialGradient(16, 16, 0, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Rain, snow or sand around the camera: one Points cloud that re-dresses for each weather. */
export class WeatherFx {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly mat: THREE.PointsMaterial;
  private kind: WeatherId = 'limpo';
  private amount = 0;
  private readonly streak = particleSprite(true);
  private readonly dot = particleSprite(false);

  constructor() {
    this.pos = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * BOX;
      this.pos[i * 3 + 1] = Math.random() * 20;
      this.pos[i * 3 + 2] = (Math.random() - 0.5) * BOX;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({ color: 0xbfd9ff, size: 0.12, transparent: true, opacity: 0.7, depthWrite: false });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.name = 'clima';
  }

  get current(): WeatherId {
    return this.kind;
  }

  set(kind: WeatherId): void {
    if (kind === this.kind) return;
    this.kind = kind;
    if (kind === 'chuva') this.mat.setValues({ color: 0xb8d4ff, size: 0.55, opacity: 0.65, map: this.streak });
    if (kind === 'neve') this.mat.setValues({ color: 0xffffff, size: 0.32, opacity: 0.9, map: this.dot });
    if (kind === 'areia') this.mat.setValues({ color: 0xe0b878, size: 0.26, opacity: 0.6, map: this.dot });
    this.mat.needsUpdate = true;
  }

  update(dt: number, cx: number, cy: number, cz: number, reduceMotion: boolean): void {
    const falling = this.kind === 'chuva' || this.kind === 'neve' || this.kind === 'areia';
    this.amount += ((falling ? 1 : 0) - this.amount) * Math.min(1, dt * 0.8);
    this.points.visible = this.amount > 0.02;
    if (!this.points.visible) return;
    this.mat.opacity = (this.kind === 'neve' ? 0.9 : 0.65) * this.amount * (reduceMotion ? 0.5 : 1);
    const fall = this.kind === 'chuva' ? 18 : this.kind === 'neve' ? 2.2 : 1.2;
    const wind = this.kind === 'areia' ? 14 : this.kind === 'neve' ? 1.2 : 0.6;
    const p = this.pos;
    for (let i = 0; i < COUNT; i++) {
      p[i * 3] += wind * dt;
      p[i * 3 + 1] -= fall * dt * (0.7 + (i % 7) * 0.06);
      if (this.kind === 'areia') p[i * 3 + 1] += Math.sin(i + p[i * 3] * 0.3) * dt * 2;
      if (p[i * 3 + 1] < 0) p[i * 3 + 1] += 20;
      if (p[i * 3] > BOX / 2) p[i * 3] -= BOX;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.position.set(cx, cy - 6, cz);
  }
}
