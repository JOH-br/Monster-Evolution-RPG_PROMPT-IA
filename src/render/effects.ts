import * as THREE from 'three';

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
  private readonly live: Fx[] = [];
  private readonly ringGeo = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2);
  private readonly burstGeo = new THREE.IcosahedronGeometry(1, 1);

  private add(geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, base: number, grow: number, life: number): void {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(base);
    this.group.add(mesh);
    this.live.push({ mesh, age: 0, life, grow, base });
  }

  /** Ring that expands to `radius` on the ground. */
  ring(x: number, y: number, z: number, radius: number, color: number, life = 0.5): void {
    this.add(this.ringGeo, color, x, y + 0.15, z, 0.3, radius - 0.3, life);
  }

  /** Small puff where something got hit. */
  burst(x: number, y: number, z: number, color: number, size = 0.5): void {
    this.add(this.burstGeo, color, x, y, z, size * 0.4, size, 0.3);
  }

  update(dt: number): void {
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
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const glow = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.45, 1),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  core.add(glow);
  return core;
}
