import { between, clamp, hashText, rng } from './dsp';
import type { FormantNote, SynthNote } from './synthNotes';

/**
 * Balbucio dos moradores (fase 29, usado pela fase 37): vozes geradas na hora, sem gravação.
 * O texto vira sílabas; cada sílaba é uma vogal (dois formantes) com o ataque da consoante que
 * vem antes dela. O timbre, o tom, a velocidade e o "sotaque" (desenho de tom) vêm do perfil do
 * personagem. Tudo é determinístico: a mesma frase na mesma boca soa sempre igual.
 */

export interface BabbleProfile {
  id: string;
  /** Tom base (Hz). */
  f0: number;
  /** Variação de tom entre sílabas (fração do tom base). */
  faixa: number;
  /** Tamanho do trato: abaixo de 1 = voz grande (formantes baixos), acima = voz pequena. */
  trato: number;
  wave: OscillatorType;
  /** Sílabas por segundo. */
  velocidade: number;
  /** 0 a 1: sopro (voz velha, cansada, fria). */
  sopro: number;
  /** 0 a 1: aspereza (voz rouca). */
  aspereza: number;
  /** Desenho de tom próprio: índice da sílaba -> deslocamento (em múltiplos da faixa). */
  sotaque: number[];
  vibrato?: { rate: number; depth: number };
  volume: number;
}

export const BABBLE_LIMITS = {
  f0: [70, 420],
  velocidade: [6, 14],
  trato: [0.75, 1.35],
  /** Uma fala nunca passa disto (s); o resto do texto fica mudo. */
  maxSegundos: 4,
} as const;

/** Pausas por pontuação (s). */
export const PAUSES = { palavra: 0.035, virgula: 0.12, ponto: 0.26, reticencias: 0.42 } as const;

const p = (
  id: string,
  f0: number,
  faixa: number,
  trato: number,
  wave: OscillatorType,
  velocidade: number,
  sopro: number,
  aspereza: number,
  sotaque: number[],
  vibrato?: { rate: number; depth: number },
): BabbleProfile => ({ id, f0, faixa, trato, wave, velocidade, sopro, aspereza, sotaque, volume: 1, ...(vibrato ? { vibrato } : {}) });

/** Perfis dos 12 personagens atuais (`src/data/npcs.ts`), cada um com timbre próprio. */
export const BABBLE_PROFILES: Record<string, BabbleProfile> = {
  // Velho Tomo: grave, lento e com sopro (idade).
  guia: p('guia', 105, 0.18, 0.85, 'sawtooth', 7.5, 0.28, 0.12, [0, 0.4, -0.2, 0.6, -0.5]),
  // Dona Fivela: aguda, rápida, sobe e desce muito (vendedora animada).
  mercador: p('mercador', 240, 0.36, 1.12, 'triangle', 12.5, 0.05, 0, [0.6, -0.4, 0.9, 0, -0.6, 0.3]),
  // Seu Malho: grave, quadrado e rouco (ferreiro).
  ferreiro: p('ferreiro', 92, 0.12, 0.8, 'square', 8.5, 0.05, 0.42, [0, -0.3, 0.2, -0.5]),
  // Mestra Trigal: firme, ritmo médio.
  trigal: p('trigal', 200, 0.22, 1, 'sawtooth', 9.5, 0.1, 0.02, [0.3, 0, 0.5, -0.3, 0.1]),
  // Nevasco: grave e soprado (frio), quase sem melodia.
  nevasco: p('nevasco', 130, 0.1, 0.9, 'triangle', 8, 0.36, 0.05, [0, 0.2, -0.1, 0.1]),
  // Zaira: clara, ligeira, sotaque que sobe no meio.
  zaira: p('zaira', 215, 0.3, 1.05, 'sawtooth', 11, 0.1, 0.04, [-0.3, 0.5, 0.8, 0.2, -0.4]),
  // Grão, o moleiro: médio-grave, quadrado, bem-humorado.
  moleiro: p('moleiro', 125, 0.26, 0.92, 'square', 10, 0.1, 0.1, [0.5, -0.2, 0.3, -0.6, 0.7]),
  // Tita Colmeia: aguda com zumbido (vibrato rápido de abelha).
  colmeia: p('colmeia', 280, 0.3, 1.2, 'triangle', 11.5, 0.05, 0, [0.2, 0.7, -0.2, 0.4], { rate: 17, depth: 0.03 }),
  // Bruma, o pescador: grave e calmo, com sopro de vento.
  bruma: p('bruma', 115, 0.15, 0.88, 'sawtooth', 8.2, 0.2, 0.08, [0, -0.2, 0.3, 0, -0.4]),
  // Vovó Lã: média-aguda, devagar, com tremor de idade.
  tecela: p('tecela', 190, 0.28, 1.08, 'triangle', 7, 0.3, 0.02, [0.4, 0.1, -0.3, 0.5], { rate: 5.5, depth: 0.025 }),
  // Duna: aguda, rápida, viajada.
  duna: p('duna', 230, 0.26, 1.06, 'sawtooth', 12, 0.08, 0.02, [0.1, 0.6, -0.5, 0.3, 0]),
  // Ferrolho: grave, quadrado, seco.
  ferrolho: p('ferrolho', 100, 0.14, 0.82, 'square', 9, 0.06, 0.3, [-0.2, 0.3, -0.4, 0.1]),
};

