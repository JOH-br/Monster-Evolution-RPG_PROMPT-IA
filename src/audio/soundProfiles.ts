import type { ElementId } from '../data/elements';
import type { SpellKind } from '../data/spells';

/**
 * Tabelas de som (fase 29). Dados puros, sem Web Audio, para o teste rodar no Node.
 * Cada ação sonora tem 3 camadas, na ordem transitório (o ataque do som), corpo (o tom
 * principal) e cauda (o que fica no ar). O `audioEngine` transforma cada voz em osciladores
 * ou em ruído filtrado. Nada aqui é amostra: tudo é sintetizado em código.
 */

export type SoundRole = 'transitorio' | 'corpo' | 'cauda';
export const SOUND_ROLES: readonly SoundRole[] = ['transitorio', 'corpo', 'cauda'];

interface VoiceBase {
  /** Segundos depois do início da ação. */
  delay: number;
  /** Duração total da voz (segundos). */
  dur: number;
  /** Ganho de pico. */
  gain: number;
  /** Subida do ganho até o pico (segundos), para não estalar. */
  attack: number;
  /** Frequência (Hz) no início; em ruído, é a frequência do filtro. */
  freq: number;
  /** Frequência no fim da voz (varredura exponencial). */
  endFreq: number;
}

export interface ToneVoice extends VoiceBase {
  kind: 'tone';
  wave: OscillatorType;
}

export interface NoiseVoice extends VoiceBase {
  kind: 'noise';
  filter: BiquadFilterType;
  q: number;
}

export type SoundVoice = ToneVoice | NoiseVoice;

export interface SoundLayer {
  role: SoundRole;
  voices: SoundVoice[];
}

export interface SoundProfile {
  /** Identificador estável (ex.: `elemento:fogo`). */
  id: string;
  layers: SoundLayer[];
  /** Segundos em que a música cai (ducking) enquanto o som toca. Só golpes pesados. */
  duck?: number;
}

/** Limites que o teste confere. O engine também os respeita. */
export const SOUND_BUDGET = {
  camadas: 3,
  vozesPorCamada: 4,
  vozesPorPerfil: 10,
  /** Efeitos tocando ao mesmo tempo; um efeito novo acima disso é descartado. */
  efeitosSimultaneos: 24,
} as const;

/** Três variações de tom, de -5% a +5%, escolhidas ao acaso a cada toque. */
export const PITCH_VARIANTS: readonly number[] = [0.95, 1, 1.05];

/** Escolhe a variação de tom a partir de um número entre 0 e 1 (Math.random). */
export function pickPitch(rand: number): number {
  const i = Math.min(PITCH_VARIANTS.length - 1, Math.max(0, Math.floor(rand * PITCH_VARIANTS.length)));
  return PITCH_VARIANTS[i];
}

/** Um efeito novo só começa se ainda houver espaço entre os simultâneos. */
export const canStartEffect = (active: number): boolean => active < SOUND_BUDGET.efeitosSimultaneos;

interface VoiceOpts {
  delay?: number;
  endFreq?: number;
  attack?: number;
  q?: number;
}

const tom = (wave: OscillatorType, freq: number, dur: number, gain: number, o: VoiceOpts = {}): SoundVoice => ({
  kind: 'tone',
  wave,
  freq,
  endFreq: o.endFreq ?? freq,
  delay: o.delay ?? 0,
  dur,
  gain,
  attack: o.attack ?? 0.004,
});

const ruido = (filter: BiquadFilterType, freq: number, dur: number, gain: number, o: VoiceOpts = {}): SoundVoice => ({
  kind: 'noise',
  filter,
  freq,
  endFreq: o.endFreq ?? freq,
  delay: o.delay ?? 0,
  dur,
  gain,
  attack: o.attack ?? 0.003,
  q: o.q ?? 1,
});

