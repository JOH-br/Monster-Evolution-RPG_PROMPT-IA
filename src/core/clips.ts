/**
 * Clipes de animação (fase 27): pose por tempo, mistura e fusão entre clipes.
 * Puro, sem Three.js: o que aqui sai é testado no Node, e a ligação com os ossos fica em
 * `src/render/sculpt/clipRig.ts`. Rotações em radianos (x, y, z); o canal `raiz` guarda deslocamentos em metros.
 */

export type Vec3 = readonly [number, number, number];
/** Valor de cada junta (nome da junta → x, y, z). Junta ausente = repouso (zero). */
export type Pose = Readonly<Record<string, Vec3>>;

export interface ClipEvent {
  /** Segundo dentro do clipe (ou do ciclo, se for em loop). */
  t: number;
  /** Ex.: 'preparo', 'impacto' (quadro do golpe) e 'passo' (pé no chão). */
  nome: string;
}

export interface Clip {
  readonly nome: string;
  /** Segundos de um ciclo (loop) ou da animação inteira (uma vez). */
  readonly duracao: number;
  readonly loop: boolean;
  readonly eventos: readonly ClipEvent[];
  /** Pose em um tempo já dentro do clipe (0 ≤ t ≤ duracao). */
  readonly pose: (t: number) => Pose;
  /** Fusão de entrada própria (s). Sem ela vale a do Crossfader (0,2 s). Um tranco entra mais rápido que um passeio. */
  readonly fusao?: number;
  /** Expressão que o rosto faz durante o clipe (nome de `FACES`), se o clipe pedir uma. */
  readonly rosto?: string;
}

export const POSE_VAZIA: Pose = {};

/**
 * Canais de giro do corpo inteiro: uma volta (2π) é igual a nenhuma. Ao congelar a pose de partida de uma fusão,
 * estes ângulos voltam para (−π, π], senão a fusão de 2π para 0 desfaria a volta ao contrário.
 */
export const CANAIS_GIRO: ReadonlySet<string> = new Set(['giro']);

const envolver = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** A mesma pose, com os canais de giro em (−π, π]. */
export function envolverGiros(p: Pose): Pose {
  let out: Record<string, Vec3> | null = null;
  for (const j of CANAIS_GIRO) {
    const v = p[j];
    if (!v) continue;
    out ??= { ...p };
    out[j] = [envolver(v[0]), envolver(v[1]), envolver(v[2])];
  }
  return out ?? p;
}

export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Transição suave (smoothstep) entre a e b. Fora do intervalo, devolve 0 ou 1. */
export function suave(a: number, b: number, x: number): number {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
}

/**
 * Curva de chaves: interpola entre pares [tempo, valor] com suavização e segura o primeiro e o último valor.
 * As chaves precisam estar em ordem crescente de tempo.
 */
export function curva(t: number, chaves: ReadonlyArray<readonly [number, number]>): number {
  if (chaves.length === 0) return 0;
  if (t <= chaves[0][0]) return chaves[0][1];
  for (let i = 1; i < chaves.length; i++) {
    const [t1, v1] = chaves[i];
    if (t <= t1) {
      const [t0, v0] = chaves[i - 1];
      return v0 + (v1 - v0) * suave(t0, t1, t);
    }
  }
  return chaves[chaves.length - 1][1];
}

/** Tempo dentro do clipe: em loop dá a volta; fora do loop segura no fim. */
export function tempoNoClipe(clip: Clip, t: number): number {
  if (clip.loop) {
    const r = t % clip.duracao;
    return r < 0 ? r + clip.duracao : r;
  }
  return Math.min(Math.max(t, 0), clip.duracao);
}

/** Pose do clipe no tempo absoluto `t` (já com loop ou fim aplicados). */
export function amostrar(clip: Clip, t: number): Pose {
  return clip.pose(tempoNoClipe(clip, t));
}

/** Mistura linear de duas poses: w = 0 devolve a, w = 1 devolve b. Juntas que só existem de um lado partem do repouso. */
export function misturar(a: Pose, b: Pose, w: number): Pose {
  const out: Record<string, Vec3> = {};
  const k = clamp01(w);
  const chaves = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const j of chaves) {
    const va = a[j] ?? [0, 0, 0];
    const vb = b[j] ?? [0, 0, 0];
    out[j] = [va[0] + (vb[0] - va[0]) * k, va[1] + (vb[1] - va[1]) * k, va[2] + (vb[2] - va[2]) * k];
  }
  return out;
}

