/**
 * Ligação dos clipes (fase 27) com os ossos do monstro. Os cálculos de pose vêm de `core/clips` e `data/clipes`;
 * aqui só se lê e se escreve rotação e posição.
 * Dois motores com a mesma saída: o `Crossfader` puro (malha esculpida, e o que os testes no Node medem) e o
 * `THREE.AnimationMixer` (`motorMixer`, o caminho dos modelos GLB).
 * Ordem no quadro (sculptCreature): código procedural → `aplicar()` (clipe) → IK dos pés → molas. Assim o IK
 * corrige os pés depois do clipe e as molas somam por cima.
 * - Braços, cotovelos e mãos são substituídos pela pose, com peso.
 * - Quadril, peito, pescoço, cabeça, mandíbula e cauda recebem a pose somada ao que o código já calculou.
 * - `raiz` e `quadrilPos` somam na posição (metros × tamanho do monstro); `giro` gira o corpo inteiro.
 * - `olhos` não é osso: o rosto lê com `valor('olhos')`.
 */
import * as THREE from 'three';
import { Crossfader, type Clip, type ClipEvent, type Pose, type Vec3 } from '../../core/clips';
import { CLIPES } from '../../data/clipes';
import { JUNTAS_DE_POSICAO, JUNTAS_SUBSTITUIDAS } from '../../data/clipesKit';
import { MotorMixer, type MotorDeClipes } from './motorMixer';

export type TipoMotor = 'puro' | 'mixer';

const ZERO: Vec3 = [0, 0, 0];
const eu = new THREE.Euler();
const qu = new THREE.Quaternion();
const qi = new THREE.Quaternion();

export class ClipRig {
  private motorAtivo: MotorDeClipes;
  private tipo: TipoMotor;
  private clipes: Readonly<Record<string, Clip>>;
  private ossos = new Map<string, THREE.Object3D[]>();
  /** Peso da pose na saída (0 a 1). */
  private peso = 1;
  private ultima: Pose | null = null;
  /** Tamanho do monstro: os canais de posição são escritos para um monstro de tamanho 1. */
  escalaPos = 1;

  constructor(
    readonly fusao = 0.2,
    opts: { clipes?: Readonly<Record<string, Clip>>; motor?: TipoMotor } = {},
  ) {
    this.clipes = opts.clipes ?? CLIPES;
    this.tipo = opts.motor ?? 'puro';
    this.motorAtivo = this.criar();
  }

  private criar(): MotorDeClipes {
    return this.tipo === 'mixer' ? new MotorMixer(this.clipes, this.fusao) : new Crossfader(this.clipes, this.fusao);
  }

  /** O motor em uso (Crossfader ou MotorMixer). */
  get motor(): MotorDeClipes {
    return this.motorAtivo;
  }

  get tipoMotor(): TipoMotor {
    return this.tipo;
  }

  get biblioteca(): Readonly<Record<string, Clip>> {
    return this.clipes;
  }

  /**
   * Troca a biblioteca (outra base) ou o motor (GLB ↔ esculpido). O clipe que tocava continua do mesmo tempo,
   * sem fusão (a troca acontece junto com a troca de malha).
   */
  /** Solta o mixer (ações e esqueleto de apoio) quando o modelo sai de cena. */
  dispose(): void {
    if (this.motorAtivo instanceof MotorMixer) this.motorAtivo.dispose();
    this.ossos.clear();
  }

  usar(clipes: Readonly<Record<string, Clip>>, motor: TipoMotor): void {
    if (clipes === this.clipes && motor === this.tipo) return;
    const nome = this.motorAtivo.atual;
    const t = this.motorAtivo.tempoAtual;
    if (this.motorAtivo instanceof MotorMixer) this.motorAtivo.dispose();
    this.clipes = clipes;
    this.tipo = motor;
    this.motorAtivo = this.criar();
    this.ultima = null;
    if (nome) {
      const c = clipes[nome];
      this.motorAtivo.tocar(nome, true, c?.loop ? t % c.duracao : t);
    }
  }

