/**
 * Clipes do Combate 2.0 (fase 32 animada na fase 27): os passos das correntes de golpes (L e P), aparar, guarda,
 * esquiva e esquiva perfeita, atordoado por postura, e as ações dos papéis do bando (atirador, curandeiro,
 * escudeiro, líder).
 * Os tempos dos golpes vêm de `COMBOS` (preparo, ativo, recuperação, em ms): o evento 'impacto' cai no mesmo
 * instante em que a regra solta 'golpeAtivo', então o som e o efeito batem com o dano. O canal da cura usa o
 * tempo de canal do curandeiro (`IA_PAPEL`).
 * Cada golpe segue os princípios de animação: antecipação (recua antes), golpe rápido, continuação (passa um pouco
 * do alvo) e acomodação (volta devagar).
 */
import { suave, curva, type Clip, type Pose } from '../core/clips';
import { COMBOS, JANELAS, POSTURA, type PassoCombo } from './combate2';
import { IA_PAPEL } from './papeis';
import { bracos, espelhar, ev, loop, rot, somar, tempos, umaVez, TAU } from './clipesKit';

/** Nome do clipe de um passo de corrente ('L', 'LL', 'LLP'...). */
export const clipeDoCombo = (corrente: string): string => `combo.${corrente}`;

/** Batidas de um golpe de corrente, em segundos, a partir dos números do combo. */
export function batidasDoCombo(p: PassoCombo): { preparo: number; impacto: number; volta: number; fim: number } {
  const impacto = p.preparo / 1000;
  // O balanço (do fim do recuo até o contato) dura 55% do preparo, até 0,14 s: o resto é antecipação.
  const balanco = Math.min(0.14, impacto * 0.55);
  return { preparo: impacto - balanco, impacto, volta: (p.preparo + p.ativo) / 1000, fim: (p.preparo + p.ativo + p.recuperacao) / 1000 };
}

/** Envelope de entrada e saída (0 no começo e no fim do clipe, 1 no meio). */
const envelope = (t: number, d: number, entra = 0.06, sai = 0.12): number => suave(0, entra, t) * (1 - suave(d - sai, d, t));

/** O braço que não bate fica em guarda (cotovelo dobrado, punho na frente do rosto). */
const guardaE = (k: number): Pose => ({ bracoE: rot(-0.7 * k, 0, -0.15 * k), cotoveloE: rot(-1.5 * k) });

type Coreo = (t: number, b: { preparo: number; golpe: number; passa: number; env: number; d: number; a: number; i: number }) => Pose;

