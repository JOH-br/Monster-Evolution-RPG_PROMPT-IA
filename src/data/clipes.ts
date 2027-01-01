/**
 * Biblioteca de clipes (fase 27 e 28): parado, andar, correr, nadar, no ar, cair, levantar, ataque, tranco,
 * comemorar, e os cinco clipes de habilidade (golpe, investida, área, projétil, buff).
 * Pura: só funções de tempo. Os nomes das juntas (quadril, peito, braços, cotovelos) são lidos pela ligação com os ossos.
 * Regra: os clipes de locomoção mexem só nos braços (as pernas são IK e as molas ficam no código). Clipes de
 * golpe ou de habilidade também inclinam o corpo.
 */
import { curva, suave, type Clip, type ClipEvent, type Pose, type Vec3 } from '../core/clips';

const TAU = Math.PI * 2;
const ZERO: Vec3 = [0, 0, 0];
const rot = (x: number, y = 0, z = 0): Vec3 => [x, y, z];

/** Braço esquerdo (E, lado +x do monstro) e direito (D). Os lados seguem o sinal de `side` em sculptCreature. */
function bracos(E: Vec3, cE: Vec3, D: Vec3, cD: Vec3, corpo: Pose = {}): Pose {
  return { bracoE: E, cotoveloE: cE, bracoD: D, cotoveloD: cD, ...corpo };
}

/** Clipe em loop com um ciclo de `duracao` segundos. */
const loop = (nome: string, duracao: number, pose: (t: number) => Pose, eventos: ClipEvent[] = []): Clip => ({ nome, duracao, loop: true, eventos, pose });
/** Clipe que toca uma vez. */
const umaVez = (nome: string, duracao: number, pose: (t: number) => Pose, eventos: ClipEvent[] = []): Clip => ({ nome, duracao, loop: false, eventos, pose });

// ---------- Locomoção (em loop, um ciclo por passada) ----------

/** Andar: braços balançam em oposição aos pés. Passo (pé no chão) em 0 e em meio ciclo. */
const andar = loop(
  'andar',
  1,
  (t) => {
    const f = TAU * t;
    const sE = Math.sin(f + Math.PI);
    const sD = Math.sin(f);
    return bracos(rot(-sE * 0.45, 0, -0.08), rot(-0.2 - Math.max(0, sE) * 0.35), rot(-sD * 0.45, 0, 0.08), rot(-0.2 - Math.max(0, sD) * 0.35));
  },
  [
    { t: 0, nome: 'passo' },
    { t: 0.5, nome: 'passo' },
  ],
);

/** Correr: passada maior, cotovelos dobrados. */
const correr = loop(
  'correr',
  1,
  (t) => {
    const f = TAU * t;
    const sE = Math.sin(f + Math.PI);
    const sD = Math.sin(f);
    return bracos(rot(-sE * 0.8, 0, -0.12), rot(-0.9 - Math.max(0, sE) * 0.2), rot(-sD * 0.8, 0, 0.12), rot(-0.9 - Math.max(0, sD) * 0.2));
  },
  [
    { t: 0, nome: 'passo' },
    { t: 0.5, nome: 'passo' },
  ],
);

/** Parado: respiração leve nos braços. */
const parado = loop('parado', 3, (t) => {
  const f = (TAU * t) / 3;
  return bracos(rot(Math.sin(f) * 0.03, 0, -0.1), rot(-0.2), rot(Math.sin(f + Math.PI) * 0.03, 0, 0.1), rot(-0.2));
});

/** Nadar: braços em remada, três por segundo. */
const nadar = loop('nadar', TAU / 3, (t) => {
  const f = 3 * t;
  return bracos(rot(Math.sin(f) * 0.9 - 0.6), rot(-0.3), rot(Math.sin(f + Math.PI) * 0.9 - 0.6), rot(-0.3));
});

/** No ar: braços abertos, com leve balanço. */
const noAr = loop('noAr', 1.2, (t) => {
  const f = (TAU * t) / 1.2;
  return bracos(rot(-0.3 + Math.sin(f) * 0.1, 0, 0.5), rot(-0.4), rot(-0.3 + Math.sin(f + Math.PI) * 0.1, 0, -0.5), rot(-0.4));
});

// ---------- Estados pontuais (tocam uma vez) ----------

