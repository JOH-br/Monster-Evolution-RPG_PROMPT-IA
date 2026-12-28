import * as THREE from 'three';
import type { NpcId } from '../data/npcs';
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

function eyes(group: THREE.Group, y: number, z: number, spread: number, size = 0.09): void {
  const white = lambert(0xffffff);
  const dark = lambert(0x1b1b24);
  for (const s of [-1, 1]) {
    group.add(mesh(new THREE.SphereGeometry(size, 8, 6), white, spread * s, y, z));
    group.add(mesh(new THREE.SphereGeometry(size * 0.5, 6, 5), dark, spread * s, y, z + size * 0.7));
  }
}

// ---------- Village chiefs ----------

/** Rabbit-like farmer with a straw hat. */
function buildTrigal(): THREE.Group {
  const g = new THREE.Group();
  const fur = lambert(0xd9c3a0);
  const straw = lambert(0xe8c86a);
  const dress = lambert(0x6f9a4a);
  g.add(mesh(new THREE.CylinderGeometry(0.45, 0.62, 1.0, 10), dress, 0, 0.5, 0));
  const head = new THREE.Group();
  head.add(mesh(new THREE.SphereGeometry(0.38, 10, 8), fur, 0, 0, 0));
  eyes(head, 0.05, 0.3, 0.13);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.CapsuleGeometry(0.08, 0.55, 3, 6), fur, 0.15 * s, 0.6, -0.05);
    ear.rotation.z = -0.2 * s;
    head.add(ear);
  }
  head.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 14), straw, 0, 0.3, 0));
  head.add(mesh(new THREE.ConeGeometry(0.32, 0.3, 12), straw, 0, 0.45, 0));
  head.position.set(0, 1.32, 0.05);
  g.add(head);
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 5), lambert(0x7a5332), 0.62, 0.8, 0.2));
  g.add(mesh(new THREE.ConeGeometry(0.12, 0.3, 4), lambert(0xc9a25a), 0.62, 1.7, 0.2));
  g.userData.head = head;
  return g;
}

/** Big round snow-furred elder with a blue scarf. */
function buildNevasco(): THREE.Group {
  const g = new THREE.Group();
  const fur = lambert(0xeef4fb);
  const scarf = lambert(0x3f6fb0);
  const body = mesh(new THREE.SphereGeometry(0.85, 12, 9), fur, 0, 0.9, 0);
  body.scale.set(1, 1.1, 0.95);
  g.add(body);
  g.add(mesh(new THREE.TorusGeometry(0.48, 0.12, 6, 14).rotateX(Math.PI / 2), scarf, 0, 1.55, 0));
  const head = new THREE.Group();
  head.add(mesh(new THREE.SphereGeometry(0.42, 10, 8), fur, 0, 0, 0));
  head.add(mesh(new THREE.SphereGeometry(0.24, 8, 6), lambert(0x9fb4c8), 0, -0.06, 0.28));
  eyes(head, 0.1, 0.32, 0.15);
  for (const s of [-1, 1]) {
    const horn = mesh(new THREE.ConeGeometry(0.08, 0.35, 6), lambert(0xc9d6e2), 0.28 * s, 0.32, -0.05);
    horn.rotation.z = -0.5 * s;
    head.add(horn);
  }
  head.position.set(0, 1.85, 0.12);
  g.add(head);
  for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.26, 8, 6), fur, 0.55 * s, 0.2, 0.2));
  g.userData.head = head;
  return g;
}

/** Slender lizard-like keeper of the oasis with a turban. */
function buildZaira(): THREE.Group {
  const g = new THREE.Group();
  const scale = lambert(0x6fb08a);
  const cloth = lambert(0xd9643a);
  g.add(mesh(new THREE.CylinderGeometry(0.35, 0.55, 1.15, 10), cloth, 0, 0.58, 0));
  const head = new THREE.Group();
  const skull = mesh(new THREE.SphereGeometry(0.32, 10, 8), scale, 0, 0, 0.05);
  skull.scale.set(1, 0.95, 1.25);
  head.add(skull);
  eyes(head, 0.08, 0.3, 0.17, 0.08);
  head.add(mesh(new THREE.TorusGeometry(0.3, 0.12, 6, 14).rotateX(Math.PI / 2), lambert(0xf3e3c0), 0, 0.2, 0));
  head.add(mesh(new THREE.SphereGeometry(0.1, 6, 5), lambert(0xffb347, 0x6a3a00), 0, 0.26, 0.3));
  head.position.set(0, 1.45, 0.05);
  g.add(head);
  const tail = mesh(new THREE.ConeGeometry(0.16, 1.0, 6), scale, 0, 0.25, -0.65);
  tail.rotation.x = -1.2;
  g.add(tail);
  g.userData.head = head;
  return g;
}

export function buildChief(id: NpcId): THREE.Group | null {
  if (id === 'trigal') return buildTrigal();
  if (id === 'nevasco') return buildNevasco();
  if (id === 'zaira') return buildZaira();
  return null;
}

/** Pipo, the small lost peddler of the escort quest. */
export function buildTraveler(): THREE.Group {
  const g = new THREE.Group();
  const fur = lambert(0xb07a4a);
  const body = mesh(new THREE.SphereGeometry(0.42, 10, 8), fur, 0, 0.5, 0);
  g.add(body);
  const head = new THREE.Group();
  eyes(head, 0, 0, 0.14, 0.08);
  head.add(mesh(new THREE.ConeGeometry(0.3, 0.35, 8), lambert(0x6a4ab0), 0, 0.28, -0.25));
  head.position.set(0, 0.68, 0.32);
  g.add(head);
  g.add(mesh(new THREE.BoxGeometry(0.45, 0.5, 0.3), lambert(0x8a5a35), 0, 0.65, -0.42));
  g.name = 'pipo';
  return g;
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
