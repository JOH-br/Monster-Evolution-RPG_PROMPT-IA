/**
 * Os 6 emotes como clipes (fase 27): acenar, dançar, pular de alegria, cochilar, rugir e girar.
 * Antes eram código solto no `sculptCreature`; agora tocam pelo mesmo mixer dos outros clipes, com fusão na entrada
 * e na saída. As durações são as mesmas do menu de emotes (`EMOTES`), repetidas aqui para a camada de dados não
 * depender da de desenho; um teste confere que batem.
 */
import { curva, suave, type Clip } from '../core/clips';
import { bracos, ev, rot, TAU, umaVez } from './clipesKit';

/** Nome do clipe de um emote. */
export const clipeDoEmote = (id: string): string => `emote.${id}`;

/** Duração de cada emote (s). */
export const DURACAO_EMOTE = { acenar: 2.2, dancar: 3.2, pular: 1.8, dormir: 5, rugir: 1.6, girar: 1.2 } as const;

const env = (t: number, d: number, entra = 0.25, sai = 0.3): number => suave(0, entra, t) * (1 - suave(d - sai, d, t));

/** Acenar: braço E para cima, a mão balança de um lado para o outro, cabeça inclinada e simpática. */
const acenar = umaVez(
  clipeDoEmote('acenar'),
  DURACAO_EMOTE.acenar,
  (t) => {
    const k = env(t, DURACAO_EMOTE.acenar);
    const aceno = Math.sin(t * 12) * 0.6 * k;
    return {
      bracoE: rot(-0.3 * k, 0, 2.5 * k),
      cotoveloE: rot(0, 0, aceno),
      maoE: rot(0, 0, aceno * 0.5),
      bracoD: rot(0, 0, 0.1),
      cotoveloD: rot(-0.25),
      peito: rot(0, 0, -0.08 * k),
      cabeca: rot(0, 0.1 * k, 0.15 * k + Math.sin(t * 6) * 0.03 * k),
      cauda: rot(0.3 * k, Math.sin(t * 8) * 0.35 * k, 0),
    };
  },
  { eventos: [ev(0.3, 'aceno')], rosto: 'feliz' },
);

/** Dançar: quadril balança, braços abrem e fecham no ritmo, pulinhos a cada batida. */
const dancar = umaVez(
  clipeDoEmote('dancar'),
  DURACAO_EMOTE.dancar,
  (t) => {
    const k = env(t, DURACAO_EMOTE.dancar);
    const b = Math.sin(t * 6);
    return bracos(
      rot(-0.3 * k, 0, k * (1.2 + Math.sin(t * 6) * 0.9)),
      rot(-0.6 * k),
      rot(-0.3 * k, 0, -k * (1.2 + Math.sin(t * 6 + Math.PI) * 0.9)),
      rot(-0.6 * k),
      {
        quadril: rot(0, b * 0.3 * k, Math.sin(t * 6 + 1) * 0.12 * k),
        peito: rot(0, -b * 0.15 * k, 0),
        cabeca: rot(0, 0, b * 0.15 * k),
        raiz: rot(0, Math.abs(Math.sin(t * Math.PI * 4)) * 0.06 * k, 0),
        cauda: rot(0.2 * k, b * 0.4 * k, 0),
      },
    );
  },
  { eventos: [0.25, 0.75, 1.25, 1.75, 2.25, 2.75].map((x) => ev(x, 'passo')), rosto: 'feliz' },
);

/** Pular de alegria: três pulos com os braços para cima no alto; os joelhos dobram em cada pouso. */
const PULO_HZ = 2.4;
const pular = umaVez(
  clipeDoEmote('pular'),
  DURACAO_EMOTE.pular,
  (t) => {
    const fim = 1 - suave(1.4, 1.8, t);
    const alto = Math.abs(Math.sin(t * Math.PI * PULO_HZ));
    const k = env(t, DURACAO_EMOTE.pular, 0.15, 0.3);
    const pouso = Math.max(0, 1 - alto * 4) * fim;
    return bracos(rot(-0.3 * alto * k, 0, (0.6 + 1.5 * alto) * k), rot(-0.3 * k), rot(-0.3 * alto * k, 0, -(0.6 + 1.5 * alto) * k), rot(-0.3 * k), {
      raiz: rot(0, alto * 0.3 * fim, 0),
      quadrilPos: rot(0, -0.06 * pouso, 0),
      cabeca: rot(-0.2 * alto * k, 0, 0),
      mandibula: rot(0.3 * k),
      cauda: rot(0.5 * alto * k, 0, 0),
    });
  },
  { eventos: [1, 2, 3].map((n) => ev(n / PULO_HZ, 'passo')), rosto: 'surpreso' },
);

