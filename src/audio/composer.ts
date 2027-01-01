import { MUSIC_THEMES, bossBpm, bossTonic, type MusicLayer, type MusicTheme, type MusicThemeId } from '../data/musicThemes';
import { hashText, midiToHz, rng } from './dsp';
import type { SynthNote, ToneNote } from './synthNotes';

/**
 * Compositor (fase 29): as notas de cada camada, passo a passo (semicolcheias), a partir do tema.
 * Puro e determinístico pela semente: o motor Web Audio só agenda o que sai daqui. As camadas
 * compartilham o mesmo relógio (passo global), então entram e saem sempre no tempo.
 */

export const STEPS_PER_BAR = 16;

/** O tema em uso, com a tônica e o andamento já resolvidos (o chefe muda os dois). */
export interface ThemeRuntime {
  theme: MusicTheme;
  tonica: number;
  bpm: number;
}

export function runtimeFor(id: MusicThemeId, boss?: { raiz: number; fase: number } | null): ThemeRuntime {
  const theme = MUSIC_THEMES[id];
  if (id === 'chefe' && boss) return { theme, tonica: bossTonic(boss.raiz), bpm: bossBpm(boss.fase) };
  return { theme, tonica: theme.tonica, bpm: theme.bpm };
}

export const stepSeconds = (bpm: number): number => 60 / bpm / 4;
export const barSeconds = (bpm: number): number => stepSeconds(bpm) * STEPS_PER_BAR;

/** MIDI de um grau do modo (graus acima de 6 sobem de oitava; negativos descem). */
export function degreeMidi(rt: ThemeRuntime, degree: number, octave = 0): number {
  const n = rt.theme.modo.length;
  const oct = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return rt.tonica + 12 * (oct + octave) + rt.theme.modo[idx];
}

/** Grau da fundamental do acorde do compasso. */
export const chordDegreeAt = (rt: ThemeRuntime, bar: number): number =>
  rt.theme.acordes[Math.floor(bar / rt.theme.compassosPorAcorde) % rt.theme.acordes.length];

/** Tríade do compasso (MIDI), formada no próprio modo. */
export function chordAt(rt: ThemeRuntime, bar: number, octave = 0): number[] {
  const d = chordDegreeAt(rt, bar);
  return [d, d + 2, d + 4].map((x) => degreeMidi(rt, x, octave));
}

/** Todas as notas MIDI que pertencem à escala do tema (para o teste). */
export function inScale(rt: ThemeRuntime, midi: number): boolean {
  const pc = (((midi - rt.tonica) % 12) + 12) % 12;
  return rt.theme.modo.includes(pc);
}

const tone = (wave: OscillatorType, midi: number, dur: number, gain: number, o: Partial<ToneNote> = {}): ToneNote => ({
  kind: 'tone',
  wave,
  freq: midiToHz(midi),
  endFreq: midiToHz(midi),
  t: 0,
  dur,
  gain,
  attack: Math.min(0.01, dur * 0.3),
  ...o,
});

// ---------- Melodia gerada ----------

export interface MelodyNote {
  step: number;
  /** Grau do modo (0 = tônica da oitava da melodia). */
  degree: number;
  len: number;
}

/** Ritmos possíveis de um compasso (passo inicial e duração em passos). Originais, simples. */
const RHYTHMS: Array<Array<[number, number]>> = [
  [
    [0, 4],
    [4, 2],
    [6, 2],
    [8, 6],
    [14, 2],
  ],
  [
    [0, 6],
    [6, 2],
    [8, 4],
    [12, 4],
  ],
  [
    [0, 2],
    [2, 2],
    [4, 4],
    [8, 2],
    [10, 6],
  ],
  [
    [0, 8],
    [8, 4],
    [12, 4],
  ],
  [
    [2, 2],
    [4, 4],
    [8, 2],
    [10, 2],
    [12, 4],
  ],
  [
    [0, 4],
    [4, 4],
    [8, 8],
  ],
];

