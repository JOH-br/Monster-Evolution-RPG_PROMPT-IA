/**
 * Biblioteca de clipes (fases 27 e 28): parado, andar, correr, nadar, no ar, cair, levantar, ataque, tranco,
 * comemorar, os cinco clipes de habilidade (golpe, investida, área, projétil, buff), os golpes e defesas do
 * Combate 2.0 (`clipesCombate`) e os 6 emotes (`clipesEmotes`).
 * Pura: só funções de tempo. As juntas e a convenção de sinais estão em `clipesKit`.
 * Regra: as pernas são IK (o clipe nunca mexe nelas) e as molas de cauda, orelhas e asas são somadas por código
 * depois do clipe. O canal `cauda` só dá a intenção (abanar, erguer), a mola faz o resto.
 */
import { curva, suave, type Clip } from '../core/clips';
import { CLIPES_COMBATE, CLIPES_DE_COMBATE } from './clipesCombate';
import { CLIPES_EMOTE, CLIPES_DE_EMOTE } from './clipesEmotes';
import { bracos, ev, loop, rot, TAU, tempos, umaVez, ZERO } from './clipesKit';

// ---------- Locomoção (em loop, um ciclo por passada) ----------

/**
 * Andar: braços em oposição aos pés, peito torce contra o quadril e a cabeça compensa o balanço (fica nivelada,
 * como a de um bicho de verdade). Passo (pé no chão) em 0 e em meio ciclo.
 */
const andar = loop(
  'andar',
  1,
  (t) => {
    const f = TAU * t;
    const sE = Math.sin(f + Math.PI);
    const sD = Math.sin(f);
    const apoio = Math.cos(2 * f); // 1 no pé que pousa, −1 no meio da passada
    return bracos(
      rot(-sE * 0.45, 0, -0.08 - 0.03 * apoio),
      rot(-0.2 - Math.max(0, sE) * 0.35),
      rot(-sD * 0.45, 0, 0.08 + 0.03 * apoio),
      rot(-0.2 - Math.max(0, sD) * 0.35),
      {
        peito: rot(0.02 * apoio, sD * 0.07, 0),
        // A cabeça desfaz parte do balanço do corpo (estabiliza o olhar) e chega um tiquinho depois (continuação).
        cabeca: rot(-0.03 * Math.cos(2 * f - 0.5), -sD * 0.05, 0),
        cauda: rot(0.04 * apoio, Math.sin(f - 0.6) * 0.18, 0),
      },
    );
  },
  [ev(0, 'passo'), ev(0.5, 'passo')],
);

/** Correr: passada maior, cotovelos dobrados, peito para a frente e a boca entreaberta (fôlego). */
const correr = loop(
  'correr',
  1,
  (t) => {
    const f = TAU * t;
    const sE = Math.sin(f + Math.PI);
    const sD = Math.sin(f);
    const apoio = Math.cos(2 * f);
    return bracos(rot(-sE * 0.8, 0, -0.12), rot(-0.9 - Math.max(0, sE) * 0.2), rot(-sD * 0.8, 0, 0.12), rot(-0.9 - Math.max(0, sD) * 0.2), {
      peito: rot(0.1 + 0.04 * apoio, sD * 0.1, 0),
      pescoco: rot(-0.05, 0, 0),
      cabeca: rot(-0.1 - 0.05 * Math.cos(2 * f - 0.6), -sD * 0.06, 0),
      mandibula: rot(0.1 + 0.04 * Math.cos(2 * f)),
      cauda: rot(0.12, Math.sin(f - 0.8) * 0.25, 0),
    });
  },
  [ev(0, 'passo'), ev(0.5, 'passo')],
);

/**
 * Parado: respiração (o peito enche, os ombros sobem e a cabeça acompanha um pouco depois), o peso passando de
 * um pé para o outro devagar e a cauda abanando preguiçosa. Tudo em múltiplos do ciclo de 3 s, para fechar.
 */
