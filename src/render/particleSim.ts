/**
 * Particle simulation (phase 15): plain typed arrays, no Three.js, so it is testable without a browser.
 * Live particles sit packed at the front of the arrays; a dead one is swapped with the last live one.
 */

export type EmitShape = 'esfera' | 'cima' | 'anel' | 'espiral';

export interface EmitOptions {
  x: number;
  y: number;
  z: number;
  /** 0xRRGGBB. */
  color: number;
  count: number;
  /** Starting speed, m/s. */
  speed: number;
  shape?: EmitShape;
  /** Radius the particles start on (anel, espiral). */
  radius?: number;
  /** m/s², positive pulls down. */
  gravity?: number;
  /** Fraction of speed lost per second (0..1). */
  drag?: number;
  life?: [number, number];
  size?: [number, number];
}

export class ParticleSim {
  readonly capacity: number;
  count = 0;
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly pz: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly vz: Float32Array;
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly size: Float32Array;
  readonly r: Float32Array;
  readonly g: Float32Array;
  readonly b: Float32Array;
  readonly gravity: Float32Array;
  readonly drag: Float32Array;
  /** Spin around the vertical axis (rad/s), for spirals. */
  readonly spin: Float32Array;

  constructor(
    capacity: number,
    private readonly rng: () => number = Math.random,
  ) {
    this.capacity = Math.max(0, Math.floor(capacity));
    const n = this.capacity;
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.pz = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.age = new Float32Array(n);
    this.life = new Float32Array(n);
    this.size = new Float32Array(n);
    this.r = new Float32Array(n);
    this.g = new Float32Array(n);
    this.b = new Float32Array(n);
    this.gravity = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.spin = new Float32Array(n);
  }

  /** Adds up to `count` particles (fewer when the pool is full). Returns how many were added. */
  emit(o: EmitOptions): number {
    const room = this.capacity - this.count;
    const n = Math.max(0, Math.min(room, Math.floor(o.count)));
    const shape = o.shape ?? 'esfera';
    const [l0, l1] = o.life ?? [0.4, 0.8];
    const [s0, s1] = o.size ?? [0.12, 0.25];
    const cr = ((o.color >> 16) & 255) / 255;
    const cg = ((o.color >> 8) & 255) / 255;
    const cb = (o.color & 255) / 255;
    const radius = o.radius ?? 0.6;
    for (let k = 0; k < n; k++) {
      const i = this.count++;
      const a = this.rng() * Math.PI * 2;
      let x = o.x;
      let y = o.y;
      let z = o.z;
      let vx = 0;
      let vy = 0;
      let vz = 0;
      let spin = 0;
      switch (shape) {
        case 'esfera': {
          const u = this.rng() * 2 - 1;
          const s = Math.sqrt(1 - u * u);
          const sp = o.speed * (0.5 + this.rng() * 0.5);
          vx = Math.cos(a) * s * sp;
          vy = u * sp;
          vz = Math.sin(a) * s * sp;
          break;
        }
        case 'cima': {
          const sp = o.speed * (0.6 + this.rng() * 0.4);
          const tilt = this.rng() * 0.45;
          vx = Math.cos(a) * Math.sin(tilt) * sp;
          vy = Math.cos(tilt) * sp;
          vz = Math.sin(a) * Math.sin(tilt) * sp;
          break;
        }
        case 'anel': {
          const sp = o.speed * (0.8 + this.rng() * 0.2);
          x += Math.cos(a) * radius;
          z += Math.sin(a) * radius;
          vx = Math.cos(a) * sp;
          vy = 0.4 + this.rng() * 0.6;
          vz = Math.sin(a) * sp;
          break;
        }
        case 'espiral': {
          x += Math.cos(a) * radius;
          z += Math.sin(a) * radius;
          y += this.rng() * 0.4;
          vy = o.speed * (0.6 + this.rng() * 0.4);
          spin = 2.5 + this.rng() * 1.5;
          break;
        }
      }
      this.px[i] = x;
      this.py[i] = y;
      this.pz[i] = z;
      this.vx[i] = vx;
      this.vy[i] = vy;
      this.vz[i] = vz;
      this.age[i] = 0;
      this.life[i] = l0 + (l1 - l0) * this.rng();
      this.size[i] = s0 + (s1 - s0) * this.rng();
      const tint = 0.85 + this.rng() * 0.3;
      this.r[i] = Math.min(1, cr * tint);
      this.g[i] = Math.min(1, cg * tint);
      this.b[i] = Math.min(1, cb * tint);
      this.gravity[i] = o.gravity ?? 0;
      this.drag[i] = o.drag ?? 0;
      this.spin[i] = spin;
      // Spirals turn around the emit point: keep the centre in the velocity-free spin below.
      if (spin) {
        this.vx[i] = o.x;
        this.vz[i] = o.z;
      }
    }
    return n;
  }

  /** Moves every particle and drops the ones whose time is up. */
  step(dt: number): void {
    if (dt <= 0) return;
    let i = 0;
    while (i < this.count) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        this.kill(i);
        continue;
      }
      if (this.spin[i]) {
        // Spiral: vx/vz hold the centre; turn the offset around it.
        const cx = this.vx[i];
        const cz = this.vz[i];
        const dx = this.px[i] - cx;
        const dz = this.pz[i] - cz;
        const t = this.spin[i] * dt;
        const c = Math.cos(t);
        const s = Math.sin(t);
        const shrink = 1 - Math.min(0.9, dt * 0.6);
        this.px[i] = cx + (dx * c - dz * s) * shrink;
        this.pz[i] = cz + (dx * s + dz * c) * shrink;
        this.py[i] += this.vy[i] * dt;
      } else {
        const keep = Math.max(0, 1 - this.drag[i] * dt);
        this.vx[i] *= keep;
        this.vz[i] *= keep;
        this.vy[i] = this.vy[i] * keep - this.gravity[i] * dt;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
      }
      i++;
    }
  }

  /** 1 when born, 0 when gone. */
  fade(i: number): number {
    const t = this.age[i] / this.life[i];
    return t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
  }

  clear(): void {
    this.count = 0;
  }

  private kill(i: number): void {
    const last = --this.count;
    if (i === last) return;
    for (const arr of [
      this.px,
      this.py,
      this.pz,
      this.vx,
      this.vy,
      this.vz,
      this.age,
      this.life,
      this.size,
      this.r,
      this.g,
      this.b,
      this.gravity,
      this.drag,
      this.spin,
    ]) {
      arr[i] = arr[last];
    }
  }
}
