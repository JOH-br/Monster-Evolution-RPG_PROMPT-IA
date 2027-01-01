/**
 * "Nota sintetizada" (fase 29): a linguagem comum entre os módulos puros (que decidem o som)
 * e o tocador Web Audio (que só obedece). Passos, vozes de criatura, balbucio, disparos de
 * ambiente e as notas da música saem todos neste formato.
 */

interface NoteBase {
  /** Segundos depois do início do som. */
  t: number;
  /** Duração (segundos). */
  dur: number;
  /** Ganho de pico. */
  gain: number;
  /** Subida até o pico (segundos); o resto é queda exponencial. */
  attack: number;
  /** Posição estéreo, -1 (esquerda) a 1 (direita). */
  pan?: number;
  /** Sustenta o pico até esta fração da duração antes de cair (0 = cai logo; padrão 0). */
  hold?: number;
}

/** Oscilador com varredura de frequência. */
export interface ToneNote extends NoteBase {
  kind: 'tone';
  wave: OscillatorType;
  freq: number;
  endFreq: number;
  /** Desafinação em cents (coro leve entre duas notas iguais). */
  detune?: number;
  /** Passa-baixas opcional sobre o oscilador (Hz), para timbres abafados. */
  lowpass?: number;
}

/** Ruído filtrado com varredura do filtro. */
export interface NoiseNote extends NoteBase {
  kind: 'noise';
  filter: BiquadFilterType;
  q: number;
  freq: number;
  endFreq: number;
}

/**
 * Voz com formantes: uma fonte rica (dente de serra, quadrada...) com contorno de tom passa por
 * dois passa-banda em paralelo (F1 e F2, que dão a "vogal"); `breath` mistura sopro na mesma
 * forma; `vibrato` oscila o tom.
 */
export interface FormantNote extends NoteBase {
  kind: 'formant';
  wave: OscillatorType;
  f0: number;
  f0End: number;
  f1: number;
  f1End: number;
  f2: number;
  f2End: number;
  q: number;
  /** 0 = só a fonte; 1 = só sopro. */
  breath: number;
  vibrato?: { rate: number; depth: number };
}

export type SynthNote = ToneNote | NoiseNote | FormantNote;

/** Fim do som inteiro (segundos depois do início). */
export const notesLength = (notes: readonly SynthNote[]): number => notes.reduce((m, n) => Math.max(m, n.t + n.dur), 0);

/** Faixas válidas que os testes conferem em todo gerador. */
export const NOTE_LIMITS = {
  freqMin: 20,
  freqMax: 14000,
  gainMax: 0.6,
  durMin: 0.004,
  durMax: 20,
} as const;

/** Confere uma nota contra as faixas; devolve o motivo do problema, ou null se está boa. */
export function noteProblem(n: SynthNote): string | null {
  const { freqMin, freqMax, gainMax, durMin, durMax } = NOTE_LIMITS;
  const inRange = (f: number) => Number.isFinite(f) && f >= freqMin && f <= freqMax;
  if (!(n.dur >= durMin && n.dur <= durMax)) return `duração ${n.dur}`;
  if (!(n.gain > 0 && n.gain <= gainMax)) return `ganho ${n.gain}`;
  if (!(n.attack >= 0 && n.attack < n.dur)) return `ataque ${n.attack}`;
  if (!(n.t >= 0)) return `início ${n.t}`;
  if (n.pan !== undefined && !(n.pan >= -1 && n.pan <= 1)) return `pan ${n.pan}`;
  if (n.kind === 'formant') {
    for (const f of [n.f0, n.f0End, n.f1, n.f1End, n.f2, n.f2End]) if (!inRange(f)) return `frequência ${f}`;
    if (!(n.breath >= 0 && n.breath <= 1)) return `sopro ${n.breath}`;
  } else {
    if (!inRange(n.freq) || !inRange(n.endFreq)) return `frequência ${n.freq}/${n.endFreq}`;
  }
  return null;
}