/**
 * Eventos que caem no intervalo (antes, depois], contando os ciclos que passam num clipe em loop.
 * Tempos absolutos, sem dar a volta (o chamador soma o tempo do clipe).
 */
export function eventosEntre(clip: Clip, antes: number, depois: number): ClipEvent[] {
  if (depois <= antes) return [];
  const out: ClipEvent[] = [];
  if (!clip.loop) {
    for (const e of clip.eventos) if (e.t > antes && e.t <= depois) out.push(e);
    return out;
  }
  const d = clip.duracao;
  for (let k = Math.floor(antes / d); k <= Math.floor(depois / d); k++) {
    for (const e of clip.eventos) {
      const at = k * d + e.t;
      if (at > antes && at <= depois) out.push({ t: at, nome: e.nome });
    }
  }
  return out;
}

/**
 * Toca um clipe de cada vez, com fusão: ao trocar, a pose atual vira a pose de partida e ela
 * se dissolve na pose do clipe novo em `fusao` segundos (0,2 s por padrão, como o contrato pede).
 * A pose de partida é congelada durante a fusão, então a troca nunca salta.
 */
export class Crossfader {
  private clip: Clip | null = null;
  private tempo = 0;
  private partida: Pose | null = null;
  private restante = 0;
  private fusaoAtual: number;

  constructor(
    private readonly clipes: Readonly<Record<string, Clip>>,
    readonly fusao = 0.2,
  ) {
    this.fusaoAtual = fusao;
  }

  /** O clipe que está tocando (ou null). */
  get clipe(): Clip | null {
    return this.clip;
  }

  /** Nome do clipe que está tocando (ou null). */
  get atual(): string | null {
    return this.clip?.nome ?? null;
  }

  /** Segundos dentro do clipe atual (sem dar a volta). */
  get tempoAtual(): number {
    return this.tempo;
  }

  /** Progresso da fusão, de 0 (começou) a 1 (terminou ou não há fusão). */
  get progresso(): number {
    return this.partida ? 1 - this.restante / this.fusaoAtual : 1;
  }

  /** Um clipe que não está em loop chegou ao fim. */
  get terminou(): boolean {
    return !!this.clip && !this.clip.loop && this.tempo >= this.clip.duracao;
  }

  /**
   * Passa a tocar `nome`. Se já está tocando e `reiniciar` é falso, não faz nada.
   * Devolve false se o nome não existe ou se nada mudou. `inicio` (s) começa o clipe no meio: um ciclo de passada
   * entra na fase em que as pernas já estão. `fusao` troca a duração da fusão só desta vez (0 = sem fusão).
   */
  tocar(nome: string, reiniciar = false, inicio = 0, fusao?: number): boolean {
    const novo = this.clipes[nome];
    if (!novo) return false;
    if (this.clip?.nome === nome && !reiniciar) return false;
    // Fusão 0: troca seca (quadro parado da galeria, troca de motor).
    this.partida = this.clip && fusao !== 0 ? envolverGiros(this.pose()) : null;
    this.fusaoAtual = Math.max(1e-3, fusao ?? novo.fusao ?? this.fusao);
    this.restante = this.partida ? this.fusaoAtual : 0;
    this.clip = novo;
    this.tempo = Math.max(0, inicio);
    return true;
  }

  /** Avança o relógio do clipe e da fusão. Devolve os eventos que aconteceram neste passo. */
  avancar(dt: number): ClipEvent[] {
    if (!this.clip || dt <= 0) return [];
    const antes = this.tempo;
    this.tempo += dt;
    if (this.partida) {
      this.restante = Math.max(0, this.restante - dt);
      if (this.restante === 0) this.partida = null;
    }
    return eventosEntre(this.clip, antes, this.tempo);
  }

  /** Pose atual, já misturada com a pose de partida durante a fusão. */
  pose(): Pose {
    const alvo = this.clip ? amostrar(this.clip, this.tempo) : POSE_VAZIA;
    if (!this.partida) return alvo;
    // Linear: a ponta avança no máximo 1/12 da distância entre as poses por quadro (a 60 fps e 0,2 s).
    return misturar(this.partida, alvo, this.progresso);
  }
}
