import * as THREE from 'three';
import { Particles } from './particles';

/** Above 1 with bloom on, so spell visuals cross the bloom threshold (phase 15). */
export const glow = { boost: 1 };

const bright = (color: number, k = 1): THREE.Color => new THREE.Color(color).multiplyScalar(glow.boost * k);

interface Fx {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  grow: number;
  base: number;
}

/** Short-lived spell visuals: expanding rings on the ground and bursts in the air. */
export class Effects {
  readonly group = new THREE.Group();
  /** Sparks for every burst and ring, plus the scene's own emitters (phase 15). */
  readonly particles = new Particles(800);
  private readonly live: Fx[] = [];

  constructor() {
    this.group.add(this.particles.points);
  }
  private readonly ringGeo = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2);
  private readonly burstGeo = new THREE.IcosahedronGeometry(1, 1);

  private add(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, base: number, grow: number, life: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: bright(color), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(base);
    this.group.add(mesh);
    this.live.push({ mesh, age: 0, life, grow, base });
  }

  /** Ring that expands to `radius` on the ground. */
  ring(x: number, y: number, z: number, radius: number, color: number, life = 0.5): void {
    this.add(this.ringGeo, color, x, y + 0.15, z, 0.3, radius - 0.3, life);
    this.particles.emit({ x, y: y + 0.2, z, color, count: 10 + radius * 4, speed: radius * 1.6, shape: 'anel', radius: 0.4, drag: 2.5, life: [0.35, 0.6], size: [0.14, 0.26] });
  }

  /** Small puff where something got hit. */
  burst(x: number, y: number, z: number, color: number, size = 0.5): void {
    this.add(this.burstGeo, color, x, y, z, size * 0.4, size, 0.3);
    this.particles.emit({ x, y, z, color, count: 6 + size * 14, speed: 3 + size * 4, gravity: 6, drag: 1.5, life: [0.3, 0.6], size: [0.1, 0.2 + size * 0.1] });
  }

  update(dt: number): void {
    this.particles.update(dt);
    for (let i = this.live.length - 1; i >= 0; i--) {
      const fx = this.live[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.life);
      fx.mesh.scale.setScalar(fx.base + fx.grow * (1 - (1 - t) * (1 - t)));
      (fx.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - t);
      if (t >= 1) {
        this.group.remove(fx.mesh);
        (fx.mesh.material as THREE.Material).dispose();
        this.live.splice(i, 1);
      }
    }
  }
}

/** Glowing ball for projectile spells. */
export function buildProjectileMesh(color: number): THREE.Mesh {
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshBasicMaterial({ color: bright(0xffffff, 1.3) }));
  const glow = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.45, 1),
    new THREE.MeshBasicMaterial({ color: bright(color, 1.4), transparent: true, opacity: 0.55, depthWrite: false }),
  );
  core.add(glow);
  return core;
}
