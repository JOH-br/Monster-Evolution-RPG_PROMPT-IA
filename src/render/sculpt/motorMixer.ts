/**
 * Motor de clipes com o `THREE.AnimationMixer` (fase 27), o caminho dos modelos GLB.
 * Cada clipe puro (`core/clips`) é assado uma vez em um `THREE.AnimationClip` (120 chaves por segundo) e tocado
 * pelo mixer sobre um esqueleto de apoio: um nó por junta, cujo `position` guarda o valor do canal (ângulos x, y, z
 * em radianos, ou metros nos canais de posição). O giro do corpo vai num `quaternion`, que o mixer interpola pelo
 * caminho curto (uma volta inteira não desgira na fusão).
 * A `ClipRig` lê o esqueleto de apoio e escreve nos ossos de verdade do mesmo jeito que faz com o motor puro,
 * então os dois caminhos dão a mesma pose (um teste confere).
 * As fusões usam pesos controlados aqui (o `fadeOut` do three começa sempre do peso 1, o que daria um salto ao
 * trocar de clipe no meio de outra fusão).
 */
import * as THREE from 'three';
import { CANAIS_GIRO, eventosEntre, type Clip, type ClipEvent, type Pose, type Vec3 } from '../../core/clips';
import { JUNTAS } from '../../data/clipesKit';

/** O que a `ClipRig` precisa de um motor (o `Crossfader` puro também cumpre). */
export interface MotorDeClipes {
  readonly atual: string | null;
  readonly clipe: Clip | null;
  readonly tempoAtual: number;
  readonly terminou: boolean;
  tocar(nome: string, reiniciar?: boolean, inicio?: number, fusao?: number): boolean;
  avancar(dt: number): ClipEvent[];
  pose(): Pose;
}

/** Chaves por segundo do clipe assado (120: o golpe mais rápido fica a menos de 0,03 rad do clipe puro). */
export const CHAVES_POR_SEGUNDO = 120;

const ASSADOS = new WeakMap<Clip, THREE.AnimationClip[]>();
const eu = new THREE.Euler();
const qu = new THREE.Quaternion();

/**
 * Assa um clipe puro em um `THREE.AnimationClip`. `copia` dá um segundo clipe igual, para recomeçar o mesmo
 * clipe enquanto o anterior ainda some na fusão (uma ação do mixer não faz fusão com ela mesma).
 */
export function assar(clip: Clip, copia = 0): THREE.AnimationClip {
  let lista = ASSADOS.get(clip);
  if (!lista) ASSADOS.set(clip, (lista = []));
  const pronto = lista[copia];
  if (pronto) return pronto;
  const n = Math.max(2, Math.ceil(clip.duracao * CHAVES_POR_SEGUNDO) + 1);
  const tempos = new Float32Array(n);
  const poses: Pose[] = [];
  for (let i = 0; i < n; i++) {
    const t = i === n - 1 ? clip.duracao : Math.min(clip.duracao, i / CHAVES_POR_SEGUNDO);
    tempos[i] = t;
    // Em loop, a última chave é a primeira (o ciclo fecha sem costura).
    poses.push(clip.pose(clip.loop && i === n - 1 ? 0 : t));
  }
  const trilhas: THREE.KeyframeTrack[] = [];
  for (const j of JUNTAS) {
    if (CANAIS_GIRO.has(j)) {
      const q = new Float32Array(n * 4);
      let px = 0,
        py = 0,
        pz = 0,
        pw = 1;
      for (let i = 0; i < n; i++) {
        const v = poses[i][j] ?? [0, 0, 0];
        qu.setFromEuler(eu.set(v[0], v[1], v[2]));
        // Mantém o sinal contínuo (q e −q são a mesma rotação).
        if (i > 0 && qu.x * px + qu.y * py + qu.z * pz + qu.w * pw < 0) qu.set(-qu.x, -qu.y, -qu.z, -qu.w);
        q.set([qu.x, qu.y, qu.z, qu.w], i * 4);
        [px, py, pz, pw] = [qu.x, qu.y, qu.z, qu.w];
      }
      trilhas.push(new THREE.QuaternionKeyframeTrack(`${j}.quaternion`, tempos, q));
    } else {
      const val = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const v = poses[i][j] ?? [0, 0, 0];
        val[i * 3] = v[0];
        val[i * 3 + 1] = v[1];
        val[i * 3 + 2] = v[2];
      }
      trilhas.push(new THREE.VectorKeyframeTrack(`${j}.position`, tempos, val));
    }
  }
  const ac = new THREE.AnimationClip(`${clip.nome}#${copia}`, clip.duracao, trilhas);
  // Tira as chaves repetidas (juntas paradas viram duas chaves).
  ac.optimize();
  lista[copia] = ac;
  return ac;
}

interface Fusao {
  acao: THREE.AnimationAction;
  de: number;
  para: number;
  t: number;
  dur: number;
}