const perfil = (id: string, transitorio: SoundVoice[], corpo: SoundVoice[], cauda: SoundVoice[], duck?: number): SoundProfile => ({
  id,
  layers: [
    { role: 'transitorio', voices: transitorio },
    { role: 'corpo', voices: corpo },
    { role: 'cauda', voices: cauda },
  ],
  ...(duck !== undefined ? { duck } : {}),
});

// ---------- Elementos: o timbre de cada magia elemental ----------

/** Usado por toda habilidade com elemento (magias e ramos com elemento). */
export const ELEMENT_SOUNDS: Record<ElementId, SoundProfile> = {
  // Fogo: estalo de brasa, corpo de serpente grave que desce e um rugido curto.
  fogo: perfil(
    'elemento:fogo',
    [ruido('bandpass', 2800, 0.03, 0.25, { q: 2 })],
    [tom('sawtooth', 190, 0.25, 0.12, { endFreq: 90 })],
    [ruido('lowpass', 900, 0.35, 0.18, { endFreq: 400, delay: 0.04 })],
  ),
  // Água: gota que sobe, duas bolhas em sequência e um chiado molhado.
  agua: perfil(
    'elemento:agua',
    [tom('sine', 900, 0.04, 0.12, { endFreq: 1200 })],
    [tom('sine', 380, 0.22, 0.16, { endFreq: 620, delay: 0.02 }), tom('sine', 520, 0.16, 0.1, { endFreq: 300, delay: 0.12 })],
    [ruido('bandpass', 1400, 0.3, 0.08, { q: 1.5 })],
  ),
  // Vento: estalo de ar, assobio que varre para cima e um rastro que some.
  vento: perfil(
    'elemento:vento',
    [ruido('highpass', 4000, 0.04, 0.18)],
    [ruido('bandpass', 800, 0.3, 0.22, { endFreq: 2600, q: 1.2 })],
    [ruido('bandpass', 2600, 0.35, 0.1, { endFreq: 600, delay: 0.15, q: 1.2 })],
  ),
  // Terra: baque seco, trovão grave que desce e um ronco de pedra. Pede ducking.
  terra: perfil(
    'elemento:terra',
    [ruido('lowpass', 300, 0.05, 0.35)],
    [tom('sine', 70, 0.45, 0.4, { endFreq: 40 })],
    [ruido('lowpass', 500, 0.6, 0.2, { endFreq: 200 })],
    0.6,
  ),
  // Luz: tique brilhante, sino de duas notas e um brilho agudo que some.
  luz: perfil(
    'elemento:luz',
    [tom('triangle', 2400, 0.03, 0.1)],
    [tom('triangle', 880, 0.3, 0.14, { endFreq: 1320 }), tom('triangle', 1320, 0.25, 0.08, { delay: 0.06 })],
    [ruido('highpass', 6000, 0.4, 0.06)],
  ),
  // Sombra: sopro escuro, queda grave em dente de serra e um eco oco.
  sombra: perfil(
    'elemento:sombra',
    [ruido('lowpass', 1200, 0.04, 0.2)],
    [tom('sawtooth', 160, 0.35, 0.12, { endFreq: 55 })],
    [ruido('bandpass', 350, 0.3, 0.12, { endFreq: 150, q: 2 })],
  ),
};

// ---------- Tipos de ataque: o formato de cada `SpellKind` ----------

