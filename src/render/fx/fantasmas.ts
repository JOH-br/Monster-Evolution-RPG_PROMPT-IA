/**
 * Fantasmas da esquiva perfeita (fase 28): cópias paradas da pose do monstro, com casca de fresnel, que somem.
 * Na primeira vez o modelo é clonado (esqueleto próprio, mesma geometria) até `max` vezes com um material de
 * fantasma por cópia; nas próximas só a pose dos ossos e a posição são copiadas. Nenhum material por quadro.
 */
import * as THREE from 'three';
import { clone as clonarComEsqueleto } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { FANTASMA_FRAGMENT, FANTASMA_VERTEX } from './shaders';

interface Copia {
  raiz: THREE.Object3D;
  ossos: THREE.Bone[];
  material: THREE.ShaderMaterial;
  idade: number;
  vida: number;
  viva: boolean;
}

/** Chave do modelo: muda quando a malha muda (evolução, troca de genoma). */
function chaveDoModelo(o: THREE.Object3D): string {
  let k = '';
  o.traverse((m) => {
    if ((m as THREE.Mesh).isMesh) k += (m as THREE.Mesh).geometry.id + ',';
  });
  return k;
}

function ossosDe(o: THREE.Object3D): THREE.Bone[] {
  const out: THREE.Bone[] = [];
  o.traverse((b) => {
    if ((b as THREE.Bone).isBone) out.push(b as THREE.Bone);
  });
  return out;
}

export class Fantasmas {
  readonly group = new THREE.Group();
  private readonly porFonte = new Map<THREE.Object3D, { chave: string; copias: Copia[]; proxima: number }>();
  /** Quantas cópias cada fonte pode ter ao mesmo tempo (3; 1 com "Reduzir movimento" ou na Baixa). */
  max = 3;

  constructor() {
    this.group.name = 'fx-fantasmas';
  }

  private modelo: THREE.SkinnedMesh | null = null;
  /** Uma malha com esqueleto mínimo e o material de fantasma, só para compilar o shader antes do primeiro uso. */
  modeloParaAquecer(): THREE.Object3D {
    if (!this.modelo) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
      const osso = new THREE.Bone();
      const m = new THREE.SkinnedMesh(g, this.materialDeFantasma(new THREE.Color(0xffffff)));
      m.add(osso);
      m.bind(new THREE.Skeleton([osso]));
      m.frustumCulled = false;
      m.visible = false;
      this.modelo = m;
    }
    return this.modelo;
  }

  private materialDeFantasma(cor: THREE.Color): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { uCor: { value: cor.clone() }, uAlfa: { value: 0 } },
      vertexShader: FANTASMA_VERTEX,
      fragmentShader: FANTASMA_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
  }

  private novaCopia(fonte: THREE.Object3D, cor: THREE.Color): Copia {
    const raiz = clonarComEsqueleto(fonte);
    const material = this.materialDeFantasma(cor);
    raiz.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      // Só a pele do monstro: o contorno e os enfeites pequenos viram a mesma casca.
      m.material = material;
      m.castShadow = false;
      m.receiveShadow = false;
      m.frustumCulled = false;
    });
    raiz.matrixAutoUpdate = false;
    raiz.visible = false;
    this.group.add(raiz);
    return { raiz, ossos: ossosDe(raiz), material, idade: 0, vida: 0.5, viva: false };
  }

  /** Deixa `n` fantasmas da pose atual de `fonte`, um atrás do outro (o primeiro já, os outros em sequência). */
  soltar(fonte: THREE.Object3D, cor: THREE.Color, n: number, vida = 0.5): number {
    fonte.updateMatrixWorld(true);
    const reg = this.registro(fonte);
    const quantos = Math.max(0, Math.min(this.max, n));
    const ossosFonte = ossosDe(fonte);
    for (let k = 0; k < quantos; k++) {
      let c = reg.copias.length < this.max ? null : reg.copias[reg.proxima % reg.copias.length];
      if (!c) {
        c = this.novaCopia(fonte, cor);
        reg.copias.push(c);
      }
      reg.proxima++;
      // Pose: a mesma dos ossos da fonte neste quadro.
      for (let i = 0; i < c.ossos.length && i < ossosFonte.length; i++) {
        c.ossos[i].position.copy(ossosFonte[i].position);
        c.ossos[i].quaternion.copy(ossosFonte[i].quaternion);
        c.ossos[i].scale.copy(ossosFonte[i].scale);
      }
      c.raiz.matrix.copy(fonte.matrixWorld);
      c.raiz.updateMatrixWorld(true);
      (c.material.uniforms.uCor.value as THREE.Color).copy(cor);
      c.idade = -k * 0.06;
      c.vida = vida;
      c.viva = true;
      c.raiz.visible = false;
    }
    return quantos;
  }

  private registro(fonte: THREE.Object3D): { chave: string; copias: Copia[]; proxima: number } {
    const chave = chaveDoModelo(fonte);
    let reg = this.porFonte.get(fonte);
    if (reg && reg.chave !== chave) {
      for (const c of reg.copias) {
        this.group.remove(c.raiz);
        c.material.dispose();
      }
      reg = undefined;
    }
    if (!reg) {
      reg = { chave, copias: [], proxima: 0 };
      this.porFonte.set(fonte, reg);
    }
    return reg;
  }

  /**
   * Clona o modelo de antemão (as `max` cópias, escondidas), para a primeira esquiva perfeita não pagar o clone.
   * Devolve true quando criou algo novo (aí vale compilar o grupo). Modelo sem malha ainda: não faz nada.
   */
  preparar(fonte: THREE.Object3D, cor: THREE.Color): boolean {
    if (!chaveDoModelo(fonte)) return false;
    const reg = this.registro(fonte);
    if (reg.copias.length >= this.max) return false;
    while (reg.copias.length < this.max) reg.copias.push(this.novaCopia(fonte, cor));
    return true;
  }

  /** Move todos os fantasmas vivos de uma fonte (para a fila seguir o corpo um pouco). */
  update(dt: number): void {
    for (const reg of this.porFonte.values()) {
      for (const c of reg.copias) {
        if (!c.viva) continue;
        c.idade += dt;
        if (c.idade >= c.vida) {
          c.viva = false;
          c.raiz.visible = false;
          continue;
        }
        const t = Math.max(0, c.idade) / c.vida;
        c.raiz.visible = c.idade >= 0;
        c.material.uniforms.uAlfa.value = (1 - t) * 0.9;
      }
    }
  }

  get vivos(): number {
    let n = 0;
    for (const reg of this.porFonte.values()) for (const c of reg.copias) if (c.viva) n++;
    return n;
  }

  /** Materiais criados até agora (cópias × 1): só cresce até `max` por modelo. */
  get materiais(): number {
    let n = 0;
    for (const reg of this.porFonte.values()) n += reg.copias.length;
    return n;
  }

  /** Esquece um modelo que saiu da cena. */
  esquecer(fonte: THREE.Object3D): void {
    const reg = this.porFonte.get(fonte);
    if (!reg) return;
    for (const c of reg.copias) {
      this.group.remove(c.raiz);
      c.material.dispose();
    }
    this.porFonte.delete(fonte);
  }
}