/** Coreografia de cada passo das correntes. */
const COREO: Record<string, Coreo> = {
  // Patada: direto de direita (braço D). Recua o ombro, gira o peito e estica o braço.
  L: (_t, { preparo: P, golpe: G, passa: S, env }) =>
    somar(guardaE(env), {
      bracoD: rot(0.5 * P - 1.6 * G - 0.2 * S, 0, 0.1 * P),
      cotoveloD: rot(-1.3 * P - 0.2 * (1 - G) * env),
      peito: rot(0.15 * G - 0.05 * P, -0.25 * P + 0.3 * G),
      quadril: rot(0, -0.1 * P + 0.15 * G),
      cabeca: rot(-0.08 * P + 0.08 * G + 0.05 * S, 0.1 * P),
      raiz: rot(0, 0, 0.06 * G),
      mandibula: rot(0.15 * G),
      cauda: rot(0.1 * P, 0.25 * P - 0.2 * G, 0),
    }),
  // Patada dupla: o mesmo direto com a outra mão, um pouco mais alto e com meio passo à frente.
  LL: (t, b) => somar(espelhar(COREO.L(t, b)), { raiz: rot(0, 0.02 * b.golpe, 0.04 * b.golpe), bracoE: rot(-0.15 * b.golpe) }),
  // Rodopio: gira para trás no preparo (mola), dá uma volta inteira com os braços abertos e freia.
  LLL: (t, { preparo: P, golpe: G, env, a, i, d }) => {
    const volta = suave(a, i + (d - i) * 0.35, t);
    const giro = volta < 1 ? TAU * volta : 0;
    return {
      giro: rot(0, giro - 0.5 * P, 0),
      bracoE: rot(-0.3 * env, 0, 1.3 * Math.max(G, volta * (1 - volta) * 4) + 0.2 * P),
      cotoveloE: rot(-0.3 * env),
      bracoD: rot(-0.3 * env, 0, -1.3 * Math.max(G, volta * (1 - volta) * 4) - 0.2 * P),
      cotoveloD: rot(-0.3 * env),
      quadrilPos: rot(0, -0.08 * P - 0.04 * G, 0),
      peito: rot(0.15 * P, 0, 0),
      cabeca: rot(0.05 * P, 0, 0),
      cauda: rot(0.3 * G, -0.5 * G, 0),
    };
  },
  // Pancada: os dois braços sobem por cima da cabeça, o corpo se curva para trás, e desce tudo de uma vez.
  P: (_t, { preparo: P, golpe: G, passa: S, env }) => ({
    bracoE: rot(-2.5 * P + 0.3 * G + 0.2 * S, 0, 0.15 * P),
    cotoveloE: rot(-0.7 * P - 0.15 * env),
    bracoD: rot(-2.5 * P + 0.3 * G + 0.2 * S, 0, -0.15 * P),
    cotoveloD: rot(-0.7 * P - 0.15 * env),
    peito: rot(-0.3 * P + 0.5 * G + 0.08 * S),
    quadril: rot(-0.08 * P + 0.15 * G),
    quadrilPos: rot(0, 0.02 * P - 0.1 * G, 0),
    cabeca: rot(-0.25 * P + 0.25 * G, 0, 0),
    mandibula: rot(0.35 * G),
    cauda: rot(0.4 * P - 0.3 * G, 0, 0),
  }),
  // Impulso: agacha, leva os braços para trás e entra de ombro (derruba).
  LP: (_t, { preparo: P, golpe: G, passa: S, env }) => ({
    bracoE: rot(0.7 * P - 0.4 * G, 0, -0.2 * G),
    cotoveloE: rot(-0.6 * env - 0.6 * G),
    bracoD: rot(0.7 * P + 0.3 * G, 0, 0.3 * G),
    cotoveloD: rot(-0.4 * env),
    peito: rot(0.3 * P + 0.45 * G, -0.35 * G, 0.1 * G),
    quadril: rot(0.1 * P, -0.15 * G, 0),
    quadrilPos: rot(0, -0.1 * P - 0.03 * G, 0),
    raiz: rot(0, 0, -0.05 * P + 0.35 * G + 0.04 * S),
    cabeca: rot(-0.25 * P - 0.1 * G, 0.15 * G, 0),
    cauda: rot(0.35 * P, 0, 0),
  }),
  // Quebra-guarda: agacha fundo, braço D vem de baixo (gancho) e o corpo sobe junto num pulinho.
  LLP: (_t, { preparo: P, golpe: G, passa: S, env }) =>
    somar(guardaE(env * (1 - G)), {
      bracoD: rot(0.6 * P - 2.7 * G - 0.2 * S, 0, 0.2 * P),
      cotoveloD: rot(-1.6 * P - 0.3 * G),
      peito: rot(0.35 * P - 0.25 * G, -0.35 * P + 0.3 * G, 0),
      quadril: rot(0, -0.2 * P + 0.2 * G),
      quadrilPos: rot(0, -0.14 * P, 0),
      raiz: rot(0, 0.16 * G, 0.08 * G),
      cabeca: rot(0.1 * P - 0.25 * G, 0, 0),
      mandibula: rot(0.3 * G),
      cauda: rot(-0.2 * P + 0.5 * G, 0, 0),
    }),
  // Esmagar: agacha, salta com os braços para cima e cai batendo os dois no chão no impacto.
  PP: (t, { preparo: P, golpe: G, passa: S, a, i }) => {
    const salto = curva(t, [
      [0, 0],
      [a * 0.45, 0],
      [a * 0.9, 0.36],
      [a, 0.38],
      [i, 0],
    ]);
    const agacha = curva(t, [
      [0, 0],
      [a * 0.4, -0.14],
      [a * 0.55, 0],
      [i, 0],
      [i + 0.04, -0.16],
      [i + 0.3, 0],
    ]);
    return {
      bracoE: rot(-2.6 * P + 0.5 * G + 0.2 * S, 0, 0.3 * P),
      cotoveloE: rot(-0.5 * P),
      bracoD: rot(-2.6 * P + 0.5 * G + 0.2 * S, 0, -0.3 * P),
      cotoveloD: rot(-0.5 * P),
      peito: rot(-0.3 * P + 0.55 * G + 0.1 * S),
      raiz: rot(0, salto, 0.1 * G),
      quadrilPos: rot(0, agacha, 0),
      cabeca: rot(-0.3 * P + 0.3 * G, 0, 0),
      mandibula: rot(0.4 * G),
      cauda: rot(0.5 * P - 0.4 * G, 0, 0),
    };
  },
};