const parado = loop('parado', 3, (t) => {
  const f = (TAU * t) / 3;
  const ar = Math.sin(f);
  const ar2 = Math.sin(f - 0.7);
  return bracos(rot(ar * 0.03, 0, -0.1 - ar * 0.035), rot(-0.2 - ar2 * 0.04), rot(-ar * 0.03, 0, 0.1 + ar * 0.035), rot(-0.2 - ar2 * 0.04), {
    peito: rot(-ar * 0.03, 0, 0),
    quadril: rot(0, 0, Math.sin(f) * 0.025),
    quadrilPos: rot(Math.sin(f) * 0.012, ar * 0.006, 0),
    cabeca: rot(ar2 * 0.025, 0, Math.sin(f + 1) * 0.02),
    cauda: rot(0.03 * ar, Math.sin(f) * 0.12, 0),
  });
});

/** Nadar: braços em remada, três por segundo; cabeça erguida para fora da água e a cauda fazendo de leme. */
const nadar = loop('nadar', TAU / 3, (t) => {
  const f = 3 * t;
  return bracos(rot(Math.sin(f) * 0.9 - 0.6), rot(-0.3), rot(Math.sin(f + Math.PI) * 0.9 - 0.6), rot(-0.3), {
    peito: rot(-0.08, 0, Math.sin(f) * 0.08),
    cabeca: rot(-0.22 + Math.sin(2 * f) * 0.03, 0, -Math.sin(f) * 0.05),
    cauda: rot(0, Math.sin(f - 1) * 0.35, 0),
  });
});

/** No ar: braços abertos com leve balanço, cabeça olhando para a frente e cauda erguida (equilíbrio). */
const noAr = loop('noAr', 1.2, (t) => {
  const f = (TAU * t) / 1.2;
  return bracos(rot(-0.3 + Math.sin(f) * 0.1, 0, 0.5), rot(-0.4), rot(-0.3 + Math.sin(f + Math.PI) * 0.1, 0, -0.5), rot(-0.4), {
    cabeca: rot(-0.08, 0, 0),
    mandibula: rot(0.05),
    cauda: rot(0.25, Math.sin(f) * 0.1, 0),
  });
});

/**
 * Voar (fase 30): subindo com as asas batendo. Um ciclo por batida (0,42 s, o ritmo do som de asa): os braços
 * acompanham as asas (descem juntos no golpe e voltam dobrados), o peito vai para a frente e volta a cada golpe,
 * a cabeça olha para a frente (compensa o peito) e a cauda fica esticada para trás, de leme. As asas em si são
 * a mola de código (`pose.voo`), somada depois.
 */
const voar = loop('voar', 0.42, (t) => {
  const f = (TAU * t) / 0.42;
  const golpe = Math.sin(f); // 1 no fim do golpe para baixo
  return bracos(rot(0.15 + golpe * 0.25, 0, 0.55 - golpe * 0.3), rot(-0.5 - golpe * 0.25), rot(0.15 + golpe * 0.25, 0, -0.55 + golpe * 0.3), rot(-0.5 - golpe * 0.25), {
    peito: rot(0.18 + golpe * 0.06, 0, 0),
    pescoco: rot(-0.08, 0, 0),
    cabeca: rot(-0.18 - Math.sin(f - 0.6) * 0.04, 0, 0),
    mandibula: rot(0.04),
    cauda: rot(-0.1 + Math.sin(f - 1) * 0.06, 0, 0),
  });
});

/**
 * Planar (fase 30): asas abertas paradas, braços abertos quase esticados como uma segunda envergadura, o corpo
 * deitado para a frente e a cabeça erguida olhando o caminho. Um balanço lento de 2,4 s (o vento no corpo) e a
 * cauda fazendo de leme, de um lado para o outro.
 */
