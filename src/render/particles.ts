import * as THREE from 'three';
import { ParticleSim, type EmitOptions } from './particleSim';

const VERTEX = /* glsl */ `
attribute float size;
attribute vec3 tint;
varying vec3 vTint;
uniform float scale;
void main() {
  vTint = tint;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * scale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vTint;
uniform float boost;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, d);
  if (a <= 0.01) discard;
  gl_FragColor = vec4(vTint * a * boost, 1.0);
  #include <colorspace_fragment>
}`;

/** One draw call for every spark, ember and puff (phase 15): additive points fed by ParticleSim. */
export class Particles {
  readonly points: THREE.Points;
  private sim: ParticleSim;
  private readonly material: THREE.ShaderMaterial;
  private geometry!: THREE.BufferGeometry;
  /** Fewer particles when the player asked for less motion. */
  density = 1;

  constructor(capacity: number) {
    this.sim = new ParticleSim(capacity);
    this.material = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 420 }, boost: { value: 1 } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.makeGeometry(capacity), this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.name = 'particles';
  }

  private makeGeometry(capacity: number): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.geometry = g;
    return g;
  }

  /** A new pool size (quality preset); live particles are dropped. */
  setCapacity(capacity: number): void {
    if (capacity === this.sim.capacity) return;
    this.sim = new ParticleSim(capacity);
    this.geometry.dispose();
    this.points.geometry = this.makeGeometry(capacity);
  }

  /** Brighter than white with bloom on, so only magic glows. */
  setBoost(boost: number): void {
    this.material.uniforms.boost.value = boost;
  }

  get count(): number {
    return this.sim.count;
  }

  emit(o: EmitOptions): void {
    this.sim.emit({ ...o, count: Math.max(1, Math.round(o.count * this.density)) });
  }

  clear(): void {
    this.sim.clear();
    this.geometry.setDrawRange(0, 0);
  }

  update(dt: number): void {
    const s = this.sim;
    s.step(dt);
    const pos = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const tint = this.geometry.getAttribute('tint') as THREE.BufferAttribute;
    const size = this.geometry.getAttribute('size') as THREE.BufferAttribute;
    const P = pos.array as Float32Array;
    const T = tint.array as Float32Array;
    const S = size.array as Float32Array;
    for (let i = 0; i < s.count; i++) {
      const f = s.fade(i);
      P[i * 3] = s.px[i];
      P[i * 3 + 1] = s.py[i];
      P[i * 3 + 2] = s.pz[i];
      T[i * 3] = s.r[i] * f;
      T[i * 3 + 1] = s.g[i] * f;
      T[i * 3 + 2] = s.b[i] * f;
      S[i] = s.size[i];
    }
    pos.needsUpdate = true;
    tint.needsUpdate = true;
    size.needsUpdate = true;
    this.geometry.setDrawRange(0, s.count);
  }
}