/** Um clipe por passo de corrente, com os tempos do combo. */
function clipeDePasso(p: PassoCombo): Clip {
  const b = batidasDoCombo(p);
  const coreo = COREO[p.corrente] ?? COREO.L;
  const d = b.fim;
  const pesado = p.corrente.endsWith('P');
  return umaVez(
    clipeDoCombo(p.corrente),
    d,
    (t) => {
      const k = tempos(t, b.preparo, b.impacto, d);
      return coreo(t, { ...k, env: envelope(t, d), d, a: b.preparo, i: b.impacto });
    },
    {
      eventos: [ev(b.preparo, 'preparo'), ev(b.impacto, 'impacto'), ev(b.volta, 'volta')],
      fusao: pesado ? 0.12 : 0.08,
      rosto: 'bravo',
    },
  );
}

const COMBO_CLIPES = COMBOS.map(clipeDePasso);

// ---------- Defesa ----------

/** Pose de guarda: antebraços cruzados na frente do rosto, queixo baixo, joelhos um pouco dobrados. */
const GUARDA: Pose = bracos(rot(-1.25, 0, -0.35), rot(-1.6), rot(-1.25, 0, 0.35), rot(-1.6), {
  peito: rot(0.08),
  cabeca: rot(0.15),
  quadrilPos: rot(0, -0.05, 0),
});
const vezes = (p: Pose, k: number): Pose => Object.fromEntries(Object.entries(p).map(([j, v]) => [j, [v[0] * k, v[1] * k, v[2] * k]]));

/** Aparar (o botão): a guarda sobe rápido e fica durante a janela do aparo e da guarda. */
const janelaAparo = (JANELAS.normal.aparar + JANELAS.normal.guarda) / 1000;
const aparar = umaVez('aparar', janelaAparo + 0.1, (t) => vezes(GUARDA, suave(0, 0.08, t) * (1 - suave(janelaAparo, janelaAparo + 0.1, t))), {
  eventos: [ev(0.06, 'guarda')],
  fusao: 0.08,
  rosto: 'bravo',
});

/** Aparo perfeito: da guarda, os braços abrem para fora desviando o golpe (faísca no quadro 'aparo') e voltam. */
const aparoPerfeito = umaVez(
  'aparoPerfeito',
  0.55,
  (t) => {
    const abre = curva(t, [
      [0, 0],
      [0.1, 1],
      [0.2, 0.8],
      [0.55, 0],
    ]);
    const guarda = 1 - suave(0, 0.1, t);
    return somar(vezes(GUARDA, guarda), {
      bracoE: rot(-0.6 * abre, 0, 1.1 * abre),
      cotoveloE: rot(-0.4 * abre),
      bracoD: rot(-0.6 * abre, 0, -1.1 * abre),
      cotoveloD: rot(-0.4 * abre),
      peito: rot(-0.12 * abre),
      cabeca: rot(-0.1 * abre),
      quadrilPos: rot(0, -0.04 * abre, -0.03 * abre),
      cauda: rot(0.4 * abre, 0, 0),
    });
  },
  { eventos: [ev(0.03, 'aparo')], fusao: 0.05, rosto: 'bravo' },
);

