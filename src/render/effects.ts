import * as THREE from 'three';
import { FASES_HABILIDADE, type Camada, type VisualDeHabilidade } from '../data/vfx';
import { MotorDeEfeitos, type Ancora } from './fx/motor';
import type { Particles } from './particles';

/** Above 1 with bloom on, so spell visuals cross the bloom threshold (phase 15). */
export const glow = { boost: 1 };

const bright = (color: number, k = 1): THREE.Color => new THREE.Color(color).multiplyScalar(glow.boost * k);

/** Anel antigo (fase 15): onda no chão até `raio`, com faíscas em anel. Tamanho e vida vêm da chamada. */
const ANEL: Camada[] = [
  { p: 'anel', cor: 'el', vida: 'evento', estilo: 'onda', em: 'chao', r0: 0.1, r1: 1, escala: true },
  {
    p: 'particulas',
    cor: 'el',
    vida: 0,
    sprite: 'brilho',
    forma: 'anel',
    raioE: 0.4,
    n: 18,
    vel: 3.5,
    arrasto: 2.5,
    tam: [0.14, 0.26],
    vidaP: [0.35, 0.6],
    em: 'chao',
    y: 0.2,
  },
];
/** Explosão antiga: núcleo que estoura e faíscas. */
const EXPLOSAO: Camada[] = [
  { p: 'esfera', cor: 'el', vida: 0.3, estilo: 'solido', r0: 0.4, r1: 1.4, escala: true },
  { p: 'particulas', cor: 'el', vida: 0, sprite: 'faisca', forma: 'esfera', n: 12, vel: 5, grav: 6, arrasto: 1.5, tam: [0.1, 0.22], vidaP: [0.3, 0.6] },
];

/**
 * Efeitos de habilidade e de cena. Desde a fase 28 é uma fachada do `MotorDeEfeitos` (pools, sem material
 * por efeito); as chamadas antigas (`ring`, `burst`, `preparo`, `impacto`, `particles.emit`) continuam iguais.
 */
export class Effects {
  readonly motor: MotorDeEfeitos;
  readonly group: THREE.Group;
  /** Sparks for every burst and ring, plus the scene's own emitters (phase 15). */
  readonly particles: Particles;

  constructor(opts: { tela?: HTMLElement | null | false } = {}) {
    this.motor = new MotorDeEfeitos({ particulas: 800, tela: opts.tela });
    this.group = this.motor.group;
    this.particles = this.motor.particulas;
  }

  /** Ring that expands to `radius` on the ground. */
  ring(x: number, y: number, z: number, radius: number, color: number, life = 0.5): void {
    this.motor.camadasEm(ANEL, x, y + 0.9, z, { chao: y, raio: radius, dur: life, el: color, el2: color, brilha: true });
  }

  /** Small puff where something got hit. */
  burst(x: number, y: number, z: number, color: number, size = 0.5): void {
    this.motor.camadasEm(EXPLOSAO, x, y, z, { chao: y - 0.9, raio: size, el: color, el2: 0xffffff, brilha: true });
  }

  /** Preparo da habilidade (quadro 'preparo' do clipe): a carga que converge no ponto de saída. */
  preparo(v: VisualDeHabilidade, x: number, y: number, z: number, yaw?: number, ancora?: Ancora | null): void {
    this.motor.habilidade(v, 'preparo', x, y, z, { yaw, ancora });
  }

  /**
   * Impacto da habilidade (quadro do evento 'impacto' do clipe): a forma do elemento e o desenho do ramo.
   * O fim (dissipação) sai sozinho no fim do clipe.
   */
  impacto(v: VisualDeHabilidade, x: number, y: number, z: number, yaw?: number, ancora?: Ancora | null): void {
    this.motor.habilidade(v, 'impacto', x, y, z, { yaw, ancora });
  }

  /** As três fases existem para toda habilidade (usado pelo teste e pela página de efeitos). */
  static readonly fases = FASES_HABILIDADE;

  private capVista = -1;
  private densVista = -1;
  /**
   * Ligado pelo sistema de efeitos do jogo (src/jogo/sistemas/efeitos.ts): ele chama `setQualidade` e
   * `setReduzirMovimento` do motor direto, e a dedução pelas partículas fica desligada.
   */
  controleExterno = false;
  /** Segundos reais do último quadro, para quem chama `update` só com o tempo de jogo (câmera lenta). */
  dtReal: number | null = null;

  update(dt: number, dtReal = this.dtReal ?? dt): void {
    this.motor.boost = glow.boost;
    if (this.controleExterno) {
      this.motor.update(dt, dtReal);
      return;
    }
    // Sem mexer no jogo: o preset e o "Reduzir movimento" já chegam nas partículas (capacidade e densidade).
    if (this.particles.capacity !== this.capVista) {
      this.capVista = this.particles.capacity;
      this.motor.setQualidade(this.capVista <= 300 ? 'baixa' : this.capVista <= 800 ? 'media' : 'alta');
    }
    if (this.particles.density !== this.densVista) {
      this.densVista = this.particles.density;
      this.motor.setReduzirMovimento(this.densVista < 1);
    }
    this.motor.update(dt, dtReal);
  }
}

/** Glowing ball for projectile spells (kept for callers that still want a standalone mesh). */
export function buildProjectileMesh(color: number): THREE.Mesh {
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshBasicMaterial({ color: bright(0xffffff, 1.3) }));
  const halo = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.45, 1),
    new THREE.MeshBasicMaterial({ color: bright(color, 1.4), transparent: true, opacity: 0.55, depthWrite: false }),
  );
  core.add(halo);
  return core;
}
