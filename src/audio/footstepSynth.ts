import { SURFACE_DEFS, type Surface } from '../data/footsteps';
import { between, clamp } from './dsp';
import type { SynthNote } from './synthNotes';

/**
 * Receita de um passo (fase 29): impacto + grãos + ressonância + bolhas/respingo, pela superfície.
 * Cada passo sorteia grãos novos (nunca repete), o peso deixa o impacto mais grave e mais forte,
 * a corrida deixa o passo mais forte e mais curto, e o pé esquerdo/direito alterna pan e tom.
 */

export interface StepOpts {
  /** Tamanho/peso da criatura, 0 (filhote leve) a 1 (forma grande ou chefe). */
  peso?: number;
  correndo?: boolean;
  /** Pé: 0 esquerdo, 1 direito. */
  pe?: 0 | 1;
  /** Volume extra (distância de outro jogador ou selvagem). */
  volume?: number;
}

/** Alternância dos pés: pan e tom. */
export const STEP_PAN = 0.12;
export const STEP_PITCH = 0.03;

export function footstepNotes(surface: Surface, r: () => number, opts: StepOpts = {}): SynthNote[] {
  const def = SURFACE_DEFS[surface];
  const peso = clamp(opts.peso ?? 0.4, 0, 1);
  const run = opts.correndo ? 1 : 0;
  const foot = opts.pe ?? 0;
  const pan = foot === 0 ? -STEP_PAN : STEP_PAN;
  const pitch = foot === 0 ? 1 - STEP_PITCH : 1 + STEP_PITCH;
  const vol = (opts.volume ?? 1) * (0.75 + 0.35 * peso) * (run ? 1.2 : 1);
  const tight = run ? 0.75 : 1;
  const out: SynthNote[] = [];

  if (def.impacto) {
    const f = (def.impacto.freqLeve + (def.impacto.freqPesado - def.impacto.freqLeve) * peso) * pitch * between(r(), 0.96, 1.04);
    out.push({
      kind: 'tone',
      wave: 'sine',
      freq: f,
      endFreq: Math.max(30, f * 0.55),
      t: 0,
      dur: def.impacto.dur * (1 + 0.5 * peso) * tight,
      gain: def.impacto.ganho * vol * (0.7 + 0.6 * peso),
      attack: 0.003,
      pan,
    });
    // O "tap" do calcanhar: ruído grave curtíssimo que dá a borda do impacto.
    out.push({
      kind: 'noise',
      filter: 'lowpass',
      freq: 1400 * pitch,
      endFreq: 500,
      q: 0.7,
      t: 0,
      dur: 0.018,
      gain: def.impacto.ganho * vol * 0.8,
      attack: 0.001,
      pan,
    });
  }

  if (def.graos) {
    const g = def.graos;
    const n = g.min + Math.floor(r() * (g.max - g.min + 1));
    for (let i = 0; i < n; i++) {
      // Grãos concentrados no começo (o pé assenta), mais raros no fim.
      const t = Math.pow(r(), 1.6) * g.janela * tight;
      const f = between(r(), g.freq[0], g.freq[1]) * pitch;
      const d = between(r(), g.dur[0], g.dur[1]);
      out.push({
        kind: 'noise',
        filter: g.filtro,
        freq: f,
        endFreq: f * between(r(), 0.8, 1),
        q: g.q,
        t,
        dur: d,
        gain: g.ganho * vol * between(r(), 0.5, 1),
        attack: 0.001,
        pan: pan + between(r(), -0.05, 0.05),
      });
    }
  }

  if (def.ressonancia) {
    const s = def.ressonancia;
    const f = between(r(), s.freq[0], s.freq[1]) * pitch;
    out.push({
      kind: 'noise',
      filter: 'bandpass',
      freq: f,
      endFreq: f * 0.92,
      q: s.q,
      t: 0.002,
      dur: s.dur * (1 + 0.4 * peso),
      gain: s.ganho * vol,
      attack: 0.001,
      pan,
    });
  }

  if (def.respingo) {
    const s = def.respingo;
    out.push({
      kind: 'noise',
      filter: 'bandpass',
      freq: s.freq * pitch,
      endFreq: s.endFreq * pitch,
      q: s.q,
      t: 0,
      dur: s.dur * (1 + 0.3 * peso) * tight,
      gain: s.ganho * vol,
      attack: 0.006,
      pan,
    });
  }

  if (def.bolhas) {
    const b = def.bolhas;
    const n = b.min + Math.floor(r() * (b.max - b.min + 1));
    for (let i = 0; i < n; i++) {
      const f = between(r(), b.freq[0], b.freq[1]) * (1.15 - 0.3 * peso);
      out.push({
        kind: 'tone',
        wave: 'sine',
        freq: f,
        endFreq: f * b.subida,
        t: 0.03 + r() * 0.12,
        dur: between(r(), 0.03, 0.06),
        gain: b.ganho * vol * between(r(), 0.6, 1),
        attack: 0.003,
        pan: pan + between(r(), -0.1, 0.1),
      });
    }
  }

  return out.map((n) => ({ ...n, pan: clamp(n.pan ?? 0, -1, 1) }));
}