/**
 * Perfil de voz de qualquer personagem: os 12 prontos ou um perfil estável gerado do id (para os
 * moradores novos da fase 37). Dois ids diferentes dão vozes diferentes.
 */
export function perfilDeVoz(id: string): BabbleProfile {
  const ready = BABBLE_PROFILES[id];
  if (ready) return ready;
  const r = rng(hashText(`balbucio:${id}`));
  const waves: OscillatorType[] = ['sawtooth', 'triangle', 'square'];
  const grave = r() < 0.5;
  return {
    id,
    f0: grave ? between(r(), 90, 150) : between(r(), 170, 300),
    faixa: between(r(), 0.1, 0.35),
    trato: grave ? between(r(), 0.8, 0.98) : between(r(), 1, 1.25),
    wave: waves[Math.floor(r() * waves.length)],
    velocidade: between(r(), 7.5, 12.5),
    sopro: between(r(), 0.03, 0.3),
    aspereza: r() < 0.3 ? between(r(), 0.1, 0.35) : 0,
    sotaque: Array.from({ length: 4 + Math.floor(r() * 3) }, () => Math.round(between(r(), -0.7, 0.9) * 10) / 10),
    volume: 1,
  };
}

// ---------- Texto -> sílabas ----------

export type Vogal = 'a' | 'é' | 'ê' | 'i' | 'ó' | 'ô' | 'u';
export type Consoante = 'fricativa' | 'chiada' | 'oclusiva' | 'nasal' | 'liquida' | null;

/** Formantes F1 e F2 (Hz) de cada vogal, para trato 1. */
export const VOWEL_FORMANTS: Record<Vogal, [number, number]> = {
  a: [760, 1320],
  é: [600, 1850],
  ê: [440, 2050],
  i: [300, 2300],
  ó: [580, 920],
  ô: [440, 840],
  u: [330, 760],
};

const VOWEL_OF: Record<string, Vogal> = {
  a: 'a',
  á: 'a',
  à: 'a',
  â: 'a',
  ã: 'a',
  e: 'ê',
  é: 'é',
  ê: 'ê',
  i: 'i',
  í: 'i',
  y: 'i',
  o: 'ô',
  ó: 'ó',
  ô: 'ô',
  õ: 'ô',
  u: 'u',
  ú: 'u',
  ü: 'u',
};