/** Guarda: o golpe bateu na guarda (aparo cedo). Os braços seguram e o corpo é empurrado para trás. */
const guarda = umaVez(
  'guarda',
  0.4,
  (t) => {
    const empurra = Math.exp(-t * 9) * Math.sin(Math.min(Math.PI, t * 16) + 0.2);
    const k = 1 - suave(0.25, 0.4, t);
    return somar(vezes(GUARDA, k), {
      peito: rot(-0.2 * empurra),
      cabeca: rot(-0.15 * empurra),
      quadrilPos: rot(0, -0.05 * empurra, -0.08 * empurra),
    });
  },
  { eventos: [ev(0.02, 'impacto')], fusao: 0.05, rosto: 'dor' },
);

/** Esquiva: agacha, salta de lado inclinando o corpo, braços abertos para equilibrar, e pousa. */
const esquiva = umaVez(
  'esquiva',
  0.42,
  (t) => {
    const salto = curva(t, [
      [0, 0],
      [0.05, -0.02],
      [0.18, 0.12],
      [0.32, 0],
      [0.42, 0],
    ]);
    const inclina = curva(t, [
      [0, 0],
      [0.08, 1],
      [0.28, 0.8],
      [0.42, 0],
    ]);
    const pousa = curva(t, [
      [0.3, 0],
      [0.34, -0.08],
      [0.42, 0],
    ]);
    return bracos(rot(-0.4 * inclina, 0, 0.8 * inclina), rot(-0.5 * inclina), rot(-0.4 * inclina, 0, -0.8 * inclina), rot(-0.5 * inclina), {
      raiz: rot(0, Math.max(0, salto), 0),
      quadrilPos: rot(0, Math.min(0, salto) + pousa, 0),
      giro: rot(0, 0, 0.25 * inclina),
      peito: rot(0.2 * inclina, 0, -0.15 * inclina),
      cabeca: rot(0, 0, -0.2 * inclina),
      olhos: rot(-0.3 * inclina, 0, 0),
      cauda: rot(0.3 * inclina, 0.4 * inclina, 0),
    });
  },
  { eventos: [ev(0.03, 'esquiva'), ev(0.34, 'passo')], fusao: 0.08 },
);

/** Esquiva perfeita: abaixa sob o golpe girando meia volta no lugar, olhos no atacante, e sobe pronto para o contra. */
const esquivaPerfeita = umaVez(
  'esquivaPerfeita',
  0.6,
  (t) => {
    const abaixa = curva(t, [
      [0, 0],
      [0.08, 1],
      [0.3, 1],
      [0.5, 0],
    ]);
    const gira = curva(t, [
      [0, 0],
      [0.06, 0],
      [0.36, 1],
      [0.6, 1],
    ]);
    const pousa = curva(t, [
      [0.42, 0],
      [0.47, -0.06],
      [0.6, 0],
    ]);
    // Meia volta no preparo e meia volta de volta: nunca para de costas (a volta inteira é o rodopio).
    const giroY = Math.sin(Math.PI * gira) * 0.9;
    return bracos(rot(-0.6 * abaixa, 0, 0.5 * abaixa), rot(-1.2 * abaixa), rot(-0.6 * abaixa, 0, -0.5 * abaixa), rot(-1.2 * abaixa), {
      giro: rot(0, giroY, 0.2 * abaixa),
      quadrilPos: rot(0, -0.17 * abaixa + pousa, 0),
      peito: rot(0.45 * abaixa, 0, 0),
      cabeca: rot(-0.3 * abaixa, -giroY * 0.6, 0),
      olhos: rot(-giroY * 0.4, 0.15 * abaixa, 0),
      cauda: rot(0.2 * abaixa, -0.6 * giroY, 0),
    });
  },
  { eventos: [ev(0.02, 'esquiva'), ev(0.08, 'lento'), ev(0.47, 'passo')], fusao: 0.1, rosto: 'surpreso' },
);

