import * as THREE from 'three';

/**
 * Rastro em fita atrás de um projétil (fase 28). A geometria é refeita a cada quadro a partir dos
 * últimos pontos; a fita é uma tira de segmentos (dois triângulos cada) que acompanha a direção do movimento.
 */
export class Trail {
  readonly mesh: THREE.Mesh;
  private readonly pontos: THREE.Vector3[] = [];
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos: Float32Array;
  private readonly mat: THREE.MeshBasicMaterial;
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly dir = new THREE.Vector3();
  private readonly side = new THREE.Vector3();

  constructor(
    color: number,
    private readonly max = 12,
    private readonly largura = 0.22,
  ) {
    this.pos = new Float32Array(max * 2 * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    // Fita como triângulos indexados: cada segmento (2 triângulos) usa os pares de vértices vizinhos.
    const idx: number[] = [];
    for (let s = 0; s < max - 1; s++) idx.push(2 * s, 2 * s + 1, 2 * s + 2, 2 * s + 1, 2 * s + 3, 2 * s + 2);
    this.geo.setIndex(idx);
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }

  /** Acrescenta a posição atual no topo da fita (o mais antigo sai). */
  push(x: number, y: number, z: number): void {
    this.pontos.unshift(new THREE.Vector3(x, y, z));
    if (this.pontos.length > this.max) this.pontos.length = this.max;
  }

  /** Refaz os vértices: largura cai do topo (0) para a cauda. */
  update(): void {
    const n = this.pontos.length;
    if (n < 2) {
      this.geo.setDrawRange(0, 0);
      return;
    }
    for (let i = 0; i < n; i++) {
      const a = this.pontos[i];
      // Direção da fita nesse ponto: do vizinho mais novo para o mais antigo.
      this.dir.subVectors(this.pontos[Math.max(0, i - 1)], this.pontos[Math.min(n - 1, i + 1)]).normalize();
      this.side.crossVectors(this.dir, this.up);
      if (this.side.lengthSq() < 1e-8) this.side.set(1, 0, 0);
      this.side.normalize().multiplyScalar(this.largura * (1 - i / n));
      const o = i * 6;
      this.pos[o] = a.x + this.side.x;
      this.pos[o + 1] = a.y + this.side.y;
      this.pos[o + 2] = a.z + this.side.z;
      this.pos[o + 3] = a.x - this.side.x;
      this.pos[o + 4] = a.y - this.side.y;
      this.pos[o + 5] = a.z - this.side.z;
    }
    (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.geo.setDrawRange(0, (n - 1) * 6);
  }

  /** Solta a geometria e o material. Quem usa tira a fita da cena. */
  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
  }
}
