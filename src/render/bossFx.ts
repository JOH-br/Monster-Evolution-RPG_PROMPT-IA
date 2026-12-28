import * as THREE from 'three';
import type { HazardKind } from '../data/bosses';
import type { BossFight } from '../systems/boss';

/** Ground height sampler (the world's heightAt). */
type HeightAt = (x: number, z: number) => number;

const HAZARD_COLOR: Record<HazardKind, number> = { pedra: 0x9c8a6a, gelo: 0x9fe3ff, lava: 0xff5a1f, sombra: 0x6a2ca0 };
const WARN = 0xff3b30;

interface Mark {
  group: THREE.Group;
  outline: THREE.Mesh;
  fill: THREE.Mesh;
  seen: boolean;
}

const circleGeo = new THREE.RingGeometry(0.93, 1, 48);
const discGeo = new THREE.CircleGeometry(1, 48);
const planeGeo = new THREE.PlaneGeometry(1, 1);

/** Highest ground under a circle (centre, half and full radius), so a flat mark is never buried on a slope. */
function topOf(heightAt: HeightAt, x: number, z: number, r: number): number {
  let y = heightAt(x, z);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    y = Math.max(y, heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r), heightAt(x + Math.cos(a) * r * 0.5, z + Math.sin(a) * r * 0.5));
  }
  return y;
}

function mat(color: number, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}

/**
 * Boss fight ground marks (phase 12): each telegraph is an outline whose inside fills up
 * until the attack lands, so the player can read where and when; hazards glow while they last.
 */
export class BossFx {
  readonly group = new THREE.Group();
  private readonly marks = new Map<string, Mark>();
  private time = 0;

  constructor() {
    this.group.name = 'chefe-fx';
    this.group.renderOrder = 2;
  }

  update(f: BossFight | null, heightAt: HeightAt, dt: number): void {
    this.time += dt;
    for (const m of this.marks.values()) m.seen = false;
    if (f) {
      for (const t of f.telegraphs) {
        const m = this.mark(`t${t.id}`, t.kind, WARN);
        const y = topOf(heightAt, t.x, t.z, t.r) + 0.08;
        const done = 1 - Math.max(0, t.t) / t.total;
        if (t.kind === 'circle') {
          m.group.position.set(t.x, y, t.z);
          m.group.rotation.set(0, 0, 0);
          m.outline.scale.set(t.r, t.r, 1);
          m.fill.scale.set(t.r * done, t.r * done, 1);
        } else {
          const mid = t.len / 2;
          const cx = t.x + t.dx * mid;
          const cz = t.z + t.dz * mid;
          m.group.position.set(cx, topOf(heightAt, cx, cz, Math.max(t.r, mid * 0.8)) + 0.1, cz);
          m.group.rotation.set(0, Math.atan2(t.dx, t.dz), 0);
          m.outline.scale.set(t.r * 2, t.len, 1);
          m.fill.scale.set(t.r * 2, t.len * done, 1);
          // Local +y of the flat plane points along the charge.
          m.fill.position.y = -mid + (t.len * done) / 2;
        }
        (m.fill.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.32 * done;
        const pulse = Math.sin(this.time * 18) * done;
        (m.outline.material as THREE.MeshBasicMaterial).opacity = t.kind === 'line' ? 0.2 + 0.1 * pulse : 0.6 + 0.35 * pulse;
      }
      for (const h of f.hazards) {
        const m = this.mark(`h${h.id}`, 'circle', HAZARD_COLOR[h.kind]);
        m.group.position.set(h.x, topOf(heightAt, h.x, h.z, h.r) + 0.06, h.z);
        m.group.rotation.set(0, 0, 0);
        m.outline.scale.set(h.r, h.r, 1);
        m.fill.scale.set(h.r, h.r, 1);
        const fade = Math.min(1, h.ttl / 1.2);
        (m.fill.material as THREE.MeshBasicMaterial).opacity = (0.28 + 0.1 * Math.sin(this.time * 5 + h.id)) * fade;
        (m.outline.material as THREE.MeshBasicMaterial).opacity = 0.7 * fade;
      }
    }
    for (const [id, m] of this.marks) {
      if (m.seen) continue;
      this.group.remove(m.group);
      (m.fill.material as THREE.Material).dispose();
      (m.outline.material as THREE.Material).dispose();
      this.marks.delete(id);
    }
  }

  /** How many marks are on the ground (for tests and debug). */
  get count(): number {
    return this.marks.size;
  }

  private mark(id: string, kind: 'circle' | 'line', color: number): Mark {
    let m = this.marks.get(id);
    if (!m) {
      const group = new THREE.Group();
      const flat = new THREE.Group();
      flat.rotation.x = -Math.PI / 2;
      const outline = new THREE.Mesh(kind === 'circle' ? circleGeo : planeGeo, mat(color, 0.8));
      const fill = new THREE.Mesh(kind === 'circle' ? discGeo : planeGeo, mat(color, 0.2));
      if (kind === 'line') {
        // The line is drawn along +z: lay the plane flat and let the parent's yaw aim it.
        flat.rotation.x = Math.PI / 2;
      }
      flat.add(outline, fill);
      group.add(flat);
      this.group.add(group);
      m = { group, outline, fill, seen: true };
      this.marks.set(id, m);
    }
    m.seen = true;
    return m;
  }
}

/** The arena altar: a ring of standing stones around a floating crystal in the boss's colour. */
export function buildAltar(color: number): { group: THREE.Group; setAwake(on: boolean): void; update(t: number): void } {
  const group = new THREE.Group();
  group.name = 'altar';
  const stone = new THREE.MeshStandardMaterial({ color: 0x6f6a63, roughness: 0.95, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.5, 8), stone);
  base.position.y = 0.25;
  group.add(base);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.6 + (i % 2) * 0.5, 0.45), stone);
    pillar.position.set(Math.cos(a) * 2.6, 0.8, Math.sin(a) * 2.6);
    pillar.rotation.y = a;
    group.add(pillar);
  }
  const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.3, flatShading: true });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55), glow);
  crystal.position.y = 1.6;
  group.add(crystal);
  return {
    group,
    setAwake(on: boolean) {
      glow.emissiveIntensity = on ? 1.4 : 0.6;
    },
    update(t: number) {
      crystal.rotation.y = t * 0.8;
      crystal.position.y = 1.6 + Math.sin(t * 1.6) * 0.15;
    },
  };
}

/** The duel ring (phase 13): a circle of posts with banners in the two player colours. */
export function buildDuelRing(radius: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ringue';
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5534, roughness: 0.9, flatShading: true });
  const colors = [0xff8a4c, 0x5fb8ff];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 1.8, 6), wood);
    post.position.set(Math.cos(a) * radius, 0.9, Math.sin(a) * radius);
    group.add(post);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.45),
      new THREE.MeshStandardMaterial({ color: colors[i % 2], side: THREE.DoubleSide, roughness: 0.8 }),
    );
    flag.position.set(Math.cos(a) * radius + 0.35 * Math.cos(a + Math.PI / 2), 1.55, Math.sin(a) * radius + 0.35 * Math.sin(a + Math.PI / 2));
    flag.rotation.y = -a;
    group.add(flag);
  }
  const line = new THREE.Mesh(
    new THREE.RingGeometry(radius - 0.12, radius + 0.12, 64).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xf5e6c8, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  line.position.y = 0.08;
  group.add(line);
  return group;
}