/** Usado por habilidades sem elemento (os ramos do corpo). */
export const ATTACK_SOUNDS: Record<SpellKind, SoundProfile> = {
  // Disparo: clique de lançamento, assobio que sobe e rastro de ar.
  projetil: perfil(
    'ataque:projetil',
    [ruido('highpass', 3000, 0.02, 0.15)],
    [tom('triangle', 520, 0.18, 0.14, { endFreq: 980 })],
    [ruido('bandpass', 2000, 0.2, 0.08, { delay: 0.05 })],
  ),
  // Área: impacto no chão, baque que cai e pó que se espalha. Pede ducking.
  area: perfil(
    'ataque:area',
    [ruido('lowpass', 400, 0.05, 0.3)],
    [tom('sine', 110, 0.4, 0.3, { endFreq: 60 })],
    [ruido('bandpass', 600, 0.5, 0.14, { endFreq: 250, delay: 0.04 })],
    0.5,
  ),
  // Cura: arpejo que sobe em dois tons, com um brilho de fundo. Também é o som de curar.
  cura: perfil(
    'ataque:cura',
    [tom('triangle', 1200, 0.02, 0.08)],
    [tom('triangle', 523, 0.35, 0.12, { endFreq: 1046 }), tom('triangle', 659, 0.3, 0.08, { delay: 0.08 })],
    [ruido('highpass', 5000, 0.4, 0.04)],
  ),
  // Dreno: mordida úmida, sucção que desce e a vida voltando em tom que sobe.
  dreno: perfil(
    'ataque:dreno',
    [ruido('lowpass', 900, 0.04, 0.2)],
    [tom('sawtooth', 420, 0.28, 0.1, { endFreq: 140 })],
    [tom('sine', 300, 0.2, 0.07, { endFreq: 600, delay: 0.1 })],
  ),
  // Golpe corpo a corpo: estalo do impacto, pancada grave quadrada e o assobio do corte.
  golpe: perfil(
    'ataque:golpe',
    [ruido('bandpass', 1800, 0.03, 0.35, { q: 2 })],
    [tom('square', 160, 0.12, 0.1, { endFreq: 70 })],
    [ruido('bandpass', 900, 0.12, 0.12)],
  ),
  // Investida: arranque com ar, corpo em dente de serra que sobe e vento que acelera.
  investida: perfil(
    'ataque:investida',
    [ruido('highpass', 1500, 0.05, 0.2)],
    [tom('sawtooth', 90, 0.3, 0.1, { endFreq: 180 })],
    [ruido('bandpass', 700, 0.3, 0.14, { endFreq: 2200, q: 1.2 })],
  ),
  // Buff: brilho que sobe, quinta por cima e um eco agudo.
  buff: perfil(
    'ataque:buff',
    [tom('triangle', 660, 0.04, 0.1)],
    [tom('triangle', 440, 0.3, 0.12, { endFreq: 880 }), tom('triangle', 660, 0.4, 0.08, { delay: 0.1 })],
    [tom('sine', 1320, 0.45, 0.05, { delay: 0.2 })],
  ),
};

// ---------- Sons de ação (fora das habilidades) ----------

export const SOUND: Record<'acerto' | 'critico' | 'passo' | 'asas' | 'clique' | 'evolucao', SoundProfile> = {
  // Acerto num selvagem: estalo, pancada quadrada curta e um chiado.
  acerto: perfil(
    'acerto',
    [ruido('bandpass', 1200, 0.03, 0.3, { q: 2 })],
    [tom('square', 200, 0.1, 0.08, { endFreq: 90 })],
    [ruido('lowpass', 700, 0.12, 0.1)],
  ),
  // Acerto crítico: estalo mais agudo, pancada maior e um "ping" por cima.
  critico: perfil(
    'critico',
    [ruido('bandpass', 2200, 0.03, 0.4, { q: 2 })],
    [tom('square', 260, 0.12, 0.1, { endFreq: 110 }), tom('triangle', 1320, 0.12, 0.06, { delay: 0.02 })],
    [ruido('highpass', 4000, 0.18, 0.1)],
  ),
  // Passo: calcanhar seco, baque grave curto e um grão de terra.
  passo: perfil(
    'passo',
    [ruido('lowpass', 1600, 0.015, 0.25)],
    [tom('sine', 110, 0.08, 0.18, { endFreq: 60 })],
    [ruido('lowpass', 500, 0.1, 0.08, { delay: 0.01 })],
  ),
  // Bater de asas: dois golpes de ar com um vento de fundo.
  asas: perfil(
    'asas',
    [ruido('highpass', 2000, 0.04, 0.18)],
    [ruido('bandpass', 1000, 0.12, 0.16, { endFreq: 500, q: 1.2 }), ruido('bandpass', 1000, 0.12, 0.12, { endFreq: 500, delay: 0.16, q: 1.2 })],
    [ruido('lowpass', 300, 0.3, 0.05, { delay: 0.1 })],
  ),
  // Clique de interface: tique, gota curta de triângulo que desce e um brilho.
  clique: perfil('clique', [ruido('highpass', 3000, 0.01, 0.15)], [tom('triangle', 720, 0.07, 0.16, { endFreq: 540 })], [tom('sine', 1440, 0.03, 0.03)]),
  // Evolução: faísca, arpejo que sobe em quatro notas e um brilho longo.
  evolucao: perfil(
    'evolucao',
    [tom('triangle', 1568, 0.05, 0.08), ruido('highpass', 6000, 0.08, 0.08)],
    [
      tom('triangle', 523, 0.3, 0.12),
      tom('triangle', 659, 0.3, 0.12, { delay: 0.12 }),
      tom('triangle', 784, 0.3, 0.12, { delay: 0.24 }),
      tom('triangle', 1047, 0.6, 0.14, { delay: 0.36 }),
    ],
    [tom('sine', 2093, 1, 0.05, { endFreq: 2637, delay: 0.4 }), ruido('highpass', 7000, 0.8, 0.04, { delay: 0.4 })],
  ),
};

