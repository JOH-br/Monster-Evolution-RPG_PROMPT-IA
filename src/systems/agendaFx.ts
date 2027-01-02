/**
 * Agenda das fases de uma habilidade (fase 28): segue o tempo do clipe de corpo e diz, a cada quadro, quais
 * fases (preparo, impacto, fim) cruzaram. O impacto sai no quadro em que o tempo passa pelo evento 'impacto'
 * do clipe, nunca no momento do comando. Puro: o teste usa o tempo do clipe, e a página de efeitos a usa
 * sem monstro.
 */
import { eventosEntre, type Clip } from '../core/clips';
import type { FaseHabilidade } from '../data/vfx';

export class AgendaDeHabilidade {
  private t = 0;
  private fimDado = false;

  constructor(readonly clipe: Clip) {}

  /** Tempo dentro do clipe (s). */
  get tempo(): number {
    return this.t;
  }

  get acabou(): boolean {
    return this.fimDado;
  }

  /** Anda `dt` segundos e devolve as fases que caíram dentro do passo, na ordem. */
  avancar(dt: number): FaseHabilidade[] {
    if (this.fimDado || dt <= 0) return [];
    const antes = this.t;
    const depois = Math.min(this.clipe.duracao, antes + dt);
    this.t = depois;
    const out: FaseHabilidade[] = [];
    for (const e of eventosEntre(this.clipe, antes, depois)) if (e.nome === 'preparo' || e.nome === 'impacto') out.push(e.nome);
    // Clipe que começa no quadro do preparo (t = 0) também conta.
    if (antes === 0 && this.clipe.eventos.some((e) => e.t === 0 && e.nome === 'preparo')) out.unshift('preparo');
    if (depois >= this.clipe.duracao) {
      this.fimDado = true;
      out.push('fim');
    }
    return out;
  }
}