export class MotorMixer implements MotorDeClipes {
  /** Esqueleto de apoio: um nó por junta. */
  readonly apoio = new THREE.Object3D();
  private readonly nos = new Map<string, THREE.Object3D>();
  readonly mixer: THREE.AnimationMixer;
  private clip: Clip | null = null;
  private acao: THREE.AnimationAction | null = null;
  private tempo = 0;
  private readonly fusoes: Fusao[] = [];

  constructor(
    private readonly clipes: Readonly<Record<string, Clip>>,
    readonly fusao = 0.2,
  ) {
    for (const j of JUNTAS) {
      const o = new THREE.Object3D();
      o.name = j;
      this.apoio.add(o);
      this.nos.set(j, o);
    }
    this.mixer = new THREE.AnimationMixer(this.apoio);
  }

  get atual(): string | null {
    return this.clip?.nome ?? null;
  }

  get clipe(): Clip | null {
    return this.clip;
  }

  get tempoAtual(): number {
    return this.tempo;
  }

  get terminou(): boolean {
    return !!this.clip && !this.clip.loop && this.tempo >= this.clip.duracao;
  }

  /** Ações que o mixer está tocando agora (a atual e as que ainda somem). */
  get acoesAtivas(): number {
    return this.fusoes.length + (this.acao ? 1 : 0);
  }

  tocar(nome: string, reiniciar = false, inicio = 0, fusao?: number): boolean {
    const novo = this.clipes[nome];
    if (!novo) return false;
    if (this.clip?.nome === nome && !reiniciar) return false;
    const dur = Math.max(1e-3, fusao ?? novo.fusao ?? this.fusao);
    if (fusao === 0) {
      // Troca seca: para tudo o que tocava.
      for (const f of this.fusoes) f.acao.stop();
      this.fusoes.length = 0;
      this.acao?.stop();
      this.acao = null;
    }
    // Quem está tocando passa a sumir a partir do peso que tem agora.
    const saindo = this.acao;
    if (saindo) {
      const f = this.fusoes.find((x) => x.acao === saindo);
      const w = saindo.getEffectiveWeight();
      if (f) Object.assign(f, { de: w, para: 0, t: 0, dur });
      else this.fusoes.push({ acao: saindo, de: w, para: 0, t: 0, dur });
    }
    for (const f of this.fusoes)
      if (f.para === 0 && f.acao !== saindo) {
        // As que já sumiam continuam sumindo, no mesmo prazo.
        f.de = f.acao.getEffectiveWeight();
        f.t = 0;
        f.dur = dur;
      }
    // Escolhe uma cópia do clipe que não esteja sumindo (recomeçar o mesmo clipe com fusão).
    let acao: THREE.AnimationAction | null = null;
    for (let c = 0; c < 3 && !acao; c++) {
      const a = this.mixer.clipAction(assar(novo, c));
      if (!this.fusoes.some((f) => f.acao === a)) acao = a;
    }
    acao ??= this.mixer.clipAction(assar(novo, 0));
    acao.reset();
    acao.setLoop(novo.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    acao.clampWhenFinished = true;
    acao.time = Math.max(0, Math.min(inicio, novo.duracao));
    acao.play();
    if (saindo) {
      acao.setEffectiveWeight(0);
      this.fusoes.push({ acao, de: 0, para: 1, t: 0, dur });
    } else acao.setEffectiveWeight(1);
    this.acao = acao;
    this.clip = novo;
    this.tempo = Math.max(0, inicio);
    return true;
  }

  avancar(dt: number): ClipEvent[] {
    if (!this.clip) return [];
    if (dt <= 0) {
      // Relógio parado (quadro fixo): só aplica a pose no esqueleto de apoio.
      this.mixer.update(0);
      return [];
    }
    for (let i = this.fusoes.length - 1; i >= 0; i--) {
      const f = this.fusoes[i];
      f.t = Math.min(f.dur, f.t + dt);
      const w = f.de + (f.para - f.de) * (f.t / f.dur);
      f.acao.setEffectiveWeight(w);
      if (f.t >= f.dur) {
        this.fusoes.splice(i, 1);
        if (f.para === 0 && f.acao !== this.acao) f.acao.stop();
      }
    }
    this.mixer.update(dt);
    const antes = this.tempo;
    this.tempo += dt;
    return eventosEntre(this.clip, antes, this.tempo);
  }

  pose(): Pose {
    const out: Record<string, Vec3> = {};
    if (!this.clip) return out;
    for (const [j, o] of this.nos) {
      if (CANAIS_GIRO.has(j)) {
        eu.setFromQuaternion(o.quaternion);
        out[j] = [eu.x, eu.y, eu.z];
      } else out[j] = [o.position.x, o.position.y, o.position.z];
    }
    return out;
  }

  /** Quaternion do giro direto do mixer (sem passar por ângulos). */
  giro(alvo: THREE.Quaternion): THREE.Quaternion {
    return alvo.copy(this.nos.get('giro')!.quaternion);
  }

  /** Solta as ações e o cache de ligações (ao trocar de base ou de motor). */
  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.apoio);
  }
}