/**
 * Perfil de uma habilidade: o timbre do elemento quando ela tem um, senão o formato do tipo de ataque.
 * Toda habilidade de `src/data/spells.ts` cai em um dos dois casos.
 */
export function soundForSkill(spell: { element: ElementId | null; kind: SpellKind }): SoundProfile {
  return spell.element ? ELEMENT_SOUNDS[spell.element] : ATTACK_SOUNDS[spell.kind];
}

// ---------- Combate 2.0 (fase 32): golpes, defesa e avisos ----------

/** Sons dos eventos do Combate 2.0 (`src/systems/eventosCombate.ts`). Ligados pelo sistema de áudio do jogo. */
export type Combate2Som =
  | 'golpeLeve'
  | 'golpePesado'
  | 'aparoPerfeito'
  | 'guarda'
  | 'aparoNoVazio'
  | 'esquivaPerfeita'
  | 'contraGolpe'
  | 'posturaQuebrada'
  | 'avisoAparavel'
  | 'avisoEsquivavel'
  | 'avisoArea'
  | 'reacao';

export const COMBATE2_SOUND: Record<Combate2Som, SoundProfile> = {
  // Golpe leve do combo: ar cortado curto e um estalo de couro.
  golpeLeve: perfil(
    'combate2:golpeLeve',
    [ruido('highpass', 2600, 0.03, 0.16)],
    [ruido('bandpass', 1300, 0.11, 0.14, { endFreq: 600, q: 1.4 })],
    [ruido('lowpass', 600, 0.08, 0.05, { delay: 0.04 })],
  ),
  // Golpe pesado: arranque grave, corpo longo que desce e a música abaixa um instante.
  golpePesado: perfil(
    'combate2:golpePesado',
    [ruido('bandpass', 900, 0.05, 0.22, { q: 1.2 })],
    [tom('sawtooth', 120, 0.22, 0.1, { endFreq: 55 }), ruido('bandpass', 700, 0.24, 0.16, { endFreq: 250, q: 1.1 })],
    [ruido('lowpass', 300, 0.25, 0.08, { delay: 0.08 })],
    0.35,
  ),
  // Aparo perfeito: batida metálica com dois parciais fora da série (sino) e brilho que fica no ar.
  aparoPerfeito: perfil(
    'combate2:aparoPerfeito',
    [ruido('highpass', 5000, 0.02, 0.32), tom('square', 1860, 0.03, 0.08)],
    [tom('triangle', 1245, 0.45, 0.14, { endFreq: 1230 }), tom('sine', 2960, 0.35, 0.07)],
    [tom('sine', 622, 0.7, 0.06, { delay: 0.03 }), ruido('highpass', 7000, 0.4, 0.03, { delay: 0.05 })],
    0.4,
  ),
  // Guarda (aparo comum): pancada surda no escudo.
  guarda: perfil(
    'combate2:guarda',
    [ruido('bandpass', 1500, 0.02, 0.22, { q: 1.5 })],
    [tom('square', 180, 0.09, 0.1, { endFreq: 120 })],
    [ruido('lowpass', 450, 0.12, 0.07)],
  ),
  // Aparar no vazio: um sopro curto e fraco (sem impacto).
  aparoNoVazio: perfil(
    'combate2:aparoNoVazio',
    [ruido('highpass', 3000, 0.02, 0.06)],
    [ruido('bandpass', 900, 0.12, 0.08, { endFreq: 500 })],
    [ruido('lowpass', 400, 0.08, 0.03)],
  ),
  // Esquiva perfeita: rasante de ar que sobe e um brilho em quinta (o tempo desacelera).
  esquivaPerfeita: perfil(
    'combate2:esquivaPerfeita',
    [ruido('highpass', 2200, 0.05, 0.14, { endFreq: 5000 })],
    [ruido('bandpass', 600, 0.3, 0.16, { endFreq: 2400, q: 1.6 }), tom('sine', 880, 0.35, 0.06, { endFreq: 1320 })],
    [tom('sine', 1760, 0.5, 0.04, { delay: 0.12 })],
  ),
  // Contra-golpe pronto: carga que sobe em dente de serra.
  contraGolpe: perfil(
    'combate2:contraGolpe',
    [tom('triangle', 440, 0.03, 0.06)],
    [tom('sawtooth', 220, 0.28, 0.07, { endFreq: 660 })],
    [tom('triangle', 990, 0.25, 0.05, { delay: 0.2 })],
  ),
  // Postura quebrada: estalo seco e um corpo que racha.
  posturaQuebrada: perfil(
    'combate2:posturaQuebrada',
    [ruido('bandpass', 2600, 0.03, 0.34, { q: 3 })],
    [tom('square', 240, 0.16, 0.1, { endFreq: 80 }), ruido('bandpass', 1200, 0.18, 0.14, { endFreq: 400, q: 2 })],
    [ruido('lowpass', 500, 0.3, 0.08, { delay: 0.05 })],
    0.3,
  ),
  // Avisos de golpe inimigo: o som diz a defesa certa. Aparável = "ping" agudo claro.
  avisoAparavel: perfil(
    'combate2:avisoAparavel',
    [tom('sine', 1568, 0.04, 0.1)],
    [tom('triangle', 1568, 0.22, 0.09, { delay: 0.05 })],
    [tom('sine', 2349, 0.18, 0.03, { delay: 0.06 })],
  ),
  // Esquivável = varredura que sobe (saia da frente).
  avisoEsquivavel: perfil(
    'combate2:avisoEsquivavel',
    [ruido('highpass', 1800, 0.04, 0.08)],
    [tom('triangle', 392, 0.3, 0.09, { endFreq: 1175 })],
    [ruido('bandpass', 1500, 0.2, 0.05, { endFreq: 3000, delay: 0.15 })],
  ),
  // Área = ronco grave que cresce (saia do círculo).
  avisoArea: perfil(
    'combate2:avisoArea',
    [ruido('lowpass', 250, 0.08, 0.14, { attack: 0.04 })],
    [tom('sawtooth', 65, 0.45, 0.1, { endFreq: 82, attack: 0.1 })],
    [ruido('lowpass', 180, 0.4, 0.08, { delay: 0.2 })],
  ),
  // Reação entre elementos: estouro que junta os dois timbres (o jogo toca também o de cada elemento).
  reacao: perfil(
    'combate2:reacao',
    [ruido('bandpass', 1800, 0.04, 0.28, { q: 1.2 })],
    [tom('triangle', 330, 0.3, 0.1, { endFreq: 990 }), tom('triangle', 495, 0.3, 0.07, { endFreq: 1485, delay: 0.03 })],
    [ruido('highpass', 5000, 0.5, 0.05, { delay: 0.1 })],
    0.3,
  ),
};