const planar = loop('planar', 2.4, (t) => {
  const f = (TAU * t) / 2.4;
  const ar = Math.sin(f);
  return bracos(rot(-0.1 + ar * 0.04, 0, 1.0 + ar * 0.05), rot(-0.12), rot(-0.1 - ar * 0.04, 0, -1.0 + ar * 0.05), rot(-0.12), {
    peito: rot(0.28, 0, ar * 0.05),
    quadril: rot(0.1, 0, ar * 0.03),
    pescoco: rot(-0.12, 0, 0),
    cabeca: rot(-0.2, 0, -ar * 0.04),
    olhos: rot(0, 0.1, 0),
    cauda: rot(-0.15, Math.sin(f - 0.8) * 0.15, 0),
  });
});

// ---------- Estados pontuais (tocam uma vez) ----------

/** Cair: desmaio, braços que perdem a força, a cabeça tomba por último (continuação). */
const cair = umaVez(
  'cair',
  0.8,
  (t) => {
    const k = suave(0, 0.3, t);
    const kc = suave(0.1, 0.5, t);
    return bracos(rot(-0.2 * k, 0, 1.1 * k), ZERO, rot(-0.2 * k, 0, -1.1 * k), ZERO, {
      cabeca: rot(0.45 * kc, 0, 0.2 * kc),
      mandibula: rot(0.2 * kc),
      cauda: rot(-0.3 * k, 0, 0),
    });
  },
  { eventos: [ev(0.42, 'queda')], rosto: 'desmaio' },
);

/** Levantar: braços que sobem do chão, um passo ao firmar e uma sacudida de cabeça no fim. */
const levantar = umaVez(
  'levantar',
  0.8,
  (t) => {
    const k = 1 - suave(0, 0.5, t);
    const sacode = t > 0.5 ? Math.sin((t - 0.5) * 40) * Math.exp(-(t - 0.5) * 9) * 0.18 * (1 - suave(0.7, 0.8, t)) : 0;
    return bracos(rot(-0.6 * k, 0, 1.1 * k), rot(-0.6 * k), rot(-0.6 * k, 0, -1.1 * k), rot(-0.6 * k), {
      cabeca: rot(0.35 * k, sacode, 0),
      quadrilPos: rot(0, -0.08 * k, 0),
    });
  },
  [ev(0.45, 'passo')],
);

/**
 * Ataque básico em três tempos (preparo, golpe, volta), com o mesmo envelope do código de sculptCreature.
 * Quadro de impacto em 0,2 s. A cabeça recua no preparo e vai junto no golpe; o braço passa do alvo e acomoda.
 */
const ataque = umaVez(
  'ataque',
  0.5,
  (t) => {
    const wind = suave(0, 0.14, t) * (1 - suave(0.14, 0.2, t));
    const strike = suave(0.12, 0.2, t) * (1 - suave(0.24, 0.5, t));
    const { passa } = tempos(t, 0.14, 0.2, 0.5);
    return bracos(rot(wind * 0.9 - strike * 1.7 - passa * 0.25), rot(-0.2 - wind * 0.6 + strike * 0.15), rot(-strike * 0.4 + wind * 0.2), ZERO, {
      peito: rot(strike * 0.3 - wind * 0.25, wind * 0.2 - strike * 0.25),
      cabeca: rot(-wind * 0.15 + strike * 0.12 + passa * 0.08, 0, 0),
      mandibula: rot(strike * 0.25),
      cauda: rot(wind * 0.3, -strike * 0.3, 0),
    });
  },
  { eventos: [ev(0.14, 'preparo'), ev(0.2, 'impacto')], rosto: 'bravo' },
);

/** Tranco: leva um golpe. O corpo vai para trás primeiro e a cabeça um instante depois (sobreposição). */
const tranco = umaVez(
  'tranco',
  0.5,
  (t) => {
    const f = Math.exp(-t * 7) * Math.sin(Math.min(Math.PI, t * 14) + 0.3);
    const tc = Math.max(0, t - 0.04);
    const fc = Math.exp(-tc * 7) * Math.sin(Math.min(Math.PI, tc * 14) + 0.3);
    return bracos(rot(-f * 0.4, 0, f * 0.3), rot(-f * 0.3), rot(-f * 0.4, 0, -f * 0.3), rot(-f * 0.3), {
      peito: rot(-f * 0.3),
      cabeca: rot(-fc * 0.35, 0, fc * 0.1),
      quadrilPos: rot(0, -0.04 * f, -0.04 * f),
      olhos: rot(0, 0.2 * fc, 0),
    });
  },
  { eventos: [ev(0.02, 'impacto')], fusao: 0.12, rosto: 'dor' },
);

