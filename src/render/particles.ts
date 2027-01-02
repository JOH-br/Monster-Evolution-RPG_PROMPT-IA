import * as THREE from 'three';
import { ATLAS_GRADE, gerarAtlas } from './fx/atlas';
import { ParticleSim, type EmitOptions } from './particleSim';

const VERTEX = /* glsl */ `
attribute float size;
attribute vec4 tint;
attribute vec4 info;
varying vec4 vTint;
varying vec4 vInfo;
uniform float scale;
void main() {
  vTint = tint;
  vInfo = info;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = size * scale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

/**
 * Fase 28: cada partícula lê um quadro do atlas gerado por código. info = (vida 0..1, primeiro quadro,
 * quadros do flipbook, semente); tint = (cor, opacidade). O sprite gira pela semente, então duas fumaças
 * nunca ficam iguais, e o flipbook troca de quadro pela vida.
 */
const FRAGMENT = /* glsl */ `
varying vec4 vTint;
varying vec4 vInfo;
uniform float boost;
uniform float aditivo;
uniform sampler2D atlas;
void main() {
  float frames = max(1.0, vInfo.z);
  float q = vInfo.y + min(frames - 1.0, floor(vInfo.x * frames));
  float ang = vInfo.w * 6.2831 + vInfo.x * (vInfo.w - 0.5) * 2.0;
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(ang), s = sin(ang);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
  float g = ${ATLAS_GRADE.toFixed(1)};
  vec2 uv = (vec2(mod(q, g), floor(q / g)) + clamp(vec2(p.x, 1.0 - p.y), 0.0, 1.0)) / g;
  vec4 t = texture2D(atlas, uv);
  float a = t.a * vTint.a;
  if (a <= 0.004) discard;
  if (aditivo > 0.5) gl_FragColor = vec4(vTint.rgb * t.rgb * a * boost, 1.0);
  else gl_FragColor = vec4(vTint.rgb * t.rgb, a);
  #include <colorspace_fragment>
}`;

let atlasTex: THREE.DataTexture | null = null;
/** O atlas é um só para o jogo inteiro (gerado na primeira vez que alguém pede). */
export function atlasDeParticulas(): THREE.DataTexture {
  if (!atlasTex) {
    const a = gerarAtlas(64);
    atlasTex = new THREE.DataTexture(a.dados, a.largura, a.altura, THREE.RGBAFormat);
    atlasTex.magFilter = THREE.LinearFilter;
    atlasTex.minFilter = THREE.LinearFilter;
    atlasTex.generateMipmaps = false;
    atlasTex.needsUpdate = true;
  }
  return atlasTex;
}

/**
 * One draw call for every spark, ember and puff (phase 15): points fed by ParticleSim.
 * Fase 28: `aditivo` (magia, soma luz) ou fumaça (mistura normal, não soma luz), com sprite e flipbook do atlas.
 */
export class Particles {
  readonly points: THREE.Points;
  private sim: ParticleSim;
  private readonly material: THREE.ShaderMaterial;
  private geometry!: THREE.BufferGeometry;
  /** Fewer particles when the player asked for less motion. */
  density = 1;

  constructor(
    capacity: number,
    readonly aditivo = true,
  ) {
    this.sim = new ParticleSim(capacity);
    this.material = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 420 }, boost: { value: 1 }, aditivo: { value: aditivo ? 1 : 0 }, atlas: { value: atlasDeParticulas() } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.makeGeometry(capacity), this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = aditivo ? 5 : 4;
    this.points.name = aditivo ? 'particles' : 'particulas-fumaca';
  }

  private makeGeometry(capacity: number): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('info', new THREE.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage));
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

  get capacity(): number {
    return this.sim.capacity;
  }

  /** Brighter than white with bloom on, so only magic glows. */
  setBoost(boost: number): void {
    this.material.uniforms.boost.value = boost;
  }

  get boost(): number {
    return this.material.uniforms.boost.value as number;
  }

  get count(): number {
    return this.sim.count;
  }

  emit(o: EmitOptions): number {
    return this.sim.emit({ ...o, count: Math.max(1, Math.round(o.count * this.density)) });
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
    const info = this.geometry.getAttribute('info') as THREE.BufferAttribute;
    const P = pos.array as Float32Array;
    const T = tint.array as Float32Array;
    const S = size.array as Float32Array;
    const I = info.array as Float32Array;
    for (let i = 0; i < s.count; i++) {
      const vida = s.age[i] / s.life[i];
      P[i * 3] = s.px[i];
      P[i * 3 + 1] = s.py[i];
      P[i * 3 + 2] = s.pz[i];
      T[i * 4] = s.r[i];
      T[i * 4 + 1] = s.g[i];
      T[i * 4 + 2] = s.b[i];
      T[i * 4 + 3] = s.fade(i) * s.alpha[i];
      S[i] = s.size[i] * (1 + (s.grow[i] - 1) * vida);
      I[i * 4] = vida;
      I[i * 4 + 1] = s.sprite[i];
      I[i * 4 + 2] = s.frames[i];
      I[i * 4 + 3] = s.seed[i];
    }
    if (s.count > 0) {
      pos.addUpdateRange(0, s.count * 3);
      tint.addUpdateRange(0, s.count * 4);
      size.addUpdateRange(0, s.count);
      info.addUpdateRange(0, s.count * 4);
      pos.needsUpdate = true;
      tint.needsUpdate = true;
      size.needsUpdate = true;
      info.needsUpdate = true;
    }
    this.points.visible = s.count > 0;
    this.geometry.setDrawRange(0, s.count);
  }
}
