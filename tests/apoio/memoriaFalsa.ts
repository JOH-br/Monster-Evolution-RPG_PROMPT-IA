/**
 * Imitação do renderer.info.memory do three para testes no Node (sem WebGL).
 * Toda geometria e textura que um quadro desenharia entra na conta ao ser vista e só sai quando dispara o
 * evento 'dispose' (é assim que o WebGLRenderer conta). A textura dos ossos do esqueleto é criada como o
 * renderer cria (computeBoneTexture).
 */
import * as THREE from 'three';

/** A conta do renderer: o que foi "enviado" à placa e ainda não recebeu 'dispose'. */
export class MemoriaFalsa {
  readonly geometrias = new Set<THREE.BufferGeometry>();
  readonly texturas = new Set<THREE.Texture>();
  private tex(t: unknown): void {
    if (!(t as THREE.Texture)?.isTexture) return;
    const x = t as THREE.Texture;
    if (this.texturas.has(x)) return;
    this.texturas.add(x);
    const fora = () => {
      this.texturas.delete(x);
      x.removeEventListener('dispose', fora);
    };
    x.addEventListener('dispose', fora);
  }
  private material(m: THREE.Material): void {
    for (const v of Object.values(m)) this.tex(v);
    const u = (m as THREE.ShaderMaterial).uniforms;
    if (u) for (const { value } of Object.values(u)) (Array.isArray(value) ? value : [value]).forEach((v) => this.tex(v));
  }
  /** Um "quadro": passa por tudo o que está visível na cena, como o renderer faria. */
  desenhar(raiz: THREE.Object3D): void {
    raiz.updateMatrixWorld(true);
    raiz.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return;
      const g = m.geometry;
      if (g && !this.geometrias.has(g)) {
        this.geometrias.add(g);
        const fora = () => {
          this.geometrias.delete(g);
          g.removeEventListener('dispose', fora);
        };
        g.addEventListener('dispose', fora);
      }
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x && this.material(x));
      const sk = (o as THREE.SkinnedMesh).skeleton;
      if ((o as THREE.SkinnedMesh).isSkinnedMesh && sk) {
        if (!sk.boneTexture) sk.computeBoneTexture();
        this.tex(sk.boneTexture);
      }
    });
  }
  get conta(): { geometrias: number; texturas: number } {
    return { geometrias: this.geometrias.size, texturas: this.texturas.size };
  }
}