const CONSONANT_OF: Record<string, Exclude<Consoante, null>> = {
  s: 'fricativa',
  z: 'fricativa',
  f: 'fricativa',
  v: 'fricativa',
  ç: 'fricativa',
  x: 'chiada',
  j: 'chiada',
  p: 'oclusiva',
  b: 'oclusiva',
  t: 'oclusiva',
  d: 'oclusiva',
  k: 'oclusiva',
  g: 'oclusiva',
  q: 'oclusiva',
  c: 'oclusiva',
  m: 'nasal',
  n: 'nasal',
  // Fase 39: o ñ do espanhol soa como o nh.
  ñ: 'nasal',
  l: 'liquida',
  r: 'liquida',
  w: 'liquida',
};

export interface Syllable {
  /** Texto da sílaba (consoantes + vogais), em minúsculas. */
  texto: string;
  /** Vogal de início e de fim (ditongo: "ai" vai de a para i). */
  vogal: Vogal;
  vogalFim: Vogal;
  consoante: Consoante;
  /** Pausa depois da sílaba (s). */
  pausa: number;
  /** Última sílaba da palavra (leva um pouco mais de tempo). */
  fimDePalavra: boolean;
  /** Fim de frase: '.', '!', '?' ou '…'; null no meio. */
  fimDeFrase: '.' | '!' | '?' | '…' | null;
}

/**
 * Quebra o texto em sílabas faladas (aproximação do português, boa para balbucio). Serve também para o
 * inglês e o espanhol (fase 39): o ñ soa como nh, o y como i, e ¿ ¡ só abrem a frase.
 */
export function syllabify(texto: string): Syllable[] {
  const s = texto.toLowerCase().replace(/\.\.\./g, '…');
  const out: Syllable[] = [];
  let onset = '';
  let vowels = '';
  let body = '';
  const flush = () => {
    if (!vowels) return;
    const vs = [...vowels];
    const last = [...onset].reverse().find((c) => c in CONSONANT_OF || c === 'h');
    let cons: Consoante = null;
    if (last) {
      // "ch" e "lh"/"nh" viram chiada e líquida/nasal; "c" antes de e/i é fricativa.
      if (onset.endsWith('ch')) cons = 'chiada';
      else if (onset.endsWith('lh')) cons = 'liquida';
      else if (onset.endsWith('nh')) cons = 'nasal';
      else if (last === 'c' && (vs[0] === 'e' || vs[0] === 'i' || vs[0] === 'é' || vs[0] === 'ê' || vs[0] === 'í')) cons = 'fricativa';
      else if (last === 'g' && (vs[0] === 'e' || vs[0] === 'i')) cons = 'chiada';
      else cons = CONSONANT_OF[last] ?? null;
    }
    out.push({ texto: body, vogal: VOWEL_OF[vs[0]], vogalFim: VOWEL_OF[vs[vs.length - 1]], consoante: cons, pausa: 0, fimDePalavra: false, fimDeFrase: null });
    onset = '';
    vowels = '';
    body = '';
  };
  const markEnd = (pausa: number, fim: Syllable['fimDeFrase']) => {
    const prev = out[out.length - 1];
    if (!prev) return;
    prev.fimDePalavra = true;
    prev.pausa = Math.max(prev.pausa, pausa);
    if (fim) prev.fimDeFrase = fim;
  };
  for (const ch of s) {
    if (ch in VOWEL_OF) {
      // "qu"/"gu" antes de e/i: o u é mudo, vira parte da consoante.
      if (ch === 'u' && !vowels && /[qg]$/.test(onset)) {
        onset += ch;
        body += ch;
        continue;
      }
      // No máximo duas vogais por sílaba (ditongo); a terceira abre outra.
      if (vowels.length >= 2) flush();
      vowels += ch;
      body += ch;
    } else if (ch in CONSONANT_OF || ch === 'h') {
      // A consoante fecha a sílaba anterior e abre a próxima (aproximação boa para balbucio).
      if (vowels) flush();
      onset += ch;
      body += ch;
    } else if (/[0-9]/.test(ch)) {
      flush();
      out.push({ texto: ch, vogal: 'ê', vogalFim: 'ê', consoante: 'oclusiva', pausa: 0, fimDePalavra: true, fimDeFrase: null });
    } else {
      flush();
      onset = '';
      body = '';
      if (ch === ' ' || ch === '\n' || ch === '-') markEnd(PAUSES.palavra, null);
      else if (ch === ',' || ch === ';' || ch === ':') markEnd(PAUSES.virgula, null);
      else if (ch === '.') markEnd(PAUSES.ponto, '.');
      else if (ch === '!') markEnd(PAUSES.ponto, '!');
      else if (ch === '?') markEnd(PAUSES.ponto, '?');
      else if (ch === '…') markEnd(PAUSES.reticencias, '…');
    }
  }
  flush();
  markEnd(0, null);
  return out;
}