/** Atordoado (postura quebrada): cabeça roda, olhos giram, braços caídos e joelhos moles. Em loop. */
const atordoado = loop(
  'atordoado',
  1.2,
  (t) => {
    const f = (TAU * t) / 1.2;
    return bracos(rot(0.2, 0, -0.05 + 0.08 * Math.sin(f)), rot(-0.1), rot(0.2, 0, 0.05 + 0.08 * Math.sin(f)), rot(-0.1), {
      cabeca: rot(0.2 + 0.15 * Math.cos(f), 0.1 * Math.sin(f), 0.25 * Math.sin(f)),
      pescoco: rot(0.05, 0, 0.1 * Math.sin(f - 0.6)),
      peito: rot(0.12, 0, 0.1 * Math.sin(f - 1)),
      quadril: rot(0, 0, 0.06 * Math.sin(f - 1.4)),
      quadrilPos: rot(0.03 * Math.sin(f), -0.06 + 0.015 * Math.cos(2 * f), 0),
      mandibula: rot(0.18),
      olhos: rot(0.35 * Math.cos(2 * f), 0.35 * Math.sin(2 * f), 0),
      cauda: rot(-0.25, 0.1 * Math.sin(f), 0),
    });
  },
  { eventos: [ev(0, 'tontura')], fusao: 0.15, rosto: 'desmaio' },
);
/** Quanto tempo o atordoado dura, para quem não recebeu o `ms` do evento. */
export const ATORDOADO_S = POSTURA.quebraMs / 1000;

// ---------- Papéis do bando ----------

/** Atirador: mira com o braço E, leva a pedra para trás com o D e arremessa por cima (solta no 'disparo'). */
const disparo = umaVez(
  'disparo',
  0.8,
  (t) => {
    const { preparo: P, golpe: G, passa: S } = tempos(t, 0.34, 0.42, 0.8);
    const mira = suave(0, 0.15, t) * (1 - suave(0.5, 0.8, t));
    return {
      bracoE: rot(-1.3 * mira, 0, 0.1 * mira),
      cotoveloE: rot(-0.15 * mira),
      bracoD: rot(-2.3 * P - 1.1 * G - 0.2 * S, 0, -0.3 * P),
      cotoveloD: rot(-1.7 * P - 0.1 * G),
      maoD: rot(-0.6 * P + 0.4 * G),
      peito: rot(-0.1 * P + 0.25 * G, -0.4 * P + 0.4 * G, 0),
      quadril: rot(0, -0.15 * P + 0.15 * G),
      cabeca: rot(0.05 * mira, 0.15 * P, 0),
      quadrilPos: rot(0, -0.04 * P, -0.03 * P + 0.03 * G),
    };
  },
  { eventos: [ev(0.2, 'preparo'), ev(0.42, 'disparo')], rosto: 'bravo' },
);

/** Tempo do canal da cura (s), igual ao da IA do curandeiro. */
export const CANAL_CURA_S = IA_PAPEL.curandeiro.canal / 1000;
/** Curandeiro: mãos em concha para a frente, balanço lento durante o canal e abre tudo quando a cura sai. */
const cura = umaVez(
  'cura',
  CANAL_CURA_S + 0.45,
  (t) => {
    const c = CANAL_CURA_S;
    const junta = suave(0, 0.2, t) * (1 - suave(c, c + 0.08, t));
    const abre = suave(c - 0.02, c + 0.1, t) * (1 - suave(c + 0.2, c + 0.45, t));
    const balanca = Math.sin(t * 9) * 0.06 * junta;
    return bracos(
      rot(-1.1 * junta - 2 * abre, 0, -0.35 * junta + 1.3 * abre),
      rot(-0.9 * junta),
      rot(-1.1 * junta - 2 * abre, 0, 0.35 * junta - 1.3 * abre),
      rot(-0.9 * junta),
      {
        peito: rot(0.1 * junta - 0.2 * abre, 0, balanca),
        cabeca: rot(0.25 * junta - 0.3 * abre, 0, -balanca),
        quadrilPos: rot(0, -0.03 * junta, 0),
        cauda: rot(0.5 * abre, balanca * 2, 0),
      },
    );
  },
  { eventos: [ev(0.1, 'preparo'), ev(CANAL_CURA_S, 'cura')], rosto: 'feliz' },
);