  /** Liga cada junta do clipe a um osso (a cauda pode ligar a corrente inteira). Chamado de novo quando o esqueleto é refeito. */
  ligar(ossos: Partial<Record<string, THREE.Object3D | readonly THREE.Object3D[] | null | undefined>>): void {
    this.ossos.clear();
    for (const [j, o] of Object.entries(ossos)) {
      if (!o) continue;
      const lista = Array.isArray(o) ? (o as THREE.Object3D[]) : [o as THREE.Object3D];
      if (lista.length) this.ossos.set(j, lista);
    }
  }

  get atual(): string | null {
    return this.motorAtivo.atual;
  }

  get clipe(): Clip | null {
    return this.motorAtivo.clipe;
  }

  get tempo(): number {
    return this.motorAtivo.tempoAtual;
  }

  /** Um clipe de uma vez está tocando e ainda não acabou (nesse caso a locomoção espera). */
  get emUso(): boolean {
    const c = this.motorAtivo.clipe;
    return !!c && !c.loop && !this.motorAtivo.terminou;
  }

  tocar(nome: string, reiniciar = false, inicio = 0, fusao?: number): boolean {
    const ok = this.motorAtivo.tocar(nome, reiniciar, inicio, fusao);
    if (ok) this.ultima = null;
    return ok;
  }

  /**
   * Avança o relógio. `escala` acelera um ciclo de locomoção (andar e correr seguem a cadência das pernas).
   * `peso` é 1 normalmente; 0 deixa o código procedural valer sozinho.
   */
  avancar(dt: number, escala = 1, peso = 1): ClipEvent[] {
    this.peso += (peso - this.peso) * (1 - Math.exp(-10 * dt));
    this.ultima = null;
    return this.motorAtivo.avancar(dt * escala);
  }

  /** Pose do quadro (calculada uma vez por quadro). */
  pose(): Pose {
    return (this.ultima ??= this.motorAtivo.pose());
  }

  /** Valor de um canal na pose atual (ex.: 'olhos'), já com o peso. */
  valor(j: string): Vec3 {
    const v = this.pose()[j];
    if (!v) return ZERO;
    const w = this.peso;
    return [v[0] * w, v[1] * w, v[2] * w];
  }

  /** Escreve a pose nos ossos ligados. Chame depois do código procedural do quadro e antes do IK e das molas. */
  aplicar(): void {
    const pose = this.pose();
    const w = this.peso;
    for (const [j, lista] of this.ossos) {
      const v: Vec3 = pose[j] ?? ZERO;
      if (JUNTAS_DE_POSICAO.has(j)) {
        const k = w * this.escalaPos;
        for (const o of lista) o.position.set(o.position.x + v[0] * k, o.position.y + v[1] * k, o.position.z + v[2] * k);
        continue;
      }
      if (j === 'giro') {
        if (this.motorAtivo instanceof MotorMixer) this.motorAtivo.giro(qu);
        else qu.setFromEuler(eu.set(v[0], v[1], v[2]));
        if (w < 1) qu.slerp(qi.identity(), 1 - w);
        for (const o of lista) o.quaternion.multiply(qu);
        continue;
      }
      if (JUNTAS_SUBSTITUIDAS.has(j)) {
        for (const o of lista) {
          const r = o.rotation;
          r.set(r.x + (v[0] - r.x) * w, r.y + (v[1] - r.y) * w, r.z + (v[2] - r.z) * w);
        }
        continue;
      }
      // Corrente (cauda): a curva se espalha pelos ossos, mais forte na base.
      const n = lista.length;
      for (let i = 0; i < n; i++) {
        const k = n === 1 ? w : (w * (n - i)) / (n * (n + 1) * 0.5);
        const r = lista[i].rotation;
        r.set(r.x + v[0] * k, r.y + v[1] * k, r.z + v[2] * k);
      }
    }
  }
}