function motif(rt: ThemeRuntime, seed: number, key: string, startDegree: number): MelodyNote[] {
  const r = rng(hashText(`${rt.theme.id}:${seed}:${key}`));
  const rhythm = RHYTHMS[Math.floor(r() * RHYTHMS.length)];
  // O desenho é relativo à nota de partida: transpor o motivo para outro acorde mantém a forma.
  let rel = 0;
  const out: MelodyNote[] = [];
  for (const [i, [step, len]] of rhythm.entries()) {
    if (i > 0 && r() > rt.theme.densidade + 0.25) continue;
    out.push({ step, degree: startDegree + rel, len });
    // Passeio: passos pequenos são mais comuns que saltos; o desenho fica entre -4 e +6 graus.
    const moves = [-2, -1, -1, 1, 1, 2, 0, 3, -3];
    rel = Math.max(-4, Math.min(6, rel + moves[Math.floor(r() * moves.length)]));
  }
  return out;
}

/**
 * Melodia do compasso: frases de 4 compassos no formato A, A', B, A'' (com o motivo trocando a
 * cada 8 compassos). A frase começa na fundamental do acorde e a última nota de A'' volta para ela.
 */
export function melodyForBar(rt: ThemeRuntime, bar: number, seed: number): MelodyNote[] {
  const section = bar % 4;
  const family = Math.floor(bar / 8);
  const chord = chordDegreeAt(rt, bar);
  if (section === 2) return motif(rt, seed, `B${family}:${bar % 8}`, chord + 2);
  const a = motif(rt, seed, `A${family}`, chord);
  if (section === 1) return a.map((n, i) => (i === a.length - 1 ? { ...n, degree: n.degree + 1 } : n));
  if (section === 3) return a.map((n, i) => (i === a.length - 1 ? { ...n, degree: chord } : n));
  return a;
}

// ---------- Notas de cada camada por passo ----------

/**
 * Notas de uma camada num passo global (semicolcheia). `t` de cada nota é relativo ao começo
 * do passo. Camadas sem nota no passo devolvem lista vazia.
 */