/** Escudeiro: pisa firme (passo), agacha de frente com os braços cruzados à frente e a cabeça recolhida. */
const proteger = umaVez(
  'proteger',
  1,
  (t) => {
    const k = suave(0.05, 0.18, t) * (1 - suave(0.75, 1, t));
    const pisa = curva(t, [
      [0, 0],
      [0.1, 0.05],
      [0.16, -0.04],
      [0.3, 0],
    ]);
    return somar(vezes(GUARDA, k), {
      peito: rot(0.15 * k),
      quadrilPos: rot(0, -0.07 * k + pisa, 0),
      cabeca: rot(0.1 * k),
      cauda: rot(-0.3 * k, 0, 0),
    });
  },
  { eventos: [ev(0.16, 'passo'), ev(0.18, 'guarda')], rosto: 'bravo' },
);

/** Líder: empina para trás (antecipação), ruge apontando para a frente com o braço D e sacode a cabeça. */
const ordem = umaVez(
  'ordem',
  1.3,
  (t) => {
    const empina = curva(t, [
      [0, 0],
      [0.4, 1],
      [0.5, 0],
    ]);
    const ruge = curva(t, [
      [0.4, 0],
      [0.5, 1],
      [0.95, 1],
      [1.3, 0],
    ]);
    const sacode = Math.sin(t * 34) * 0.07 * ruge;
    return bracos(
      rot(-1.8 * empina - 0.2 * ruge, 0, 0.6 * empina + 0.3 * ruge),
      rot(-0.5 * empina),
      rot(-1.8 * empina - 1.5 * ruge, 0, -0.6 * empina),
      rot(-0.5 * empina),
      {
        peito: rot(-0.35 * empina + 0.2 * ruge),
        pescoco: rot(-0.15 * empina + 0.05 * ruge),
        cabeca: rot(-0.35 * empina + 0.05 * ruge, sacode, sacode * 0.5),
        mandibula: rot(0.2 * empina + 0.55 * ruge),
        quadrilPos: rot(0, 0.03 * empina - 0.04 * ruge, 0),
        cauda: rot(0.6 * ruge, sacode * 3, 0),
      },
    );
  },
  { eventos: [ev(0.4, 'preparo'), ev(0.5, 'ordem')], rosto: 'bravo' },
);

/** Susto (fuga, moral quebrada): encolhe, braços na frente da cabeça, dá um passo para trás. */
const susto = umaVez(
  'susto',
  0.7,
  (t) => {
    const k = curva(t, [
      [0, 0],
      [0.08, 1],
      [0.45, 0.8],
      [0.7, 0],
    ]);
    return bracos(rot(-1.5 * k, 0, -0.2 * k), rot(-1.7 * k), rot(-1.5 * k, 0, 0.2 * k), rot(-1.7 * k), {
      peito: rot(-0.2 * k),
      cabeca: rot(0.25 * k, 0, 0),
      quadrilPos: rot(0, -0.06 * k, -0.08 * k),
      cauda: rot(-0.5 * k, 0, 0),
      olhos: rot(0, 0.1 * k, 0),
    });
  },
  { eventos: [ev(0.05, 'susto'), ev(0.4, 'passo')], fusao: 0.08, rosto: 'surpreso' },
);

export const CLIPES_COMBATE: readonly Clip[] = [
  ...COMBO_CLIPES,
  aparar,
  aparoPerfeito,
  guarda,
  esquiva,
  esquivaPerfeita,
  atordoado,
  disparo,
  cura,
  proteger,
  ordem,
  susto,
];
export const CLIPES_DE_COMBATE: readonly string[] = CLIPES_COMBATE.map((c) => c.nome);