export interface SpokenSyllable {
  texto: string;
  /** Início (s) desde o começo da fala. */
  t: number;
  dur: number;
  /** Tom no começo e no fim da sílaba (Hz). */
  f0: number;
  f0Fim: number;
  /** Abertura da boca de 0 a 1 (para a animação da boca). */
  abertura: number;
}

export interface BabblePlan {
  silabas: SpokenSyllable[];
  notas: SynthNote[];
  duracao: number;
  /** O texto passou do limite e o fim ficou mudo. */
  truncada: boolean;
}

/** Abertura da boca de cada vogal (a aberta, i e u fechadas). */
const MOUTH: Record<Vogal, number> = { a: 1, é: 0.75, ê: 0.55, i: 0.3, ó: 0.8, ô: 0.55, u: 0.35 };

export interface SayOptions {
  /** Limite da fala (s). Padrão 4. */
  maxSegundos?: number;
  volume?: number;
  pan?: number;
}

/**
 * O plano de uma fala: as sílabas com tempo e tom (para a boca) e as notas para tocar.
 * Puro e determinístico (sem sorteio): a mesma frase na mesma boca dá o mesmo plano.
 */
export function babblePlan(profile: BabbleProfile, texto: string, opts: SayOptions = {}): BabblePlan {
  const sylls = syllabify(texto);
  const max = opts.maxSegundos ?? BABBLE_LIMITS.maxSegundos;
  const vol = (opts.volume ?? 1) * profile.volume;
  const pan = clamp(opts.pan ?? 0, -1, 1);
  const base = 1 / clamp(profile.velocidade, BABBLE_LIMITS.velocidade[0], BABBLE_LIMITS.velocidade[1]);
  const silabas: SpokenSyllable[] = [];
  const notas: SynthNote[] = [];
  // Limites de cada frase, para a declinação e o fim de pergunta/exclamação.
  const sentenceEnd: number[] = [];
  let lastEnd = sylls.length - 1;
  for (let i = sylls.length - 1; i >= 0; i--) {
    if (sylls[i].fimDeFrase) lastEnd = i;
    sentenceEnd[i] = lastEnd;
  }
  let sentenceStart = 0;
  let t = 0;
  let truncada = false;
  for (const [i, s] of sylls.entries()) {
    if (i > 0 && sylls[i - 1].fimDeFrase) sentenceStart = i;
    const end = sentenceEnd[i];
    const kind = sylls[end]?.fimDeFrase ?? '.';
    const progress = end > sentenceStart ? (i - sentenceStart) / (end - sentenceStart) : 0;
    const dur = base * (s.vogal !== s.vogalFim ? 1.2 : 0.95) * (s.fimDePalavra ? 1.15 : 1);
    if (t + dur > max) {
      truncada = true;
      break;
    }
    // Tom: sotaque do personagem (escolhido pelo hash da sílaba: a mesma sílaba soa igual),
    // declinação ao longo da frase, pergunta sobe no fim, exclamação mais alta e aguda.
    const h = hashText(`${profile.id}:${s.texto}`);
    const accent = profile.sotaque.length ? profile.sotaque[h % profile.sotaque.length] : 0;
    let f0 = profile.f0 * (1 + profile.faixa * accent) * (1 - 0.08 * progress);
    let f0Fim = f0 * (1 - 0.03);
    let g = 0.16 * vol;
    if (kind === '!') {
      f0 *= 1.08;
      f0Fim *= 1.08;
      g *= 1.25;
    }
    if (kind === '?' && end - i <= 1) {
      const rise = end === i ? 1.35 : 1.15;
      f0Fim = f0 * rise;
    }
    if (s.fimDeFrase === '.' || s.fimDeFrase === '…') f0Fim = f0 * 0.88;
    f0 = clamp(f0, 50, 700);
    f0Fim = clamp(f0Fim, 50, 800);
    const onset = s.consoante === 'oclusiva' ? 0.012 : s.consoante === 'fricativa' || s.consoante === 'chiada' ? 0.035 : s.consoante === 'nasal' ? 0.03 : 0;
    const consonantNote = consonantOf(s.consoante, profile, f0, t, g, pan);
    if (consonantNote) notas.push(consonantNote);
    const [a1, a2] = VOWEL_FORMANTS[s.vogal];
    const [b1, b2] = VOWEL_FORMANTS[s.vogalFim];
    const liq = s.consoante === 'liquida' ? 0.7 : 1;
    const vdur = Math.max(0.03, dur - onset);
    const vowel: FormantNote = {
      kind: 'formant',
      wave: profile.wave,
      f0,
      f0End: f0Fim,
      f1: clamp(a1 * profile.trato * liq, 150, 1400),
      f1End: clamp(b1 * profile.trato, 150, 1400),
      f2: clamp(a2 * profile.trato, 500, 3600),
      f2End: clamp(b2 * profile.trato, 500, 3600),
      q: 6,
      breath: clamp(profile.sopro, 0, 1),
      t: t + onset,
      dur: vdur,
      gain: g,
      attack: Math.min(0.015, vdur * 0.3),
      hold: 0.55,
      pan,
      ...(profile.vibrato ? { vibrato: profile.vibrato } : {}),
    };
    notas.push(vowel);
    if (profile.aspereza > 0.05) {
      notas.push({
        kind: 'noise',
        filter: 'bandpass',
        freq: clamp(a1 * profile.trato, 150, 3000),
        endFreq: clamp(b1 * profile.trato, 150, 3000),
        q: 2,
        t: t + onset,
        dur: vdur,
        gain: clamp(g * profile.aspereza * 0.8, 0.001, 0.5),
        attack: Math.min(0.015, vdur * 0.3),
        hold: 0.5,
        pan,
      });
    }
    silabas.push({ texto: s.texto, t, dur, f0, f0Fim, abertura: MOUTH[s.vogal] });
    t += dur + s.pausa;
  }
  const duracao = silabas.length ? silabas[silabas.length - 1].t + silabas[silabas.length - 1].dur : 0;
  return { silabas, notas, duracao, truncada };
}

