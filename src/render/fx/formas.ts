/**
 * Formas de efeito instanciadas (fase 28): um InstancedMesh por primitiva, com capacidade fixa e um shader
 * próprio. Um efeito novo só escreve números nos arrays; nenhum material nem geometria nasce depois do construtor.
 */
import * as THREE from 'three';
import { ANEL, CORTE, DISCO, ESFERA, LASCA, PILAR, VERTEX } from './shaders';

export type PrimitivaForma = 'anel' | 'disco' | 'esfera' | 'pilar' | 'corte' | 'lascas';
export const PRIMITIVAS_FORMA: readonly PrimitivaForma[] = ['anel', 'disco', 'esfera', 'pilar', 'corte', 'lascas'];

/** Relógio dos shaders (redemoinho, runas, névoa, serrilhado do aviso). Um só para todas as formas. */
export const tempoDosEfeitos = { value: 0 };

function geometriaDe(p: PrimitivaForma): THREE.BufferGeometry {
  switch (p) {
    case 'anel':
    case 'disco':
      return new THREE.PlaneGeometry(2, 2);
    case 'esfera':
      return new THREE.SphereGeometry(1, 24, 16);
    case 'pilar':
      return new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0);
    case 'corte': {
      // Faixa em arco no plano do chão, de −75° a +75° em volta de +z (a frente). uv.x corre ao longo do arco.
      const S = 24;
      const a0 = (75 * Math.PI) / 180;
      const pos: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= S; i++) {
        const k = i / S;
        const ang = -a0 + 2 * a0 * k;
        const sx = Math.sin(ang);
        const cz = Math.cos(ang);
        const dentro = 0.55 + 0.15 * Math.sin(k * Math.PI);
        pos.push(sx * dentro, 0, cz * dentro, sx, 0, cz);
        uv.push(k, 0, k, 1);
        if (i < S) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(
          new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3,
        ),
      );
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    }
    case 'lascas':
      return new THREE.OctahedronGeometry(1, 0).scale(0.28, 1, 0.28).translate(0, 0.55, 0);
  }
}

const FRAG: Record<PrimitivaForma, string> = { anel: ANEL, disco: DISCO, esfera: ESFERA, pilar: PILAR, corte: CORTE, lascas: LASCA };

/** Um InstancedMesh de uma primitiva. */
export class PoolDeFormas {
  readonly mesh: THREE.InstancedMesh;
  readonly material: THREE.ShaderMaterial;
  readonly geometry: THREE.BufferGeometry;
  private readonly cor: THREE.InstancedBufferAttribute;
  private readonly fx: THREE.InstancedBufferAttribute;
  private readonly extra: THREE.InstancedBufferAttribute;
  private n = 0;

  constructor(
    readonly prim: PrimitivaForma,
    readonly capacidade: number,
  ) {
    this.geometry = geometriaDe(prim);
    this.cor = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.fx = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.extra = new THREE.InstancedBufferAttribute(new Float32Array(capacidade * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('aCor', this.cor);
    this.geometry.setAttribute('aFx', this.fx);
    this.geometry.setAttribute('aExtra', this.extra);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uTempo: tempoDosEfeitos },
      vertexShader: VERTEX,
      fragmentShader: FRAG[prim],
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      // Decalques no chão: empurra para a frente do terreno sem brigar com ele.
      polygonOffset: prim === 'disco' || prim === 'anel',
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, capacidade);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = prim === 'disco' || prim === 'anel' ? 3 : 6;
    this.mesh.name = `fx-${prim}`;
  }

  /** Começa um quadro: zera a contagem. */
  abrir(): void {
    this.n = 0;
  }

  get cheio(): boolean {
    return this.n >= this.capacidade;
  }

  /** Escreve uma instância. Devolve false se o pool já está cheio neste quadro. */
  escrever(
    m: THREE.Matrix4,
    r: number,
    g: number,
    b: number,
    alfaMax: number,
    t: number,
    alfa: number,
    semente: number,
    estilo: number,
    modo: number,
    ret: number,
    aspecto: number,
    aditivo: number,
  ): boolean {
    if (this.n >= this.capacidade) return false;
    const i = this.n++;
    this.mesh.setMatrixAt(i, m);
    const C = this.cor.array as Float32Array;
    const F = this.fx.array as Float32Array;
    const E = this.extra.array as Float32Array;
    C[i * 4] = r;
    C[i * 4 + 1] = g;
    C[i * 4 + 2] = b;
    C[i * 4 + 3] = alfaMax;
    F[i * 4] = t;
    F[i * 4 + 1] = alfa;
    F[i * 4 + 2] = semente;
    F[i * 4 + 3] = estilo;
    E[i * 4] = modo;
    E[i * 4 + 1] = ret;
    E[i * 4 + 2] = aspecto;
    E[i * 4 + 3] = aditivo;
    return true;
  }

  /** Fecha o quadro: envia só a faixa viva. */
  fechar(): void {
    const n = this.n;
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n === 0) return;
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceMatrix.addUpdateRange(0, n * 16);
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const a of [this.cor, this.fx, this.extra]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * 4);
      a.needsUpdate = true;
    }
  }

  get vivas(): number {
    return this.n;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}