/** Cair: desmaio, braços que perdem a força. */
const cair = umaVez('cair', 0.8, (t) => {
  const k = suave(0, 0.3, t);
  return bracos(rot(-0.2 * k, 0, 1.1 * k), ZERO, rot(-0.2 * k, 0, -1.1 * k), ZERO);
});

/** Levantar: braços que sobem do chão, com um passo ao firmar (evento passo). */
const levantar = umaVez(
  'levantar',
  0.8,
  (t) => {
    const k = 1 - suave(0, 0.5, t);
    return bracos(rot(-0.6 * k, 0, 1.1 * k), rot(-0.6 * k), rot(-0.6 * k, 0, -1.1 * k), rot(-0.6 * k));
  },
  [{ t: 0.45, nome: 'passo' }],
);

/**
 * Ataque básico em três tempos (preparo, golpe, volta), com o mesmo envelope do código de sculptCreature.
 * Quadro de impacto em 0,2 s.
 */
const ataque = umaVez(
  'ataque',
  0.5,
  (t) => {
    const wind = suave(0, 0.14, t) * (1 - suave(0.14, 0.2, t));
    const strike = suave(0.12, 0.2, t) * (1 - suave(0.24, 0.5, t));
    return bracos(rot(wind * 0.9 - strike * 1.7), rot(-0.2 - wind * 0.6 + strike * 0.15), rot(-strike * 0.4), ZERO, {
      peito: rot(strike * 0.3 - wind * 0.25),
    });
  },
  [
    { t: 0.14, nome: 'preparo' },
    { t: 0.2, nome: 'impacto' },
  ],
);

/** Tranco: leva um golpe, corpo e braços jogados para trás e voltando. */
const tranco = umaVez(
  'tranco',
  0.5,
  (t) => {
    const f = Math.exp(-t * 7) * Math.sin(Math.min(Math.PI, t * 14) + 0.3);
    return bracos(rot(-f * 0.4, 0, f * 0.3), rot(-f * 0.3), rot(-f * 0.4, 0, -f * 0.3), rot(-f * 0.3), { peito: rot(-f * 0.3) });
  },
  [{ t: 0.02, nome: 'impacto' }],
);

/** Comemorar: braços para cima, o pico do pulo cai no meio do clipe. */
const comemorar = umaVez(
  'comemorar',
  1,
  (t) => {
    const e = Math.sin(Math.PI * t);
    return bracos(rot(-0.3 * e, 0, 2 * e), rot(-0.2 * e), rot(-0.3 * e, 0, -2 * e), rot(-0.2 * e), { peito: rot(-0.1 * e) });
  },
  [{ t: 0.5, nome: 'impacto' }],
);

// ---------- Habilidades (cinco clipes, um por ramo) ----------

/** Golpe: braço de trás, tronco gira e o braço cai no alvo em 0,3 s. */
const golpe = umaVez(
  'golpe',
  0.6,
  (t) => {
    const w = curva(t, [
      [0, 0],
      [0.2, 1],
      [0.3, 0],
    ]);
    const s = curva(t, [
      [0.2, 0],
      [0.3, 1],
      [0.45, 1],
      [0.6, 0],
    ]);
    return bracos(rot(0.9 * w - 1.9 * s), rot(-0.3 + 0.2 * s), rot(-0.5 * s), ZERO, {
      quadril: rot(0, -0.35 * s),
      peito: rot(0.25 * s - 0.15 * w),
    });
  },
  [
    { t: 0.2, nome: 'preparo' },
    { t: 0.3, nome: 'impacto' },
  ],
);

/** Investida: o corpo se abaixa, os braços vão para trás e o monstro avança. */
const investida = umaVez(
  'investida',
  0.5,
  (t) => {
    const a = curva(t, [
      [0, 0],
      [0.15, 0.9],
      [0.25, -1.3],
      [0.4, -1],
      [0.5, 0],
    ]);
    const l = curva(t, [
      [0, 0],
      [0.15, 1],
      [0.3, 1],
      [0.5, 0],
    ]);
    return bracos(rot(a), rot(-0.4 * l), rot(a), rot(-0.4 * l), { peito: rot(0.35 * l), quadril: rot(0.2 * l) });
  },
  [
    { t: 0.15, nome: 'preparo' },
    { t: 0.25, nome: 'impacto' },
  ],
);