/** Cochilar: corpo cede, cabeça cai para a frente, respiração lenta e funda (ronco na expiração). */
const dormir = umaVez(
  clipeDoEmote('dormir'),
  DURACAO_EMOTE.dormir,
  (t) => {
    const k = env(t, DURACAO_EMOTE.dormir, 0.6, 0.5);
    const ar = Math.sin(t * 1.1 * 2);
    return bracos(rot(0.15 * k, 0, -0.15 * k), rot(-0.35 * k), rot(0.15 * k, 0, 0.15 * k), rot(-0.35 * k), {
      peito: rot(0.15 * k + ar * 0.05 * k),
      pescoco: rot(0.15 * k),
      cabeca: rot(0.35 * k + ar * 0.03 * k, 0, 0.12 * k),
      mandibula: rot((0.06 + Math.max(0, ar) * 0.06) * k),
      quadrilPos: rot(0, -0.06 * k, 0),
      cauda: rot(-0.35 * k, 0, 0),
    });
  },
  { eventos: [ev(1.9, 'ronco'), ev(4.75, 'ronco')], rosto: 'sono' },
);

/** Rugir: encolhe (antecipação), joga o peito para a frente e a cabeça para cima, e ruge sacudindo. */
const rugir = umaVez(
  clipeDoEmote('rugir'),
  DURACAO_EMOTE.rugir,
  (t) => {
    const enc = curva(t, [
      [0, 0],
      [0.2, 1],
      [0.32, 0],
    ]);
    const ruge = curva(t, [
      [0.2, 0],
      [0.35, 1],
      [1.2, 1],
      [1.6, 0],
    ]);
    const sacode = Math.sin(t * 30) * 0.05 * ruge;
    return bracos(
      rot(0.3 * enc - 0.6 * ruge, 0, -0.2 * enc + 0.35 * ruge),
      rot(-0.8 * enc - 0.3 * ruge),
      rot(0.3 * enc - 0.6 * ruge, 0, 0.2 * enc - 0.35 * ruge),
      rot(-0.8 * enc - 0.3 * ruge),
      {
        peito: rot(0.2 * enc + 0.35 * ruge),
        cabeca: rot(0.25 * enc - 0.3 * ruge, sacode, sacode),
        mandibula: rot(0.5 * ruge),
        quadrilPos: rot(0, -0.06 * enc, 0),
        cauda: rot(0.6 * ruge, sacode * 4, 0),
      },
    );
  },
  { eventos: [ev(0.2, 'preparo'), ev(0.35, 'rugido')], rosto: 'bravo' },
);

/** Girar: uma volta inteira no lugar com os braços abertos (o corpo gira pelo canal `giro`). */
const girar = umaVez(
  clipeDoEmote('girar'),
  DURACAO_EMOTE.girar,
  (t) => {
    const v = suave(0.05, 1.1, t);
    const k = env(t, DURACAO_EMOTE.girar, 0.15, 0.2);
    return bracos(rot(-0.2 * k, 0, 1.1 * k), rot(-0.2 * k), rot(-0.2 * k, 0, -1.1 * k), rot(-0.2 * k), {
      giro: rot(0, v < 1 ? TAU * v : 0, 0),
      cabeca: rot(-0.1 * k, 0, 0.1 * k),
      cauda: rot(0.3 * k, 0, 0),
    });
  },
  { eventos: [ev(1.1, 'passo')], rosto: 'feliz' },
);

/** Emote entra e sai devagar (0,3 s de fusão): é um gesto, não uma reação. */
export const CLIPES_EMOTE: readonly Clip[] = [acenar, dancar, pular, dormir, rugir, girar].map((c) => ({ ...c, fusao: c.fusao ?? 0.3 }));
export const CLIPES_DE_EMOTE: readonly string[] = CLIPES_EMOTE.map((c) => c.nome);