/** Comemorar: agacha (antecipação), pula com os braços para cima e pousa no fim. */
const comemorar = umaVez(
  'comemorar',
  1,
  (t) => {
    const e = Math.sin(Math.PI * t);
    const agacha = suave(0, 0.15, t) * (1 - suave(0.15, 0.3, t));
    return bracos(rot(-0.3 * e, 0, 2 * e), rot(-0.2 * e), rot(-0.3 * e, 0, -2 * e), rot(-0.2 * e), {
      peito: rot(-0.1 * e + agacha * 0.15),
      cabeca: rot(-0.25 * e, 0, Math.sin(t * 14) * 0.08 * e),
      mandibula: rot(0.3 * e),
      quadrilPos: rot(0, -0.08 * agacha, 0),
      cauda: rot(0.4 * e, Math.sin(t * 18) * 0.3 * e, 0),
    });
  },
  { eventos: [ev(0.5, 'impacto'), ev(0.92, 'passo')], rosto: 'feliz' },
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
    const { passa } = tempos(t, 0.2, 0.3, 0.6);
    return bracos(rot(0.9 * w - 1.9 * s - passa * 0.3), rot(-0.3 + 0.2 * s), rot(-0.5 * s + 0.3 * w), ZERO, {
      quadril: rot(0, 0.2 * w - 0.35 * s),
      peito: rot(0.25 * s - 0.15 * w, 0.15 * w),
      cabeca: rot(-0.15 * w + 0.15 * s + passa * 0.1, -0.1 * w),
      mandibula: rot(0.2 * s),
      cauda: rot(0.2 * w, 0.3 * w - 0.4 * s, 0),
    });
  },
  { eventos: [ev(0.2, 'preparo'), ev(0.3, 'impacto')], rosto: 'bravo' },
);

/** Investida: o corpo se abaixa (antecipação), os braços vão para trás e o monstro avança. */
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
    const bote = curva(t, [
      [0, 0],
      [0.15, -0.06],
      [0.25, 0.3],
      [0.35, 0.25],
      [0.5, 0],
    ]);
    return bracos(rot(a), rot(-0.4 * l), rot(a), rot(-0.4 * l), {
      peito: rot(0.35 * l),
      quadril: rot(0.2 * l),
      quadrilPos: rot(0, -0.06 * l, 0),
      raiz: rot(0, 0, bote),
      cabeca: rot(-0.2 * l, 0, 0),
      cauda: rot(0.35 * l, 0, 0),
    });
  },
  { eventos: [ev(0.15, 'preparo'), ev(0.25, 'impacto')], rosto: 'bravo' },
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
    const pulo = curva(t, [
      [0, 0],
      [0.1, -0.05],
      [0.3, 0.12],
      [0.4, -0.04],
      [0.7, 0],
    ]);
    return bracos(rot(x, 0, z), rot(-0.3), rot(x, 0, -z), rot(-0.3), {
      peito: rot(p),
      raiz: rot(0, Math.max(0, pulo), 0),
      quadrilPos: rot(0, Math.min(0, pulo), 0),
      cabeca: rot(p * 0.6, 0, 0),
      mandibula: rot(Math.max(0, -p) * 0.8),
      cauda: rot(-p, 0, 0),
    });
  },
  { eventos: [ev(0.3, 'preparo'), ev(0.4, 'impacto')], rosto: 'bravo' },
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
    const pc = curva(t, [
      [0, 0],
      [0.25, -0.1],
      [0.33, 0.15],
      [0.6, 0],
    ]);
    return bracos(rot(e), rot(-0.3), rot(d), rot(c), {
      peito: rot(pc, -pc * 1.5),
      cabeca: rot(pc * 0.5, 0, 0),
      mandibula: rot(Math.max(0, pc) * 1.2),
    });
  },
  { eventos: [ev(0.25, 'preparo'), ev(0.33, 'impacto')], rosto: 'bravo' },
);