export function notesForStep(rt: ThemeRuntime, layer: MusicLayer, step: number, seed = 1): SynthNote[] {
  const bar = Math.floor(step / STEPS_PER_BAR);
  const s = step % STEPS_PER_BAR;
  const sp = stepSeconds(rt.bpm);
  const th = rt.theme;
  switch (layer) {
    case 'base': {
      // Pad: tríade + fundamental grave na troca de acorde, ataque lento, duas vozes levemente desafinadas.
      if (s !== 0 || bar % th.compassosPorAcorde !== 0) return [];
      const dur = barSeconds(rt.bpm) * th.compassosPorAcorde + 0.4;
      const chord = chordAt(rt, bar, 0);
      const notes = [chord[0] - 12, ...chord];
      return notes.flatMap((m, i) =>
        [-6, 6].map((det) =>
          tone(th.timbres.pad, m, dur, i === 0 ? 0.03 : 0.02, { attack: Math.min(1.2, dur * 0.3), hold: 0.6, detune: det, lowpass: th.brilho }),
        ),
      );
    }
    case 'baixo': {
      const hits = th.id === 'brasa' || th.id === 'aldeia' ? [0, 6, 8] : [0, 8];
      if (!hits.includes(s)) return [];
      // Fundamental; no passo 6, a quinta do acorde (a do próprio modo).
      const [root, , fifth] = chordAt(rt, bar, -2);
      return [tone(th.timbres.baixo, s === 6 ? fifth : root, sp * (s === 6 ? 2 : 6), 0.08, { lowpass: 480, hold: 0.3 })];
    }
    case 'melodia': {
      const m = melodyForBar(rt, bar, seed).find((n) => n.step === s);
      if (!m) return [];
      const midi = degreeMidi(rt, m.degree, 1);
      return [tone(th.timbres.melodia, midi, sp * m.len * 0.95, 0.05, { attack: 0.02, hold: 0.5, lowpass: th.brilho * 1.2 })];
    }
    case 'noite': {
      // Sininho: nota da pentatônica do modo, com parcial inarmônico (timbre de sino), raro e lento.
      if (s !== 0 && s !== 10) return [];
      const r = rng(hashText(`${th.id}:noite:${seed}:${bar}:${s}`));
      if (r() > 0.6) return [];
      const penta = [0, 1, 2, 4, 5];
      const midi = degreeMidi(rt, penta[Math.floor(r() * penta.length)], 2);
      const f = midiToHz(midi);
      return [
        { ...tone('sine', midi, 1.8, 0.03), attack: 0.004 },
        { kind: 'tone', wave: 'sine', freq: f * 2.76, endFreq: f * 2.76, t: 0, dur: 0.6, gain: 0.008, attack: 0.002 },
      ];
    }
    case 'pulso': {
      if (s % 2 !== 0) return [];
      const chord = chordAt(rt, bar, 0);
      const arp = [0, 1, 2, 1, 0, 2, 1, 2];
      const midi = chord[arp[(s / 2) % arp.length]] + 12;
      return [tone(th.timbres.pulso, midi, sp * 1.6, 0.03, { attack: 0.004, lowpass: th.brilho })];
    }
    case 'tensao': {
      const out: SynthNote[] = [];
      if (s % 2 === 0) {
        // Ostinato grave: fundamental, segunda menor e quinta (inquieto, mas na escala quando dá).
        const root = chordAt(rt, bar, -1)[0];
        const pattern = [0, 0, 7, 0, 1, 0, 7, 0];
        const off = pattern[(s / 2) % pattern.length];
        const midi = off === 1 && !inScale(rt, root + 1) ? root : root + off;
        out.push(tone('sawtooth', midi, sp * 1.5, 0.035, { lowpass: 700, attack: 0.005 }));
      }
      if (s === 0 || s === 8) out.push({ kind: 'tone', wave: 'sine', freq: 85, endFreq: 45, t: 0, dur: 0.28, gain: 0.2, attack: 0.003 });
      if (s === 4 || s === 12) out.push({ kind: 'noise', filter: 'bandpass', freq: 900, endFreq: 700, q: 1.5, t: 0, dur: 0.06, gain: 0.05, attack: 0.002 });
      return out;
    }
    case 'combate': {
      const out: SynthNote[] = [];
      if (s % 4 === 0) out.push({ kind: 'tone', wave: 'sine', freq: 120, endFreq: 42, t: 0, dur: 0.2, gain: 0.3, attack: 0.002 });
      if (s === 4 || s === 12) out.push({ kind: 'noise', filter: 'bandpass', freq: 1800, endFreq: 1400, q: 0.8, t: 0, dur: 0.13, gain: 0.14, attack: 0.002 });
      if (s % 2 === 1) out.push({ kind: 'noise', filter: 'highpass', freq: 7000, endFreq: 7000, q: 0.7, t: 0, dur: 0.03, gain: 0.04, attack: 0.001 });
      const chord = chordAt(rt, bar, 1);
      const arp = [0, 1, 2, 1];
      out.push(tone('square', chord[arp[s % arp.length]], sp * 0.9, 0.018, { attack: 0.003, lowpass: 2400 }));
      return out;
    }
    case 'chefe': {
      // Tema do chefe: baixo marcado na tônica do chefe, bumbo, prato e acorde no começo do compasso.
      const out: SynthNote[] = [];
      const BASS = [0, -1, 0, 3, -1, 0, 7, -1, 0, -1, 0, 5, -1, 3, -2, -1];
      const off = BASS[s];
      const root = chordAt(rt, bar, -1)[0];
      if (off >= 0) out.push(tone('sawtooth', root + off, sp * 0.9, 0.07, { lowpass: 900, attack: 0.004 }));
      if (off === -2) out.push(tone('sawtooth', root - 2, sp * 0.9, 0.06, { lowpass: 900, attack: 0.004 }));
      if (s % 4 === 0) out.push({ kind: 'tone', wave: 'sine', freq: 140, endFreq: 40, t: 0, dur: 0.22, gain: 0.32, attack: 0.002 });
      if (s % 4 === 2) out.push({ kind: 'noise', filter: 'highpass', freq: 5200, endFreq: 5200, q: 0.7, t: 0, dur: 0.05, gain: 0.08, attack: 0.001 });
      if (s === 0) for (const m of chordAt(rt, bar, 1)) out.push(tone('triangle', m, barSeconds(rt.bpm) * 0.9, 0.03, { attack: 0.05, hold: 0.4 }));
      return out;
    }
  }
}

