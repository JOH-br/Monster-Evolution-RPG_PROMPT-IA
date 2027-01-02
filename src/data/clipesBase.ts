/**
 * Clipes por base (fase 27). As cinco bases usam a mesma coreografia, mas cada uma do seu jeito:
 * o bípede bate com os braços; o quadrúpede leva a intenção dos braços para a cabeça (cabeçada, mordida); o de cauda
 * serpenteia o tronco e dá o bote com o pescoço; a nuvem flutua e rola; a lesma empina o peito e estica.
 * A base também vale para quem não tem braço: a intenção do golpe passa para a cabeça, então todo monstro mostra o golpe.
 * Puro (sem Three.js); o resultado é guardado por base.
 */
import type { Clip, Pose, Vec3 } from '../core/clips';
import type { BaseId } from './body';
import { CLIPES, TODOS_OS_CLIPES } from './clipes';

export interface EstiloBase {
  /** Quanto a intenção dos braços (ir para a frente) vira cabeçada. */
  cabeca: number;
  pescoco: number;
  /** Boca que abre no golpe (mordida). */
  mordida: number;
  /** Bote: o corpo todo vai para a frente no golpe (metros por unidade de intenção). */
  bote: number;
  /** Multiplicador da inclinação do peito e do quadril. */
  peito: number;
  /** Multiplicador da torção (quadril e peito em y). */
  torcao: number;
  /** Quanto a torção do peito vira abano de cauda. */
  cauda: number;
  /** Braços abertos viram empinar (peito para trás). */
  empina: number;
  /** Subida do corpo com os braços abertos (flutuar). */
  flutua: number;
  /** Multiplicador dos braços. */
  bracos: number;
  /** Multiplicador do agachar (quadrilPos y): sem joelho, a nuvem quase não agacha. */
  agacha: number;
  /** Rolar de lado junto com o peito (o corpo inteiro). */
  rola: number;
  /** Multiplicador da intenção da cauda (a da serpente é o corpo todo: abana menos por conta do clipe). */
  caudaMult: number;
}

const NEUTRO: EstiloBase = {
  cabeca: 0,
  pescoco: 0,
  mordida: 0,
  bote: 0,
  peito: 1,
  torcao: 1,
  cauda: 0,
  empina: 0,
  flutua: 0,
  bracos: 1,
  agacha: 1,
  rola: 0,
  caudaMult: 1,
};

export const ESTILO_BASE: Record<BaseId, EstiloBase> = {
  bipede: NEUTRO,
  quadrupede: { ...NEUTRO, cabeca: 0.28, pescoco: 0.15, mordida: 0.2, bote: 0.05, peito: 1.2, empina: 0.12 },
  cauda: { ...NEUTRO, cabeca: 0.15, pescoco: 0.25, mordida: 0.25, bote: 0.08, torcao: 1.6, cauda: 0.5, empina: 0.1, caudaMult: 0.4 },
  nuvem: { ...NEUTRO, peito: 0.8, flutua: 0.04, bracos: 1.15, agacha: 0.3, rola: 0.3 },
  lesma: { ...NEUTRO, cabeca: 0.2, mordida: 0.15, bote: 0.06, peito: 1.5, agacha: 1.4, rola: 0.5 },
};

const Z: Vec3 = [0, 0, 0];
const mais = (a: Vec3 | undefined, b: Vec3): Vec3 => {
  const x = a ?? Z;
  return [x[0] + b[0], x[1] + b[1], x[2] + b[2]];
};

/** Pose de um clipe vista por uma base. */
export function adaptarPose(p: Pose, e: EstiloBase): Pose {
  if (e === NEUTRO) return p;
  const E = p.bracoE ?? Z;
  const D = p.bracoD ?? Z;
  // Intenção: quanto os braços vão para a frente (golpe, oferta). Na passada os braços se anulam.
  const intencao = Math.max(-1, Math.min(2.5, -(E[0] + D[0]) / 2));
  const abre = Math.max(0, (E[2] - D[2]) / 2);
  const frente = Math.max(0, intencao);
  const out: Record<string, Vec3> = {};
  for (const [j, v] of Object.entries(p)) {
    if (j.startsWith('braco') || j.startsWith('cotovelo') || j.startsWith('mao')) out[j] = [v[0] * e.bracos, v[1] * e.bracos, v[2] * e.bracos];
    else if (j === 'peito' || j === 'quadril') out[j] = [v[0] * e.peito, v[1] * e.torcao, v[2]];
    else if (j === 'quadrilPos') out[j] = [v[0], v[1] * e.agacha, v[2]];
    else if (j === 'cauda') out[j] = [v[0] * e.caudaMult, v[1] * e.caudaMult, v[2] * e.caudaMult];
    else out[j] = v;
  }
  const peito = out.peito ?? Z;
  if (e.cabeca || e.empina) out.cabeca = mais(out.cabeca, [e.cabeca * intencao - e.empina * abre * 0.5, 0, peito[2] * e.rola]);
  if (e.pescoco) out.pescoco = mais(out.pescoco, [e.pescoco * intencao, 0, 0]);
  if (e.mordida) out.mandibula = mais(out.mandibula, [e.mordida * frente, 0, 0]);
  if (e.bote || e.flutua) out.raiz = mais(out.raiz, [0, e.flutua * (abre + Math.abs(intencao) * 0.5), e.bote * frente]);
  if (e.empina) out.peito = mais(out.peito, [-e.empina * abre, 0, 0]);
  if (e.cauda) out.cauda = mais(out.cauda, [0, peito[1] * e.cauda, 0]);
  if (e.rola) out.giro = mais(out.giro, [0, 0, peito[2] * e.rola]);
  return out;
}

const CACHE = new Map<BaseId, Readonly<Record<string, Clip>>>();

/** A biblioteca inteira de uma base (todos os nomes de `TODOS_OS_CLIPES`). */
export function clipesDaBase(base: BaseId): Readonly<Record<string, Clip>> {
  const hit = CACHE.get(base);
  if (hit) return hit;
  const e = ESTILO_BASE[base] ?? NEUTRO;
  const lib: Record<string, Clip> = {};
  for (const nome of TODOS_OS_CLIPES) {
    const c = CLIPES[nome];
    lib[nome] = e === NEUTRO ? c : { ...c, pose: (t: number) => adaptarPose(c.pose(t), e) };
  }
  const pronto = Object.freeze(lib);
  CACHE.set(base, pronto);
  return pronto;
}
