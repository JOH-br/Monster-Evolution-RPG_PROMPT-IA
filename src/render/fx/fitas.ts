/**
 * Fitas de efeito (fase 28): trilhas atrás de projéteis, investidas, esquivas e asas, e os raios.
 * Todas numa geometria só (uma chamada de desenho); cada fita tem um lugar fixo de `pontos` vértices.
 * O shader vira a fita para a câmera; a CPU só escreve centro, direção, cor e largura.
 */
import * as THREE from 'three';
import { FITA_FRAGMENT, FITA_VERTEX } from './shaders';

export type ModoFita = 'rastro' | 'raio';

interface Fita {
  viva: boolean;
  modo: ModoFita;
  /** Pontos do rastro: mais novo no índice 0. */
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  /** Idade de cada ponto (s). */
  idade: Float32Array;
  n: number;
  r: number;
  g: number;
  b: number;
  largura: number;
  /** Quanto tempo um ponto fica (rastro) ou a vida do raio. */
  vida: number;
  /** Rastro fechado: não recebe ponto novo e some quando o último ponto vence. */
  fechada: boolean;
  idadeTotal: number;
  aditivo: number;
  semente: number;
}

export class PoolDeFitas {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  readonly geometry = new THREE.BufferGeometry();
  private readonly fitas: Fita[] = [];
  private readonly pos: Float32Array;
  private readonly dir: Float32Array;
  private readonly cor: Float32Array;
  private readonly info: Float32Array;
  private readonly lado: Float32Array;