// ---------- Marcadores (stingers) ----------

export type StingerKind = 'perigo' | 'vitoria' | 'amanhecer' | 'anoitecer' | 'descoberta' | 'faseChefe';
export const STINGER_KINDS: readonly StingerKind[] = ['perigo', 'vitoria', 'amanhecer', 'anoitecer', 'descoberta', 'faseChefe'];
export const STINGER_VARIANTS = 3;

/** Notas de um marcador, na tonalidade do tema atual. Três variações por tipo. */
export function stingerNotes(rt: ThemeRuntime, kind: StingerKind, variant: number): SynthNote[] {
  const v = ((variant % STINGER_VARIANTS) + STINGER_VARIANTS) % STINGER_VARIANTS;
  const d = (deg: number, oct: number) => degreeMidi(rt, deg, oct);
  const seq = (degs: number[], oct: number, gap: number, dur: number, wave: OscillatorType, gain: number): SynthNote[] =>
    degs.map((deg, i) => ({ ...tone(wave, d(deg, oct), dur, gain, { attack: 0.006, hold: 0.3 }), t: i * gap }));
  switch (kind) {
    case 'perigo': {
      const root = d(0, -1);
      return [
        { kind: 'tone', wave: 'sine', freq: 110, endFreq: 40, t: 0, dur: 0.5, gain: 0.35, attack: 0.002 },
        { ...tone('sawtooth', root + v, 0.9, 0.05, { lowpass: 1200, attack: 0.02 }) },
        { ...tone('sawtooth', root + 1 + v, 0.9, 0.04, { lowpass: 1200, attack: 0.02 }), t: 0.05 },
        { kind: 'noise', filter: 'bandpass', freq: 600, endFreq: 2400, q: 1.5, t: 0, dur: 0.7, gain: 0.06, attack: 0.3 },
      ];
    }
    case 'vitoria': {
      const runs = [
        [0, 2, 4, 7],
        [4, 2, 4, 7],
        [0, 4, 2, 7],
      ];
      return [
        ...seq(runs[v], 1, 0.11, 0.3, 'triangle', 0.08),
        ...[0, 2, 4].map((x) => ({ ...tone('triangle', d(x, 1), 1.2, 0.04, { attack: 0.01, hold: 0.4 }), t: 0.44 })),
      ];
    }
    case 'amanhecer': {
      const runs = [
        [0, 1, 2, 4, 7],
        [2, 4, 5, 7, 9],
        [0, 2, 4, 5, 7],
      ];
      return seq(runs[v], 2, 0.18, 1.2, 'sine', 0.035);
    }
    case 'anoitecer': {
      const runs = [
        [7, 5, 4, 2],
        [9, 7, 4, 0],
        [7, 4, 2, 0],
      ];
      return seq(runs[v], 1, 0.26, 1.6, 'sine', 0.035);
    }
    case 'descoberta': {
      const runs = [
        [0, 2, 4],
        [2, 4, 7],
        [4, 7, 9],
      ];
      return [
        ...seq(runs[v], 1, 0.09, 0.9, 'triangle', 0.06),
        { kind: 'noise', filter: 'highpass', freq: 6000, endFreq: 9000, q: 0.7, t: 0.25, dur: 0.9, gain: 0.03, attack: 0.2 },
      ];
    }
    case 'faseChefe': {
      const root = d(0, -1);
      return [
        { ...tone('sawtooth', root, 1.4, 0.07, { lowpass: 900, attack: 0.35, hold: 0.5 }) },
        { ...tone('sawtooth', root + 7, 1.4, 0.05, { lowpass: 900, attack: 0.35, hold: 0.5 }) },
        ...Array.from({ length: 6 + v * 2 }, (_, i): SynthNote => ({
          kind: 'noise',
          filter: 'bandpass',
          freq: 500,
          endFreq: 400,
          q: 1,
          t: i * 0.06,
          dur: 0.05,
          gain: 0.04 + i * 0.01,
          attack: 0.002,
        })),
      ];
    }
  }
}
