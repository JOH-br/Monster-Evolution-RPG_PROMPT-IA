/**
 * Ligação dos clipes (fase 27) com os ossos do monstro. Os cálculos de pose vêm de `core/clips` e `data/clipes`;
 * aqui só se lê e se escreve rotação.
 * Braços e cotovelos são substituídos pela pose, com peso (0 durante um emote, que tem código próprio).
 * Quadril e peito recebem a pose somada ao que o código de `sculptCreature` já calculou (inclinação do golpe, tranco).
 */
import type * as THREE from 'three';
import { Crossfader, type ClipEvent, type Vec3 } from '../../core/clips';
import { CLIPES } from '../../data/clipes';

/** Juntas que a pose substitui (os braços). */
const SUBSTITUIDAS = new Set(['bracoE', 'cotoveloE', 'bracoD', 'cotoveloD']);

export class ClipRig {
  readonly cf: Crossfader;
  private ossos = new Map<string, THREE.Object3D>();
  /** Peso da pose na saída (0 a 1). Suaviza a entrada e a saída de um emote. */
  private peso = 1;

  constructor(fusao = 0.2) {
    this.cf = new Crossfader(CLIPES, fusao);
  }

  /** Liga cada junta do clipe a um osso. Chamado de novo quando o esqueleto é refeito. */
  ligar(ossos: Partial<Record<string, THREE.Object3D | undefined>>): void {
    this.ossos.clear();
    for (const [j, o] of Object.entries(ossos)) if (o) this.ossos.set(j, o);
  }

  get atual(): string | null {
    return this.cf.atual;
  }

  /** Um clipe de uma vez está tocando e ainda não acabou (nesse caso a locomoção espera). */
  get emUso(): boolean {
    const nome = this.cf.atual;
    return !!nome && !CLIPES[nome].loop && !this.cf.terminou;
  }

  tocar(nome: string, reiniciar = false): boolean {
    return this.cf.tocar(nome, reiniciar);
  }

  /**
   * Avança o relógio. `escala` acelera um ciclo de locomoção (andar e correr seguem a cadência das pernas).
   * `peso` é 1 normalmente e 0 durante um emote.
   */
  avancar(dt: number, escala = 1, peso = 1): ClipEvent[] {
    this.peso += (peso - this.peso) * (1 - Math.exp(-10 * dt));
    return this.cf.avancar(dt * escala);
  }

  /** Escreve a pose nos ossos ligados. Chame depois do código procedural do quadro. */
  aplicar(): void {
    const pose = this.cf.pose();
    const w = this.peso;
    for (const [j, osso] of this.ossos) {
      const v: Vec3 = pose[j] ?? [0, 0, 0];
      const r = osso.rotation;
      if (SUBSTITUIDAS.has(j)) {
        r.x += (v[0] - r.x) * w;
        r.y += (v[1] - r.y) * w;
        r.z += (v[2] - r.z) * w;
      } else {
        r.x += v[0] * w;
        r.y += v[1] * w;
        r.z += v[2] * w;
      }
    }
  }
}
