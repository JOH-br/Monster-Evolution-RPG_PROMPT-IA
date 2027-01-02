/**
 * Peças para escrever clipes (fase 27): nomes das juntas, convenção de sinais e atalhos de pose.
 * Puro, sem Three.js.
 *
 * Convenção dos canais (radianos, exceto os de posição, em metros de um monstro de tamanho 1):
 * - `raiz` (posição): desloca a malha inteira. z+ = para a frente, y+ = para cima, x+ = lado esquerdo (E).
 *   Os pés vão junto (um pulo tira os pés do chão, um bote leva o corpo todo).
 * - `quadrilPos` (posição): desloca só o quadril. Os pés ficam no chão e o IK dobra os joelhos (agachar, firmar).
 * - `giro`: gira o corpo inteiro (y = pião, z = tombar de lado).
 * - `quadril`, `peito`: x+ = inclina para a frente, y = torce, z = rola de lado.
 * - `pescoco`, `cabeca`: x+ = abaixa a cabeça (x− olha para cima), y+ = vira para a esquerda (E).
 * - `mandibula`: x+ = abre a boca.
 * - `bracoE`/`bracoD`: x− = braço para a frente e para cima; z+ no E e z− no D = abre para o lado (os dois sobem).
 * - `cotoveloE`/`cotoveloD`: x− = dobra. `maoE`/`maoD`: x− = punho para cima.
 * - `cauda`: y = abana de lado, x+ = ergue a ponta (somado à mola da cauda, que continua por código).
 * - `olhos`: x = desvio do olhar para os lados, y = para cima; o rosto lê este canal, não é um osso.
 */
import type { Clip, ClipEvent, Pose, Vec3 } from '../core/clips';

export const TAU = Math.PI * 2;
export const ZERO: Vec3 = [0, 0, 0];
export const rot = (x: number, y = 0, z = 0): Vec3 => [x, y, z];

/** Todas as juntas que um clipe pode usar. */
export const JUNTAS = [
  'raiz',
  'quadrilPos',
  'giro',
  'quadril',
  'peito',
  'pescoco',
  'cabeca',
  'mandibula',
  'bracoE',
  'cotoveloE',
  'maoE',
  'bracoD',
  'cotoveloD',
  'maoD',
  'cauda',
  'olhos',
] as const;
export type Junta = (typeof JUNTAS)[number];

/** Canais que guardam deslocamento (metros) e não rotação. */
export const JUNTAS_DE_POSICAO: ReadonlySet<string> = new Set(['raiz', 'quadrilPos']);
/** Canais que a pose substitui (o resto é somado ao que o código procedural já pôs). */
export const JUNTAS_SUBSTITUIDAS: ReadonlySet<string> = new Set(['bracoE', 'cotoveloE', 'maoE', 'bracoD', 'cotoveloD', 'maoD']);

/** Braço esquerdo (E, lado +x do monstro) e direito (D), com o resto do corpo por cima. */
export function bracos(E: Vec3, cE: Vec3, D: Vec3, cD: Vec3, corpo: Pose = {}): Pose {
  return { bracoE: E, cotoveloE: cE, bracoD: D, cotoveloD: cD, ...corpo };
}

/** Espelha uma pose de lado (E ↔ D): o que o braço direito faz, o esquerdo passa a fazer. */
export function espelhar(p: Pose): Pose {
  const out: Record<string, Vec3> = {};
  const troca: Record<string, string> = { bracoE: 'bracoD', bracoD: 'bracoE', cotoveloE: 'cotoveloD', cotoveloD: 'cotoveloE', maoE: 'maoD', maoD: 'maoE' };
  for (const [j, v] of Object.entries(p)) {
    const alvo = troca[j] ?? j;
    if (troca[j]) out[alvo] = [v[0], -v[1], -v[2]];
    else if (j === 'raiz' || j === 'quadrilPos') out[alvo] = [-v[0], v[1], v[2]];
    else if (j === 'olhos') out[alvo] = [-v[0], v[1], v[2]];
    else out[alvo] = [v[0], -v[1], -v[2]];
  }
  return out;
}

/** Soma poses (juntas que faltam contam como zero). */
export function somar(...ps: Pose[]): Pose {
  const out: Record<string, Vec3> = {};
  for (const p of ps)
    for (const [j, v] of Object.entries(p)) {
      const a = out[j] ?? ZERO;
      out[j] = [a[0] + v[0], a[1] + v[1], a[2] + v[2]];
    }
  return out;
}

export interface OpcoesClipe {
  eventos?: ClipEvent[];
  fusao?: number;
  rosto?: string;
}

/** Clipe em loop com um ciclo de `duracao` segundos. */
export const loop = (nome: string, duracao: number, pose: (t: number) => Pose, o: OpcoesClipe | ClipEvent[] = {}): Clip => {
  const op = Array.isArray(o) ? { eventos: o } : o;
  return { nome, duracao, loop: true, eventos: op.eventos ?? [], pose, fusao: op.fusao, rosto: op.rosto };
};

/** Clipe que toca uma vez. */
export const umaVez = (nome: string, duracao: number, pose: (t: number) => Pose, o: OpcoesClipe | ClipEvent[] = {}): Clip => {
  const op = Array.isArray(o) ? { eventos: o } : o;
  return { nome, duracao, loop: false, eventos: op.eventos ?? [], pose, fusao: op.fusao, rosto: op.rosto };
};

/** Evento num tempo. */
export const ev = (t: number, nome: string): ClipEvent => ({ t, nome });

/**
 * Curva de golpe em quatro tempos (os princípios de animação: antecipação, golpe, continuação e acomodação).
 * Devolve `preparo` (0→1→0, o recuo antes do golpe), `golpe` (0→1, o braço indo), `passa` (a continuação depois do
 * impacto, com um pequeno passo além do alvo) e `volta` (1 no fim, quando tudo assentou).
 * `a` = fim do preparo (impacto − curto), `i` = impacto, `d` = duração.
 */
export function tempos(t: number, a: number, i: number, d: number): { preparo: number; golpe: number; passa: number } {
  const s = (x0: number, x1: number, x: number) => {
    const k = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
    return k * k * (3 - 2 * k);
  };
  // Preparo: sobe devagar (ease-in) até `a`, some rápido no golpe.
  const sobe = s(0, a, t);
  const preparo = sobe * (1 - s(a, i, t));
  // Golpe: rápido de `a` a `i`, segura um instante e volta devagar até o fim.
  const golpe = s(a, i, t) * (1 - s(i + (d - i) * 0.25, d, t));
  // Continuação: passa do alvo logo depois do impacto e acomoda (pequena oscilação amortecida).
  const depois = Math.max(0, t - i);
  const passa = t > i ? Math.exp(-depois * 14) * Math.sin(Math.min(Math.PI, depois * 22)) * (1 - s(i + (d - i) * 0.6, d, t)) : 0;
  return { preparo, golpe, passa };
}