/** Buff: os braços sobem juntos para a frente e abrem no quadro do efeito; a cabeça olha para cima. */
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
    const pc = curva(t, [
      [0, 0],
      [0.35, -0.15],
      [0.45, 0.1],
      [0.9, 0],
    ]);
    return bracos(rot(x, 0, z), rot(-0.4), rot(x, 0, -z), rot(-0.4), {
      peito: rot(pc),
      cabeca: rot(x * 0.12, 0, 0),
      cauda: rot(z * 0.2, 0, 0),
      olhos: rot(0, -x * 0.1, 0),
    });
  },
  { eventos: [ev(0.35, 'preparo'), ev(0.45, 'impacto')], rosto: 'feliz' },
);

/** Os clipes de estado e de habilidade (a base dos outros). */
const BASICOS: Clip[] = [andar, correr, parado, nadar, noAr, voar, planar, cair, levantar, ataque, tranco, comemorar, golpe, investida, area, projetil, buff];

/** Toda a biblioteca, pelo nome. Cada base do monstro tem a sua versão (`clipesDaBase`), feita desta. */
export const CLIPES: Readonly<Record<string, Clip>> = Object.freeze(
  Object.fromEntries([...BASICOS, ...CLIPES_COMBATE, ...CLIPES_EMOTE].map((c) => [c.nome, c])),
);

/** Nomes que o estado do monstro precisa poder tocar (a regra de escolha usa estes). */
export const CLIPES_DE_ESTADO = ['parado', 'andar', 'correr', 'nadar', 'noAr', 'voar', 'planar', 'cair', 'levantar', 'ataque', 'tranco', 'comemorar'] as const;
/** Os cinco clipes de habilidade, um por ramo (golpe, investida, área, projétil, buff). */
export const CLIPES_DE_HABILIDADE = ['golpe', 'investida', 'area', 'projetil', 'buff'] as const;
export { CLIPES_DE_COMBATE, CLIPES_DE_EMOTE };
/** Todos os nomes que cada base precisa ter. */
export const TODOS_OS_CLIPES: readonly string[] = [...CLIPES_DE_ESTADO, ...CLIPES_DE_HABILIDADE, ...CLIPES_DE_COMBATE, ...CLIPES_DE_EMOTE];

/** Quadros-chave de um clipe de habilidade: preparo, impacto e fim (segundos). */
export function marcosDoClipe(nome: string): { preparo: number; impacto: number; fim: number } {
  const c = CLIPES[nome];
  if (!c) throw new Error(`clipe desconhecido: ${nome}`);
  const at = (e: string) => c.eventos.find((x) => x.nome === e)?.t ?? -1;
  return { preparo: at('preparo'), impacto: at('impacto'), fim: c.duracao };
}

/** Estado de locomoção de um quadro: o clipe que deve tocar quando nada de pontual acontece. */
export function clipeDeLocomocao(e: {
  nadando: boolean;
  noAr: boolean;
  andando: boolean;
  correndo: boolean;
  /** Voo (fase 30): asas batendo (subindo) ou abertas (planando). Sem isso, no ar é o clipe do pulo. */
  voo?: 'bater' | 'planar' | null;
}): 'nadar' | 'voar' | 'planar' | 'noAr' | 'correr' | 'andar' | 'parado' {
  if (e.nadando) return 'nadar';
  if (e.voo === 'bater') return 'voar';
  if (e.voo === 'planar') return 'planar';
  if (e.noAr) return 'noAr';
  if (e.andando) return e.correndo ? 'correr' : 'andar';
  return 'parado';
}