/** Área: os braços sobem abertos e batem no chão (o impacto é a batida). */
const area = umaVez(
  'area',
  0.7,
  (t) => {
    const x = curva(t, [
      [0, 0],
      [0.3, -1.2],
      [0.4, 0.6],
      [0.7, 0],
    ]);
    const z = curva(t, [
      [0, 0],
      [0.3, 1.6],
      [0.4, 0.2],
      [0.7, 0],
    ]);
    const p = curva(t, [
      [0, 0],
      [0.3, -0.25],
      [0.4, 0.35],
      [0.7, 0],
    ]);
    return bracos(rot(x, 0, z), rot(-0.3), rot(x, 0, -z), rot(-0.3), { peito: rot(p) });
  },
  [
    { t: 0.3, nome: 'preparo' },
    { t: 0.4, nome: 'impacto' },
  ],
);

/** Projétil: o braço direito ergue a bola de energia e a lança no impacto. */
const projetil = umaVez(
  'projetil',
  0.6,
  (t) => {
    const d = curva(t, [
      [0, 0],
      [0.25, -1.4],
      [0.33, -0.2],
      [0.6, 0],
    ]);
    const c = curva(t, [
      [0, 0],
      [0.25, -0.9],
      [0.33, -0.1],
      [0.6, 0],
    ]);
    const e = curva(t, [
      [0, 0],
      [0.25, -0.7],
      [0.33, -0.7],
      [0.6, 0],
    ]);
    return bracos(rot(e), rot(-0.3), rot(d), rot(c), {
      peito: rot(
        curva(t, [
          [0, 0],
          [0.25, -0.1],
          [0.33, 0.15],
          [0.6, 0],
        ]),
      ),
    });
  },
  [
    { t: 0.25, nome: 'preparo' },
    { t: 0.33, nome: 'impacto' },
  ],
);

/** Buff: os braços sobem juntos para a frente e abrem no quadro do efeito. */
const buff = umaVez(
  'buff',
  0.9,
  (t) => {
    const x = curva(t, [
      [0, 0],
      [0.35, -2.2],
      [0.45, -2],
      [0.9, 0],
    ]);
    const z = curva(t, [
      [0, 0],
      [0.35, 0.3],
      [0.45, 1.2],
      [0.9, 0],
    ]);
    return bracos(rot(x, 0, z), rot(-0.4), rot(x, 0, -z), rot(-0.4), {
      peito: rot(
        curva(t, [
          [0, 0],
          [0.35, -0.15],
          [0.45, 0.1],
          [0.9, 0],
        ]),
      ),
    });
  },
  [
    { t: 0.35, nome: 'preparo' },
    { t: 0.45, nome: 'impacto' },
  ],
);

/** Toda a biblioteca, pelo nome. Cada base do monstro usa este mesmo conjunto. */
export const CLIPES: Readonly<Record<string, Clip>> = Object.freeze(
  Object.fromEntries(
    [andar, correr, parado, nadar, noAr, cair, levantar, ataque, tranco, comemorar, golpe, investida, area, projetil, buff].map((c) => [c.nome, c]),
  ),
);

/** Nomes que o estado do monstro precisa poder tocar (a regra de escolha usa estes). */
export const CLIPES_DE_ESTADO = ['parado', 'andar', 'correr', 'nadar', 'noAr', 'cair', 'levantar', 'ataque', 'tranco', 'comemorar'] as const;
/** Os cinco clipes de habilidade, um por ramo (golpe, investida, área, projétil, buff). */
export const CLIPES_DE_HABILIDADE = ['golpe', 'investida', 'area', 'projetil', 'buff'] as const;

/** Quadros-chave de um clipe de habilidade: preparo, impacto e fim (segundos). */
export function marcosDoClipe(nome: string): { preparo: number; impacto: number; fim: number } {
  const c = CLIPES[nome];
  if (!c) throw new Error(`clipe desconhecido: ${nome}`);
  const at = (ev: string) => c.eventos.find((e) => e.nome === ev)?.t ?? -1;
  return { preparo: at('preparo'), impacto: at('impacto'), fim: c.duracao };
}

/** Estado de locomoção de um quadro: o clipe que deve tocar quando nada de pontual acontece. */
export function clipeDeLocomocao(e: { nadando: boolean; noAr: boolean; andando: boolean; correndo: boolean }): 'nadar' | 'noAr' | 'correr' | 'andar' | 'parado' {
  if (e.nadando) return 'nadar';
  if (e.noAr) return 'noAr';
  if (e.andando) return e.correndo ? 'correr' : 'andar';
  return 'parado';
}
