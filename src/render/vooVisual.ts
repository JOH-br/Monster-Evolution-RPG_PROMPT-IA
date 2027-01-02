import * as THREE from 'three';
import { FLIGHT } from '../systems/flight';
import { raioDaCorrente } from '../systems/correntes';
import { Trail } from './trail';

/** O que o visual precisa de um pilar (um `Prop` serve). */
export interface PilarVisivel {
  kind: string;
  x: number;
  y: number;
  z: number;
  scale: number;
}

/** Ponto redondo e macio (gerado em código, sem arquivo de imagem). */
function pontoMacio(): THREE.DataTexture {
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(i - n / 2 + 0.5, j - n / 2 + 0.5) / (n / 2);
      const a = Math.max(0, 1 - d) ** 1.6;
      const k = (j * n + i) * 4;
      data[k] = data[k + 1] = data[k + 2] = 255;
      data[k + 3] = Math.round(a * 255);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.needsUpdate = true;
  return t;
}

/** Colunas desenhadas ao mesmo tempo (as mais perto da câmera). */
const MAX_COLUNAS = 12;
/** Pontos por coluna. */
const PONTOS = 40;

/**
 * Colunas de ar dos pilares de vento (fase 30): poeira e fiapos de capim subindo em espiral em cada
 * pilar perto, para o jogador achar a corrente de longe. Uma só `Points` para todas as colunas
 * (uma chamada de desenho). Com "Reduzir movimento", metade dos pontos e giro mais lento: a pista
 * continua visível, porque é informação do jogo.
 */
export class CorrentesVisual {
  readonly points: THREE.Points;
  private readonly pos: Float32Array;
  private readonly geo = new THREE.BufferGeometry();
  private readonly mat: THREE.PointsMaterial;
  private readonly textura: THREE.DataTexture;
  private readonly fase: Float32Array;
  private colunas: PilarVisivel[] = [];
  private tempo = 0;
  /** Coluna em que o jogador está (acende), ou -1. */
  private acesa = -1;

  constructor() {
    const n = MAX_COLUNAS * PONTOS;
    this.pos = new Float32Array(n * 3);
    this.fase = new Float32Array(n);
    for (let i = 0; i < n; i++) this.fase[i] = ((i * 2654435761) % 1000) / 1000;
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    this.textura = pontoMacio();
    this.mat = new THREE.PointsMaterial({
      color: 0xf2e6c4,
      size: 0.3,
      map: this.textura,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.name = 'correntes-de-ar';
  }

  /** Escolhe as colunas a desenhar: os pilares mais perto de (x, z), até `MAX_COLUNAS`. */
  setPilares(pilares: readonly PilarVisivel[], x: number, z: number): void {
    this.colunas = pilares
      .filter((p) => p.kind === 'pilarVento')
      .map((p) => ({ p, d: (p.x - x) ** 2 + (p.z - z) ** 2 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_COLUNAS)
      .map((e) => e.p);
  }

  /** `dentro`: posição do jogador se ele está numa corrente (acende a coluna mais perto). */
  update(dt: number, reduzir: boolean, dentro: { x: number; z: number } | null = null): void {
    this.tempo += dt * (reduzir ? 0.5 : 1);
    const t = this.tempo;
    const porColuna = reduzir ? PONTOS / 2 : PONTOS;
    this.acesa = -1;
    if (dentro) {
      let melhor = Infinity;
      this.colunas.forEach((c, i) => {
        const d = (c.x - dentro.x) ** 2 + (c.z - dentro.z) ** 2;
        if (d < melhor) {
          melhor = d;
          this.acesa = i;
        }
      });
    }
    let k = 0;
    for (let c = 0; c < this.colunas.length; c++) {
      const col = this.colunas[c];
      const r = raioDaCorrente(col.scale);
      const topo = FLIGHT.teto + 1;
      const vel = c === this.acesa ? 0.35 : 0.22;
      for (let i = 0; i < porColuna; i++) {
        const f = this.fase[c * PONTOS + i];
        const h = (f + t * vel + i / porColuna) % 1;
        const ang = f * Math.PI * 2 + t * 1.3 + h * 4;
        const raio = r * (0.3 + 0.45 * h);
        this.pos[k++] = col.x + Math.cos(ang) * raio;
        this.pos[k++] = col.y + 0.5 + h * topo;
        this.pos[k++] = col.z + Math.sin(ang) * raio;
      }
    }
    this.geo.setDrawRange(0, k / 3);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.mat.opacity = this.acesa >= 0 ? 0.85 : 0.55;
    this.mat.color.setHex(this.acesa >= 0 ? 0xe6fbff : 0xf2e6c4);
  }

  dispose(): void {
    this.geo.dispose();
    this.mat.dispose();
    this.textura.dispose();
  }
}

/**
 * Rastros finos nas pontas das asas quando o voo passa de 6 m/s (sensação de velocidade). Desligados
 * com "Reduzir movimento". As pontas são estimadas pela posição, pelo rumo e pela envergadura.
 */
export class RastrosDeVoo {
  readonly group = new THREE.Group();
  private trilhas: [Trail, Trail] | null = null;
  private readonly cor: number;

  constructor(cor = 0xffffff) {
    this.cor = cor;
    this.group.name = 'rastros-de-voo';
  }

  /** `facing`: rumo do monstro (olha para sin, cos). `envergadura` em metros, do centro à ponta. */
  update(ativo: boolean, x: number, y: number, z: number, facing: number, envergadura: number): void {
    if (!ativo) {
      if (this.trilhas) {
        for (const t of this.trilhas) {
          this.group.remove(t.mesh);
          t.dispose();
        }
        this.trilhas = null;
      }
      return;
    }
    if (!this.trilhas) {
      this.trilhas = [new Trail(this.cor, 14, 0.06), new Trail(this.cor, 14, 0.06)];
      for (const t of this.trilhas) this.group.add(t.mesh);
    }
    // Direita do monstro: perpendicular ao rumo, no plano.
    const rx = Math.cos(facing);
    const rz = -Math.sin(facing);
    const lados = [1, -1] as const;
    this.trilhas.forEach((t, i) => {
      t.push(x + rx * envergadura * lados[i], y, z + rz * envergadura * lados[i]);
      t.update();
    });
  }

  dispose(): void {
    this.update(false, 0, 0, 0, 0, 0);
  }
}
