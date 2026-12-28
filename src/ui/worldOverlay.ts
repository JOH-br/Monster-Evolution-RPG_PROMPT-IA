import * as THREE from 'three';
import { el } from './dom';

interface Anchor {
  node: HTMLElement;
  pos: THREE.Vector3;
  maxDistance: number;
  /** Remove automatically after this many seconds (floating numbers). */
  ttl?: number;
  rise?: number;
}

/** DOM elements pinned to 3D positions: NPC names, enemy health bars, damage numbers. */
export class WorldOverlay {
  readonly root = el('div', { class: 'world-overlay' });
  private readonly anchors = new Map<string, Anchor>();
  private readonly v = new THREE.Vector3();
  private seq = 0;

  set(id: string, node: HTMLElement, maxDistance = 40): HTMLElement {
    const existing = this.anchors.get(id);
    if (existing) return existing.node;
    this.root.append(node);
    this.anchors.set(id, { node, pos: new THREE.Vector3(), maxDistance });
    return node;
  }

  move(id: string, x: number, y: number, z: number): void {
    this.anchors.get(id)?.pos.set(x, y, z);
  }

  remove(id: string): void {
    const a = this.anchors.get(id);
    if (!a) return;
    a.node.remove();
    this.anchors.delete(id);
  }

  has(id: string): boolean {
    return this.anchors.has(id);
  }

  /** A short-lived floating text (damage, pickups). */
  float(text: string, className: string, x: number, y: number, z: number, seconds = 1.1): void {
    const id = `float-${this.seq++}`;
    const node = el('div', { class: `float-text ${className}` }, text);
    this.root.append(node);
    this.anchors.set(id, { node, pos: new THREE.Vector3(x, y, z), maxDistance: 60, ttl: seconds, rise: 0 });
  }

  clear(): void {
    for (const id of [...this.anchors.keys()]) this.remove(id);
  }

  /** `rect`: the part of the screen this camera draws to (split screen); the whole window by default. */
  update(camera: THREE.Camera, dt: number, rect?: { x: number; y: number; w: number; h: number }): void {
    const w = rect?.w ?? window.innerWidth;
    const h = rect?.h ?? window.innerHeight;
    const ox = rect?.x ?? 0;
    const oy = rect?.y ?? 0;
    for (const [id, a] of this.anchors) {
      if (a.ttl !== undefined) {
        a.ttl -= dt;
        a.rise = (a.rise ?? 0) + dt * 1.2;
        if (a.ttl <= 0) {
          this.remove(id);
          continue;
        }
        a.node.style.opacity = String(Math.min(1, a.ttl * 2.5));
      }
      this.v.copy(a.pos);
      if (a.rise) this.v.y += a.rise;
      const dist = this.v.distanceTo(camera.position);
      this.v.project(camera);
      const visible = this.v.z < 1 && this.v.z > -1 && dist < a.maxDistance;
      a.node.style.display = visible ? '' : 'none';
      if (!visible) continue;
      const x = ox + (this.v.x * 0.5 + 0.5) * w;
      const y = oy + (-this.v.y * 0.5 + 0.5) * h;
      a.node.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }
}