  constructor(
    readonly capacidade: number,
    readonly pontos: number,
  ) {
    const V = capacidade * pontos * 2;
    this.pos = new Float32Array(V * 3);
    this.dir = new Float32Array(V * 3);
    this.cor = new Float32Array(V * 4);
    this.info = new Float32Array(V * 2);
    this.lado = new Float32Array(V);
    for (let v = 0; v < V; v++) this.lado[v] = v % 2 === 0 ? 1 : -1;
    const idx: number[] = [];
    for (let f = 0; f < capacidade; f++) {
      const o = f * pontos * 2;
      for (let s = 0; s < pontos - 1; s++) {
        const a = o + 2 * s;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = this.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aDir', new THREE.BufferAttribute(this.dir, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCor', new THREE.BufferAttribute(this.cor, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aInfo', new THREE.BufferAttribute(this.info, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLado', new THREE.BufferAttribute(this.lado, 1));
    g.setIndex(idx);
    this.material = new THREE.ShaderMaterial({
      vertexShader: FITA_VERTEX,
      fragmentShader: FITA_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    this.mesh.name = 'fx-fitas';
    for (let i = 0; i < capacidade; i++) {
      this.fitas.push({
        viva: false,
        modo: 'rastro',
        px: new Float32Array(pontos),
        py: new Float32Array(pontos),
        pz: new Float32Array(pontos),
        idade: new Float32Array(pontos),
        n: 0,
        r: 1,
        g: 1,
        b: 1,
        largura: 0.2,
        vida: 0.3,
        fechada: false,
        idadeTotal: 0,
        aditivo: 1,
        semente: 0,
      });
    }
  }

  /** Fitas vivas (para o teste do pool). */
  get vivas(): number {
    let n = 0;
    for (const f of this.fitas) if (f.viva) n++;
    return n;
  }

  /** Pega uma fita livre (ou a mais velha, se todas estão em uso). Devolve o índice. */
  abrir(modo: ModoFita, cor: THREE.Color, largura: number, vida: number, aditivo: boolean): number {
    let i = this.fitas.findIndex((f) => !f.viva);
    if (i < 0) {
      let velha = 0;
      for (let k = 1; k < this.fitas.length; k++) if (this.fitas[k].idadeTotal > this.fitas[velha].idadeTotal) velha = k;
      i = velha;
    }
    const f = this.fitas[i];
    f.viva = true;
    f.modo = modo;
    f.n = 0;
    f.r = cor.r;
    f.g = cor.g;
    f.b = cor.b;
    f.largura = largura;
    f.vida = vida;
    f.fechada = false;
    f.idadeTotal = 0;
    f.aditivo = aditivo ? 1 : 0;
    f.semente = Math.random();
    return i;
  }

  /** Acrescenta um ponto na cabeça do rastro (só se andou o bastante). */
  empurrar(i: number, x: number, y: number, z: number): void {
    const f = this.fitas[i];
    if (!f?.viva || f.fechada) return;
    if (f.n > 0) {
      const dx = x - f.px[0];
      const dy = y - f.py[0];
      const dz = z - f.pz[0];
      if (dx * dx + dy * dy + dz * dz < 0.0025) {
        // Parado: só acompanha a cabeça.
        f.px[0] = x;
        f.py[0] = y;
        f.pz[0] = z;
        f.idade[0] = 0;
        return;
      }
    }
    const m = Math.min(f.n, this.pontos - 1);
    for (let k = m; k > 0; k--) {
      f.px[k] = f.px[k - 1];
      f.py[k] = f.py[k - 1];
      f.pz[k] = f.pz[k - 1];
      f.idade[k] = f.idade[k - 1];
    }
    f.px[0] = x;
    f.py[0] = y;
    f.pz[0] = z;
    f.idade[0] = 0;
    f.n = Math.min(this.pontos, f.n + 1);
  }

  /** Um raio em zigue-zague de (ax, ay, az) a (bx, by, bz), parado, que pisca e some em `vida` s. */
  raio(cor: THREE.Color, ax: number, ay: number, az: number, bx: number, by: number, bz: number, largura: number, vida: number, aditivo = true): number {
    const i = this.abrir('raio', cor, largura, vida, aditivo);
    const f = this.fitas[i];
    const n = this.pontos;
    const comp = Math.hypot(bx - ax, by - ay, bz - az);
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      const desvio = k === 0 || k === n - 1 ? 0 : (Math.random() - 0.5) * comp * 0.12 * Math.sin(t * Math.PI);
      f.px[k] = ax + (bx - ax) * t + desvio;
      f.py[k] = ay + (by - ay) * t;
      f.pz[k] = az + (bz - az) * t + (Math.random() - 0.5) * comp * 0.12 * Math.sin(t * Math.PI);
      f.idade[k] = 0;
    }
    f.n = n;
    f.fechada = true;
    return i;
  }

  /** Para de receber pontos: a cauda some sozinha. */
  fechar(i: number): void {
    const f = this.fitas[i];
    if (f) f.fechada = true;
  }

  /** Solta já (sem esperar a cauda). */
  soltar(i: number): void {
    const f = this.fitas[i];
    if (f) f.viva = false;
  }

  limpar(): void {
    for (const f of this.fitas) f.viva = false;
  }

  update(dt: number): void {
    const P = this.pos;
    const D = this.dir;
    const C = this.cor;
    const I = this.info;
    let algum = false;
    for (let fi = 0; fi < this.fitas.length; fi++) {
      const f = this.fitas[fi];
      const o = fi * this.pontos * 2;
      if (f.viva) {
        f.idadeTotal += dt;
        for (let k = 0; k < f.n; k++) f.idade[k] += dt;
        if (f.modo === 'rastro') {
          // Pontos vencidos saem da cauda.
          while (f.n > 0 && f.idade[f.n - 1] > f.vida) f.n--;
          if (f.fechada && f.n <= 1) f.viva = false;
        } else if (f.idadeTotal > f.vida) f.viva = false;
      }
      const n = f.viva ? f.n : 0;
      if (n >= 2) algum = true;
      for (let k = 0; k < this.pontos; k++) {
        const v0 = o + 2 * k;
        if (k >= n || n < 2) {
          // Sobra da fita: encolhe no último ponto vivo, com largura zero (senão o último segmento esticava
          // até a posição velha do vértice, uma lasca comprida no meio da tela).
          const ul = Math.max(0, n - 1);
          for (let s2 = 0; s2 < 2; s2++) {
            const v = v0 + s2;
            P[v * 3] = f.px[ul];
            P[v * 3 + 1] = f.py[ul];
            P[v * 3 + 2] = f.pz[ul];
          }
          I[v0 * 2] = 0;
          I[v0 * 2 + 2] = 0;
          C[v0 * 4 + 3] = 0;
          C[v0 * 4 + 7] = 0;
          continue;
        }
        const ka = Math.max(0, k - 1);
        const kb = Math.min(n - 1, k + 1);
        const dx = f.px[ka] - f.px[kb];
        const dy = f.py[ka] - f.py[kb];
        const dz = f.pz[ka] - f.pz[kb];
        const ao = k / (n - 1);
        let alfa: number;
        let larg: number;
        if (f.modo === 'rastro') {
          const vida = 1 - Math.min(1, f.idade[k] / f.vida);
          alfa = vida * (1 - ao * 0.6);
          larg = f.largura * (1 - ao * 0.85) * (0.4 + 0.6 * vida);
        } else {
          const t = f.idadeTotal / f.vida;
          const pisca = 0.55 + 0.45 * Math.sin(f.idadeTotal * 70 + f.semente * 20 + k);
          alfa = (1 - t) * pisca;
          larg = f.largura * (1 - t * 0.5);
        }
        for (let s = 0; s < 2; s++) {
          const v = v0 + s;
          P[v * 3] = f.px[k];
          P[v * 3 + 1] = f.py[k];
          P[v * 3 + 2] = f.pz[k];
          D[v * 3] = dx;
          D[v * 3 + 1] = dy;
          D[v * 3 + 2] = dz;
          C[v * 4] = f.r;
          C[v * 4 + 1] = f.g;
          C[v * 4 + 2] = f.b;
          C[v * 4 + 3] = alfa;
          I[v * 2] = larg;
          I[v * 2 + 1] = f.aditivo;
        }
      }
    }
    this.mesh.visible = algum;
    if (!algum) return;
    for (const nome of ['position', 'aDir', 'aCor', 'aInfo']) (this.geometry.getAttribute(nome) as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