/** O ataque da consoante: sopro agudo, chiado, estalo ou zumbido nasal. */
function consonantOf(c: Consoante, profile: BabbleProfile, f0: number, t: number, g: number, pan: number): SynthNote | null {
  switch (c) {
    case 'fricativa':
      return {
        kind: 'noise',
        filter: 'highpass',
        freq: 4200 * profile.trato,
        endFreq: 5200 * profile.trato,
        q: 0.8,
        t,
        dur: 0.04,
        gain: g * 0.35,
        attack: 0.008,
        pan,
      };
    case 'chiada':
      return {
        kind: 'noise',
        filter: 'bandpass',
        freq: 2600 * profile.trato,
        endFreq: 2400 * profile.trato,
        q: 2,
        t,
        dur: 0.04,
        gain: g * 0.4,
        attack: 0.008,
        pan,
      };
    case 'oclusiva':
      return {
        kind: 'noise',
        filter: 'bandpass',
        freq: 1800 * profile.trato,
        endFreq: 1200 * profile.trato,
        q: 1,
        t,
        dur: 0.014,
        gain: g * 0.6,
        attack: 0.001,
        pan,
      };
    case 'nasal':
      return { kind: 'tone', wave: 'sine', freq: f0, endFreq: f0, t, dur: 0.035, gain: g * 0.5, attack: 0.006, pan, lowpass: 600 };
    default:
      return null;
  }
}
